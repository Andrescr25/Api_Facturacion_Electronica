/**
 * Clave numérica y consecutivo de los comprobantes (Nota 3 y Nota 4.1 del anexo v4.4).
 */
import { randomInt } from 'crypto';

export class HaciendaUtils {

    /**
     * Consecutivo de 20 dígitos:
     * sucursal (3) + punto de venta/caja (5) + tipo de comprobante (2) + número (10).
     */
    static generarConsecutivo(
        sucursal: number,
        caja: number,
        tipoComprobante: string,
        numeroReal: number
    ): string {
        const pSucursal = sucursal.toString().padStart(3, '0');
        const pCaja = caja.toString().padStart(5, '0');
        const pTipo = tipoComprobante.padStart(2, '0');
        const pNumero = numeroReal.toString().padStart(10, '0');
        return `${pSucursal}${pCaja}${pTipo}${pNumero}`;
    }

    /**
     * Clave de 50 posiciones:
     * 506 + DDMMYY + identificación (12) + consecutivo (20) + situación (1) + código de seguridad (8).
     *
     * `ddmmyy` debe salir del mismo instante que FechaEmision (ver HaciendaFechas): el anexo
     * exige que la fecha de la clave coincida con la del comprobante.
     * La identificación se completa con ceros a la izquierda hasta 12 caracteres (Nota 4.1);
     * desde la bitácora del 22/04/2026 las cédulas jurídicas pueden ser alfanuméricas.
     */
    static generarClave(
        identificacionEmisor: string,
        consecutivo20: string,
        ddmmyy: string,
        situacionComprobante: '1' | '2' | '3' = '1',
        codigoSeguridad?: string
    ): string {
        if (!/^\d{6}$/.test(ddmmyy)) throw new Error(`Fecha de la clave inválida: "${ddmmyy}" (se espera DDMMYY)`);
        if (!/^[0-9A-Za-z]{1,12}$/.test(identificacionEmisor)) {
            throw new Error(`Identificación del emisor inválida para la clave: "${identificacionEmisor}"`);
        }
        const identificacion = identificacionEmisor.padStart(12, '0');
        const seguridad = codigoSeguridad
            ? codigoSeguridad.padStart(8, '0').slice(-8)
            : randomInt(0, 100_000_000).toString().padStart(8, '0');

        const clave = `506${ddmmyy}${identificacion}${consecutivo20}${situacionComprobante}${seguridad}`;
        if (clave.length !== 50) {
            throw new Error(`La clave debe tener 50 posiciones y tiene ${clave.length}`);
        }
        return clave;
    }
}
