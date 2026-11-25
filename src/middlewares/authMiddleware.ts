import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import admin from '../utils/firebaseAdmin';
import prisma from '../utils/prismaClient';
import { logger } from '../utils/logger';

// Extender la interfaz Request para incluir el user
declare global {
    namespace Express {
        interface Request {
            user?: { uid: string; email?: string; [key: string]: any };
        }
    }
}

/**
 * Rutas del panel administrativo (configuración, llave, API Keys, estadísticas): solo con la
 * sesión de Firebase. Una API Key de un punto de venta no puede cambiar las credenciales ni
 * crear otras llaves.
 */
export const requirePanel = (req: Request, res: Response, next: NextFunction) => {
    if (req.headers.authorization?.startsWith('Bearer sk_live_')) {
        return res.status(403).json({ error: 'Las API Keys solo sirven para emitir y consultar comprobantes. Esta ruta es del panel.' });
    }
    return requireAuth(req, res, next);
};

/** Emisión y consulta de comprobantes: API Key (sistemas) o sesión de Firebase (panel). */
export const requireAuth = async (req: Request, res: Response, next: NextFunction) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: 'Acceso denegado: Token no proporcionado o inválido.' });
        }

        const token = authHeader.split('Bearer ')[1];

        // 1. Si es una API Key generada por nosotros (empieza con sk_live_)
        if (token.startsWith('sk_live_')) {
            const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

            const apiKey = await prisma.apiKey.findFirst({
                where: { key: hashedToken, activa: true }
            });

            if (!apiKey) {
                return res.status(401).json({ error: 'API Key inválida o revocada.' });
            }

            // Actualizar último uso (fire and forget)
            prisma.apiKey.update({ where: { id: apiKey.id }, data: { ultimoUso: new Date() } }).catch(err => logger.error(`Error actualizando uso de API Key: ${err.message}`));

            req.user = { uid: apiKey.emisorId };
            return next();
        }

        // 2. Si no es API Key, asumimos que es Firebase Auth (uso del frontend administrativo)
        const decodedToken = await admin.auth().verifyIdToken(token);
        req.user = decodedToken;
        next();
    } catch (error: any) {
        logger.error(`Error de autenticación: ${error.message}`);
        return res.status(401).json({ error: 'Token de autenticación expirado o inválido.' });
    }
};
