import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import LimiteErrores from '../LimiteErrores';
import Sidebar from './Sidebar';
import TopBar from './TopBar';
import styles from './Layout.module.css';

export default function Layout() {
    const [collapsed, setCollapsed] = useState(false);
    const { pathname } = useLocation();

    return (
        <div className={styles.layout}>
            <Sidebar collapsed={collapsed} onToggle={() => setCollapsed(!collapsed)} />
            <TopBar collapsed={collapsed} />
            <main className={`${styles.content} ${collapsed ? styles.contentCollapsed : styles.contentExpanded}`}>
                {/* key: al cambiar de página se limpia el error de la anterior */}
                <LimiteErrores key={pathname}>
                    <Outlet />
                </LimiteErrores>
            </main>
        </div>
    );
}
