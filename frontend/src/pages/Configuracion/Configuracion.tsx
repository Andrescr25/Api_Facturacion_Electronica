import { useState, useEffect, useRef } from 'react';
import { Upload, Shield } from 'lucide-react';
import axios from 'axios';
import styles from './Configuracion.module.css';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const TIPOS_IDENTIFICACION = [
    { valor: '01', texto: 'Cédula física' },
    { valor: '02', texto: 'Cédula jurídica' },
    { valor: '03', texto: 'DIMEX' },
    { valor: '04', texto: 'NITE' },
];

/** Mensaje legible de un error de la API (incluye los detalles de validación). */
function mensajeError(error: any, porDefecto: string): string {
    const datos = error?.response?.data;
    const campos = datos?.detalle?.fieldErrors ? Object.entries(datos.detalle.fieldErrors).map(([campo, errores]) => `${campo}: ${(errores as string[]).join(', ')}`) : [];
    return [datos?.error ?? porDefecto, typeof datos?.detalle === 'string' ? datos.detalle : '', ...campos].filter(Boolean).join('\n');
}

type Aviso = { tipo: 'ok' | 'error'; texto: string } | null;

/** Resultado de una acción, debajo de su botón (alert() bloquea la pestaña). */
function MensajeAviso({ aviso }: { aviso: Aviso }) {
    if (!aviso) return null;
    return (
        <p className={aviso.tipo === 'ok' ? styles.avisoOk : styles.avisoError} role={aviso.tipo === 'ok' ? 'status' : 'alert'}>
            {aviso.texto}
        </p>
    );
}

export default function Configuracion() {
    // Datos del emisor (nodo Emisor del XML v4.4)
    const [nombre, setNombre] = useState('');
    const [tipoIdentificacion, setTipoIdentificacion] = useState('01');
    const [identificacion, setIdentificacion] = useState('');
    const [nombreComercial, setNombreComercial] = useState('');
    const [codigoActividad, setCodigoActividad] = useState('');
    const [provincia, setProvincia] = useState('');
    const [canton, setCanton] = useState('');
    const [distrito, setDistrito] = useState('');
    const [barrio, setBarrio] = useState('');
    const [otrasSenas, setOtrasSenas] = useState('');
    const [telefono, setTelefono] = useState('');
    const [correos, setCorreos] = useState('');

    // Credenciales del API de Hacienda
    const [usuarioAtv, setUsuarioAtv] = useState('');
    const [passwordAtv, setPasswordAtv] = useState('');

    // Indicadores (nunca se exponen contraseñas ni la llave)
    const [hasPasswordAtv, setHasPasswordAtv] = useState(false);
    const [hasCertificado, setHasCertificado] = useState(false);
    const [hasPinCertificado, setHasPinCertificado] = useState(false);

    const [pinCertificadoInput, setPinCertificadoInput] = useState('');
    const [fileCert, setFileCert] = useState<File | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [loading, setLoading] = useState(true);
    const [errorCarga, setErrorCarga] = useState('');
    const [avisoInfo, setAvisoInfo] = useState<Aviso>(null);
    const [avisoLlave, setAvisoLlave] = useState<Aviso>(null);
    const [guardando, setGuardando] = useState(false);

    const loadConfig = async () => {
        try {
            setLoading(true);
            const { data } = await axios.get(`${API_URL}/api/configuracion`);
            setNombre(data.nombre || '');
            setTipoIdentificacion(data.tipoIdentificacion || '01');
            setIdentificacion(data.identificacion || '');
            setNombreComercial(data.nombreComercial || '');
            setCodigoActividad(data.codigoActividad || '');
            setProvincia(data.ubicacion?.provincia || '');
            setCanton(data.ubicacion?.canton || '');
            setDistrito(data.ubicacion?.distrito || '');
            setBarrio(data.ubicacion?.barrio || '');
            setOtrasSenas(data.ubicacion?.otrasSenas || '');
            setTelefono(data.telefono || '');
            setCorreos((data.correos || []).join(', '));
            setUsuarioAtv(data.usuarioAtv || '');
            setHasPasswordAtv(data.hasPasswordAtv);
            setHasCertificado(data.hasCertificado);
            setHasPinCertificado(data.hasPinCertificado);
            setErrorCarga('');
        } catch (error) {
            console.error('Error cargando configuración', error);
            setErrorCarga(mensajeError(error, 'No se pudo cargar la configuración.'));
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadConfig();
    }, []);

    const handleSaveInfo = async () => {
        const listaCorreos = correos.split(',').map((c) => c.trim()).filter(Boolean);
        setAvisoInfo(null);
        setGuardando(true);
        try {
            await axios.put(`${API_URL}/api/configuracion`, {
                nombre: nombre || undefined,
                tipoIdentificacion,
                identificacion: identificacion || undefined,
                nombreComercial: nombreComercial || undefined,
                codigoActividad: codigoActividad || undefined,
                ubicacion: provincia ? { provincia, canton, distrito, barrio: barrio || undefined, otrasSenas } : undefined,
                telefono: telefono || undefined,
                correos: listaCorreos.length ? listaCorreos : undefined,
                usuarioAtv: usuarioAtv || undefined,
                passwordAtv: passwordAtv || undefined,
            });
            setPasswordAtv('');
            await loadConfig();
            setAvisoInfo({ tipo: 'ok', texto: 'Datos del emisor guardados.' });
        } catch (error) {
            setAvisoInfo({ tipo: 'error', texto: mensajeError(error, 'No se pudo actualizar la información del emisor.') });
        } finally {
            setGuardando(false);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        if (!file.name.toLowerCase().endsWith('.p12')) return setAvisoLlave({ tipo: 'error', texto: 'Solo se admiten llaves criptográficas .p12' });
        if (file.size > 5 * 1024 * 1024) return setAvisoLlave({ tipo: 'error', texto: 'El archivo es demasiado grande (más de 5 MB)' });
        setAvisoLlave(null);
        setFileCert(file);
    };

    const handleUploadCert = async () => {
        if (!fileCert) return setAvisoLlave({ tipo: 'error', texto: 'Seleccione el archivo .p12' });
        if (!pinCertificadoInput) return setAvisoLlave({ tipo: 'error', texto: 'Ingrese el PIN de la llave criptográfica.' });
        setAvisoLlave(null);
        const formData = new FormData();
        formData.append('certificado', fileCert);
        formData.append('pinCertificado', pinCertificadoInput);
        try {
            await axios.post(`${API_URL}/api/configuracion/certificado`, formData, { headers: { 'Content-Type': 'multipart/form-data' } });
            setFileCert(null);
            setPinCertificadoInput('');
            if (fileInputRef.current) fileInputRef.current.value = '';
            await loadConfig();
            setAvisoLlave({ tipo: 'ok', texto: 'Llave criptográfica verificada y guardada.' });
        } catch (error) {
            setAvisoLlave({ tipo: 'error', texto: mensajeError(error, 'No se pudo importar la llave criptográfica.') });
        }
    };

    // Solo la primera carga reemplaza la página; al recargar tras guardar, el formulario sigue a la vista.
    if (loading && !nombre) return <div style={{ padding: '2rem' }}>Cargando configuración...</div>;
    if (errorCarga && !nombre) {
        return (
            <div className={styles.page}>
                <MensajeAviso aviso={{ tipo: 'error', texto: errorCarga }} />
                <button className={styles.saveBtn} onClick={loadConfig}>Reintentar</button>
            </div>
        );
    }

    const campo = (etiqueta: string, valor: string, cambiar: (v: string) => void, extra: Record<string, unknown> = {}) => (
        <div className={styles.formGroup}>
            <label className={styles.label}>{etiqueta}</label>
            <input className={styles.input} value={valor} onChange={(e) => cambiar(e.target.value)} {...extra} />
        </div>
    );

    return (
        <div className={styles.page}>
            <div className={styles.card}>
                <div className={styles.cardHeader}>Datos del emisor (comprobantes v4.4)</div>
                <div className={styles.cardBody}>
                    <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                        Estos datos van como <b>Emisor</b> en cada comprobante. Hacienda exige la ubicación, al menos un correo y el código de actividad CIIU 4.
                    </p>
                    <div className={styles.formRow}>
                        {campo('Nombre / Razón social', nombre, setNombre, { placeholder: 'Empresa S.A.' })}
                        {campo('Nombre comercial (opcional)', nombreComercial, setNombreComercial)}
                    </div>
                    <div className={styles.formRow}>
                        <div className={styles.formGroup}>
                            <label className={styles.label}>Tipo de identificación</label>
                            <select className={styles.input} value={tipoIdentificacion} onChange={(e) => setTipoIdentificacion(e.target.value)}>
                                {TIPOS_IDENTIFICACION.map((t) => <option key={t.valor} value={t.valor}>{t.texto}</option>)}
                            </select>
                        </div>
                        {campo('Número de identificación (sin guiones)', identificacion, setIdentificacion, { placeholder: '3101654321' })}
                        {campo('Código de actividad CIIU 4', codigoActividad, setCodigoActividad, { placeholder: '6 caracteres', maxLength: 6 })}
                    </div>
                    <div className={styles.formRow}>
                        {campo('Provincia (1 dígito)', provincia, setProvincia, { maxLength: 1, placeholder: '1' })}
                        {campo('Cantón (2 dígitos)', canton, setCanton, { maxLength: 2, placeholder: '01' })}
                        {campo('Distrito (2 dígitos)', distrito, setDistrito, { maxLength: 2, placeholder: '01' })}
                        {campo('Barrio (opcional)', barrio, setBarrio)}
                    </div>
                    <div className={styles.formRow}>
                        {campo('Otras señas', otrasSenas, setOtrasSenas, { placeholder: '100 m norte del parque' })}
                    </div>
                    <div className={styles.formRow}>
                        {campo('Teléfono (opcional, solo dígitos)', telefono, setTelefono, { placeholder: '88887777' })}
                        {campo('Correos (hasta 4, separados por coma)', correos, setCorreos, { placeholder: 'facturas@empresa.com' })}
                    </div>
                </div>
            </div>

            <div className={styles.card}>
                <div className={styles.cardHeader}>Credenciales del API de Hacienda</div>
                <div className={styles.cardBody}>
                    <p style={{ fontSize: '0.85rem', color: '#64748b', marginBottom: '1rem' }}>
                        Se generan en la Oficina Virtual de TRIBU-CR (Comprobantes electrónicos / Tico Factura). No son las de ingreso a la Oficina Virtual.
                    </p>
                    <div className={styles.formRow}>
                        {campo('Usuario del API', usuarioAtv, setUsuarioAtv, { placeholder: 'cpj-3-101-654321@prod.comprobanteselectronicos.go.cr' })}
                        <div className={styles.formGroup}>
                            <label className={styles.label}>Contraseña del API {hasPasswordAtv && <span style={{ color: 'var(--color-success)', fontSize: '0.75rem' }}>(guardada ✓)</span>}</label>
                            <input className={styles.input} type="password" value={passwordAtv} onChange={(e) => setPasswordAtv(e.target.value)} placeholder="********" />
                            <span className={styles.hint}>Déjela en blanco para conservar la guardada.</span>
                        </div>
                    </div>
                    <button className={styles.saveBtn} onClick={handleSaveInfo} disabled={guardando}>
                        {guardando ? 'Guardando…' : 'Guardar datos del emisor y credenciales'}
                    </button>
                    <MensajeAviso aviso={avisoInfo} />
                </div>
            </div>

            <div className={styles.card}>
                <div className={styles.cardHeader}>Llave criptográfica (.p12)</div>
                <div className={styles.cardBody}>
                    {hasCertificado && hasPinCertificado ? (
                        <div style={{ marginBottom: '1rem', padding: '10px', backgroundColor: 'var(--color-success-bg)', border: '1px solid var(--color-success)', borderRadius: '4px' }}>
                            <p style={{ color: 'var(--color-success)', margin: 0, fontWeight: 500, display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <Shield size={16} /> Llave criptográfica cargada y verificada.
                            </p>
                        </div>
                    ) : (
                        <div style={{ marginBottom: '1rem', padding: '10px', backgroundColor: 'var(--color-warning-bg)', border: '1px solid var(--color-warning)', borderRadius: '4px' }}>
                            <p style={{ color: 'var(--color-warning)', margin: 0, fontWeight: 500 }}>
                                Falta la llave criptográfica. Descárguela de la Oficina Virtual de TRIBU-CR y súbala con su PIN.
                            </p>
                        </div>
                    )}

                    <div className={styles.inputFile} onClick={() => fileInputRef.current?.click()}>
                        <Upload size={24} style={{ marginBottom: 8, color: 'var(--text-muted)' }} />
                        <p>{fileCert ? fileCert.name : 'Haga clic para seleccionar el archivo .p12'}</p>
                        <span className={styles.hint}>Antes de guardarla se verifica que abra con el PIN; el PIN se guarda cifrado.</span>
                        <input type="file" accept=".p12" style={{ display: 'none' }} ref={fileInputRef} onChange={handleFileSelect} />
                    </div>

                    {fileCert && (
                        <div className={styles.formGroup} style={{ marginTop: '1rem' }}>
                            <label className={styles.label}>PIN de la llave criptográfica</label>
                            <input className={styles.input} type="password" value={pinCertificadoInput} onChange={(e) => setPinCertificadoInput(e.target.value)} />
                        </div>
                    )}

                    <button className={styles.saveBtn} style={{ marginTop: '1rem' }} onClick={handleUploadCert} disabled={!fileCert}>
                        <Shield size={14} style={{ marginRight: 6 }} />
                        Subir / reemplazar la llave
                    </button>
                    <MensajeAviso aviso={avisoLlave} />
                </div>
            </div>
        </div>
    );
}
