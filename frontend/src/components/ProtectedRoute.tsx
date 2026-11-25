import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import PantallaEstado from './PantallaEstado/PantallaEstado';

export default function ProtectedRoute() {
    const { currentUser, estado, errorSesion, reintentar, logout } = useAuth();

    if (estado === 'verificando') return <PantallaEstado cargando titulo="Verificando sesión…" />;
    if (!currentUser) return <Navigate to="/login" replace />;

    if (estado === 'sincronizando') {
        return (
            <PantallaEstado
                cargando
                titulo="Conectando con la API…"
                detalle="Si el servidor estuvo inactivo, tarda hasta un minuto en despertar."
            />
        );
    }

    if (estado === 'error') {
        return (
            <PantallaEstado
                titulo="No se pudo conectar con la API"
                detalle={errorSesion}
                acciones={[
                    { texto: 'Reintentar', alPulsar: reintentar },
                    { texto: 'Salir', alPulsar: () => { void logout(); }, secundaria: true },
                ]}
            />
        );
    }

    return <Outlet />;
}
