/**
 * Todos los montos de Hacienda (v4.4) a partir de los datos del negocio que envía el cliente.
 * Reglas del Anexo 1: línea de detalle y "Resumen del comprobante".
 */
import { CodigoTarifaIVA, TarifasIVA } from '../models/CatalogoHacienda';
import {
    ComprobanteCalculado,
    ComprobanteEntrada,
    LineaCalculada,
    LineaEntrada,
    ResumenCalculado,
} from '../models/FacturaTypes';

/** Error de datos del comprobante: el controlador lo responde como 400. */
export class ErrorComprobante extends Error {}

/**
 * Redondeo de Hacienda a 5 decimales, la mitad hacia arriba (sección "método de redondeo").
 * toPrecision(15) quita el ruido de coma flotante (1.005 × 100 = 100.49999…).
 */
export const r5 = (valor: number): number => Math.round(Number((valor * 1e5).toPrecision(15))) / 1e5;

const sumar = (valores: number[]) => r5(valores.reduce((acumulado, valor) => acumulado + valor, 0));

/** Tarifas 01 y 11 = no sujeto; 10 = exento; las demás = gravado (nota 8.1). */
function claseIVA(codigo: CodigoTarifaIVA): 'gravado' | 'exento' | 'noSujeto' {
    if (codigo === '10') return 'exento';
    if (codigo === '01' || codigo === '11') return 'noSujeto';
    return 'gravado';
}

/** En el CAByS las secciones 0 a 4 son bienes (mercancías) y 5 a 9 servicios. */
export const esServicio = (codigoCabys: string) => Number(codigoCabys[0]) >= 5;

/**
 * Montos de una línea. Con preciosIncluyenImpuesto el precio y los descuentos se pasan a la
 * base sin IVA antes de calcular (el XML siempre lleva precios sin impuesto).
 */
export function calcularLinea(linea: LineaEntrada, numeroLinea: number, preciosIncluyenImpuesto: boolean): LineaCalculada {
    const tarifa = TarifasIVA[linea.codigoTarifaIVA].porcentaje;
    const divisor = preciosIncluyenImpuesto ? 1 + tarifa / 100 : 1;

    const precioUnitario = r5(linea.precioUnitario / divisor);
    const montoTotal = r5(linea.cantidad * precioUnitario);
    const descuentos = (linea.descuentos ?? []).map((descuento) => ({ ...descuento, monto: r5(descuento.monto / divisor) }));
    const totalDescuentos = sumar(descuentos.map((descuento) => descuento.monto));
    if (totalDescuentos > montoTotal) {
        throw new ErrorComprobante(`Línea ${numeroLinea}: los descuentos (${totalDescuentos}) superan el monto (${montoTotal})`);
    }
    const subTotal = r5(montoTotal - totalDescuentos);

    // Con descuentos por regalía (01) o bonificación (03) el IVA se calcula sobre el monto total.
    const regaliaOBonificacion = descuentos.some((descuento) => descuento.codigo === '01' || descuento.codigo === '03');
    const baseImponible = regaliaOBonificacion ? montoTotal : subTotal;
    const montoImpuesto = r5((baseImponible * tarifa) / 100);

    return {
        numeroLinea,
        codigoCabys: linea.codigoCabys,
        codigosComerciales: linea.codigosComerciales ?? [],
        cantidad: linea.cantidad,
        unidadMedida: linea.unidadMedida,
        unidadMedidaComercial: linea.unidadMedidaComercial,
        detalle: linea.detalle,
        esServicio: esServicio(linea.codigoCabys),
        precioUnitario,
        montoTotal,
        descuentos,
        subTotal,
        baseImponible,
        impuesto: { codigo: '01', codigoTarifaIVA: linea.codigoTarifaIVA, tarifa, monto: montoImpuesto },
        impuestoAsumidoEmisorFabrica: 0,
        impuestoNeto: montoImpuesto,
        montoTotalLinea: r5(subTotal + montoImpuesto),
    };
}

/**
 * Medios de pago con su monto. Con uno solo, su monto es el total. Con varios, cada uno trae
 * su monto (el anexo lo exige); la suma puede diferir del total en menos de 1 por los decimales
 * de la conversión del IVA, y esa diferencia se ajusta en el último.
 */
function calcularMediosPago(entrada: ComprobanteEntrada, totalComprobante: number) {
    const medios = entrada.mediosPago;
    if (medios.length === 1) return [{ ...medios[0], monto: totalComprobante }];

    if (medios.some((medio) => !(medio.monto && medio.monto > 0))) {
        throw new ErrorComprobante('Con más de un medio de pago, cada uno debe indicar su monto (mayor a cero)');
    }
    const montos = medios.map((medio) => r5(medio.monto!));
    const diferencia = r5(totalComprobante - sumar(montos));
    if (Math.abs(diferencia) >= 1) {
        throw new ErrorComprobante(`Los medios de pago suman ${sumar(montos)} y el comprobante ${totalComprobante}`);
    }
    montos[montos.length - 1] = r5(montos[montos.length - 1] + diferencia);
    return medios.map((medio, i) => ({ ...medio, monto: montos[i] }));
}

export function calcularComprobante(entrada: ComprobanteEntrada): ComprobanteCalculado {
    const lineas = entrada.lineas.map((linea, i) => calcularLinea(linea, i + 1, entrada.preciosIncluyenImpuesto ?? false));

    const totalPor = (servicio: boolean, clase: ReturnType<typeof claseIVA>) =>
        sumar(lineas.filter((l) => l.esServicio === servicio && claseIVA(l.impuesto.codigoTarifaIVA) === clase).map((l) => l.montoTotal));

    const totalServGravados = totalPor(true, 'gravado');
    const totalServExentos = totalPor(true, 'exento');
    const totalServNoSujeto = totalPor(true, 'noSujeto');
    const totalMercanciasGravadas = totalPor(false, 'gravado');
    const totalMercanciasExentas = totalPor(false, 'exento');
    const totalMercNoSujeta = totalPor(false, 'noSujeto');

    const totalGravado = r5(totalServGravados + totalMercanciasGravadas);
    const totalExento = r5(totalServExentos + totalMercanciasExentas);
    const totalNoSujeto = r5(totalServNoSujeto + totalMercNoSujeta);
    const totalVenta = r5(totalGravado + totalExento + totalNoSujeto);
    const totalDescuentos = sumar(lineas.flatMap((l) => l.descuentos.map((d) => d.monto)));
    const totalVentaNeta = r5(totalVenta - totalDescuentos);
    const totalImpuesto = sumar(lineas.map((l) => l.impuestoNeto));
    const totalComprobante = r5(totalVentaNeta + totalImpuesto);

    // Un renglón del desglose por cada tarifa usada en las líneas.
    const tarifas = [...new Set(lineas.map((l) => l.impuesto.codigoTarifaIVA))];
    const desgloseImpuesto = tarifas.map((codigoTarifaIVA) => ({
        codigo: '01' as const,
        codigoTarifaIVA,
        totalMontoImpuesto: sumar(lineas.filter((l) => l.impuesto.codigoTarifaIVA === codigoTarifaIVA).map((l) => l.impuesto.monto)),
    }));

    const moneda = entrada.moneda ?? { codigo: 'CRC', tipoCambio: 1 };
    const resumen: ResumenCalculado = {
        codigoMoneda: moneda.codigo,
        tipoCambio: moneda.tipoCambio,
        totalServGravados,
        totalServExentos,
        totalServExonerado: 0,
        totalServNoSujeto,
        totalMercanciasGravadas,
        totalMercanciasExentas,
        totalMercExonerada: 0,
        totalMercNoSujeta,
        totalGravado,
        totalExento,
        totalExonerado: 0,
        totalNoSujeto,
        totalVenta,
        totalDescuentos,
        totalVentaNeta,
        desgloseImpuesto,
        totalImpuesto,
        mediosPago: calcularMediosPago(entrada, totalComprobante),
        totalComprobante,
    };
    return { lineas, resumen };
}
