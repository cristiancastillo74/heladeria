import React, { useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ROUTE_BREADCRUMBS = {
  '/': { section: null, label: 'Dashboard' },
  '/reports/sales': { section: 'Reportería', label: 'Reporte de ventas' },
  '/reports/sales/trend': { section: 'Reportería', label: 'Tendencia de ventas' },
  '/reports/balance': { section: 'Reportería', label: 'Balance Mensual' },
  '/reports/products': { section: 'Reportería', label: 'Inventario de Productos' },
  '/reports/cylinders': { section: 'Reportería', label: 'Inventario de Helados' },
  '/reports/orders/products': { section: 'Reportería', label: 'Pedido de productos' },
  '/reports/orders/ice-creams': { section: 'Reportería', label: 'Pedido de helados' },
  '/reports/orders': { section: 'Reportería', label: 'Consulta de pedidos' },
  '/sales': { section: 'Ventas', label: 'Registrar Venta' },
  '/sales/history': { section: 'Ventas', label: 'Ventas' },
  '/expenses': { section: 'Finanzas', label: 'Gastos' },
  '/cylinder': { section: 'Gestión de productos', label: 'Cilindros' },
  '/product': { section: 'Gestión de productos', label: 'Productos' },
  '/cyInvent': { section: 'Gestión de inventarios', label: 'Inventario de helados' },
  '/proInvent': { section: 'Gestión de inventarios', label: 'Inventario de productos' },
  '/users': { section: 'Seguridad', label: 'Usuarios' },
  '/roles': { section: 'Seguridad', label: 'Roles' },
  '/admin/configuration': { section: 'Sistema', label: 'Configuración' },
  '/sin-acceso': { section: 'Seguridad', label: 'Sin acceso' }
};

export default function Topbar({
  theme,
  onThemeChange,
  onOpenMobileMenu,
  onToggleCollapse,
  collapsed
}) {
  const { pathname } = useLocation();
  const {
    currentUser,
    activeBranch,
    activeBranchId,
    availableBranches,
    setActiveBranchId,
    logout,
    isGlobalAdmin
  } = useAuth();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [language, setLanguage] = useState('es');

  const normalizedPath = pathname.replace(/\/+$/, '') || '/';
  const breadcrumb = ROUTE_BREADCRUMBS[normalizedPath] || { section: null, label: 'Sistema' };
  const displayName = [currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(' ')
    || currentUser?.username
    || 'Usuario';
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'U';

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-base-300 bg-base-100/95 px-3 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-square lg:hidden"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menú"
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <button
          type="button"
          className="btn btn-ghost btn-sm btn-square hidden lg:inline-flex"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expandir menú lateral' : 'Contraer menú lateral'}
          title={collapsed ? 'Expandir menú' : 'Contraer menú'}
        >
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <nav aria-label="Ruta actual" className="min-w-0">
          <ol className="flex min-w-0 items-center gap-1.5 text-sm sm:gap-2">
            {breadcrumb.section && (
              <>
                <li className="hidden truncate text-base-content/55 sm:block">{breadcrumb.section}</li>
                <li className="hidden text-base-content/35 sm:block" aria-hidden="true">/</li>
              </>
            )}
            <li className="truncate font-semibold text-base-content" aria-current="page">
              {breadcrumb.label}
            </li>
          </ol>
        </nav>
      </div>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
        <label className="hidden items-center gap-1.5 sm:flex">
          <span className="sr-only">Tema</span>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-4 w-4 text-base-content/55" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </svg>
          <select
            className="select select-bordered select-xs w-auto rounded-lg sm:select-sm"
            aria-label="Tema"
            value={theme}
            onChange={(event) => onThemeChange(event.target.value)}
          >
            <option value="light">Claro</option>
            <option value="dark">Oscuro</option>
          </select>
        </label>

        <label className="hidden items-center gap-1.5 md:flex">
          <span className="sr-only">Idioma</span>
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-4 w-4 text-base-content/55" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3Z" />
          </svg>
          <select
            className="select select-bordered select-xs w-auto rounded-lg sm:select-sm"
            aria-label="Idioma"
            value={language}
            onChange={(event) => setLanguage(event.target.value)}
          >
            <option value="es">Español</option>
          </select>
        </label>

        <div className="relative">
          <button
            type="button"
            className="btn btn-ghost btn-sm gap-2 px-2"
            aria-label="Opciones de cuenta"
            aria-expanded={accountMenuOpen}
            aria-haspopup="menu"
            onClick={() => setAccountMenuOpen((open) => !open)}
          >
            <span className="grid h-8 w-8 place-items-center rounded-full bg-primary text-xs font-bold text-primary-content">
              {initials}
            </span>
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="hidden h-4 w-4 text-base-content/55 sm:block" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </button>

          {accountMenuOpen && (
            <div
              className="absolute right-0 top-full z-[80] mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-xl border border-base-300 bg-base-100 p-4 text-base-content shadow-xl"
              role="menu"
            >
              <div className="mb-4 border-b border-base-300 pb-3">
                <p className="text-xs font-semibold uppercase tracking-wide text-base-content/55">Sesión iniciada</p>
                <p className="mt-1 truncate font-semibold" title={currentUser?.username}>
                  {displayName}
                </p>
                {currentUser?.username && (
                  <p className="truncate text-sm text-base-content/60">{currentUser.username}</p>
                )}
              </div>

              {isGlobalAdmin ? (
                <label className="form-control mb-4">
                  <span className="label-text mb-1">Cambio de sucursal</span>
                  <select
                    className="select select-bordered select-sm w-full"
                    aria-label="Cambio de sucursal"
                    value={activeBranchId}
                    onChange={(event) => setActiveBranchId(event.target.value)}
                    disabled={availableBranches.length === 0}
                  >
                    <option value="" disabled>Selecciona sucursal</option>
                    {availableBranches.map((branch) => (
                      <option key={branch.id} value={branch.id}>{branch.name}</option>
                    ))}
                  </select>
                </label>
              ) : (
                <div className="mb-4 text-sm">
                  <span className="text-base-content/60">Sucursal:</span>{' '}
                  <strong>{activeBranch?.name || 'Sin sucursal asignada'}</strong>
                </div>
              )}

              <button
                type="button"
                role="menuitem"
                className="btn btn-outline btn-error btn-sm w-full"
                onClick={() => {
                  setAccountMenuOpen(false);
                  logout();
                }}
              >
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
