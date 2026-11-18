/**
 * Catálogos oficiales de Hacienda, versión 4.4 (notas del Anexo 1, bitácora al 22/04/2026).
 * Cada catálogo es { código: descripción }. Los tipos y las validaciones (Zod) salen de aquí,
 * así un código nuevo de Hacienda se agrega en un solo lugar.
 */

const codigos = <T extends Record<string, unknown>>(catalogo: T) => Object.keys(catalogo) as [keyof T & string, ...(keyof T & string)[]];

/** Nota 4: tipo de identificación (05 y 06 solo en Factura Electrónica de Compra). */
export const TiposIdentificacion = {
    '01': 'Cédula Física',
    '02': 'Cédula Jurídica',
    '03': 'DIMEX',
    '04': 'NITE',
    '05': 'Extranjero No Domiciliado',
    '06': 'No Contribuyente',
} as const;

/** Nota 5: condición de la venta. */
export const CondicionesVenta = {
    '01': 'Contado',
    '02': 'Crédito',
    '03': 'Consignación',
    '04': 'Apartado',
    '05': 'Arrendamiento con opción de compra',
    '06': 'Arrendamiento en función financiera',
    '07': 'Cobro a favor de un tercero',
    '08': 'Servicios prestados al Estado',
    '10': 'Venta a crédito en IVA hasta 90 días (Artículo 27, LIVA)',
    '12': 'Venta Mercancía No Nacionalizada',
    '13': 'Venta Bienes Usados No Contribuyente',
    '14': 'Arrendamiento Operativo',
    '15': 'Arrendamiento Financiero',
    '99': 'Otros',
} as const;

/** Nota 6: medios de pago. */
export const MediosPago = {
    '01': 'Efectivo',
    '02': 'Tarjeta',
    '03': 'Cheque',
    '04': 'Transferencia – depósito bancario',
    '05': 'Recaudado por terceros',
    '06': 'SINPE Móvil',
    '07': 'Plataforma digital',
    '99': 'Otros',
} as const;

/** Nota 8: códigos de impuesto (esta API calcula IVA, código 01). */
export const CodigosImpuesto = {
    '01': 'Impuesto al Valor Agregado',
    '02': 'Impuesto Selectivo de Consumo',
    '03': 'Impuesto Único a los Combustibles',
    '04': 'Impuesto específico de Bebidas Alcohólicas',
    '05': 'Impuesto específico sobre bebidas envasadas sin alcohol y jabones de tocador',
    '06': 'Impuesto a los Productos de Tabaco',
    '07': 'IVA (cálculo especial)',
    '08': 'IVA Régimen de Bienes Usados (Factor)',
    '12': 'Impuesto Específico al Cemento',
    '99': 'Otros',
} as const;

/** Nota 8.1: tarifas del IVA, con el porcentaje que corresponde a cada código. */
export const TarifasIVA = {
    '01': { descripcion: 'Tarifa 0% (Artículo 32, num 1, RLIVA)', porcentaje: 0 },
    '02': { descripcion: 'Tarifa reducida 1%', porcentaje: 1 },
    '03': { descripcion: 'Tarifa reducida 2%', porcentaje: 2 },
    '04': { descripcion: 'Tarifa reducida 4%', porcentaje: 4 },
    '05': { descripcion: 'Transitorio 0% (solo notas de crédito y débito)', porcentaje: 0 },
    '06': { descripcion: 'Transitorio 4%', porcentaje: 4 },
    '07': { descripcion: 'Tarifa transitoria 8%', porcentaje: 8 },
    '08': { descripcion: 'Tarifa general 13%', porcentaje: 13 },
    '09': { descripcion: 'Tarifa reducida 0.5%', porcentaje: 0.5 },
    '10': { descripcion: 'Tarifa Exenta', porcentaje: 0 },
    '11': { descripcion: 'Tarifa 0% sin derecho a crédito', porcentaje: 0 },
} as const;

/** Nota 9: códigos de referencia (13–17 desde la bitácora del 22/04/2026). */
export const CodigosReferencia = {
    '01': 'Anula documento de referencia',
    '02': 'Corrige monto',
    '04': 'Referencia a otro documento',
    '05': 'Sustituye comprobante provisional por contingencia',
    '06': 'Devolución de mercancía',
    '07': 'Sustituye comprobante electrónico',
    '08': 'Factura endosada',
    '09': 'Nota de crédito financiera',
    '10': 'Nota de débito financiera',
    '11': 'Proveedor no domiciliado',
    '12': 'Nota de crédito financiera por exoneración posterior a la facturación',
    '13': 'Anula documento de referencia por error material',
    '14': 'Corrige monto por error material',
    '15': 'Sustituye comprobante electrónico por error material',
    '16': 'Sustituye comprobante electrónico rechazado',
    '17': 'Pago a comprobante electrónico',
    '99': 'Otros',
} as const;

/** Nota 10: tipo de documento de referencia (19 y 20 desde la bitácora del 22/04/2026). */
export const TiposDocumentoReferencia = {
    '01': 'Factura electrónica',
    '02': 'Nota de débito electrónica',
    '03': 'Nota de crédito electrónica',
    '04': 'Tiquete electrónico',
    '05': 'Nota de despacho',
    '06': 'Contrato',
    '07': 'Procedimiento',
    '08': 'Comprobante emitido en contingencia',
    '09': 'Devolución mercadería',
    '10': 'Comprobante electrónico rechazado por el Ministerio de Hacienda',
    '11': 'Sustituye factura rechazada por el receptor del comprobante',
    '12': 'Sustituye factura de exportación',
    '13': 'Facturación mes vencido',
    '14': 'Comprobante aportado por contribuyente de Régimen Especial',
    '15': 'Sustituye una Factura electrónica de Compra',
    '16': 'Comprobante de Proveedor No Domiciliado',
    '17': 'Nota de Crédito a Factura Electrónica de Compra',
    '18': 'Nota de Débito a Factura Electrónica de Compra',
    '19': 'Factura Electrónica de Exportación',
    '20': 'Recibo Electrónico de Pago',
    '99': 'Otros',
} as const;

/** Nota 12: tipo de código comercial del producto. */
export const TiposCodigoComercial = {
    '01': 'Código del producto del vendedor',
    '02': 'Código del producto del comprador',
    '03': 'Código del producto asignado por la industria',
    '04': 'Código de uso interno',
    '99': 'Otros',
} as const;

/** Nota 20: código del descuento. */
export const CodigosDescuento = {
    '01': 'Descuento por Regalía',
    '02': 'Descuento por Regalía o Bonificación. IVA cobrado al cliente',
    '03': 'Descuento por Bonificación',
    '04': 'Descuento por volumen',
    '05': 'Descuento por Temporada (estacional)',
    '06': 'Descuento promocional',
    '07': 'Descuento Comercial',
    '08': 'Descuento por frecuencia',
    '09': 'Descuento sostenido',
    '99': 'Otros descuentos',
} as const;

/**
 * Nota 15: unidades de medida, copiadas del XSD oficial v4.4 (UnidadMedidaType).
 * Ojo: en 4.4 metro es "M", kilogramo "Kg" y unidad "Unid".
 */
export const UnidadesMedida = [
    '1', '´', '´´', '°C', '1/m', 'A', 'A/m', 'A/m²', 'Acv', 'Al', 'Alc', 'B', 'Bq', 'C', 'C/kg', 'C/m²', 'C/m³',
    'Cc', 'Cd', 'cd/m²', 'Cm', 'cm', 'Cu', 'D', 'eV', 'F', 'F/m', 'Fa', 'G', 'Gal', 'Gy', 'Gy/s', 'h', 'H', 'H/m',
    'Hz', 'I', 'J', 'J/(kg·K)', 'J/(mol·K)', 'J/K', 'J/kg', 'J/m³', 'J/mol', 'K', 'Kat', 'kat/m³', 'Kg', 'kg/m³',
    'Km', 'Kw', 'kWh', 'L', 'Lm', 'Ln', 'Lx', 'M', 'm/s', 'm/s²', 'm²', 'm³', 'Min', 'mL', 'Mm', 'Mol', 'mol/m³',
    'N', 'N/m', 'N·m', 'Np', 'º', 'Os', 'Otros', 'Oz', 'Pa', 'Pa·s', 'Qq', 'Rad', 'rad/s', 'rad/s²', 'S', 's',
    'Sp', 'Spe', 'Sr', 'St', 'Sv', 't', 'T', 'U', 'Ua', 'Unid', 'V', 'V/m', 'W', 'W/(m·K)', 'W/(m²·sr)', 'W/m²',
    'W/sr', 'Wb', 'Ω',
] as const;

export type TipoIdentificacion = keyof typeof TiposIdentificacion;
export type CondicionVenta = keyof typeof CondicionesVenta;
export type MedioPago = keyof typeof MediosPago;
export type CodigoImpuesto = keyof typeof CodigosImpuesto;
export type CodigoTarifaIVA = keyof typeof TarifasIVA;
export type CodigoReferencia = keyof typeof CodigosReferencia;
export type TipoDocumentoReferencia = keyof typeof TiposDocumentoReferencia;
export type TipoCodigoComercial = keyof typeof TiposCodigoComercial;
export type CodigoDescuento = keyof typeof CodigosDescuento;
export type UnidadMedida = (typeof UnidadesMedida)[number];

/** Listas de códigos para z.enum(). */
export const CODIGOS = {
    tipoIdentificacion: codigos(TiposIdentificacion),
    condicionVenta: codigos(CondicionesVenta),
    medioPago: codigos(MediosPago),
    tarifaIVA: codigos(TarifasIVA),
    referencia: codigos(CodigosReferencia),
    tipoDocumentoReferencia: codigos(TiposDocumentoReferencia),
    tipoCodigoComercial: codigos(TiposCodigoComercial),
    descuento: codigos(CodigosDescuento),
};
