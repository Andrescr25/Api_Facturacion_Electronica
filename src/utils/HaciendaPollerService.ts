/**
 * Trabajo periódico (cada 5 minutos) que completa lo que la emisión no pudo terminar:
 * 1. Reenvía los documentos firmados que Hacienda todavía no recibió (CREADO).
 * 2. Consulta la resolución de los recibidos (ENVIADO); al ACEPTAR se avisa al cliente por
 *    correo (lo hace EnvioHaciendaService.consultar, una sola vez).
 * En el plan free de Render el servicio se duerme y este trabajo se pausa hasta que despierte.
 */
import cron from 'node-cron';
import { logger } from './logger';
import prisma from './prismaClient';
import { EnvioHaciendaService } from '../services/EnvioHaciendaService';

const LOTE = 10;
const MAX_INTENTOS_ENVIO = 10;
const ESPERA_ENTRE_REENVIOS_MS = 2 * 60 * 1000;
// Pasado este tiempo sin resolución se deja de consultar (queda visible como ENVIADO).
const VENTANA_CONSULTA_MS = 3 * 24 * 60 * 60 * 1000;

export class HaciendaPollerService {

    static start() {
        logger.info('✅ Poller de Hacienda iniciado (cada 5 minutos)');
        cron.schedule('*/5 * * * *', () => {
            void this.revisarPendientes();
        });
    }

    static async revisarPendientes() {
        try {
            const reenviar = await prisma.documentoElectronico.findMany({
                where: {
                    estadoInterno: 'CREADO',
                    intentosEnvio: { lt: MAX_INTENTOS_ENVIO },
                    OR: [{ ultimoIntento: null }, { ultimoIntento: { lt: new Date(Date.now() - ESPERA_ENTRE_REENVIOS_MS) } }],
                },
                take: LOTE,
                orderBy: { fechaEmision: 'asc' },
            });
            for (const doc of reenviar) {
                const estado = await EnvioHaciendaService.enviar(doc.id);
                if (estado === 'CREADO' && doc.intentosEnvio + 1 >= MAX_INTENTOS_ENVIO) {
                    await prisma.documentoElectronico.update({ where: { id: doc.id }, data: { estadoInterno: 'ERROR' } });
                    logger.error(`❌ ${doc.claveNumerica}: ${MAX_INTENTOS_ENVIO} envíos sin respuesta de Hacienda`);
                }
            }

            const consultar = await prisma.documentoElectronico.findMany({
                where: { estadoInterno: 'ENVIADO', fechaEmision: { gt: new Date(Date.now() - VENTANA_CONSULTA_MS) } },
                take: LOTE,
                orderBy: { fechaEmision: 'asc' },
            });
            for (const doc of consultar) {
                try {
                    const { estado } = await EnvioHaciendaService.consultar(doc.id);
                    if (estado === 'ACEPTADO' || estado === 'RECHAZADO') logger.info(`✅ ${doc.claveNumerica}: ${estado}`);
                } catch (error: any) {
                    logger.error(`❌ Consulta de ${doc.claveNumerica}: ${error.message}`);
                }
            }
        } catch (error: any) {
            logger.error(`CRITICAL: error en el poller de Hacienda: ${error.message ?? error}`);
        }
    }
}
