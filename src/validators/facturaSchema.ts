/**
 * Validación (Zod) del comprobante que envía el cliente, versión 4.4.
 * Solo datos del negocio: los montos de Hacienda los calcula la API (HaciendaCalculos).
 * Los códigos salen del catálogo oficial (models/CatalogoHacienda).
 */
import { z } from 'zod';
import { CODIGOS, UnidadesMedida } from '../models/CatalogoHacienda';

const texto = (min: number, max: number) => z.string().trim().min(min).max(max);

/** Formato del número según el tipo (nota 4; desde 22/04/2026 la jurídica puede ser alfanumérica). */
const FORMATO_IDENTIFICACION: Record<string, RegExp> = {
    '01': /^\d{9}$/,
    '02': /^[0-9A-Za-z]{10}$/,
    '03': /^\d{11,12}$/,
    '04': /^\d{10}$/,
    '05': /^[0-9A-Za-z]{1,20}$/,
    '06': /^[0-9A-Za-z]{1,20}$/,
};

export const UbicacionSchema = z.object({
    provincia: z.string().regex(/^\d$/, 'Provincia: 1 dígito'),
    canton: z.string().regex(/^\d{2}$/, 'Cantón: 2 dígitos'),
    distrito: z.string().regex(/^\d{2}$/, 'Distrito: 2 dígitos'),
    barrio: texto(5, 50).optional(),
    otrasSenas: texto(5, 250),
});

export const TelefonoSchema = z.object({
    codigoPais: z.string().regex(/^\d{1,3}$/),
    numero: z.string().regex(/^\d{8,20}$/, 'El teléfono lleva de 8 a 20 dígitos'),
});

const ReceptorSchema = z.object({
    nombre: texto(3, 100),
    tipoIdentificacion: z.enum(CODIGOS.tipoIdentificacion),
    identificacion: z.string().trim(),
    nombreComercial: texto(3, 80).optional(),
    correoElectronico: z.string().trim().email('Correo electrónico inválido').max(160).optional(),
    telefono: TelefonoSchema.optional(),
    ubicacion: UbicacionSchema.optional(),
    codigoActividad: z.string().length(6, 'El código de actividad (CIIU 4) lleva 6 caracteres').optional(),
}).refine((r) => FORMATO_IDENTIFICACION[r.tipoIdentificacion].test(r.identificacion), {
    message: 'La identificación no tiene el formato de su tipo (física 9 dígitos, jurídica 10, DIMEX 11–12, NITE 10)',
    path: ['identificacion'],
});

const DescuentoSchema = z.object({
    monto: z.number().nonnegative(),
    codigo: z.enum(CODIGOS.descuento),
    codigoOtro: texto(5, 100).optional(),
    naturaleza: texto(3, 80).optional(),
}).refine((d) => d.codigo !== '99' || d.codigoOtro, { message: 'Con el código 99 indique codigoOtro', path: ['codigoOtro'] });

const LineaSchema = z.object({
    codigoCabys: z.string().regex(/^\d{13}$/, 'El código CABYS lleva 13 dígitos'),
    codigosComerciales: z.array(z.object({ tipo: z.enum(CODIGOS.tipoCodigoComercial), codigo: texto(1, 20) })).max(5).optional(),
    cantidad: z.number().positive('La cantidad debe ser mayor a 0').max(9_999_999_999_999),
    unidadMedida: z.enum(UnidadesMedida, { message: 'Unidad de medida fuera del catálogo de Hacienda (unidad = "Unid", metro = "M", kilo = "Kg")' }),
    unidadMedidaComercial: texto(1, 20).optional(),
    detalle: texto(3, 200),
    precioUnitario: z.number().nonnegative(),
    descuentos: z.array(DescuentoSchema).max(5).optional(),
    codigoTarifaIVA: z.enum(CODIGOS.tarifaIVA),
});

const MedioPagoSchema = z.object({
    tipo: z.enum(CODIGOS.medioPago),
    monto: z.number().positive().optional(),
    descripcion: texto(3, 100).optional(),
}).refine((m) => m.tipo !== '99' || m.descripcion, { message: 'Con el código 99 describa el medio de pago', path: ['descripcion'] });

const FECHA_ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?(Z|[+-]\d\d:\d\d)$/;

const ReferenciaSchema = z.object({
    tipoDocumento: z.enum(CODIGOS.tipoDocumentoReferencia),
    tipoDocumentoOtro: texto(5, 100).optional(),
    numero: texto(1, 50).optional(),
    fechaEmision: z.string().regex(FECHA_ISO, 'Fecha con formato ISO 8601 y zona horaria (2026-11-18T10:00:00-06:00)'),
    codigo: z.enum(CODIGOS.referencia).optional(),
    codigoOtro: texto(5, 100).optional(),
    razon: texto(1, 180).optional(),
});

export const FacturaSchema = z.object({
    sucursal: z.number().int().min(1).max(999),
    caja: z.number().int().min(1).max(99999),
    condicionVenta: z.enum(CODIGOS.condicionVenta),
    condicionVentaOtros: texto(5, 100).optional(),
    plazoCredito: z.number().int().min(1).max(99999).optional(),
    moneda: z.object({ codigo: z.string().regex(/^[A-Z]{3}$/), tipoCambio: z.number().positive() }).optional(),
    preciosIncluyenImpuesto: z.boolean().optional(),
    receptor: ReceptorSchema.optional(),
    lineas: z.array(LineaSchema).min(1, 'Se requiere al menos una línea').max(1000),
    mediosPago: z.array(MedioPagoSchema).min(1, 'Se requiere al menos un medio de pago').max(4),
    referencias: z.array(ReferenciaSchema).max(10).optional(),
    otrosTextos: z.array(z.string().max(1000)).max(10).optional(),
})
    .refine((f) => f.condicionVenta !== '02' || f.plazoCredito, { message: 'Las ventas a crédito llevan plazoCredito (días)', path: ['plazoCredito'] })
    .refine((f) => f.condicionVenta !== '99' || f.condicionVentaOtros, { message: 'Con la condición 99 indique condicionVentaOtros', path: ['condicionVentaOtros'] });

export type FacturaSchemaType = z.infer<typeof FacturaSchema>;
