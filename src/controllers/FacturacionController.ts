import { Request, Response } from 'express';
import { ComprobanteEntrada, MensajeReceptorRequest } from '../models/FacturaTypes';
import { EnvioHaciendaService } from '../services/EnvioHaciendaService';
import { ErrorEmisor, FacturacionService } from '../services/FacturacionService';
import { ErrorComprobante } from '../utils/HaciendaCalculos';
import { TipoComprobante } from '../utils/HaciendaConfig';
import prisma from '../utils/prismaClient';
import { FacturaSchema } from '../validators/facturaSchema';
import { MensajeReceptorSchema } from '../validators/mensajeReceptorSchema';

/**
 * Respuesta de error según su origen: datos del comprobante (400), configuración del emisor o
 * llave que no firma (422), cualquier otra cosa (500).
 */
function responderError(res: Response, error: any, contexto: string) {
    if (error instanceof ErrorComprobante) return res.status(400).json({ error: 'Comprobante inválido', detalle: error.message });
    if (error instanceof ErrorEmisor) return res.status(422).json({ error: 'No se pudo emitir', detalle: error.message });
    console.error(`Error Controller - ${contexto}:`, error);
    return res.status(500).json({ error: 'Ocurrió un problema interno', detalle: error.message ?? String(error) });
}

/** Busca el documento por clave y verifica que sea del emisor autenticado. */
async function documentoPropio(req: Request, res: Response) {
    const clave = req.params.clave as string;
    const doc = await prisma.documentoElectronico.findUnique({ where: { claveNumerica: clave }, include: { xmlAlmacen: true } });
    if (!doc) {
        res.status(404).json({ error: 'Comprobante no encontrado.' });
        return null;
    }
    if (doc.emisorId !== req.user!.uid) {
        res.status(403).json({ error: 'Acceso denegado: este comprobante no pertenece a tu cuenta.' });
        return null;
    }
    return doc;
}

export class FacturacionController {

    /**
     * POST /api/facturas/emitir (01), /tiquete/emitir (04), /nota-credito/emitir (03),
     * /nota-debito/emitir (02). Body: { factura: ComprobanteEntrada } (ver README).
     * Responde 202 con la clave y el estado del envío a Hacienda.
     */
    static emitirFactura = (req: Request, res: Response) => FacturacionController.procesarDocumento(req, res, '01');
    static emitirTiquete = (req: Request, res: Response) => FacturacionController.procesarDocumento(req, res, '04');
    static emitirNotaCredito = (req: Request, res: Response) => FacturacionController.procesarDocumento(req, res, '03');
    static emitirNotaDebito = (req: Request, res: Response) => FacturacionController.procesarDocumento(req, res, '02');

    private static async procesarDocumento(req: Request, res: Response, tipo: TipoComprobante) {
        try {
            const validacion = FacturaSchema.safeParse(req.body?.factura);
            if (!validacion.success) {
                return res.status(400).json({ error: 'Comprobante inválido', detalle: validacion.error.flatten() });
            }
            // Idempotency-Key opcional: el mismo valor devuelve el comprobante ya emitido (no otro).
            const claveIdempotencia = req.get('Idempotency-Key')?.trim() || undefined;
            if (claveIdempotencia && !/^[\w.:-]{1,100}$/.test(claveIdempotencia)) {
                return res.status(400).json({ error: 'Idempotency-Key: de 1 a 100 letras, números, punto, guion, guion bajo o dos puntos' });
            }
            const resultado = await FacturacionService.emitirComprobante(
                req.user!.uid, validacion.data as ComprobanteEntrada, tipo, claveIdempotencia,
            );
            return res.status(resultado.repetido ? 200 : 202).json({ message: resultado.mensaje, data: resultado });
        } catch (error: any) {
            return responderError(res, error, `emitir ${tipo}`);
        }
    }

    /**
     * GET /api/facturas/:clave/pdf — redirige al PDF en Firebase Storage.
     * Con ?enlace=1 devuelve { url } en JSON: el panel no puede seguir la redirección con su
     * sesión (el navegador quita el Authorization al cambiar de dominio).
     */
    static async descargarPDF(req: Request, res: Response) {
        try {
            const doc = await documentoPropio(req, res);
            if (!doc) return;
            if (!doc.pdfUrl) return res.status(404).json({ error: 'El PDF no está disponible todavía.' });
            if (req.query.enlace === '1') return res.json({ url: doc.pdfUrl });
            return res.redirect(doc.pdfUrl);
        } catch (error: any) {
            return res.status(500).json({ error: 'Error procesando la descarga', detalle: error.message });
        }
    }

    /** GET /api/facturas/:clave/xml — XML firmado (los de la versión anterior se guardaban en base64). */
    static async descargarXML(req: Request, res: Response) {
        try {
            const doc = await documentoPropio(req, res);
            if (!doc) return;
            const firmado = doc.xmlAlmacen?.xmlFirmado;
            if (!firmado) return res.status(404).json({ error: 'El XML firmado no está disponible para esta clave.' });
            const xml = firmado.trimStart().startsWith('<') ? firmado : Buffer.from(firmado, 'base64').toString('utf8');
            res.setHeader('Content-disposition', `attachment; filename=Comprobante_${doc.claveNumerica}.xml`);
            res.setHeader('Content-type', 'application/xml');
            return res.send(xml);
        } catch (error: any) {
            return res.status(500).json({ error: 'Error procesando la descarga del XML', detalle: error.message });
        }
    }

    /** GET /api/facturas?page=1&limit=20 — historial del emisor. */
    static async listarFacturas(req: Request, res: Response) {
        try {
            const emisorId = req.user!.uid;
            const page = Math.max(1, parseInt(req.query.page as string) || 1);
            const limit = Math.min(100, Math.max(1, parseInt(req.query.limit as string) || 20));
            const [documentos, total] = await Promise.all([
                prisma.documentoElectronico.findMany({ where: { emisorId }, orderBy: { fechaEmision: 'desc' }, skip: (page - 1) * limit, take: limit }),
                prisma.documentoElectronico.count({ where: { emisorId } }),
            ]);
            return res.json({ data: documentos, total, page, limit, totalPages: Math.ceil(total / limit) });
        } catch (error: any) {
            return responderError(res, error, 'listar');
        }
    }

    /**
     * GET /api/facturas/estado/:clave — estado actual. Si está pendiente, consulta a Hacienda en
     * el momento (y reenvía si Hacienda nunca lo recibió).
     */
    static async consultarEstadoRealTime(req: Request, res: Response) {
        try {
            const doc = await documentoPropio(req, res);
            if (!doc) return;
            let estado: string = doc.estadoInterno;
            let indEstado: string | undefined;
            if (estado === 'ENVIADO') ({ estado, indEstado } = await EnvioHaciendaService.consultar(doc.id));
            if (estado === 'CREADO') estado = await EnvioHaciendaService.enviar(doc.id);
            return res.json({ clave: doc.claveNumerica, consecutivo: doc.numeroConsecutivo, estado, indEstadoHacienda: indEstado });
        } catch (error: any) {
            return responderError(res, error, 'consultar estado');
        }
    }

    /** POST /api/facturas/recepcion-compras — Body: { mensajeReceptor: MensajeReceptorRequest } */
    static async emitirMensajeReceptor(req: Request, res: Response) {
        try {
            const validacion = MensajeReceptorSchema.safeParse(req.body?.mensajeReceptor);
            if (!validacion.success) {
                return res.status(400).json({ error: 'Mensaje de receptor inválido', detalle: validacion.error.flatten() });
            }
            const resultado = await FacturacionService.emitirMensajeReceptor(req.user!.uid, validacion.data as MensajeReceptorRequest);
            return res.status(202).json({ message: resultado.mensaje, data: resultado });
        } catch (error: any) {
            return responderError(res, error, 'mensaje receptor');
        }
    }
}
