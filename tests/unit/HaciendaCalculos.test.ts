import { calcularComprobante, calcularLinea, ErrorComprobante, esServicio, r5 } from '../../src/utils/HaciendaCalculos';
import { ventaTiquete } from '../soporte/datosPrueba';

describe('redondeo de Hacienda (5 decimales, mitad hacia arriba)', () => {
    it('sigue los ejemplos del anexo', () => {
        expect(r5(20.203512)).toBe(20.20351);
        expect(r5(20.203518)).toBe(20.20352);
        expect(r5(1.000005)).toBe(1.00001);
    });
});

describe('líneas con precios con IVA incluido', () => {
    it('pasa precio y descuento a la base sin IVA y cuadra Monto, SubTotal, IVA y total', () => {
        const linea = calcularLinea(ventaTiquete.lineas[0], 1, true);
        expect(linea.precioUnitario).toBe(24778.76106);
        expect(linea.descuentos[0].monto).toBe(2477.87611);
        expect(linea.subTotal).toBe(r5(linea.montoTotal - linea.descuentos[0].monto));
        expect(linea.impuesto.monto).toBe(r5(linea.baseImponible * 0.13));
        expect(linea.montoTotalLinea).toBe(r5(linea.subTotal + linea.impuestoNeto));
        // Lo cobrado en caja (₡25.200) y el total del XML difieren menos de un céntimo.
        expect(Math.abs(linea.montoTotalLinea - 25200)).toBeLessThan(0.01);
    });

    it('una línea exenta (tarifa 10) lleva impuesto 0 y no se divide entre 1,13', () => {
        const linea = calcularLinea({ ...ventaTiquete.lineas[1], codigoTarifaIVA: '10' }, 1, true);
        expect(linea.precioUnitario).toBe(80);
        expect(linea.impuesto).toMatchObject({ codigoTarifaIVA: '10', tarifa: 0, monto: 0 });
    });

    it('rechaza descuentos mayores que el monto', () => {
        const linea = { ...ventaTiquete.lineas[1], descuentos: [{ monto: 1000, codigo: '07' as const }] };
        expect(() => calcularLinea(linea, 2, true)).toThrow(ErrorComprobante);
    });
});

describe('resumen del comprobante', () => {
    const { lineas, resumen } = calcularComprobante(ventaTiquete);

    it('clasifica mercancías gravadas por el CABYS y la tarifa', () => {
        expect(esServicio('3836000000000')).toBe(false);
        expect(esServicio('8111100000000')).toBe(true);
        expect(resumen.totalMercanciasGravadas).toBe(r5(lineas[0].montoTotal + lineas[1].montoTotal));
        expect(resumen.totalServGravados).toBe(0);
    });

    it('venta − descuentos = venta neta; venta neta + IVA = total', () => {
        expect(resumen.totalVenta).toBe(resumen.totalGravado);
        expect(resumen.totalVentaNeta).toBe(r5(resumen.totalVenta - resumen.totalDescuentos));
        expect(resumen.totalComprobante).toBe(r5(resumen.totalVentaNeta + resumen.totalImpuesto));
        expect(resumen.desgloseImpuesto).toEqual([{ codigo: '01', codigoTarifaIVA: '08', totalMontoImpuesto: resumen.totalImpuesto }]);
    });

    it('con un solo medio de pago su monto es el total', () => {
        expect(resumen.mediosPago).toEqual([{ tipo: '01', monto: resumen.totalComprobante }]);
    });

    it('con varios medios ajusta los céntimos de la conversión en el último', () => {
        const mixta = calcularComprobante({ ...ventaTiquete, mediosPago: [{ tipo: '01', monto: 20000 }, { tipo: '06', monto: 5440 }] });
        const suma = r5(mixta.resumen.mediosPago[0].monto + mixta.resumen.mediosPago[1].monto);
        expect(suma).toBe(mixta.resumen.totalComprobante);
        expect(() => calcularComprobante({ ...ventaTiquete, mediosPago: [{ tipo: '01', monto: 100 }, { tipo: '02', monto: 100 }] }))
            .toThrow(/suman/);
    });
});
