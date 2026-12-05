import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { User, CircleDot, LogOut } from 'lucide-react';
import axios from 'axios';
import { useAuth } from '../../context/AuthContext';
import styles from './TopBar.module.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
type Ambiente = 'produccion' | 'pruebas';

/** Ambiente de Hacienda de la API (lo dice /health); null mientras no responde. */
function useAmbienteHacienda(): Ambiente | null {
    const [ambiente, setAmbiente] = useState<Ambiente | null>(null);
    useEffect(() => {
        axios.get(`${API_URL}/health`)
            .then(({ data }) => setAmbiente(data?.ambienteHacienda ?? null))
            .catch(() => setAmbiente(null));
    }, []);
    return ambiente;
}

interface TopBarProps {
    collapsed: boolean;
}

const pageTitles: Record<string, string> = {
    '/': 'Dashboard',
    '/docs': 'Documentacion API',
    '/playground': 'API Playground',
    '/historial': 'Historial de Facturas',
    '/configuracion': 'Configuracion',
    '/api-keys': 'API Keys',
};

export default function TopBar({ collapsed }: TopBarProps) {
    const location = useLocation();
    const navigate = useNavigate();
    const { currentUser, logout } = useAuth();
    const ambiente = useAmbienteHacienda();
    const title = pageTitles[location.pathname] || 'FacturaCR API';

    const handleLogout = async () => {
        try {
            await logout();
            navigate('/login');
        } catch (error) {
            console.error('Failed to log out', error);
        }
    };

    return (
        <header className={`${styles.topbar} ${collapsed ? styles.topbarCollapsed : styles.topbarExpanded}`}>
            <h1 className={styles.pageTitle}>{title}</h1>

            <div className={styles.actions}>
                {ambiente && (
                    <div className={`${styles.envBadge} ${ambiente === 'produccion' ? styles.envProduccion : ''}`}
                        title={ambiente === 'produccion' ? 'Los comprobantes van a Hacienda de verdad' : 'Ambiente de pruebas de Hacienda (sandbox)'}>
                        <CircleDot size={12} />
                        {ambiente === 'produccion' ? 'Producción' : 'Pruebas'}
                    </div>
                )}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                    <User size={16} />
                    {currentUser?.email || 'Usuario'}
                </div>
                <button
                    onClick={handleLogout}
                    style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '4px' }}
                >
                    <LogOut size={16} />
                    Salir
                </button>
            </div>
        </header>
    );
}
