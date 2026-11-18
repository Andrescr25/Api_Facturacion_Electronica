/**
 * XML de los comprobantes en la versión 4.4. El orden de los elementos sigue el XSD oficial
 * (una secuencia: un elemento fuera de orden hace que Hacienda rechace el comprobante).
 * Los montos llegan ya calculados (HaciendaCalculos); aquí solo se arma la estructura.
 */
import { create } from 'xmlbuilder2';
import { XMLBuilder } from 'xmlbuilder2/lib/interfaces';
import {
    ComprobanteCalculado,
    ComprobanteEntrada,
    DatosEmisor,
    MensajeReceptorRequest,
    ReceptorEntrada,
    Telefono,
    Ubicacion,
} from '../models/FacturaTypes';
import { ESTRUCTURAS, NAMESPACE_MENSAJE_RECEPTOR, TipoComprobante, proveedorSistemas } from './HaciendaConfig';

const dinero = (valor: number) => valor.toFixed(5);
const atributosRaiz = (namespace: string) => ({
    xmlns: namespace,
    'xmlns:xsd': 'http://www.w3.org/2001/XMLSchema',
    'xmlns:xsi': 'http://www.w3.org/2001/XMLSchema-instance',
});

function agregarUbicacion(nodo: XMLBuilder, u: Ubicacion) {
    const ubicacion = nodo.ele('Ubicacion');
    ubicacion.ele('Provincia').txt(u.provincia);
    ubicacion.ele('Canton').txt(u.canton);
    ubicacion.ele('Distrito').txt(u.distrito);
    if (u.barrio) ubicacion.ele('Barrio').txt(u.barrio);
    ubicacion.ele('OtrasSenas').txt(u.otrasSenas);
}

function agregarTelefono(nodo: XMLBuilder, t: Telefono) {
    const telefono = nodo.ele('Telefono');
    telefono.ele('CodigoPais').txt(t.codigoPais);
    telefono.ele('NumTelefono').txt(t.numero);
}

function agregarEmisor(raiz: XMLBuilder, e: DatosEmisor) {
    const emisor = raiz.ele('Emisor');
    emisor.ele('Nombre').txt(e.nombre);
    const id = emisor.ele('Identificacion');
    id.ele('Tipo').txt(e.tipoIdentificacion);
    id.ele('Numero').txt(e.identificacion);
    if (e.nombreComercial) emisor.ele('NombreComercial').txt(e.nombreComercial);
    agregarUbicacion(emisor, e.ubicacion);
    if (e.telefono) agregarTelefono(emisor, e.telefono);
    for (const correo of e.correos.slice(0, 4)) emisor.ele('CorreoElectronico').txt(correo);
}

function agregarReceptor(raiz: XMLBuilder, r: ReceptorEntrada) {
    const receptor = raiz.ele('Receptor');
    receptor.ele('Nombre').txt(r.nombre);
    const id = receptor.ele('Identificacion');
    id.ele('Tipo').txt(r.tipoIdentificacion);
    id.ele('Numero').txt(r.identificacion);
    if (r.nombreComercial) receptor.ele('NombreComercial').txt(r.nombreComercial);
    if (r.ubicacion) agregarUbicacion(receptor, r.ubicacion);
    if (r.telefono) agregarTelefono(receptor, r.telefono);
    if (r.correoElectronico) receptor.ele('CorreoElectronico').txt(r.correoElectronico);
}

function agregarDetalle(raiz: XMLBuilder, calculado: ComprobanteCalculado) {
    const detalle = raiz.ele('DetalleServicio');
    for (const l of calculado.lineas) {
        const linea = detalle.ele('LineaDetalle');
        linea.ele('NumeroLinea').txt(String(l.numeroLinea));
        linea.ele('CodigoCABYS').txt(l.codigoCabys);
        for (const cc of l.codigosComerciales.slice(0, 5)) {
            const codigo = linea.ele('CodigoComercial');
            codigo.ele('Tipo').txt(cc.tipo);
            codigo.ele('Codigo').txt(cc.codigo);
        }
        linea.ele('Cantidad').txt(l.cantidad.toFixed(3));
        linea.ele('UnidadMedida').txt(l.unidadMedida);
        if (l.unidadMedidaComercial) linea.ele('UnidadMedidaComercial').txt(l.unidadMedidaComercial);
        linea.ele('Detalle').txt(l.detalle);
        linea.ele('PrecioUnitario').txt(dinero(l.precioUnitario));
        linea.ele('MontoTotal').txt(dinero(l.montoTotal));
        for (const d of l.descuentos.slice(0, 5)) {
            const descuento = linea.ele('Descuento');
            descuento.ele('MontoDescuento').txt(dinero(d.monto));
            descuento.ele('CodigoDescuento').txt(d.codigo);
            if (d.codigoOtro) descuento.ele('CodigoDescuentoOTRO').txt(d.codigoOtro);
            if (d.naturaleza) descuento.ele('NaturalezaDescuento').txt(d.naturaleza);
        }
        linea.ele('SubTotal').txt(dinero(l.subTotal));
        linea.ele('BaseImponible').txt(dinero(l.baseImponible));
        const impuesto = linea.ele('Impuesto');
        impuesto.ele('Codigo').txt(l.impuesto.codigo);
        impuesto.ele('CodigoTarifaIVA').txt(l.impuesto.codigoTarifaIVA);
        impuesto.ele('Tarifa').txt(l.impuesto.tarifa.toFixed(2));
        impuesto.ele('Monto').txt(dinero(l.impuesto.monto));
        linea.ele('ImpuestoAsumidoEmisorFabrica').txt(dinero(l.impuestoAsumidoEmisorFabrica));
        linea.ele('ImpuestoNeto').txt(dinero(l.impuestoNeto));
        linea.ele('MontoTotalLinea').txt(dinero(l.montoTotalLinea));
    }
}

function agregarResumen(raiz: XMLBuilder, calculado: ComprobanteCalculado) {
    const r = calculado.resumen;
    const resumen = raiz.ele('ResumenFactura');
    const moneda = resumen.ele('CodigoTipoMoneda');
    moneda.ele('CodigoMoneda').txt(r.codigoMoneda);
    moneda.ele('TipoCambio').txt(dinero(r.tipoCambio));
    const totales: [string, number][] = [
        ['TotalServGravados', r.totalServGravados],
        ['TotalServExentos', r.totalServExentos],
        ['TotalServExonerado', r.totalServExonerado],
        ['TotalServNoSujeto', r.totalServNoSujeto],
        ['TotalMercanciasGravadas', r.totalMercanciasGravadas],
        ['TotalMercanciasExentas', r.totalMercanciasExentas],
        ['TotalMercExonerada', r.totalMercExonerada],
        ['TotalMercNoSujeta', r.totalMercNoSujeta],
        ['TotalGravado', r.totalGravado],
        ['TotalExento', r.totalExento],
        ['TotalExonerado', r.totalExonerado],
        ['TotalNoSujeto', r.totalNoSujeto],
        ['TotalVenta', r.totalVenta],
        ['TotalDescuentos', r.totalDescuentos],
        ['TotalVentaNeta', r.totalVentaNeta],
    ];
    for (const [nombre, valor] of totales) resumen.ele(nombre).txt(dinero(valor));
    for (const d of r.desgloseImpuesto) {
        const desglose = resumen.ele('TotalDesgloseImpuesto');
        desglose.ele('Codigo').txt(d.codigo);
        desglose.ele('CodigoTarifaIVA').txt(d.codigoTarifaIVA);
        desglose.ele('TotalMontoImpuesto').txt(dinero(d.totalMontoImpuesto));
    }
    resumen.ele('TotalImpuesto').txt(dinero(r.totalImpuesto));
    for (const m of r.mediosPago.slice(0, 4)) {
        const medio = resumen.ele('MedioPago');
        medio.ele('TipoMedioPago').txt(m.tipo);
        if (m.descripcion) medio.ele('MedioPagoOtros').txt(m.descripcion);
        if (m.monto > 0) medio.ele('TotalMedioPago').txt(dinero(m.monto));
    }
    resumen.ele('TotalComprobante').txt(dinero(r.totalComprobante));
}

function agregarReferencias(raiz: XMLBuilder, entrada: ComprobanteEntrada) {
    for (const ref of (entrada.referencias ?? []).slice(0, 10)) {
        const nodo = raiz.ele('InformacionReferencia');
        nodo.ele('TipoDocIR').txt(ref.tipoDocumento);
        if (ref.tipoDocumentoOtro) nodo.ele('TipoDocRefOTRO').txt(ref.tipoDocumentoOtro);
        if (ref.numero) nodo.ele('Numero').txt(ref.numero);
        nodo.ele('FechaEmisionIR').txt(ref.fechaEmision);
        if (ref.codigo) nodo.ele('Codigo').txt(ref.codigo);
        if (ref.codigoOtro) nodo.ele('CodigoReferenciaOTRO').txt(ref.codigoOtro);
        if (ref.razon) nodo.ele('Razon').txt(ref.razon);
    }
}

export class HaciendaXmlGenerator {

    /** Factura (01), nota de débito (02), nota de crédito (03) o tiquete (04), sin firmar. */
    static generarComprobanteXML(datos: {
        tipo: TipoComprobante;
        entrada: ComprobanteEntrada;
        calculado: ComprobanteCalculado;
        emisor: DatosEmisor;
        clave: string;
        consecutivo: string;
        fechaEmision: string;
    }): string {
        const { tipo, entrada, calculado, emisor } = datos;
        const { raiz: nombreRaiz, namespace } = ESTRUCTURAS[tipo];
        const raiz = create({ version: '1.0', encoding: 'utf-8' }).ele(nombreRaiz, atributosRaiz(namespace));

        raiz.ele('Clave').txt(datos.clave);
        raiz.ele('ProveedorSistemas').txt(proveedorSistemas(emisor.identificacion));
        raiz.ele('CodigoActividadEmisor').txt(emisor.codigoActividad);
        // El tiquete no lleva actividad del receptor.
        if (tipo !== '04' && entrada.receptor?.codigoActividad) {
            raiz.ele('CodigoActividadReceptor').txt(entrada.receptor.codigoActividad);
        }
        raiz.ele('NumeroConsecutivo').txt(datos.consecutivo);
        raiz.ele('FechaEmision').txt(datos.fechaEmision);
        agregarEmisor(raiz, emisor);
        if (entrada.receptor) agregarReceptor(raiz, entrada.receptor);
        raiz.ele('CondicionVenta').txt(entrada.condicionVenta);
        if (entrada.condicionVentaOtros) raiz.ele('CondicionVentaOtros').txt(entrada.condicionVentaOtros);
        if (entrada.plazoCredito) raiz.ele('PlazoCredito').txt(String(entrada.plazoCredito));
        agregarDetalle(raiz, calculado);
        agregarResumen(raiz, calculado);
        agregarReferencias(raiz, entrada);
        if (entrada.otrosTextos?.length) {
            const otros = raiz.ele('Otros');
            for (const texto of entrada.otrosTextos) otros.ele('OtroTexto').txt(texto);
        }
        return raiz.end({ prettyPrint: false });
    }

    /** Mensaje de receptor v4.4 (aceptar, aceptar parcialmente o rechazar un comprobante recibido). */
    static generarMensajeReceptorXML(msg: MensajeReceptorRequest, consecutivo: string): string {
        const raiz = create({ version: '1.0', encoding: 'utf-8' }).ele('MensajeReceptor', atributosRaiz(NAMESPACE_MENSAJE_RECEPTOR));
        raiz.ele('Clave').txt(msg.claveExterno);
        raiz.ele('NumeroCedulaEmisor').txt(msg.numeroCedulaEmisor);
        raiz.ele('FechaEmisionDoc').txt(msg.fechaEmisionDoc);
        raiz.ele('Mensaje').txt(msg.mensaje);
        if (msg.detalleMensaje) raiz.ele('DetalleMensaje').txt(msg.detalleMensaje);
        if (msg.montoTotalImpuesto !== undefined) raiz.ele('MontoTotalImpuesto').txt(dinero(msg.montoTotalImpuesto));
        if (msg.codigoActividad) raiz.ele('CodigoActividad').txt(msg.codigoActividad);
        if (msg.condicionImpuesto) raiz.ele('CondicionImpuesto').txt(msg.condicionImpuesto);
        if (msg.montoTotalImpuestoAcreditar !== undefined) raiz.ele('MontoTotalImpuestoAcreditar').txt(dinero(msg.montoTotalImpuestoAcreditar));
        if (msg.montoTotalDeGastoAplicable !== undefined) raiz.ele('MontoTotalDeGastoAplicable').txt(dinero(msg.montoTotalDeGastoAplicable));
        raiz.ele('TotalFactura').txt(dinero(msg.totalFactura));
        raiz.ele('NumeroCedulaReceptor').txt(msg.numeroCedulaReceptor);
        raiz.ele('NumeroConsecutivoReceptor').txt(consecutivo);
        return raiz.end({ prettyPrint: false });
    }
}
