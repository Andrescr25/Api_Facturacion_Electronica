import { useState, useEffect } from 'react';
import { Plus, Copy, Trash2, Key, Check } from 'lucide-react';
import axios from 'axios';
import styles from './ApiKeys.module.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

interface ApiKey {
    id: string;
    nombre: string;
    key: string; // la API solo devuelve "sk_live_...abcd": la llave completa no se guarda
    fechaCreacion: string;
    ultimoUso: string | null;
    activa: boolean;
}

const errorDe = (error: any, porDefecto: string) => error?.response?.data?.error ?? porDefecto;

export default function ApiKeys() {
    const [keys, setKeys] = useState<ApiKey[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [newKeyName, setNewKeyName] = useState('');
    const [errorModal, setErrorModal] = useState('');
    const [creando, setCreando] = useState(false);
    // La llave completa solo existe en la respuesta de creación: se muestra una vez y se olvida.
    const [llaveNueva, setLlaveNueva] = useState('');
    const [copiada, setCopiada] = useState(false);
    const [porRevocar, setPorRevocar] = useState<string | null>(null);

    const fetchKeys = async () => {
        try {
            setLoading(true);
            const res = await axios.get(`${API_URL}/api/keys`);
            setKeys(Array.isArray(res.data) ? res.data : []);
        } catch (err) {
            setError(errorDe(err, 'No se pudieron cargar las API Keys.'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchKeys();
    }, []);

    const cerrarModal = () => {
        setShowModal(false);
        setNewKeyName('');
        setErrorModal('');
        setLlaveNueva('');
        setCopiada(false);
    };

    const handleCreate = async () => {
        if (!newKeyName.trim()) return setErrorModal('Escriba un nombre para la API Key.');
        setCreando(true);
        setErrorModal('');
        try {
            const res = await axios.post(`${API_URL}/api/keys`, { nombre: newKeyName.trim() });
            setLlaveNueva(res.data?.data?.key ?? '');
            fetchKeys();
        } catch (err) {
            setErrorModal(errorDe(err, 'No se pudo crear la API Key.'));
        } finally {
            setCreando(false);
        }
    };

    const copiar = async () => {
        try {
            await navigator.clipboard.writeText(llaveNueva);
            setCopiada(true);
        } catch {
            (document.getElementById('llaveNueva') as HTMLInputElement | null)?.select();
            setErrorModal('No se pudo copiar automáticamente: la llave quedó seleccionada, cópiela con Ctrl+C (o Cmd+C).');
        }
    };

    const handleRevoke = async (id: string) => {
        setPorRevocar(null);
        try {
            await axios.delete(`${API_URL}/api/keys/${id}`);
            fetchKeys();
        } catch (err) {
            setError(errorDe(err, 'No se pudo revocar la API Key.'));
        }
    };

    return (
        <div className={styles.page}>
            <p className={styles.description}>
                Las API Keys autentican a sus sistemas (por ejemplo, un punto de venta) para emitir y consultar
                comprobantes. No dan acceso a esta configuración. Guárdelas como una contraseña.
            </p>

            <div className={styles.card}>
                <div className={styles.cardHeader}>
                    <span className={styles.cardTitle}>Tus API Keys</span>
                    <button className={styles.createBtn} onClick={() => setShowModal(true)}>
                        <Plus size={16} />
                        Crear nueva key
                    </button>
                </div>

                {error && <p className={styles.avisoError} role="alert">{error}</p>}

                {loading ? (
                    <div className={styles.vacio}>Cargando tus credenciales...</div>
                ) : keys.length === 0 ? (
                    <div className={styles.vacio}>
                        <Key size={32} />
                        <span>No tienes ninguna API Key activa.</span>
                    </div>
                ) : (
                    <ul className={styles.keyList}>
                        {keys.map((k) => (
                            <li key={k.id} className={styles.keyItem}>
                                <div className={styles.keyInfo}>
                                    <span className={styles.keyName}>{k.nombre}</span>
                                    <span className={styles.keyValue}>{k.key}</span>
                                    <span className={styles.keyMeta}>
                                        Creada: {new Date(k.fechaCreacion).toLocaleDateString()}
                                        {k.ultimoUso ? ` | Último uso: ${new Date(k.ultimoUso).toLocaleDateString()}` : ' | Nunca usada'}
                                    </span>
                                </div>
                                <div className={styles.keyActions}>
                                    {porRevocar === k.id ? (
                                        <>
                                            <span className={styles.keyMeta}>Las integraciones que la usan dejan de funcionar.</span>
                                            <button className={styles.deleteBtn} onClick={() => handleRevoke(k.id)}>Sí, revocar</button>
                                            <button className={styles.copyBtn} onClick={() => setPorRevocar(null)}>No</button>
                                        </>
                                    ) : (
                                        <button className={styles.deleteBtn} onClick={() => setPorRevocar(k.id)}>
                                            <Trash2 size={14} /> Revocar
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            {showModal && (
                <div className={styles.modalOverlay}>
                    <div className={styles.modalContent} role="dialog" aria-modal="true" aria-labelledby="tituloModal">
                        <div className={styles.modalHeader}>
                            <h3 id="tituloModal">{llaveNueva ? 'API Key creada' : 'Crear nueva API Key'}</h3>
                            <button className={styles.closeModalBtn} onClick={cerrarModal} aria-label="Cerrar">&times;</button>
                        </div>
                        {llaveNueva ? (
                            <div className={styles.modalBody}>
                                <p className={styles.avisoImportante}>
                                    Cópiela ahora: por seguridad no se vuelve a mostrar. Si se pierde, se revoca y se crea otra.
                                </p>
                                <label htmlFor="llaveNueva">API Key «{newKeyName.trim()}»</label>
                                <input id="llaveNueva" readOnly value={llaveNueva} className={`${styles.inputField} ${styles.llave}`}
                                    onFocus={(e) => e.target.select()} />
                                {errorModal && <p className={styles.avisoError} role="alert">{errorModal}</p>}
                            </div>
                        ) : (
                            <div className={styles.modalBody}>
                                <label htmlFor="newKeyName">Nombre de la API Key</label>
                                <input
                                    type="text"
                                    id="newKeyName"
                                    className={styles.inputField}
                                    placeholder="ej: Kepesca POS"
                                    value={newKeyName}
                                    onChange={(e) => setNewKeyName(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === 'Enter') handleCreate(); }}
                                    autoFocus
                                />
                                {errorModal && <p className={styles.avisoError} role="alert">{errorModal}</p>}
                            </div>
                        )}
                        <div className={styles.modalFooter}>
                            {llaveNueva ? (
                                <>
                                    <button className={styles.cancelBtn} onClick={copiar}>
                                        {copiada ? <><Check size={14} /> Copiada</> : <><Copy size={14} /> Copiar</>}
                                    </button>
                                    <button className={styles.confirmBtn} onClick={cerrarModal}>Listo</button>
                                </>
                            ) : (
                                <>
                                    <button className={styles.cancelBtn} onClick={cerrarModal}>Cancelar</button>
                                    <button className={styles.confirmBtn} onClick={handleCreate} disabled={creando}>
                                        {creando ? 'Creando…' : 'Crear Key'}
                                    </button>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
