import { createHash } from 'crypto';
import { Request, Response, NextFunction } from 'express';
import prisma from '../utils/prismaClient';
import { momentoCostaRica } from '../utils/HaciendaFechas';

/**
 * Middleware para proteger rutas del web API público (ej. /api/facturas/*).
 * Verifica la existencia de la API Key en el header de autorización,
 * valida su estado activo y controla el límite mensual del emisor (limiteMensual;
 * NULL = sin límite), contado por mes calendario en hora de Costa Rica.
 *
 * [RATE-02] La comprobación de límite y el incremento se realizan en una sola
 * operación SQL atómica (UPDATE ... RETURNING) para evitar race conditions
 * bajo concurrencia alta.
 */
export const requireApiKeyAndRateLimit = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Falta la API Key. Usa el formato: Authorization: Bearer sk_live_...' });
        }

        const token = authHeader.split(' ')[1];

        // 1. Validar Token en Base de Datos. Se guarda el SHA-256 de la llave (ApiKeyController),
        // así que se busca por el hash, igual que en authMiddleware.
        const apiKey = await prisma.apiKey.findUnique({
            where: { key: createHash('sha256').update(token).digest('hex') },
            include: { emisor: true }
        });

        if (!apiKey) {
            return res.status(401).json({ error: 'API Key inválida o no registrada.' });
        }

        if (!apiKey.activa) {
            return res.status(403).json({ error: 'Esta API Key ha sido desactivada o revocada.' });
        }

        const emisor = apiKey.emisor;
        const fechaActual = new Date();
        const mesActualFormat = momentoCostaRica(fechaActual).fechaEmision.slice(0, 7); // "2026-11"

        // [RATE-02] Operación ATÓMICA: reset del mes + verificación de límite + incremento
        // en un solo UPDATE. Si el límite está alcanzado, la query retorna 0 filas.
        const resultado = await prisma.$queryRaw<{ id: string }[]>`
            UPDATE "EmisorCredenciales"
            SET
                "usoMensualApi" = CASE
                    WHEN "mesUsoActual" != ${mesActualFormat} THEN 1
                    ELSE "usoMensualApi" + 1
                END,
                "mesUsoActual" = ${mesActualFormat}
            WHERE
                id = ${emisor.id}
                AND (
                    "limiteMensual" IS NULL
                    OR "mesUsoActual" IS DISTINCT FROM ${mesActualFormat}
                    OR "usoMensualApi" < "limiteMensual"
                )
            RETURNING id
        `;

        // Si no se actualizó ninguna fila → se alcanzó el límite del mes
        if (!resultado || resultado.length === 0) {
            return res.status(429).json({
                error: 'Too Many Requests',
                detalle: `Alcanzó el límite de ${emisor.limiteMensual} solicitudes de este mes. Contacte a soporte para ampliar su plan.`
            });
        }

        // 2. Actualizar último uso de la API Key (fire and forget)
        prisma.apiKey.update({
            where: { id: apiKey.id },
            data: { ultimoUso: fechaActual }
        }).catch(console.error);

        // 3. Inyectar el emisorId verificado para uso en controllers posteriores
        req.user = { uid: emisor.id };

        next();
    } catch (error: any) {
        console.error('API Key Middleware Error:', error);
        return res.status(500).json({ error: 'Error del servidor validando la API Key.' });
    }
};
