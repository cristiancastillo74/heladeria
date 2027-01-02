package com.heladeria.heladeria.security;

import java.util.ArrayList;
import java.util.List;

/**
 * Catálogo central de permisos asignables a los roles.
 * Los permisos son definidos por la aplicación y se sincronizan en la tabla permissions.
 */
public final class PermissionCatalog {

    public record Definition(String code, String name, String category, String description) {}

    private static final List<Definition> DEFINITIONS = build();

    private PermissionCatalog() {}

    public static List<Definition> definitions() {
        return DEFINITIONS;
    }

    private static List<Definition> build() {
        List<Definition> d = new ArrayList<>();

        // ===== Menú =====
        menu(d, "menu.dashboard", "Dashboard");
        menu(d, "menu.sales.create", "Registrar Venta");
        menu(d, "menu.sales.history", "Ventas");
        menu(d, "menu.expenses", "Gastos");
        menu(d, "menu.catalogs", "Gestión de productos");
        menu(d, "menu.catalogs.cylinders", "Cilindros (menú)");
        menu(d, "menu.catalogs.products", "Productos (menú)");
        menu(d, "menu.inventory", "Gestión de inventarios");
        menu(d, "menu.inventory.cylinders", "Inventario de helados (menú)");
        menu(d, "menu.inventory.products", "Inventario de productos (menú)");
        menu(d, "menu.reports", "Reportería");
        menu(d, "menu.reports.sales", "Reporte de ventas (menú)");
        menu(d, "menu.reports.sales-trend", "Tendencia de ventas (menú)");
        menu(d, "menu.reports.balance", "Balance mensual (menú)");
        menu(d, "menu.reports.inventory-products", "Inventario de productos - reporte (menú)");
        menu(d, "menu.reports.inventory-cylinders", "Inventario de helados - reporte (menú)");
        menu(d, "menu.reports.cylinder-balls", "Bolas por cilindro (menú)");
        menu(d, "menu.reports.orders.products", "Pedido de productos (menú)");
        menu(d, "menu.reports.orders.ice-creams", "Pedido de helados (menú)");
        menu(d, "menu.reports.orders.overview", "Consulta de pedidos (menú)");
        menu(d, "menu.users", "Usuarios (menú)");
        menu(d, "menu.roles", "Roles y permisos (menú)");
        menu(d, "menu.settings", "Configuración (menú)");

        // ===== Pantallas =====
        screen(d, "screen.dashboard", "Pantalla Dashboard");
        screen(d, "screen.sales.create", "Pantalla Registrar Venta");
        screen(d, "screen.sales.history", "Pantalla Ventas");
        screen(d, "screen.expenses", "Pantalla Gastos");
        screen(d, "screen.cylinders", "Pantalla Cilindros");
        screen(d, "screen.products", "Pantalla Productos");
        screen(d, "screen.cylinder-inventory", "Pantalla Inventario de helados");
        screen(d, "screen.product-inventory", "Pantalla Inventario de productos");
        screen(d, "screen.users", "Pantalla Usuarios");
        screen(d, "screen.roles", "Pantalla Roles y permisos");
        screen(d, "screen.settings", "Pantalla Configuración");
        screen(d, "screen.reports.sales", "Pantalla Reporte de ventas");
        screen(d, "screen.reports.sales-trend", "Pantalla Tendencia de ventas");
        screen(d, "screen.reports.balance", "Pantalla Balance mensual");
        screen(d, "screen.reports.inventory-products", "Pantalla Reporte de inventario de productos");
        screen(d, "screen.reports.inventory-cylinders", "Pantalla Reporte de inventario de helados");
        screen(d, "screen.reports.cylinder-balls", "Pantalla Reporte de bolas por cilindro");
        screen(d, "screen.reports.orders.products", "Pantalla Pedido de productos");
        screen(d, "screen.reports.orders.ice-creams", "Pantalla Pedido de helados");
        screen(d, "screen.reports.orders.overview", "Pantalla Consulta de pedidos");

        // ===== Ventas =====
        add(d, "sales.create", "Registrar venta", "Ventas", "Crear nuevas ventas desde el punto de venta");
        add(d, "sales.history.view", "Consultar ventas", "Ventas", "Ver el historial y detalle de ventas");
        add(d, "sales.update", "Editar venta", "Ventas", "Corregir pagos, artículos y cantidades de una venta");
        add(d, "sales.delete", "Eliminar venta", "Ventas", "Eliminar ventas y restaurar inventario");
        add(d, "sales.inventory.view", "Consultar inventario para venta", "Ventas", "Consultar productos y cilindros disponibles al registrar una venta");
        add(d, "sales.kpis.view", "Ver KPIs de ventas", "Ventas", "Ver los indicadores KPI de la pantalla de ventas");

        // ===== Gastos =====
        add(d, "expenses.view", "Consultar gastos", "Gastos", "Ver el listado de gastos");
        add(d, "expenses.create", "Registrar gasto", "Gastos", "Registrar nuevos gastos");
        add(d, "expenses.update", "Editar gasto", "Gastos", "Editar gastos existentes");
        add(d, "expenses.delete", "Eliminar gasto", "Gastos", "Eliminar gastos");
        add(d, "expenses.date.manage", "Definir fecha de gasto", "Gastos", "Permite indicar una fecha distinta a la actual al registrar gastos");
        add(d, "expenses.kpis.view", "Ver KPIs de gastos", "Gastos", "Ver los indicadores KPI de la pantalla de gastos");

        // ===== Catálogo de cilindros =====
        crud(d, "cylinders", "Catálogo de cilindros", "cilindro", "cilindros");

        // ===== Catálogo de productos =====
        crud(d, "products", "Catálogo de productos", "producto", "productos");

        // ===== Inventario de helados =====
        crud(d, "cylinder-inventory", "Inventario de helados", "inventario de helado", "inventarios de helados");

        // ===== Inventario de productos =====
        crud(d, "product-inventory", "Inventario de productos", "inventario de producto", "inventarios de productos");

        // ===== Usuarios =====
        crud(d, "users", "Usuarios", "usuario", "usuarios");

        // ===== Roles y permisos =====
        crud(d, "roles", "Roles y permisos", "rol", "roles");

        // ===== Configuración =====
        crud(d, "settings.branches", "Configuración - Sucursales", "sucursal", "sucursales");
        crud(d, "settings.categories", "Configuración - Categorías", "categoría", "categorías");
        crud(d, "settings.product-statuses", "Configuración - Estados de producto", "estado de producto", "estados de producto");
        crud(d, "settings.cylinder-types", "Configuración - Tipos de cilindro", "tipo de cilindro", "tipos de cilindro");
        crud(d, "settings.product-extras", "Configuración - Productos extras", "producto extra", "productos extras");
        add(d, "settings.thresholds.view", "Consultar umbrales de inventario", "Configuración", "Ver mínimos de stock y alertas de cilindro");
        add(d, "settings.thresholds.update", "Editar umbrales de inventario", "Configuración", "Actualizar mínimos de stock y alertas de cilindro");
        add(d, "settings.branding.view", "Consultar personalización de marca", "Configuración", "Ver nombre, imágenes y color primario del sistema");
        add(d, "settings.branding.update", "Editar personalización de marca", "Configuración", "Cambiar nombre, íconos, título de pestaña y color primario del sistema");

        // ===== Reportería =====
        add(d, "reports.sales.view", "Reporte de ventas", "Reportería", "Consultar reporte de ventas y su total");
        add(d, "reports.sales-trend.view", "Tendencia de ventas", "Reportería", "Consultar tendencia de ventas");
        add(d, "reports.balance.view", "Balance mensual", "Reportería", "Consultar reporte de balance");
        add(d, "reports.inventory-products.view", "Reporte de inventario de productos", "Reportería", "Consultar reporte de inventario de productos");
        add(d, "reports.inventory-cylinders.view", "Reporte de inventario de helados", "Reportería", "Consultar reporte de inventario de helados");
        add(d, "reports.cylinder-balls.view", "Reporte de bolas por cilindro", "Reportería", "Consultar bolas vendidas por cilindro y sabor");

        // ===== Pedidos =====
        add(d, "purchase-orders.products.view", "Consultar pedidos de productos", "Pedidos", "Ver pedidos de productos");
        add(d, "purchase-orders.products.create", "Crear pedidos de productos", "Pedidos", "Crear reportes de pedido de productos");
        add(d, "purchase-orders.products.update", "Editar pedidos de productos", "Pedidos", "Actualizar reportes de pedido de productos");
        add(d, "purchase-orders.ice-creams.view", "Consultar pedidos de helados", "Pedidos", "Ver pedidos de helados");
        add(d, "purchase-orders.ice-creams.create", "Crear pedidos de helados", "Pedidos", "Crear reportes de pedido de helados");
        add(d, "purchase-orders.ice-creams.update", "Editar pedidos de helados", "Pedidos", "Actualizar reportes de pedido de helados");
        add(d, "purchase-orders.overview.view", "Consulta de pedidos", "Pedidos", "Ver la consulta general de pedidos");

        // ===== Auditoría =====
        add(d, "audit.view", "Consultar auditoría", "Auditoría", "Ver eventos de auditoría de los registros");

        return List.copyOf(d);
    }

    private static void menu(List<Definition> d, String code, String label) {
        add(d, code, "Menú " + label, "Menú", "Mostrar la opción \"" + label + "\" en el menú de navegación");
    }

    private static void screen(List<Definition> d, String code, String label) {
        add(d, code, label, "Pantallas", "Permitir el acceso a " + label.toLowerCase());
    }

    private static void crud(List<Definition> d, String prefix, String category, String singular, String plural) {
        add(d, prefix + ".view", "Consultar " + plural, category, "Ver " + plural);
        add(d, prefix + ".create", "Crear " + singular, category, "Registrar " + plural);
        add(d, prefix + ".update", "Editar " + singular, category, "Actualizar " + plural);
        add(d, prefix + ".delete", "Eliminar " + singular, category, "Eliminar " + plural);
    }

    private static void add(List<Definition> d, String code, String name, String category, String description) {
        d.add(new Definition(code, name, category, description));
    }
}
