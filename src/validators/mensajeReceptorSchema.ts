/** Validación del mensaje de receptor v4.4 (aceptar o rechazar un comprobante de un proveedor). */
import { z } from 'zod';

const CEDULA = /^\d{9,12}$/;
const FECHA_ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/;

export const MensajeReceptorSchema = z.object({
    claveExterno: z.string().regex(/^\d{50}$/, 'La clave del comprobante recibido lleva 50 dígitos'),
    fechaEmisionDoc: z.string().regex(FECHA_ISO, 'Use la FechaEmision del comprobante recibido (ISO 8601 con zona horaria)'),
    numeroCedulaEmisor: z.string().regex(CEDULA, 'La cédula del emisor lleva de 9 a 12 dígitos'),
    numeroCedulaReceptor: z.string().regex(CEDULA, 'La cédula del receptor lleva de 9 a 12 dígitos'),
    mensaje: z.enum(['1', '2', '3']),
    detalleMensaje: z.string().max(160).optional(),
    montoTotalImpuesto: z.number().nonnegative().optional(),
    codigoActividad: z.string().length(6).optional(),
    condicionImpuesto: z.enum(['01', '02', '03', '04', '05']).optional(),
    montoTotalImpuestoAcreditar: z.number().nonnegative().optional(),
    montoTotalDeGastoAplicable: z.number().nonnegative().optional(),
    totalFactura: z.number().nonnegative(),
});

export type MensajeReceptorSchemaType = z.infer<typeof MensajeReceptorSchema>;
