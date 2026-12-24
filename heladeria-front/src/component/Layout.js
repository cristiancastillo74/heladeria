import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import { useBranding } from '../context/BrandingContext';

const THEME_KEY = 'heladeria:theme';
const APP_VERSION = process.env.REACT_APP_VERSION || '1.0.0';

export default function Layout() {
  const { pathname } = useLocation();
  const { branding } = useBranding();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [theme, setTheme] = useState(() => (
    localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light'
  ));

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const footerDate = new Date().toLocaleDateString('es-SV', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
        onToggleCollapse={() => setCollapsed((current) => !current)}
      />

      {mobileOpen && (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/40 backdrop-blur-[1px] lg:hidden"
          aria-label="Cerrar menú lateral"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <Topbar
          theme={theme}
          onThemeChange={setTheme}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onToggleCollapse={() => setCollapsed((current) => !current)}
          collapsed={collapsed}
        />

        <main className="flex-1">
          <Outlet />
        </main>

        <footer className="border-t border-base-300 bg-base-100 px-4 py-3 text-center text-xs text-base-content/55 sm:px-6">
          <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-1 sm:flex-row">
            <span>© {new Date().getFullYear()} {branding.systemName}. Todos los derechos reservados.</span>
            <span>{footerDate} · v{APP_VERSION}</span>
          </div>
        </footer>
      </div>
    </div>
  );
}
