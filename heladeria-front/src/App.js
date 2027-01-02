import React, { useEffect } from 'react';
import './App.css';
import Layout from './component/Layout';
import DialogHost from './component/DialogHost';
import LoadingOverlay from './component/LoadingOverlay';
import { LoadingProvider, useLoadingEffect } from './context/LoadingContext';
import Dashboard from './pages/Dashboard';
import { BrowserRouter as Router, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import Products from './pages/Product';
import Cylinders from './pages/Cylinders';
import Expenses from './pages/Expenses';
import { AuthProvider, useAuth } from './context/AuthContext';
import { BrandingProvider } from './context/BrandingContext';
import CyInvent from './pages/CyInvent';
import Sales from './pages/Sales';
import ProInvent from './pages/ProInvent';
import SalesReport from './pages/SalesReport';
import SalesTrendReport from './pages/SalesTrendReport';
import BalanceReport from './pages/BalanceReport';
import ProductReport from './pages/ProductReport';
import CylinderReport from './pages/CyliderReport';
import CylinderBallsReport from './pages/CylinderBallsReport';
import Login from './pages/Login';
import Users from './pages/Users';
import Roles from './pages/Roles';
import AdminSettings from './pages/AdminSettings';
import PurchaseOrderReport from './pages/PurchaseOrderReport';
import PurchaseOrdersOverview from './pages/PurchaseOrdersOverview';
import SalesHistory from './pages/SalesHistory';

function ProtectedLayout() {
  const { isAuthenticated, isRefreshing } = useAuth();
  const location = useLocation();
  useLoadingEffect(isRefreshing, 'Cargando sesión...');

  if (isRefreshing) {
    return <p className="p-10 text-center">Cargando sesión...</p>;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return <Layout><Outlet /></Layout>;
}

function LoginRoute() {
  const { isAuthenticated, isRefreshing } = useAuth();
  useLoadingEffect(isRefreshing, 'Cargando sesión...');
  if (isRefreshing) return <p className="p-10 text-center">Cargando sesión...</p>;
  return isAuthenticated ? <Navigate to="/" replace /> : <Login />;
}

const firstAccessibleRoute = (hasPermission) => {
  const routes = [
    ['screen.dashboard', '/'],
    ['screen.sales.create', '/sales'],
    ['screen.sales.history', '/sales/history'],
    ['screen.expenses', '/expenses'],
    ['screen.cylinder-inventory', '/cyInvent'],
    ['screen.product-inventory', '/proInvent'],
    ['screen.cylinders', '/cylinder'],
    ['screen.products', '/product'],
    ['screen.users', '/users'],
    ['screen.roles', '/roles'],
    ['screen.settings', '/admin/configuration'],
    ['screen.reports.sales', '/reports/sales'],
    ['screen.reports.sales-trend', '/reports/sales/trend'],
    ['screen.reports.balance', '/reports/balance'],
    ['screen.reports.inventory-products', '/reports/products'],
    ['screen.reports.inventory-cylinders', '/reports/cylinders'],
    ['screen.reports.cylinder-balls', '/reports/cylinder-balls'],
    ['screen.reports.orders.products', '/reports/orders/products'],
    ['screen.reports.orders.ice-creams', '/reports/orders/ice-creams'],
    ['screen.reports.orders.overview', '/reports/orders']
  ];
  return routes.find(([permission]) => hasPermission(permission))?.[1] || '/sin-acceso';
};

function HomeRoute() {
  const { hasPermission } = useAuth();
  return hasPermission('screen.dashboard')
    ? <Dashboard />
    : <Navigate to={firstAccessibleRoute(hasPermission)} replace />;
}

function PermissionRoute({ permission, children }) {
  const { hasPermission } = useAuth();
  return hasPermission(permission) ? children : <Navigate to="/sin-acceso" replace />;
}

function NoAccess() {
  const { hasAnyPermission, logout } = useAuth();
  const hasAny = hasAnyPermission(
    'screen.dashboard', 'screen.sales.create', 'screen.sales.history', 'screen.expenses',
    'screen.cylinder-inventory', 'screen.product-inventory', 'screen.cylinders', 'screen.products',
    'screen.users', 'screen.roles', 'screen.settings', 'screen.reports.sales',
    'screen.reports.sales-trend', 'screen.reports.balance', 'screen.reports.inventory-products',
    'screen.reports.inventory-cylinders', 'screen.reports.cylinder-balls', 'screen.reports.orders.products',
    'screen.reports.orders.ice-creams', 'screen.reports.orders.overview'
  );
  return (
    <main className="mx-auto max-w-xl p-8 text-center">
      <h1 className="text-2xl font-semibold">{hasAny ? 'Acceso no disponible' : 'Sin permisos asignados'}</h1>
      <p className="mt-3 text-base-content/70">
        {hasAny
          ? 'No tienes permiso para acceder a esta pantalla. Usa el menú para ir a una sección permitida.'
          : 'Tu usuario no tiene permisos asignados. Solicita a un administrador que te asigne un rol.'}
      </p>
      <button type="button" className="btn btn-outline mt-6" onClick={logout}>
        Cerrar sesión
      </button>
    </main>
  );
}

function App() {
   useEffect(() => {
    // Aplicar el tema guardado (o el tema claro por defecto) al cargar la aplicación.
    const storedTheme = localStorage.getItem('heladeria:theme');
    document.documentElement.setAttribute('data-theme', storedTheme === 'dark' ? 'dark' : 'light');
  }, []);

  return (
    <BrandingProvider>
      <LoadingProvider>
        <AuthProvider>
          <DialogHost />
          <LoadingOverlay />
          <Router>
            <Routes>
              <Route path="/login" element={<LoginRoute />} />
              <Route element={<ProtectedLayout />}>
                <Route path="/" element={<HomeRoute />} />
                <Route path="/reports/sales" element={<PermissionRoute permission="screen.reports.sales"><SalesReport /></PermissionRoute>} />
                <Route path="/reports/sales/trend" element={<PermissionRoute permission="screen.reports.sales-trend"><SalesTrendReport /></PermissionRoute>} />
                <Route path="/reports/balance" element={<PermissionRoute permission="screen.reports.balance"><BalanceReport /></PermissionRoute>} />
                <Route path="/reports/products" element={<PermissionRoute permission="screen.reports.inventory-products"><ProductReport /></PermissionRoute>} />
                <Route path="/reports/cylinders" element={<PermissionRoute permission="screen.reports.inventory-cylinders"><CylinderReport /></PermissionRoute>} />
                <Route path="/reports/cylinder-balls" element={<PermissionRoute permission="screen.reports.cylinder-balls"><CylinderBallsReport /></PermissionRoute>} />
                <Route path="/reports/orders/products" element={<PermissionRoute permission="screen.reports.orders.products"><PurchaseOrderReport type="PRODUCT" /></PermissionRoute>} />
                <Route path="/reports/orders/ice-creams" element={<PermissionRoute permission="screen.reports.orders.ice-creams"><PurchaseOrderReport type="ICE_CREAM" /></PermissionRoute>} />
                <Route path="/reports/orders" element={<PermissionRoute permission="screen.reports.orders.overview"><PurchaseOrdersOverview /></PermissionRoute>} />
                <Route path="/expenses" element={<PermissionRoute permission="screen.expenses"><Expenses /></PermissionRoute>} />
                <Route path="/cylinder" element={<PermissionRoute permission="screen.cylinders"><Cylinders /></PermissionRoute>} />
                <Route path="/product" element={<PermissionRoute permission="screen.products"><Products /></PermissionRoute>} />
                <Route path="/cyInvent" element={<PermissionRoute permission="screen.cylinder-inventory"><CyInvent /></PermissionRoute>} />
                <Route path="/proInvent" element={<PermissionRoute permission="screen.product-inventory"><ProInvent /></PermissionRoute>} />
                <Route path="/sales" element={<PermissionRoute permission="screen.sales.create"><Sales /></PermissionRoute>} />
                <Route path="/sales/history" element={<PermissionRoute permission="screen.sales.history"><SalesHistory /></PermissionRoute>} />
                <Route path="/users" element={<PermissionRoute permission="screen.users"><Users /></PermissionRoute>} />
                <Route path="/roles" element={<PermissionRoute permission="screen.roles"><Roles /></PermissionRoute>} />
                <Route path="/admin/configuration" element={<PermissionRoute permission="screen.settings"><AdminSettings /></PermissionRoute>} />
                <Route path="/sin-acceso" element={<NoAccess />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </Router>
        </AuthProvider>
      </LoadingProvider>
    </BrandingProvider>
  );
}

export default App;
