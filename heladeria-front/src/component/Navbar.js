
import { Link } from 'react-router-dom';
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const {
    currentUser,
    activeBranch,
    activeBranchId,
    availableBranches,
    setActiveBranchId,
    logout
  } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  const canManageUsers = ['ADMIN_GLOBAL', 'ADMIN_BRANCH'].includes(currentUser?.role);
  const isGlobalAdmin = currentUser?.role === 'ADMIN_GLOBAL';
  const canViewInventory =
    canManageUsers ||
    (currentUser?.role === 'EMPLOYEE' && currentUser?.canViewInventory);
  const canManageCatalogs = canManageUsers;

  const closeMenu = () => {
    setMenuOpen(false);
    setReportsOpen(false);
    setProductsOpen(false);
    setInventoryOpen(false);
  };

  const linkClass =
    'btn btn-ghost justify-start w-full xl:w-auto text-white';

  return (
    <nav className="navbar bg-blue-500 text-white shadow-md px-4 relative z-50">
      {/* Logo */}
      <div className="flex-1">
        <Link
          to="/"
          onClick={closeMenu}
          className="btn btn-ghost normal-case text-xl"
        >
          Heladería
        </Link>
      </div>

      {/* Botón móvil */}
      <button
        type="button"
        className="btn btn-ghost btn-square xl:hidden"
        onClick={() => setMenuOpen(!menuOpen)}
        aria-label={menuOpen ? 'Cerrar menú' : 'Abrir menú'}
        aria-expanded={menuOpen}
      >
        {menuOpen ? (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M6 18L18 6M6 6l12 12"
            />
          </svg>
        ) : (
          <svg
            xmlns="http://www.w3.org/2000/svg"
            className="h-6 w-6"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4 6h16M4 12h16M4 18h16"
            />
          </svg>
        )}
      </button>

      {/* Menú */}
      <div
        className={`
          ${menuOpen ? 'flex' : 'hidden'}
          xl:flex
          flex-col xl:flex-row
          items-stretch xl:items-center
          gap-2
          absolute xl:static
          top-full left-0 right-0
          bg-blue-600 xl:bg-transparent
          p-4 xl:p-0
          shadow-lg xl:shadow-none
          max-h-[calc(100vh-64px)] overflow-y-auto
          xl:overflow-visible
        `}
      >
        {isGlobalAdmin && (
          <>
            <Link
              to="/"
              onClick={closeMenu}
              className={linkClass}
            >
              Dashboard
            </Link>

            {/* Reportería */}
            <div className="relative w-full xl:w-auto">
              <button
                type="button"
                onClick={() => setReportsOpen(!reportsOpen)}
                className={`${linkClass} xl:w-auto`}
                aria-expanded={reportsOpen}
              >
                Reportería
                <span className={`ml-2 transition-transform ${reportsOpen ? 'rotate-180' : ''}`}>
                  ⌄
                </span>
              </button>

              {reportsOpen && (
                <ul
                  className="
                    relative xl:absolute
                    left-0 top-full
                    menu p-2
                    shadow-lg
                    bg-blue-700 text-white
                    rounded-box
                    w-full xl:w-60
                    mt-1
                    z-[60]
                  "
                >
                  <li>
                    <Link to="/reports/sales" onClick={closeMenu}>
                      Reporte de ventas
                    </Link>
                  </li>

                  <li>
                    <Link to="/reports/sales/trend" onClick={closeMenu}>
                      Tendencia de ventas
                    </Link>
                  </li>

                  <li>
                    <Link to="/reports/balance" onClick={closeMenu}>
                      Balance Mensual
                    </Link>
                  </li>

                  <li>
                    <Link to="/reports/products" onClick={closeMenu}>
                      Inventario de Productos
                    </Link>
                  </li>

                  <li>
                    <Link to="/reports/cylinders" onClick={closeMenu}>
                      Inventario de Helados
                    </Link>
                  </li>

                  <li>
                    <Link to="/reports/orders/products" onClick={closeMenu}>
                      Pedido de productos
                    </Link>
                  </li>

                  <li>
                    <Link to="/reports/orders/ice-creams" onClick={closeMenu}>
                      Pedido de helados
                    </Link>
                  </li>

                  <li>
                    <Link to="/reports/orders" onClick={closeMenu}>
                      Consulta de pedidos
                    </Link>
                  </li>
                </ul>
              )}
            </div>

          </>
        )}

        <Link to="/sales" onClick={closeMenu} className={linkClass}>
          Registrar Venta
        </Link>

        <Link to="/sales/history" onClick={closeMenu} className={linkClass}>
          Ventas
        </Link>

        <Link to="/expenses" onClick={closeMenu} className={linkClass}>
          Gastos
        </Link>

        
        {/* Gestión de productos */}
        {canManageCatalogs && (
          <div className="relative w-full xl:w-auto">
            <button
              type="button"
              onClick={() => setProductsOpen(!productsOpen)}
              className={`${linkClass} xl:w-auto`}
              aria-expanded={productsOpen}
            >
              Gestión de productos
              <span className={`ml-2 transition-transform ${productsOpen ? 'rotate-180' : ''}`}>
                ⌄
              </span>
            </button>

            {productsOpen && (
              <ul className="
                relative xl:absolute
                left-0 top-full
                menu p-2 shadow-lg
                bg-blue-700 text-white
                rounded-box w-full xl:w-60
                mt-1 z-[60]
              ">
                <li>
                  <Link to="/cylinder" onClick={closeMenu}>
                    Cilindros
                  </Link>
                </li>
                <li>
                  <Link to="/product" onClick={closeMenu}>
                    Productos
                  </Link>
                </li>
              </ul>
            )}
          </div>
        )}

        {/* Gestión de inventarios */}
        {canViewInventory && (
          <div className="relative w-full xl:w-auto">
            <button
              type="button"
              onClick={() => setInventoryOpen(!inventoryOpen)}
              className={`${linkClass} xl:w-auto`}
              aria-expanded={inventoryOpen}
            >
              Gestión de inventarios
              <span className={`ml-2 transition-transform ${inventoryOpen ? 'rotate-180' : ''}`}>
                ⌄
              </span>
            </button>

            {inventoryOpen && (
              <ul className="
                relative xl:absolute
                left-0 top-full
                menu p-2 shadow-lg
                bg-blue-700 text-white
                rounded-box w-full xl:w-60
                mt-1 z-[60]
              ">
                <li>
                  <Link to="/cyInvent" onClick={closeMenu}>
                    Inventario de helados
                  </Link>
                </li>
                <li>
                  <Link to="/proInvent" onClick={closeMenu}>
                    Inventario de productos
                  </Link>
                </li>
              </ul>
            )}
          </div>
        )}


        {canManageUsers && (
          <Link to="/users" onClick={closeMenu} className={linkClass}>
            Usuarios
          </Link>
        )}

        {isGlobalAdmin && (
          <Link
            to="/admin/configuration"
            onClick={closeMenu}
            className={linkClass}
          >
            Configuración
          </Link>
        )}
      </div>

      <div className="relative ml-1 shrink-0">
        <button
          type="button"
          className="btn btn-ghost btn-square text-white"
          aria-label="Opciones de cuenta"
          aria-expanded={accountMenuOpen}
          aria-haspopup="menu"
          onClick={() => setAccountMenuOpen((open) => !open)}
        >
          <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="12" cy="19" r="1.8" />
          </svg>
        </button>

        {accountMenuOpen && (
          <div className="absolute right-0 top-full z-[80] mt-2 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border border-base-300 bg-base-100 p-4 text-base-content shadow-xl" role="menu">
            <div className="mb-4 border-b border-base-300 pb-3">
              <p className="text-xs font-semibold uppercase text-base-content/60">Sesión iniciada</p>
              <p className="mt-1 truncate font-semibold" title={currentUser?.username}>
                {[currentUser?.firstName, currentUser?.lastName].filter(Boolean).join(' ') || currentUser?.username}
              </p>
              {currentUser?.username && <p className="truncate text-sm text-base-content/65">{currentUser.username}</p>}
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
                <span className="text-base-content/65">Sucursal:</span>{' '}
                <strong>{activeBranch?.name || 'Sin sucursal asignada'}</strong>
              </div>
            )}

            <button
              type="button"
              role="menuitem"
              className="btn btn-outline btn-error btn-sm w-full"
              onClick={() => {
                setAccountMenuOpen(false);
                closeMenu();
                logout();
              }}
            >
              Cerrar sesión
            </button>
          </div>
        )}
      </div>
    </nav>
  );
}
