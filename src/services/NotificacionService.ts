/**
 * Correo al cliente con el PDF y los XML cuando Hacienda ACEPTA el comprobante.
 * Se llama una sola vez, en el cambio a ACEPTADO (EnvioHaciendaService.consultar).
 * Si Hacienda rechaza no se envía nada al cliente: el emisor debe corregir y reemitir.
 */
import admin from '../utils/firebaseAdmin';
import { EmailNotificationService } from '../utils/EmailNotificationService';
import { logger } from '../utils/logger';
import prisma from '../utils/prismaClient';

export async function notificarAceptado(documentoId: string): Promise<void> {
    try {
        const doc = await prisma.documentoElectronico.findUnique({ where: { id: documentoId }, include: { emisor: true, xmlAlmacen: true } });
        if (!doc?.correoReceptor) return;

        let pdf: Buffer = Buffer.alloc(0);
        try {
            [pdf] = await admin.storage().bucket().file(`pdfs/${doc.claveNumerica}.pdf`).download();
        } catch (error: any) {
            logger.error(`PDF no disponible para el correo de ${doc.claveNumerica}: ${error.message}`);
        }

        await EmailNotificationService.enviarFacturaReceptor(
            doc.correoReceptor,
            `Comprobante electrónico ${doc.numeroConsecutivo} — ${doc.emisor.nombre}`,
            `<h2>${doc.emisor.nombre}</h2><p>Adjunto encontrará su comprobante electrónico, aceptado por el Ministerio de Hacienda.</p><p>Clave: ${doc.claveNumerica}</p>`,
            pdf,
            doc.xmlAlmacen?.xmlFirmado ?? '',
            doc.xmlAlmacen?.xmlRespuestaMh ?? '',
            doc.claveNumerica ?? 'SIN_CLAVE'
        );
    } catch (error: any) {
        logger.error(`Correo del comprobante ${documentoId} no enviado: ${error.message}`);
    }
}
