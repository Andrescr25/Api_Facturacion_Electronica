import { useState } from 'react';
import { Zap, Globe } from 'lucide-react';
import { Navigate } from 'react-router-dom';
import {
    createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signInWithPopup,
} from 'firebase/auth';
import { auth, googleProvider } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import styles from './Login.module.css';

type Modo = 'entrar' | 'registrar';
const LARGO_MINIMO = 8;

/** Mensaje en español para los códigos de error de Firebase Auth. */
function mensajeAuth(codigo: string | undefined, modo: Modo): string {
    switch (codigo) {
        case 'auth/email-already-in-use': return 'Ese correo ya tiene una cuenta. Inicie sesión.';
        case 'auth/invalid-email': return 'El correo no es válido.';
        case 'auth/weak-password': return `La contraseña debe tener al menos ${LARGO_MINIMO} caracteres.`;
        case 'auth/operation-not-allowed': return 'El acceso con correo no está habilitado en Firebase (Authentication → Sign-in method).';
        case 'auth/too-many-requests': return 'Demasiados intentos. Espere unos minutos.';
        case 'auth/network-request-failed': return 'Sin conexión. Revise el internet e intente de nuevo.';
        case 'auth/invalid-credential':
        case 'auth/wrong-password':
        case 'auth/user-not-found': return 'Correo o contraseña incorrectos.';
        default: return modo === 'registrar' ? 'No se pudo crear la cuenta.' : 'No se pudo iniciar sesión.';
    }
}

export default function Login() {
    const { currentUser } = useAuth();
    const [modo, setModo] = useState<Modo>('entrar');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [confirmacion, setConfirmacion] = useState('');
    const [error, setError] = useState('');
    const [aviso, setAviso] = useState('');
    const [loading, setLoading] = useState(false);
    const registrando = modo === 'registrar';

    const cambiarModo = (nuevo: Modo) => {
        setModo(nuevo);
        setError('');
        setAviso('');
        setPassword('');
        setConfirmacion('');
    };

    // Al entrar o registrarse, currentUser cambia y el Navigate de abajo lleva al panel
    // (donde se crea el emisor de la cuenta nueva).
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setAviso('');
        if (registrando && password.length < LARGO_MINIMO) return setError(mensajeAuth('auth/weak-password', modo));
        if (registrando && password !== confirmacion) return setError('Las contraseñas no coinciden.');
        setLoading(true);
        try {
            if (registrando) await createUserWithEmailAndPassword(auth, email.trim(), password);
            else await signInWithEmailAndPassword(auth, email.trim(), password);
        } catch (err: any) {
            console.error(err);
            setError(mensajeAuth(err?.code, modo));
        } finally {
            setLoading(false);
        }
    };

    const handleOlvido = async () => {
        setError('');
        setAviso('');
        if (!email.trim()) return setError('Escriba su correo arriba y vuelva a tocar "¿Olvidó su contraseña?".');
        try {
            await sendPasswordResetEmail(auth, email.trim());
            setAviso(`Si ${email.trim()} tiene cuenta, le llegará un correo para crear una contraseña nueva.`);
        } catch (err: any) {
            setError(mensajeAuth(err?.code, 'entrar'));
        }
    };

    const handleGoogleLogin = async () => {
        setError('');
        setLoading(true);
        try {
            await signInWithPopup(auth, googleProvider);
        } catch (err: any) {
            console.error(err);
            // Cerrar la ventana de Google no es un error.
            if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') return;
            setError(err?.code === 'auth/popup-blocked'
                ? 'El navegador bloqueó la ventana de Google. Permita ventanas emergentes para este sitio.'
                : 'No se pudo iniciar sesión con Google.');
        } finally {
            setLoading(false);
        }
    };

    if (currentUser) return <Navigate to="/" replace />;

    return (
        <div className={styles.loginWrapper}>
            <form className={styles.loginCard} onSubmit={handleSubmit}>
                <div className={styles.brand}>
                    <Zap size={28} className={styles.brandIcon} />
                    <span className={styles.brandName}>FacturaCR API</span>
                </div>

                <p className={styles.subtitle}>
                    {registrando
                        ? 'Cree la cuenta del emisor: cada cuenta es un contribuyente con sus propias credenciales de Hacienda'
                        : 'Inicia sesión para gestionar tu integración de facturación electrónica'}
                </p>

                {error && <div className={styles.avisoError} role="alert">{error}</div>}
                {aviso && <div className={styles.avisoOk} role="status">{aviso}</div>}

                <div className={styles.formGroup}>
                    <label className={styles.label} htmlFor="correo">Correo electrónico</label>
                    <input id="correo" className={styles.input} type="email" autoComplete="email"
                        placeholder="usuario@empresa.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>

                <div className={styles.formGroup}>
                    <label className={styles.label} htmlFor="contrasena">Contraseña</label>
                    <input id="contrasena" className={styles.input} type="password"
                        autoComplete={registrando ? 'new-password' : 'current-password'}
                        placeholder={registrando ? `Al menos ${LARGO_MINIMO} caracteres` : 'Tu contraseña'}
                        value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>

                {registrando && (
                    <div className={styles.formGroup}>
                        <label className={styles.label} htmlFor="confirmacion">Repita la contraseña</label>
                        <input id="confirmacion" className={styles.input} type="password" autoComplete="new-password"
                            value={confirmacion} onChange={(e) => setConfirmacion(e.target.value)} required />
                    </div>
                )}

                <button type="submit" disabled={loading} className={styles.loginBtn}>
                    {loading
                        ? (registrando ? 'Creando cuenta...' : 'Iniciando...')
                        : (registrando ? 'Crear cuenta' : 'Iniciar sesión')}
                </button>

                <div className={styles.enlaces}>
                    {registrando ? (
                        <button type="button" className={styles.enlace} onClick={() => cambiarModo('entrar')}>
                            ¿Ya tiene cuenta? Iniciar sesión
                        </button>
                    ) : (
                        <>
                            <button type="button" className={styles.enlace} onClick={() => cambiarModo('registrar')}>
                                Crear una cuenta
                            </button>
                            <button type="button" className={styles.enlace} onClick={handleOlvido}>
                                ¿Olvidó su contraseña?
                            </button>
                        </>
                    )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', margin: '1.5rem 0' }}>
                    <div style={{ flex: 1, backgroundColor: 'var(--border-color)', height: '1px' }}></div>
                    <span style={{ margin: '0 10px', color: 'var(--text-muted)', fontSize: '0.85rem' }}>o</span>
                    <div style={{ flex: 1, backgroundColor: 'var(--border-color)', height: '1px' }}></div>
                </div>

                <button
                    type="button"
                    disabled={loading}
                    onClick={handleGoogleLogin}
                    style={{
                        width: '100%', padding: '0.75rem', borderRadius: '8px',
                        border: '1px solid var(--border-color-light)',
                        backgroundColor: 'var(--bg-elevated)',
                        cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                        fontSize: '0.9rem', fontWeight: 500, color: 'var(--text-primary)',
                        transition: 'background 120ms ease'
                    }}
                >
                    <Globe size={17} />
                    Continuar con Google
                </button>

                <p className={styles.footer}>
                    Plataforma de Facturación Electrónica para Costa Rica
                </p>
            </form>
        </div>
    );
}
