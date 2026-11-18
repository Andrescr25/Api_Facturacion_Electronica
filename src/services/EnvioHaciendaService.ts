/**
 * Comunicación con el API de recepción de Hacienda (Anexo 3): enviar, reenviar y consultar.
 * La usan la emisión, el poller y el endpoint de estado, así las reglas están en un solo lugar.
 */
import axios from 'axios';
import prisma from '../utils/prismaClient';
import { HaciendaAuthService } from '../utils/HaciendaAuthService';
import { URLS_HACIENDA } from '../utils/HaciendaConfig';
import { logger } from '../utils/logger';
import { notificarAceptado } from './NotificacionService';

export type EstadoEnvio = 'CREADO' | 'ENVIADO' | 'ERROR';

const esMensajeReceptor = (tipo: string) => ['05', '06', '07'].includes(tipo);

/** En el API de Hacienda un mensaje de receptor se identifica como "clave-consecutivoReceptor". */
export function idHacienda(doc: { claveNumerica: string | null; numeroConsecutivo: string | null; tipoDocumento: string }): string {
    return esMensajeReceptor(doc.tipoDocumento) ? `${doc.claveNumerica}-${doc.numeroConsecutivo}` : doc.claveNumerica!;
}

async function registrar(documentoId: string, accion: string, detalle?: unknown) {
    await prisma.logsTransaccion.create({
        data: { documentoId, accion, resultadoJson: detalle === undefined ? undefined : typeof detalle === 'string' ? detalle : JSON.stringify(detalle) },
    });
}

export class EnvioHaciendaService {

    /**
     * Envía (o reenvía) un documento ya firmado.
     * - 202: Hacienda lo recibió → ENVIADO.
     * - 400 "ya fue recibido": un envío anterior sí llegó → ENVIADO.
     * - otro 4xx: Hacienda no lo admite (la causa viene en X-Error-Cause) → ERROR.
     * - red caída, 5xx o IdP sin responder → queda CREADO y el poller lo reintenta.
     */
    static async enviar(documentoId: string): Promise<EstadoEnvio> {
        const doc = await prisma.documentoElectronico.findUniqueOrThrow({
            where: { id: documentoId },
            include: { emisor: true, xmlAlmacen: true },
        });
        const nosotros = { tipoIdentificacion: doc.emisor.tipoIdentificacion, numeroIdentificacion: doc.emisor.identificacion };
        const contraparte = doc.receptorNumeroId
            ? { tipoIdentificacion: doc.receptorTipoId, numeroIdentificacion: doc.receptorNumeroId }
            : undefined;
        const mensaje = esMensajeReceptor(doc.tipoDocumento);

        // En un mensaje de receptor el "emisor" es el proveedor que nos facturó y el receptor somos nosotros.
        const cuerpo = {
            clave: doc.claveNumerica,
            fecha: doc.fechaEmisionMh,
            emisor: mensaje ? contraparte : nosotros,
            receptor: mensaje ? nosotros : contraparte,
            ...(mensaje ? { consecutivoReceptor: doc.numeroConsecutivo } : {}),
            comprobanteXml: Buffer.from(doc.xmlAlmacen?.xmlFirmado ?? '', 'utf8').toString('base64'),
        };

        await prisma.documentoElectronico.update({
            where: { id: documentoId },
            data: { intentosEnvio: { increment: 1 }, ultimoIntento: new Date() },
        });

        let estado: EstadoEnvio = 'CREADO';
        try {
            const token = await HaciendaAuthService.obtenerToken(doc.emisor.usuarioAtv, doc.emisor.passwordAtv);
            const respuesta = await axios.post(URLS_HACIENDA.recepcion, cuerpo, {
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                timeout: 30_000,
                validateStatus: () => true,
            });
            const causa = String(respuesta.headers['x-error-cause'] ?? '');

            if (respuesta.status === 202 || respuesta.status === 201) {
                estado = 'ENVIADO';
                await registrar(documentoId, `Hacienda recibió el documento (${respuesta.status})`);
            } else if (respuesta.status === 400 && /ya (fue|ha sido) recibid|ya existe/i.test(causa)) {
                estado = 'ENVIADO';
                await registrar(documentoId, 'Hacienda ya tenía el documento de un envío anterior', causa);
            } else if (respuesta.status >= 400 && respuesta.status < 500) {
                estado = 'ERROR';
                await registrar(documentoId, `Hacienda no admitió el documento (${respuesta.status})`, causa || respuesta.data);
            } else {
                await registrar(documentoId, `Hacienda respondió ${respuesta.status}; se reintentará`, causa || respuesta.data);
            }
        } catch (error: any) {
            await registrar(documentoId, 'No se pudo contactar a Hacienda; se reintentará', error.message);
            logger.error(`Envío a Hacienda de ${doc.claveNumerica}: ${error.message}`);
        }

        await prisma.documentoElectronico.update({ where: { id: documentoId }, data: { estadoInterno: estado } });
        return estado;
    }

    /**
     * Consulta el estado en Hacienda. "aceptado" / "rechazado" se guardan con la respuesta XML.
     * Un 404 significa que Hacienda nunca lo recibió: vuelve a CREADO para reenviarlo.
     */
    static async consultar(documentoId: string): Promise<{ estado: string; indEstado?: string }> {
        const doc = await prisma.documentoElectronico.findUniqueOrThrow({ where: { id: documentoId }, include: { emisor: true } });
        const token = await HaciendaAuthService.obtenerToken(doc.emisor.usuarioAtv, doc.emisor.passwordAtv);
        const respuesta = await axios.get(`${URLS_HACIENDA.recepcion}/${idHacienda(doc)}`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 30_000,
            validateStatus: () => true,
        });

        if (respuesta.status === 404) {
            await prisma.documentoElectronico.update({ where: { id: documentoId }, data: { estadoInterno: 'CREADO' } });
            await registrar(documentoId, 'Hacienda no tiene el documento; se reenviará');
            return { estado: 'CREADO' };
        }
        if (respuesta.status !== 200) {
            throw new Error(`Hacienda respondió ${respuesta.status} al consultar ${doc.claveNumerica}`);
        }

        const indEstado = String(respuesta.data['ind-estado'] ?? '').toLowerCase();
        if (indEstado === 'aceptado' || indEstado === 'rechazado') {
            const estado = indEstado === 'aceptado' ? 'ACEPTADO' : 'RECHAZADO';
            await prisma.$transaction([
                prisma.documentoElectronico.update({ where: { id: documentoId }, data: { estadoInterno: estado } }),
                prisma.xmlAlmacen.update({ where: { documentoId }, data: { xmlRespuestaMh: respuesta.data['respuesta-xml'] ?? null } }),
                prisma.logsTransaccion.create({ data: { documentoId, accion: `Resolución de Hacienda: ${estado}`, resultadoJson: JSON.stringify(respuesta.data) } }),
            ]);
            // El correo sale una sola vez: en el cambio a ACEPTADO.
            if (estado === 'ACEPTADO' && doc.estadoInterno !== 'ACEPTADO') await notificarAceptado(documentoId);
            return { estado, indEstado };
        }
        return { estado: doc.estadoInterno, indEstado };
    }
}
