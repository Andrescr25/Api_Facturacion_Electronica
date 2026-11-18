/**
 * Fechas de los comprobantes en hora de Costa Rica (UTC−6, sin horario de verano).
 *
 * El anexo exige que FechaEmision tenga el formato YYYY-MM-DDThh:mi:ss±hh:mm (sin
 * milisegundos) y que coincida con la fecha de la clave numérica. Los servidores
 * (Render) corren en UTC: por eso todo sale de un mismo instante convertido aquí,
 * y no de new Date().getDate() ni de toISOString().
 */

const DESFASE_COSTA_RICA_MS = -6 * 60 * 60 * 1000;

const dos = (n: number) => n.toString().padStart(2, '0');

export interface MomentoHacienda {
    /** "2026-11-18T20:15:07-06:00" para FechaEmision y el JSON de recepción. */
    fechaEmision: string;
    /** "181126" (DDMMYY) para la clave numérica. */
    ddmmyy: string;
}

export function momentoCostaRica(instante: Date = new Date()): MomentoHacienda {
    // Un Date cuyos campos UTC son la hora local de Costa Rica.
    const local = new Date(instante.getTime() + DESFASE_COSTA_RICA_MS);
    const anio = local.getUTCFullYear();
    const mes = dos(local.getUTCMonth() + 1);
    const dia = dos(local.getUTCDate());
    const hora = `${dos(local.getUTCHours())}:${dos(local.getUTCMinutes())}:${dos(local.getUTCSeconds())}`;
    return {
        fechaEmision: `${anio}-${mes}-${dia}T${hora}-06:00`,
        ddmmyy: `${dia}${mes}${anio.toString().slice(-2)}`,
    };
}
