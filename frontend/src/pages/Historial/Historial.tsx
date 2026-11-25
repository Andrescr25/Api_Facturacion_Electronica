import { useState, useEffect } from 'react';
import { Download, Search, FileCode2 } from 'lucide-react';
import axios from 'axios';
import styles from './Historial.module.css';

interface FacturaRecord {
    id: string;
    claveNumerica: string | null;
    tipoDocumento: string;
    fechaEmision: string;
    montoTotal: string;
    estadoInterno: string;
}

export default function Historial() {
    const [facturas, setFacturas] = useState<FacturaRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [filtroEstado, setFiltroEstado] = useState('TODOS');
    const [busqueda, setBusqueda] = useState('');
    const [error, setError] = useState('');
    useEffect(() => {
        const fetchFacturas = async () => {
            try {
                setLoading(true);
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
                // La API responde { data, total, page, ... }: tomar la lista, no el objeto
                // (con el objeto, .filter fallaba y el panel entero quedaba en negro).
                const res = await axios.get(`${API_URL}/api/facturas`, { params: { limit: 100 } });
                setFacturas(Array.isArray(res.data?.data) ? res.data.data : []);
            } catch (error: any) {
                console.error("Error fetching facturas", error);
                setError(error?.response?.data?.error ?? 'No se pudo cargar el historial.');
            } finally {
                setLoading(false);
            }
        };

        fetchFacturas();
    }, []);

    const filtrados = facturas.filter((d) => {
        if (filtroEstado !== 'TODOS' && d.estadoInterno !== filtroEstado) return false;

        // Since we don't have 'receptor' name in DocumentoElectronico DB directly yet, we search only by clave numeric
        if (busqueda && (!d.claveNumerica || !d.claveNumerica.includes(busqueda))) return false;
        return true;
    });

    // Las descargas van con la sesión (un window.open directo a la API no lleva el token: 401).
    const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';
    const errorDe = (e: any, porDefecto: string) => e?.response?.data?.error ?? porDefecto;

    const handleDownloadPDF = async (clave: string | null) => {
        if (!clave) return setError('Ese comprobante no tiene clave.');
        const ventana = window.open('', '_blank'); // se abre ya, con el clic, para que no la bloqueen
        try {
            const { data } = await axios.get(`${API_URL}/api/facturas/${clave}/pdf`, { params: { enlace: 1 } });
            if (ventana) ventana.location.href = data.url;
            else window.location.assign(data.url);
        } catch (e) {
            ventana?.close();
            setError(errorDe(e, 'No se pudo abrir el PDF.'));
        }
    };

    const handleDownloadXML = async (clave: string | null) => {
        if (!clave) return setError('Ese comprobante no tiene clave.');
        try {
            const { data } = await axios.get(`${API_URL}/api/facturas/${clave}/xml`, { responseType: 'blob' });
            const enlace = document.createElement('a');
            enlace.href = URL.createObjectURL(data);
            enlace.download = `Comprobante_${clave}.xml`;
            enlace.click();
            setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
        } catch (e) {
            setError(errorDe(e, 'No se pudo descargar el XML.'));
        }
    };

    const badgeClass = (estado: string) => {
        switch (estado) {
            case 'ACEPTADO': return styles.badgeSuccess;
            case 'RECHAZADO': return styles.badgeDanger;
            case 'ENVIADO': return styles.badgeWarning;
            default: return styles.badgeInfo;
        }
    };

    return (
        <div className={styles.historial}>
            <div className={styles.filters}>
                <div style={{ position: 'relative' }}>
                    <Search size={16} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--text-muted)' }} />
                    <input
                        className={styles.filterInput}
                        style={{ paddingLeft: 32 }}
                        placeholder="Buscar por clave..."
                        value={busqueda}
                        onChange={(e) => setBusqueda(e.target.value)}
                    />
                </div>
                <select className={styles.filterSelect} value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)}>
                    <option value="TODOS">Todos los estados</option>
                    <option value="ACEPTADO">Aceptado</option>
                    <option value="RECHAZADO">Rechazado</option>
                    <option value="ENVIADO">Enviado</option>
                </select>
            </div>

            {error && <p className={styles.avisoError} role="alert">{error}</p>}

            <div className={styles.tableWrap}>
                <table className={styles.table}>
                    <thead>
                        <tr>
                            <th>Clave</th>
                            <th>Tipo</th>
                            <th>Receptor</th>
                            <th>Monto</th>
                            <th>Estado</th>
                            <th>Fecha</th>
                            <th>Acciones</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading && (
                            <tr>
                                <td colSpan={7} style={{ textAlign: 'center', padding: '2rem' }}>Cargando documentos...</td>
                            </tr>
                        )}
                        {!loading && filtrados.length === 0 && (
                            <tr>
                                <td colSpan={7} style={{ textAlign: 'center', padding: '2rem' }}>No se encontraron documentos</td>
                            </tr>
                        )}
                        {!loading && filtrados.map((row) => (
                            <tr key={row.id}>
                                <td className={styles.claveText}>{row.claveNumerica ? `${row.claveNumerica.substring(0, 20)}...` : 'Pendiente...'}</td>
                                <td>{row.tipoDocumento === '01' ? 'FE-01' : row.tipoDocumento === '04' ? 'TE-04' : row.tipoDocumento === '03' ? 'NC-03' : row.tipoDocumento === '02' ? 'ND-02' : 'OTRO'}</td>
                                <td>-- Cliente --</td>
                                <td>CRC {parseFloat(row.montoTotal).toLocaleString('es-CR')}</td>
                                <td><span className={`${styles.badge} ${badgeClass(row.estadoInterno)}`}>{row.estadoInterno}</span></td>
                                <td>{new Date(row.fechaEmision).toLocaleString('es-CR')}</td>
                                <td>
                                    <div style={{ display: 'flex', gap: '8px' }}>
                                        <button
                                            className={styles.actionBtn}
                                            title="Descargar PDF"
                                            onClick={() => handleDownloadPDF(row.claveNumerica)}
                                            disabled={!row.claveNumerica}
                                        >
                                            <Download size={14} />
                                        </button>
                                        <button
                                            className={styles.actionBtn}
                                            title="Descargar XML Firmado"
                                            onClick={() => handleDownloadXML(row.claveNumerica)}
                                            disabled={!row.claveNumerica}
                                        >
                                            <FileCode2 size={14} />
                                        </button>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
