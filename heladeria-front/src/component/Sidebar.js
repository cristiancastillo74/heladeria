import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import { brandImageSource } from '../utils/branding';

function NavIcon({ name, className = 'h-5 w-5' }) {
  const common = {
    xmlns: 'http://www.w3.org/2000/svg',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    className,
    'aria-hidden': true
  };

  switch (name) {
    case 'dashboard':
      return (
        <svg {...common}>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </svg>
      );
    case 'reports':
      return (
        <svg {...common}>
          <path d="M4 19V5" />
          <path d="M4 19h16" />
          <path d="M8 16v-4" />
          <path d="M12 16V8" />
          <path d="M16 16v-6" />
        </svg>
      );
    case 'orders':
      return (
        <svg {...common}>
          <rect x="5" y="4" width="14" height="17" rx="2" />
          <path d="M9 4.5V3h6v1.5" />
          <path d="M9 10h6" />
          <path d="M9 14h6" />
          <path d="M9 18h4" />
        </svg>
      );
    case 'sales':
      return (
        <svg {...common}>
          <circle cx="9" cy="20" r="1.4" />
          <circle cx="18" cy="20" r="1.4" />
          <path d="M3 4h2l2.2 10.2a1.5 1.5 0 0 0 1.5 1.2h8.9a1.5 1.5 0 0 0 1.5-1.1L21 7H6" />
        </svg>
      );
    case 'history':
      return (
        <svg {...common}>
          <path d="M3 12a9 9 0 1 0 3-6.7" />
          <path d="M3 4v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case 'expenses':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <path d="M3 10h18" />
          <path d="M7 15h4" />
        </svg>
      );
    case 'products':
      return (
        <svg {...common}>
          <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
          <path d="m4.5 7.8 7.5 4.2 7.5-4.2" />
          <path d="M12 12v9" />
        </svg>
      );
    case 'inventory':
      return (
        <svg {...common}>
          <path d="M4 7.5 12 3l8 4.5v9L12 21l-8-4.5v-9Z" />
          <path d="M4 7.5 12 12l8-4.5" />
          <path d="M12 12v9" />
          <path d="M8 5.2 16 9.7" />
        </svg>
      );
    case 'security':
      return (
        <svg {...common}>
          <path d="M12 3 5 6v5c0 4.4 2.9 8 7 10 4.1-2 7-5.6 7-10V6l-7-3Z" />
          <path d="m9.5 12 1.8 1.8 3.4-3.6" />
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 1.7-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V20h-2.4v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1-1.7-1.7.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H6v-2.4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1 1.7-1.7.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V6h2.4v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1 1.7 1.7-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1V15h-.1a1.7 1.7 0 0 0-1.6 1Z" />
        </svg>
      );
    default:
      return null;
  }
}

const isPathActive = (to, pathname) => {
  const normalized = pathname.replace(/\/+$/, '') || '/';
  return normalized === to;
};

export default function Sidebar({ collapsed, mobileOpen, onCloseMobile, onToggleCollapse }) {
  const { pathname } = useLocation();
  const { hasPermission } = useAuth();
  const { branding } = useBranding();

  const navItems = useMemo(() => {
    const items = [];

    if (hasPermission('menu.dashboard')) {
      items.push({ key: 'dashboard', label: 'Dashboard', to: '/', icon: 'dashboard' });
    }

    const reportChildren = [
      { label: 'Reporte de ventas', to: '/reports/sales', show: hasPermission('menu.reports.sales') },
      { label: 'Tendencia de ventas', to: '/reports/sales/trend', show: hasPermission('menu.reports.sales-trend') },
      { label: 'Balance Mensual', to: '/reports/balance', show: hasPermission('menu.reports.balance') },
      { label: 'Inventario de Productos', to: '/reports/products', show: hasPermission('menu.reports.inventory-products') },
      { label: 'Inventario de Helados', to: '/reports/cylinders', show: hasPermission('menu.reports.inventory-cylinders') },
      { label: 'Bolas por cilindro', to: '/reports/cylinder-balls', show: hasPermission('menu.reports.cylinder-balls') }
    ].filter((child) => child.show);

    if (hasPermission('menu.reports') && reportChildren.length > 0) {
      items.push({ key: 'reports', label: 'Reportería', icon: 'reports', children: reportChildren });
    }

    const orderChildren = [
      { label: 'Pedido de productos', to: '/reports/orders/products', show: hasPermission('menu.reports.orders.products') },
      { label: 'Pedido de helados', to: '/reports/orders/ice-creams', show: hasPermission('menu.reports.orders.ice-creams') },
      { label: 'Consulta de pedidos', to: '/reports/orders', show: hasPermission('menu.reports.orders.overview') }
    ].filter((child) => child.show);

    if (orderChildren.length > 0) {
      items.push({ key: 'orders', label: 'Pedidos', icon: 'orders', children: orderChildren });
    }

    if (hasPermission('menu.sales.create')) {
      items.push({ key: 'sales-create', label: 'Registrar Venta', to: '/sales', icon: 'sales' });
    }
    if (hasPermission('menu.sales.history')) {
      items.push({ key: 'sales-history', label: 'Ventas', to: '/sales/history', icon: 'history' });
    }
    if (hasPermission('menu.expenses')) {
      items.push({ key: 'expenses', label: 'Gastos', to: '/expenses', icon: 'expenses' });
    }

    const productChildren = [
      { label: 'Cilindros', to: '/cylinder', show: hasPermission('menu.catalogs.cylinders') },
      { label: 'Productos', to: '/product', show: hasPermission('menu.catalogs.products') }
    ].filter((child) => child.show);

    if (hasPermission('menu.catalogs') && productChildren.length > 0) {
      items.push({ key: 'products', label: 'Gestión de productos', icon: 'products', children: productChildren });
    }

    const inventoryChildren = [
      { label: 'Inventario de helados', to: '/cyInvent', show: hasPermission('menu.inventory.cylinders') },
      { label: 'Inventario de productos', to: '/proInvent', show: hasPermission('menu.inventory.products') }
    ].filter((child) => child.show);

    if (hasPermission('menu.inventory') && inventoryChildren.length > 0) {
      items.push({ key: 'inventory', label: 'Gestión de inventarios', icon: 'inventory', children: inventoryChildren });
    }

    const securityChildren = [
      { label: 'Usuarios', to: '/users', show: hasPermission('menu.users') },
      { label: 'Roles', to: '/roles', show: hasPermission('menu.roles') }
    ].filter((child) => child.show);

    if (securityChildren.length > 0) {
      items.push({ key: 'security', label: 'Seguridad', icon: 'security', children: securityChildren });
    }

    if (hasPermission('menu.settings')) {
      items.push({ key: 'settings', label: 'Configuración', to: '/admin/configuration', icon: 'settings' });
    }

    return items;
  }, [hasPermission]);

  const activeGroupKey = useMemo(() => navItems.find((item) =>
    item.children?.some((child) => isPathActive(child.to, pathname))
  )?.key, [navItems, pathname]);

  const [openGroups, setOpenGroups] = useState(() => new Set(activeGroupKey ? [activeGroupKey] : []));

  useEffect(() => {
    if (!activeGroupKey) return;
    setOpenGroups((current) => {
      if (current.has(activeGroupKey)) return current;
      const next = new Set(current);
      next.add(activeGroupKey);
      return next;
    });
  }, [activeGroupKey, pathname]);

  const compact = collapsed && !mobileOpen;

  const toggleGroup = (key) => {
    if (compact) {
      onToggleCollapse?.();
      setOpenGroups((current) => new Set(current).add(key));
      return;
    }
    setOpenGroups((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <nav
      aria-label="Navegación principal"
      className={`app-sidebar fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] transform transition-all duration-200 lg:sticky lg:top-0 lg:z-auto lg:h-screen lg:max-w-none lg:translate-x-0 lg:self-start ${
        mobileOpen ? 'translate-x-0' : '-translate-x-full'
      } ${collapsed ? 'lg:w-20' : 'lg:w-72'}`}
    >
      <div className={`flex h-16 items-center border-b border-base-300 px-3 ${compact ? 'justify-center' : 'justify-between gap-2'}`}>
        <Link
          to="/"
          onClick={onCloseMobile}
          className="flex min-w-0 items-center gap-3 rounded-lg p-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          title={branding.systemName}
        >
          <img
            src={brandImageSource(branding.sidebarIcon)}
            alt={`Logo de ${branding.systemName}`}
            className="h-11 w-11 shrink-0 rounded-xl object-cover shadow-sm"
          />


          {!compact && (
            <span className="truncate text-lg font-bold tracking-tight text-base-content">
              {branding.systemName}
            </span>
          )}
        </Link>

        {!compact && (
          <button
            type="button"
            className="btn btn-ghost btn-sm btn-square lg:hidden"
            onClick={onCloseMobile}
            aria-label="Cerrar menú"
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        )}
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto px-2 py-4">
        {navItems.map((item) => {
          if (!item.children) {
            const active = isPathActive(item.to, pathname);
            return (
              <Link
                key={item.key}
                to={item.to}
                onClick={onCloseMobile}
                title={compact ? item.label : undefined}
                className={`app-sidebar-link ${active ? 'app-sidebar-link-active' : ''} ${compact ? 'justify-center px-2' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                <NavIcon name={item.icon} />
                {!compact && <span className="truncate">{item.label}</span>}
              </Link>
            );
          }

          const groupActive = item.children.some((child) => isPathActive(child.to, pathname));
          const isOpen = !compact && openGroups.has(item.key);
          const hasActiveChild = groupActive && compact;

          return (
            <div key={item.key}>
              <button
                type="button"
                onClick={() => toggleGroup(item.key)}
                title={compact ? item.label : undefined}
                aria-expanded={isOpen}
                className={`app-sidebar-link ${groupActive ? 'app-sidebar-link-active' : ''} ${compact ? 'justify-center px-2' : ''}`}
              >
                <NavIcon name={item.icon} />
                {!compact && (
                  <>
                    <span className="min-w-0 flex-1 truncate text-left">{item.label}</span>
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      viewBox="0 0 24 24"
                      className={`h-4 w-4 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      aria-hidden="true"
                    >
                      <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                    </svg>
                  </>
                )}
                {hasActiveChild && <span className="sr-only">Sección activa</span>}
              </button>

              {isOpen && (
                <div className="ml-5 mt-1 space-y-1 border-l border-base-300 pl-3">
                  {item.children.map((child) => {
                    const active = isPathActive(child.to, pathname);
                    return (
                      <Link
                        key={child.to}
                        to={child.to}
                        onClick={onCloseMobile}
                        className={`app-sidebar-sublink ${active ? 'app-sidebar-sublink-active' : ''}`}
                        aria-current={active ? 'page' : undefined}
                      >
                        <span className="min-w-0 truncate">{child.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="hidden border-t border-base-300 p-3 lg:block">
        <button
          type="button"
          onClick={onToggleCollapse}
          className={`btn btn-ghost btn-sm w-full text-base-content/70 ${compact ? 'btn-square mx-auto' : 'justify-start'}`}
          title={collapsed ? 'Expandir menú' : 'Contraer menú'}
          aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            className={`h-5 w-5 transition-transform ${collapsed ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="m15 18-6-6 6-6" />
          </svg>
          {!compact && <span>Contraer</span>}
        </button>
      </div>
    </nav>
  );
}
