/**
 * El XML generado se valida contra los XSD oficiales v4.4 (sin firma; la firma se prueba
 * en HaciendaSigner.test.ts). Si xmllint no está instalado, estas pruebas se omiten.
 */
import { calcularComprobante } from '../../src/utils/HaciendaCalculos';
import { momentoCostaRica } from '../../src/utils/HaciendaFechas';
import { HaciendaUtils } from '../../src/utils/HaciendaUtils';
import { HaciendaXmlGenerator } from '../../src/utils/HaciendaXmlGenerator';
import { ComprobanteEntrada } from '../../src/models/FacturaTypes';
import { emisorPrueba, ventaFactura, ventaTiquete } from '../soporte/datosPrueba';
import { hayXmllint, validarContraXsd } from '../soporte/validarXsd';

const conXmllint = hayXmllint() ? describe : describe.skip;

function generar(tipo: '01' | '02' | '03' | '04', entrada: ComprobanteEntrada) {
    const momento = momentoCostaRica(new Date('2026-11-18T23:30:00Z'));
    const consecutivo = HaciendaUtils.generarConsecutivo(1, 1, tipo, 7);
    const clave = HaciendaUtils.generarClave(emisorPrueba.identificacion, consecutivo, momento.ddmmyy);
    return HaciendaXmlGenerator.generarComprobanteXML({
        tipo,
        entrada,
        calculado: calcularComprobante(entrada),
        emisor: emisorPrueba,
        clave,
        consecutivo,
        fechaEmision: momento.fechaEmision,
    });
}

conXmllint('XML v4.4 contra los XSD oficiales', () => {
    it('tiquete electrónico (sin receptor)', () => {
        expect(validarContraXsd(generar('04', ventaTiquete), '04', { firmado: false })).toBe('');
    });

    it('factura electrónica (con receptor)', () => {
        expect(validarContraXsd(generar('01', ventaFactura), '01', { firmado: false })).toBe('');
    });

    it('nota de crédito que anula una factura', () => {
        const nota: ComprobanteEntrada = {
            ...ventaFactura,
            referencias: [{
                tipoDocumento: '01',
                numero: '5'.repeat(50),
                fechaEmision: '2026-11-18T17:30:00-06:00',
                codigo: '01',
                razon: 'Anulación de la venta',
            }],
        };
        expect(validarContraXsd(generar('03', nota), '03', { firmado: false })).toBe('');
    });

    it('un XML con un elemento fuera de orden sí falla (la validación funciona)', () => {
        const roto = generar('04', ventaTiquete).replace(/<ProveedorSistemas>.*?<\/ProveedorSistemas>/, '');
        expect(validarContraXsd(roto, '04', { firmado: false })).toMatch(/CodigoActividadEmisor|ProveedorSistemas/);
    });
});

describe('fechas en hora de Costa Rica', () => {
    it('a las 11:30 p. m. UTC en Costa Rica todavía es el mismo día, sin milisegundos', () => {
        const xml = generar('04', ventaTiquete);
        expect(xml).toContain('<FechaEmision>2026-11-18T17:30:00-06:00</FechaEmision>');
        expect(xml).toMatch(/<Clave>506181126/);
    });
});
