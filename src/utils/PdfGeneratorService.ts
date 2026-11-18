import puppeteer, { Browser } from 'puppeteer';
import ejs from 'ejs';
import path from 'path';
import { ComprobanteCalculado, ComprobanteEntrada, DatosEmisor } from '../models/FacturaTypes';

/**
 * [OPS-02] Instancia compartida de Chromium (singleton).
 * En lugar de lanzar un nuevo proceso por cada PDF, reutilizamos el mismo browser
 * y creamos una nueva página por invocación. Esto reduce drásticamente el consumo
 * de RAM (de ~150MB por request a ~150MB total).
 */
let browserInstance: Browser | null = null;

async function getBrowser(): Promise<Browser> {
    if (!browserInstance || !browserInstance.connected) {
        browserInstance = await puppeteer.launch({
            headless: true,
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
        });

        // Limpiar referencia si el browser se cierra inesperadamente
        browserInstance.on('disconnected', () => {
            browserInstance = null;
        });
    }
    return browserInstance;
}

// Cierre graceful al apagar el servidor
process.on('SIGTERM', async () => {
    if (browserInstance) {
        await browserInstance.close();
        browserInstance = null;
    }
});

process.on('SIGINT', async () => {
    if (browserInstance) {
        await browserInstance.close();
        browserInstance = null;
    }
});

export class PdfGeneratorService {

    /**
     * Genera un Buffer PDF a partir de los datos del comprobante.
     * Usa la instancia de browser compartida — no lanza un nuevo proceso Chromium.
     */
    static async generarFacturaPDF(
        entrada: ComprobanteEntrada,
        calculado: ComprobanteCalculado,
        emisor: DatosEmisor,
        clave: string,
        consecutivo: string,
        tipoDocumento: '01' | '02' | '03' | '04',
        fechaEmision: string
    ): Promise<Buffer> {

        let tipoDocumentoNombre = 'Factura Electrónica';
        switch (tipoDocumento) {
            case '02': tipoDocumentoNombre = 'Nota de Débito Electrónica'; break;
            case '03': tipoDocumentoNombre = 'Nota de Crédito Electrónica'; break;
            case '04': tipoDocumentoNombre = 'Tiquete Electrónico'; break;
        }

        const templatePath = path.join(__dirname, '../templates/factura.ejs');

        const dataTemplate = {
            emisor: {
                nombre: emisor.nombre,
                identificacion: emisor.identificacion
            },
            receptor: entrada.receptor,
            tipoDocumentoNombre,
            consecutivo,
            clave,
            // La misma fecha del XML, en hora de Costa Rica: "2026-11-18 17:30:00".
            fechaEmision: fechaEmision.slice(0, 19).replace('T', ' '),
            moneda: calculado.resumen.codigoMoneda,
            // La plantilla muestra un solo descuento por línea: la suma de los que traiga.
            lineas: calculado.lineas.map((linea) => ({
                ...linea,
                descuento: linea.descuentos.length
                    ? { monto: linea.descuentos.reduce((suma, d) => suma + d.monto, 0) }
                    : undefined,
            })),
            resumen: calculado.resumen
        };

        // Renderizar la plantilla HTML utilizando EJS
        const htmlRenderizado = await ejs.renderFile(templatePath, dataTemplate);

        // Obtener el browser compartido (no lanza uno nuevo por request)
        const browser = await getBrowser();
        const page = await browser.newPage();

        try {
            // HTML local sin recursos externos: basta con "load" (las versiones nuevas quitaron networkidle en setContent).
            await page.setContent(htmlRenderizado, { waitUntil: 'load' });

            const pdfBuffer = await page.pdf({
                format: 'A4',
                printBackground: true,
                margin: { top: '20px', bottom: '20px', left: '20px', right: '20px' }
            });

            return Buffer.from(pdfBuffer);
        } finally {
            // Siempre cerrar la página (no el browser) al terminar
            await page.close();
        }
    }
}
