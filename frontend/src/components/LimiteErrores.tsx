import { Component, type ErrorInfo, type ReactNode } from 'react';
import PantallaEstado from './PantallaEstado/PantallaEstado';

interface Props { children: ReactNode }
interface Estado { error: Error | null }

/**
 * Si una pantalla falla al dibujarse, React desmonta todo y solo queda el fondo oscuro.
 * Esto muestra el error y deja recargar en lugar de una pestaña negra.
 */
export default class LimiteErrores extends Component<Props, Estado> {
    state: Estado = { error: null };

    static getDerivedStateFromError(error: Error): Estado {
        return { error };
    }

    componentDidCatch(error: Error, info: ErrorInfo) {
        console.error('Error al dibujar la pantalla', error, info.componentStack);
    }

    render() {
        if (!this.state.error) return this.props.children;
        return (
            <PantallaEstado
                titulo="Esta pantalla tuvo un error"
                detalle={this.state.error.message}
                acciones={[
                    { texto: 'Recargar', alPulsar: () => window.location.reload() },
                    { texto: 'Ir al inicio', alPulsar: () => window.location.assign('/'), secundaria: true },
                ]}
            />
        );
    }
}
