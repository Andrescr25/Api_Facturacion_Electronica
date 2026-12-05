/**
 * Parámetros oficiales de Hacienda en un solo lugar: cuando Hacienda publique una versión
 * o un anexo nuevo, se cambia aquí y en HaciendaXmlGenerator / HaciendaCalculos.
 *
 * Fuente: "Anexos y Estructuras para la Emisión de Comprobantes Electrónicos v4.4"
 * (Dirección General de Tributación), con la bitácora de ajustes al 22/04/2026
 * (obligatoria desde el 01/11/2026). https://www.hacienda.go.cr/docs/ANEXOS_Y_ESTRUCTURAS_V4.4.pdf
 */

export const VERSION_ESQUEMA = '4.4';

export type TipoComprobante = '01' | '02' | '03' | '04';

/** Elemento raíz y espacio de nombres de cada comprobante (Nota 2 del anexo). */
export const ESTRUCTURAS: Record<TipoComprobante, { raiz: string; namespace: string }> = {
    '01': { raiz: 'FacturaElectronica', namespace: 'https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/facturaElectronica' },
    '02': { raiz: 'NotaDebitoElectronica', namespace: 'https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/notaDebitoElectronica' },
    '03': { raiz: 'NotaCreditoElectronica', namespace: 'https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/notaCreditoElectronica' },
    '04': { raiz: 'TiqueteElectronico', namespace: 'https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/tiqueteElectronico' },
};

export const NAMESPACE_MENSAJE_RECEPTOR = 'https://cdn.comprobanteselectronicos.go.cr/xml-schemas/v4.4/mensajeReceptor';

/**
 * Política de firma XAdES-EPES del Anexo 2 (v4.4). El digest es el SHA-256 del PDF publicado
 * en esa URL; se verificó descargándolo (18/11/2026): coincide con el valor del anexo.
 */
export const POLITICA_FIRMA = {
    url: 'https://cdn.comprobanteselectronicos.go.cr/xml-schemas/Resoluci%C3%B3n_General_sobre_disposiciones_t%C3%A9cnicas_comprobantes_electr%C3%B3nicos_para_efectos_tributarios.pdf',
    digestSha256: 'DWxin1xWOeI8OuWQXazh4VjLWAaCLAA954em7DMh0h8=',
};

/**
 * URLs del API de Hacienda (Anexo 3). Producción: realm "rut", client "api-prod",
 * /recepcion/v1. Pruebas: realm "rut-stag", client "api-stag", /recepcion-sandbox/v1.
 * Se configuran por variables de entorno; sin ellas se usa el ambiente de PRUEBAS.
 */
export const URLS_HACIENDA = {
    get idp(): string {
        return process.env.HACIENDA_IDP_URL
            ?? 'https://idp.comprobanteselectronicos.go.cr/auth/realms/rut-stag/protocol/openid-connect/token';
    },
    get clientId(): string {
        return process.env.HACIENDA_IDP_CLIENT_ID ?? 'api-stag';
    },
    /** Termina en /recepcion: POST para enviar y GET /recepcion/{clave} para consultar. */
    get recepcion(): string {
        return process.env.HACIENDA_API_URL
            ?? 'https://api.comprobanteselectronicos.go.cr/recepcion-sandbox/v1/recepcion';
    },
};

/** Ambiente de Hacienda al que envía esta API (lo muestra el panel y /health). */
export function ambienteHacienda(): 'produccion' | 'pruebas' {
    return URLS_HACIENDA.recepcion.includes('sandbox') ? 'pruebas' : 'produccion';
}

/**
 * Campo ProveedorSistemas: identificación de quien provee el sistema de emisión (esta API).
 * Se configura con HACIENDA_PROVEEDOR_SISTEMAS; si falta, se usa la del propio emisor.
 */
export function proveedorSistemas(identificacionEmisor: string): string {
    return (process.env.HACIENDA_PROVEEDOR_SISTEMAS || identificacionEmisor).slice(0, 20);
}
