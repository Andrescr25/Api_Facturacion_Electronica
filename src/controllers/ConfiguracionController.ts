import { Request, Response } from 'express';
import { z } from 'zod';
import { CODIGOS } from '../models/CatalogoHacienda';
import prisma from '../utils/prismaClient';
import { encrypt } from '../utils/encryptionService';
import { extraerLlaves } from '../utils/HaciendaSigner';
import { UbicacionSchema } from '../validators/facturaSchema';

/** Datos del emisor que se pueden actualizar (todos opcionales: no se pisa lo que no venga). */
const ConfiguracionSchema = z.object({
    nombre: z.string().trim().min(5).max(100).optional(),
    tipoIdentificacion: z.enum(CODIGOS.tipoIdentificacion).optional(),
    identificacion: z.string().trim().regex(/^[0-9A-Za-z]{9,12}$/, 'Identificación de 9 a 12 caracteres, sin guiones').optional(),
    nombreComercial: z.string().trim().min(3).max(80).optional(),
    codigoActividad: z.string().trim().length(6, 'El código de actividad CIIU 4 lleva 6 caracteres').optional(),
    ubicacion: UbicacionSchema.optional(),
    telefono: z.string().regex(/^\d{8,20}$/, 'Teléfono de 8 a 20 dígitos').optional(),
    correos: z.array(z.string().trim().email()).min(1).max(4).optional(),
    usuarioAtv: z.string().trim().min(3).optional(),
    passwordAtv: z.string().min(1).optional(),
});

export class ConfiguracionController {
    /**
     * GET /api/configuracion — datos del emisor sin exponer contraseñas ni la llave
     * (solo indicadores de si existen).
     */
    static async getConfiguracion(req: Request, res: Response) {
        try {
            const emisor = await prisma.emisorCredenciales.findUnique({ where: { id: req.user!.uid } });
            if (!emisor) return res.status(404).json({ error: 'Emisor no encontrado' });

            return res.json({
                id: emisor.id,
                nombre: emisor.nombre,
                tipoIdentificacion: emisor.tipoIdentificacion,
                identificacion: emisor.identificacion,
                nombreComercial: emisor.nombreComercial,
                codigoActividad: emisor.codigoActividad,
                ubicacion: emisor.provincia
                    ? { provincia: emisor.provincia, canton: emisor.canton, distrito: emisor.distrito, barrio: emisor.barrio, otrasSenas: emisor.otrasSenas }
                    : null,
                telefono: emisor.telefono,
                correos: emisor.correos,
                usuarioAtv: emisor.usuarioAtv,
                hasPasswordAtv: Boolean(emisor.passwordAtv),
                hasCertificado: Boolean(emisor.certificadoP12),
                hasPinCertificado: Boolean(emisor.pinCertificado),
                limiteMensual: emisor.limiteMensual,
                usoMensualApi: emisor.usoMensualApi,
            });
        } catch (error: any) {
            console.error('Error ConfiguracionController - GET:', error);
            return res.status(500).json({ error: 'Error interno de configuración' });
        }
    }

    /**
     * PUT /api/configuracion — actualiza los datos del emisor. La contraseña del API de
     * Hacienda se cifra (AES-256-GCM) antes de guardarse.
     */
    static async updateConfiguracion(req: Request, res: Response) {
        try {
            const validacion = ConfiguracionSchema.safeParse(req.body);
            if (!validacion.success) {
                return res.status(400).json({ error: 'Configuración inválida', detalle: validacion.error.flatten() });
            }
            const { ubicacion, passwordAtv, ...resto } = validacion.data;
            await prisma.emisorCredenciales.update({
                where: { id: req.user!.uid },
                data: {
                    ...resto,
                    ...(ubicacion && {
                        provincia: ubicacion.provincia,
                        canton: ubicacion.canton,
                        distrito: ubicacion.distrito,
                        barrio: ubicacion.barrio ?? null,
                        otrasSenas: ubicacion.otrasSenas,
                    }),
                    ...(passwordAtv && { passwordAtv: encrypt(passwordAtv) }),
                },
            });
            return res.json({ message: 'Configuración actualizada correctamente' });
        } catch (error: any) {
            if (error?.code === 'P2002') {
                return res.status(409).json({ error: 'Esa identificación ya está registrada en otra cuenta del panel.' });
            }
            console.error('Error ConfiguracionController - PUT:', error);
            return res.status(500).json({ error: 'Error al actualizar configuración' });
        }
    }

    /**
     * POST /api/configuracion/certificado — multipart con el archivo .p12 y su PIN.
     * Antes de guardar se comprueba que la llave abra con ese PIN (así el error aparece aquí
     * y no en la primera venta). El PIN se guarda cifrado.
     */
    static async uploadCertificado(req: Request, res: Response) {
        try {
            if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo .p12' });
            const { pinCertificado } = req.body;
            if (!pinCertificado) return res.status(400).json({ error: 'El PIN del certificado es requerido' });

            try {
                extraerLlaves(req.file.buffer, pinCertificado);
            } catch (error: any) {
                return res.status(400).json({ error: 'La llave criptográfica no es válida', detalle: error.message });
            }

            await prisma.emisorCredenciales.update({
                where: { id: req.user!.uid },
                data: { certificadoP12: new Uint8Array(req.file.buffer), pinCertificado: encrypt(pinCertificado) },
            });
            return res.status(200).json({ message: 'Llave criptográfica importada correctamente' });
        } catch (error) {
            console.error('Error ConfiguracionController - POST certificado:', error);
            return res.status(500).json({ error: 'Error procesando la llave criptográfica' });
        }
    }
}
