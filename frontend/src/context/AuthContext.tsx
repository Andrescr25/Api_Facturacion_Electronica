import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { auth } from '../config/firebase';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

/**
 * verificando: Firebase todavía no dice si hay sesión.
 * sincronizando: hay sesión y se crea/confirma el emisor en la API (Render tarda hasta un minuto si estaba dormido).
 * lista: se puede usar el panel (o mostrar el login si no hay sesión).
 * error: la API no respondió; se puede reintentar.
 */
export type EstadoSesion = 'verificando' | 'sincronizando' | 'lista' | 'error';

interface AuthContextType {
    currentUser: User | null;
    estado: EstadoSesion;
    errorSesion: string;
    reintentar: () => void;
    logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({} as AuthContextType);

export function useAuth() {
    return useContext(AuthContext);
}

// Cada petición lleva un token vigente (Firebase lo renueva solo: dura una hora). No pisa un
// Authorization puesto a mano, como la API Key del Playground.
axios.interceptors.request.use(async (config) => {
    const usuario = auth.currentUser;
    if (usuario && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${await usuario.getIdToken()}`;
    }
    return config;
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
    const [currentUser, setCurrentUser] = useState<User | null>(null);
    const [estado, setEstado] = useState<EstadoSesion>('verificando');
    const [errorSesion, setErrorSesion] = useState('');

    const sincronizar = useCallback(async () => {
        setEstado('sincronizando');
        setErrorSesion('');
        try {
            await axios.post(`${API_URL}/api/auth/sync`, null, { timeout: 90_000 });
            setEstado('lista');
        } catch (error: any) {
            setErrorSesion(error?.response?.data?.error ?? 'El servidor de la API no respondió.');
            setEstado('error');
        }
    }, []);

    useEffect(() => onAuthStateChanged(auth, (user) => {
        setCurrentUser(user);
        if (user) sincronizar();
        else setEstado('lista');
    }), [sincronizar]);

    const value = {
        currentUser,
        estado,
        errorSesion,
        reintentar: sincronizar,
        logout: () => signOut(auth),
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
