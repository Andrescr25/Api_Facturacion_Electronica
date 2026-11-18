/**
 * Tipos de los comprobantes, versión 4.4.
 *
 * *Entrada: lo que envía el sistema del cliente (POS, contabilidad). Solo datos del negocio:
 *   la API calcula todos los montos de Hacienda (HaciendaCalculos), así un cambio de reglas
 *   de Hacienda se corrige aquí una vez y no en cada cliente.
 * *Calculado: el comprobante con los montos ya listos para el XML y el PDF.
 */
import {
    CodigoDescuento,
    CodigoReferencia,
    CodigoTarifaIVA,
    CondicionVenta,
    MedioPago,
    TipoCodigoComercial,
    TipoDocumentoReferencia,
    TipoIdentificacion,
    UnidadMedida,
} from './CatalogoHacienda';

export interface Ubicacion {
    provincia: string;   // 1 dígito
    canton: string;      // 2 dígitos
    distrito: string;    // 2 dígitos
    barrio?: string;     // texto, 5 a 50 caracteres
    otrasSenas: string;  // 5 a 250 caracteres
}

export interface Telefono {
    codigoPais: string;  // "506"
    numero: string;      // 8 a 20 dígitos
}

/** Datos del emisor que van en el XML (salen de su configuración en la base). */
export interface DatosEmisor {
    nombre: string;
    tipoIdentificacion: TipoIdentificacion;
    identificacion: string;
    nombreComercial?: string;
    ubicacion: Ubicacion;
    telefono?: Telefono;
    /** 1 a 4 correos (obligatorio al menos uno en factura y tiquete). */
    correos: string[];
    /** CodigoActividadEmisor (CIIU 4, 6 caracteres). */
    codigoActividad: string;
}

export interface ReceptorEntrada {
    nombre: string;
    tipoIdentificacion: TipoIdentificacion;
    identificacion: string;
    nombreComercial?: string;
    correoElectronico?: string;
    telefono?: Telefono;
    ubicacion?: Ubicacion;
    /** CodigoActividadReceptor (CIIU 4, 6 caracteres). Solo Factura Electrónica. */
    codigoActividad?: string;
}

export interface DescuentoEntrada {
    /** En la misma base que precioUnitario (con IVA si preciosIncluyenImpuesto). */
    monto: number;
    codigo: CodigoDescuento;
    /** Obligatorio con el código 99. */
    codigoOtro?: string;
    naturaleza?: string;
}

export interface LineaEntrada {
    codigoCabys: string;
    codigosComerciales?: { tipo: TipoCodigoComercial; codigo: string }[];
    cantidad: number;
    unidadMedida: UnidadMedida;
    unidadMedidaComercial?: string;
    detalle: string;
    /** Precio de una unidad; con IVA incluido si el comprobante trae preciosIncluyenImpuesto. */
    precioUnitario: number;
    descuentos?: DescuentoEntrada[];
    /** Tarifa del IVA de la línea (nota 8.1): 08 = 13 %, 04 = 4 %, 10 = exenta, ... */
    codigoTarifaIVA: CodigoTarifaIVA;
}

export interface MedioPagoEntrada {
    tipo: MedioPago;
    /** Obligatorio si hay más de un medio de pago. */
    monto?: number;
    /** Obligatorio con el código 99. */
    descripcion?: string;
}

export interface ReferenciaEntrada {
    tipoDocumento: TipoDocumentoReferencia;
    tipoDocumentoOtro?: string;
    /** Clave (50) del comprobante referido, u otro número si no es electrónico. */
    numero?: string;
    /** Fecha de emisión del documento referido (ISO 8601). */
    fechaEmision: string;
    codigo?: CodigoReferencia;
    codigoOtro?: string;
    razon?: string;
}

export interface ComprobanteEntrada {
    sucursal: number;
    caja: number;
    condicionVenta: CondicionVenta;
    condicionVentaOtros?: string;
    plazoCredito?: number;
    /** Por defecto colones (CRC, tipo de cambio 1). */
    moneda?: { codigo: string; tipoCambio: number };
    /** true si los precios y descuentos traen el IVA incluido (precio de etiqueta). */
    preciosIncluyenImpuesto?: boolean;
    receptor?: ReceptorEntrada;
    lineas: LineaEntrada[];
    mediosPago: MedioPagoEntrada[];
    referencias?: ReferenciaEntrada[];
    otrosTextos?: string[];
}

export interface LineaCalculada {
    numeroLinea: number;
    codigoCabys: string;
    codigosComerciales: { tipo: TipoCodigoComercial; codigo: string }[];
    cantidad: number;
    unidadMedida: UnidadMedida;
    unidadMedidaComercial?: string;
    detalle: string;
    esServicio: boolean;
    precioUnitario: number;       // sin IVA
    montoTotal: number;           // cantidad × precioUnitario
    descuentos: { monto: number; codigo: CodigoDescuento; codigoOtro?: string; naturaleza?: string }[];
    subTotal: number;             // montoTotal − descuentos
    baseImponible: number;
    impuesto: { codigo: '01'; codigoTarifaIVA: CodigoTarifaIVA; tarifa: number; monto: number };
    impuestoAsumidoEmisorFabrica: number;
    impuestoNeto: number;
    montoTotalLinea: number;      // subTotal + impuestoNeto
}

export interface ResumenCalculado {
    codigoMoneda: string;
    tipoCambio: number;
    totalServGravados: number;
    totalServExentos: number;
    totalServExonerado: number;
    totalServNoSujeto: number;
    totalMercanciasGravadas: number;
    totalMercanciasExentas: number;
    totalMercExonerada: number;
    totalMercNoSujeta: number;
    totalGravado: number;
    totalExento: number;
    totalExonerado: number;
    totalNoSujeto: number;
    totalVenta: number;
    totalDescuentos: number;
    totalVentaNeta: number;
    desgloseImpuesto: { codigo: '01'; codigoTarifaIVA: CodigoTarifaIVA; totalMontoImpuesto: number }[];
    totalImpuesto: number;
    mediosPago: { tipo: MedioPago; monto: number; descripcion?: string }[];
    totalComprobante: number;
}

export interface ComprobanteCalculado {
    lineas: LineaCalculada[];
    resumen: ResumenCalculado;
}

export interface MensajeReceptorRequest {
    claveExterno: string;        // Clave (50) del comprobante recibido del proveedor
    fechaEmisionDoc: string;     // FechaEmision del comprobante recibido
    numeroCedulaEmisor: string;  // Cédula del proveedor
    numeroCedulaReceptor: string; // Nuestra cédula (receptor)
    mensaje: '1' | '2' | '3';    // 1 aceptado, 2 aceptado parcial, 3 rechazado
    detalleMensaje?: string;
    montoTotalImpuesto?: number;
    codigoActividad?: string;
    condicionImpuesto?: '01' | '02' | '03' | '04' | '05';
    montoTotalImpuestoAcreditar?: number;
    montoTotalDeGastoAplicable?: number;
    totalFactura: number;
}
