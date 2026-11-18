/** Emisor y comprobantes de ejemplo para las pruebas (una tienda de pesca, precios con IVA). */
import { ComprobanteEntrada, DatosEmisor } from '../../src/models/FacturaTypes';

export const emisorPrueba: DatosEmisor = {
    nombre: 'Kepesca Team Prueba',
    tipoIdentificacion: '01',
    identificacion: '114480790',
    nombreComercial: 'Kepesca Team',
    ubicacion: { provincia: '1', canton: '01', distrito: '01', otrasSenas: '100 m norte del parque central' },
    telefono: { codigoPais: '506', numero: '88887777' },
    correos: ['facturas@kepesca.test'],
    codigoActividad: '477301',
};

/** Venta de mostrador: caña con 10 % de descuento y 3 plomadas, pagado en efectivo. */
export const ventaTiquete: ComprobanteEntrada = {
    sucursal: 1,
    caja: 1,
    condicionVenta: '01',
    preciosIncluyenImpuesto: true,
    lineas: [
        {
            codigoCabys: '3836000000000',
            cantidad: 1,
            unidadMedida: 'Unid',
            detalle: 'Caña de pescar 2,10 m',
            precioUnitario: 28000,
            descuentos: [{ monto: 2800, codigo: '07' }],
            codigoTarifaIVA: '08',
        },
        {
            codigoCabys: '3836000000000',
            cantidad: 3,
            unidadMedida: 'Unid',
            detalle: 'Plomada 1/8oz',
            precioUnitario: 80,
            codigoTarifaIVA: '08',
        },
    ],
    mediosPago: [{ tipo: '01' }],
};

/** La misma venta con cliente identificado: factura electrónica. */
export const ventaFactura: ComprobanteEntrada = {
    ...ventaTiquete,
    receptor: {
        nombre: 'Cliente de Prueba S.A.',
        tipoIdentificacion: '02',
        identificacion: '3101123456',
        correoElectronico: 'cliente@ejemplo.test',
    },
};
