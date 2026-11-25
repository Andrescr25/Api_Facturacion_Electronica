import { Zap } from 'lucide-react';
import styles from './PantallaEstado.module.css';

interface Accion {
    texto: string;
    alPulsar: () => void;
    secundaria?: boolean;
}

interface Props {
    titulo: string;
    detalle?: string;
    cargando?: boolean;
    acciones?: Accion[];
}

/** Pantalla completa para esperas y errores: el panel nunca queda en blanco (o en negro). */
export default function PantallaEstado({ titulo, detalle, cargando, acciones = [] }: Props) {
    return (
        <div className={styles.fondo} role={cargando ? 'status' : 'alert'}>
            <div className={styles.tarjeta}>
                <Zap size={26} className={styles.icono} />
                {cargando && <span className={styles.giro} aria-hidden="true" />}
                <p className={styles.titulo}>{titulo}</p>
                {detalle && <p className={styles.detalle}>{detalle}</p>}
                {acciones.length > 0 && (
                    <div className={styles.acciones}>
                        {acciones.map((a) => (
                            <button key={a.texto} type="button" onClick={a.alPulsar}
                                className={a.secundaria ? styles.botonSecundario : styles.boton}>
                                {a.texto}
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
