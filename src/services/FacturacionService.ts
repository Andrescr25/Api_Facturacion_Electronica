/**
 * Emisión de comprobantes v4.4: valida la configuración del emisor, calcula los montos,
 * genera clave, fecha y XML, firma, guarda y envía a Hacienda (EnvioHaciendaService).
 * Si Hacienda no responde, el documento queda guardado y el poller lo reenvía.
 */
import { EmisorCredenciales } from '@prisma/client';
import { ComprobanteCalculado, ComprobanteEntrada, DatosEmisor, MensajeReceptorRequest } from '../models/FacturaTypes';
import { TipoComprobante } from '../utils/HaciendaConfig';
import { calcularComprobante, ErrorComprobante } from '../utils/HaciendaCalculos';
import { momentoCostaRica } from '../utils/HaciendaFechas';
import { HaciendaSigner } from '../utils/HaciendaSigner';
import { HaciendaUtils } from '../utils/HaciendaUtils';
import { HaciendaXmlGenerator } from '../utils/HaciendaXmlGenerator';
import { PdfGeneratorService } from '../utils/PdfGeneratorService';
import admin from '../utils/firebaseAdmin';
import { logger } from '../utils/logger';
import prisma from '../utils/prismaClient';
import { EnvioHaciendaService, EstadoEnvio } from './EnvioHaciendaService';

/** Configuración del emisor incompleta o llave que no firma: el controlador responde 422. */
export class ErrorEmisor extends Error {}

type TipoDocumento = TipoComprobante | '05' | '06' | '07';

const CAMPO_CONSECUTIVO = {
    '01': 'consecutivoFe',
    '02': 'consecutivoNd',
    '03': 'consecutivoNc',
    '04': 'consecutivoTe',
    '05': 'consecutivoCpce',
    '06': 'consecutivoCpce',
    '07': 'consecutivoRce',
} as const;

type EstadoResultado = EstadoEnvio | 'ACEPTADO' | 'RECHAZADO';

const MENSAJES: Record<EstadoResultado, string> = {
    ENVIADO: 'Hacienda recibió el comprobante; su resolución llega en unos minutos',
    CREADO: 'El comprobante quedó firmado y guardado; Hacienda no respondió y se reenviará automáticamente',
    ERROR: 'Hacienda no admitió el comprobante; revise el detalle en los registros del documento',
    ACEPTADO: 'Hacienda aceptó el comprobante',
    RECHAZADO: 'Hacienda rechazó el comprobante',
};

export interface ResultadoEmision {
    documentoId: string;
    clave: string;
    consecutivo: string;
    estado: EstadoResultado;
    mensaje: string;
    /** FechaEmision del XML (hora de Costa Rica): la que se cita al referenciar el comprobante. */
    fechaEmision: string;
    /** true si la Idempotency-Key ya tenía un documento y se devolvió ese, sin emitir otro. */
    repetido?: boolean;
}

/** El documento que ya emitió esta Idempotency-Key, o null. */
async function documentoPorIdempotencia(emisorId: string, tipo: TipoComprobante, claveIdempotencia?: string): Promise<ResultadoEmision | null> {
    if (!claveIdempotencia) return null;
    const doc = await prisma.documentoElectronico.findUnique({
        where: { emisorId_claveIdempotencia: { emisorId, claveIdempotencia } },
    });
    if (!doc) return null;
    if (doc.tipoDocumento !== tipo) {
        throw new ErrorComprobante(`La Idempotency-Key ya se usó para un comprobante de tipo ${doc.tipoDocumento}`);
    }
    const estado = doc.estadoInterno as EstadoResultado;
    return {
        documentoId: doc.id, clave: doc.claveNumerica!, consecutivo: doc.numeroConsecutivo!, estado,
        mensaje: MENSAJES[estado], fechaEmision: doc.fechaEmisionMh ?? '', repetido: true,
    };
}

/** Datos del emisor para el XML; si falta algo obligatorio, dice qué. */
function datosEmisor(e: EmisorCredenciales, { paraComprobante = true } = {}): DatosEmisor {
    const faltan: string[] = [];
    if (!e.identificacion) faltan.push('número de identificación');
    if (e.codigoActividad?.length !== 6) faltan.push('código de actividad CIIU 4 (6 caracteres)');
    if (paraComprobante && !(e.provincia && e.canton && e.distrito && e.otrasSenas)) faltan.push('ubicación (provincia, cantón, distrito y otras señas)');
    if (paraComprobante && !e.correos.length) faltan.push('al menos un correo electrónico');
    if (!e.certificadoP12 || !e.pinCertificado) faltan.push('llave criptográfica (.p12) y su PIN');
    if (!e.usuarioAtv || !e.passwordAtv) faltan.push('usuario y contraseña del API de Hacienda');
    if (faltan.length) throw new ErrorEmisor(`Complete la configuración del emisor: ${faltan.join(', ')}`);

    return {
        nombre: e.nombre,
        tipoIdentificacion: e.tipoIdentificacion as DatosEmisor['tipoIdentificacion'],
        identificacion: e.identificacion!, // validada arriba
        nombreComercial: e.nombreComercial ?? undefined,
        ubicacion: { provincia: e.provincia ?? '', canton: e.canton ?? '', distrito: e.distrito ?? '', barrio: e.barrio ?? undefined, otrasSenas: e.otrasSenas ?? '' },
        telefono: e.telefono ? { codigoPais: '506', numero: e.telefono } : undefined,
        correos: e.correos,
        codigoActividad: e.codigoActividad,
    };
}

function validarReglasDelTipo(tipo: TipoComprobante, entrada: ComprobanteEntrada) {
    if (tipo === '01' && !entrada.receptor) throw new ErrorComprobante('La factura electrónica requiere los datos del receptor');
    if ((tipo === '02' || tipo === '03') && !entrada.referencias?.length) {
        throw new ErrorComprobante('Las notas de crédito y débito requieren al menos una referencia al comprobante que modifican');
    }
}

/** Tipo de identificación por el largo de la cédula (para mensajes de receptor). */
const tipoPorLargo = (cedula: string) => (cedula.length === 9 ? '01' : cedula.length === 10 ? '02' : '03');

async function tomarConsecutivo(emisorId: string, tipo: TipoDocumento): Promise<number> {
    const campo = CAMPO_CONSECUTIVO[tipo];
    const emisor = await prisma.emisorCredenciales.update({ where: { id: emisorId }, data: { [campo]: { increment: 1 } } });
    return emisor[campo];
}

async function generarPdf(documentoId: string, datos: Parameters<typeof PdfGeneratorService.generarFacturaPDF>) {
    try {
        const pdf = await PdfGeneratorService.generarFacturaPDF(...datos);
        const archivo = admin.storage().bucket().file(`pdfs/${datos[3]}.pdf`);
        await archivo.save(pdf, { metadata: { contentType: 'application/pdf' } });
        await archivo.makePublic();
        await prisma.documentoElectronico.update({ where: { id: documentoId }, data: { pdfUrl: archivo.publicUrl() } });
    } catch (error: any) {
        logger.error(`PDF de ${datos[3]} no generado (no afecta a Hacienda): ${error.message}`);
    }
}

export class FacturacionService {

    static async emitirComprobante(
        emisorId: string, entrada: ComprobanteEntrada, tipo: TipoComprobante, claveIdempotencia?: string,
    ): Promise<ResultadoEmision> {
        const emisor = await prisma.emisorCredenciales.findUnique({ where: { id: emisorId } });
        if (!emisor) throw new ErrorEmisor('Emisor no encontrado');
        const previo = await documentoPorIdempotencia(emisorId, tipo, claveIdempotencia);
        if (previo) return previo;
        validarReglasDelTipo(tipo, entrada);
        const datos = datosEmisor(emisor);
        const calculado: ComprobanteCalculado = calcularComprobante(entrada);

        const numero = await tomarConsecutivo(emisorId, tipo);
        const consecutivo = HaciendaUtils.generarConsecutivo(entrada.sucursal, entrada.caja, tipo, numero);
        const momento = momentoCostaRica();
        const clave = HaciendaUtils.generarClave(datos.identificacion, consecutivo, momento.ddmmyy);
        const xml = HaciendaXmlGenerator.generarComprobanteXML({
            tipo, entrada, calculado, emisor: datos, clave, consecutivo, fechaEmision: momento.fechaEmision,
        });

        let xmlFirmado: string;
        try {
            xmlFirmado = await HaciendaSigner.firmarXML(xml, emisor.certificadoP12!, emisor.pinCertificado!);
        } catch (error: any) {
            throw new ErrorEmisor(`No se pudo firmar el comprobante: ${error.message}`);
        }

        let documento;
        try {
            documento = await prisma.documentoElectronico.create({
                data: {
                    emisorId,
                    claveNumerica: clave,
                    numeroConsecutivo: consecutivo,
                    tipoDocumento: tipo,
                    montoTotal: calculado.resumen.totalComprobante,
                    estadoInterno: 'CREADO',
                    fechaEmisionMh: momento.fechaEmision,
                    receptorTipoId: entrada.receptor?.tipoIdentificacion,
                    receptorNumeroId: entrada.receptor?.identificacion,
                    correoReceptor: entrada.receptor?.correoElectronico,
                    claveIdempotencia,
                    xmlAlmacen: { create: { xmlGenerado: xml, xmlFirmado } },
                    logs: { create: [{ accion: `Comprobante ${tipo} v4.4 generado y firmado` }] },
                },
            });
        } catch (error: any) {
            // Dos pedidos con la misma Idempotency-Key a la vez: gana el primero y este lo devuelve.
            const previoEnCarrera = error?.code === 'P2002' ? await documentoPorIdempotencia(emisorId, tipo, claveIdempotencia) : null;
            if (previoEnCarrera) return previoEnCarrera;
            throw error;
        }

        const estado = await EnvioHaciendaService.enviar(documento.id);
        // El PDF se arma después: no demora la respuesta al punto de venta.
        void generarPdf(documento.id, [entrada, calculado, datos, clave, consecutivo, tipo, momento.fechaEmision]);
        return { documentoId: documento.id, clave, consecutivo, estado, mensaje: MENSAJES[estado], fechaEmision: momento.fechaEmision };
    }

    /** Mensaje de receptor (05 aceptado, 06 aceptado parcial, 07 rechazado) de un comprobante recibido. */
    static async emitirMensajeReceptor(emisorId: string, msg: MensajeReceptorRequest): Promise<ResultadoEmision> {
        const emisor = await prisma.emisorCredenciales.findUnique({ where: { id: emisorId } });
        if (!emisor) throw new ErrorEmisor('Emisor no encontrado');
        datosEmisor(emisor, { paraComprobante: false });

        const tipo = msg.mensaje === '1' ? '05' : msg.mensaje === '2' ? '06' : '07';
        const numero = await tomarConsecutivo(emisorId, tipo);
        const consecutivo = HaciendaUtils.generarConsecutivo(1, 1, tipo, numero);
        const momento = momentoCostaRica();
        const xml = HaciendaXmlGenerator.generarMensajeReceptorXML({ codigoActividad: emisor.codigoActividad, ...msg }, consecutivo);

        let xmlFirmado: string;
        try {
            xmlFirmado = await HaciendaSigner.firmarXML(xml, emisor.certificadoP12!, emisor.pinCertificado!);
        } catch (error: any) {
            throw new ErrorEmisor(`No se pudo firmar el mensaje: ${error.message}`);
        }

        // claveNumerica = la del comprobante del proveedor; "receptor*" guarda al proveedor (la contraparte).
        const documento = await prisma.documentoElectronico.create({
            data: {
                emisorId,
                claveNumerica: msg.claveExterno,
                numeroConsecutivo: consecutivo,
                tipoDocumento: tipo,
                montoTotal: msg.totalFactura,
                estadoInterno: 'CREADO',
                fechaEmisionMh: momento.fechaEmision,
                receptorTipoId: tipoPorLargo(msg.numeroCedulaEmisor),
                receptorNumeroId: msg.numeroCedulaEmisor,
                xmlAlmacen: { create: { xmlGenerado: xml, xmlFirmado } },
                logs: { create: [{ accion: `Mensaje de receptor ${tipo} v4.4 generado y firmado` }] },
            },
        });

        const estado = await EnvioHaciendaService.enviar(documento.id);
        return { documentoId: documento.id, clave: msg.claveExterno, consecutivo, estado, mensaje: MENSAJES[estado], fechaEmision: momento.fechaEmision };
    }
}
