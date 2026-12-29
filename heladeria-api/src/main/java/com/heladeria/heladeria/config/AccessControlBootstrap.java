package com.heladeria.heladeria.config;

import com.heladeria.heladeria.model.AccessRole;
import com.heladeria.heladeria.model.Permission;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.AccessRoleRepository;
import com.heladeria.heladeria.repository.PermissionRepository;
import com.heladeria.heladeria.repository.UserRepository;
import com.heladeria.heladeria.security.PermissionCatalog;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;

@Configuration
public class AccessControlBootstrap {

    private static final Logger log = LoggerFactory.getLogger(AccessControlBootstrap.class);

    @Bean
    CommandLineRunner initializeAccessControl(
            PermissionRepository permissionRepository,
            AccessRoleRepository roleRepository,
            UserRepository userRepository,
            JdbcTemplate jdbcTemplate) {
        return args -> {
            seedPermissions(permissionRepository);
            seedRoles(roleRepository, permissionRepository);
            migrateLegacyUserRoles(userRepository, roleRepository, jdbcTemplate);
        };
    }

    private void seedPermissions(PermissionRepository permissionRepository) {
        for (PermissionCatalog.Definition definition : PermissionCatalog.definitions()) {
            Permission permission = permissionRepository.findByCode(definition.code()).orElseGet(Permission::new);
            permission.setCode(definition.code());
            permission.setName(definition.name());
            permission.setCategory(definition.category());
            permission.setDescription(definition.description());
            permissionRepository.save(permission);
        }
    }

    private void seedRoles(AccessRoleRepository roleRepository, PermissionRepository permissionRepository) {
        Map<String, Permission> permissionsByCode = permissionRepository.findAll().stream()
                .collect(Collectors.toMap(Permission::getCode, permission -> permission, (a, b) -> a));

        // ADMIN_GLOBAL siempre conserva todos los permisos y alcance global.
        AccessRole adminGlobal = roleRepository.findByCodeIgnoreCase("ADMIN_GLOBAL").orElseGet(AccessRole::new);
        adminGlobal.setCode("ADMIN_GLOBAL");
        adminGlobal.setName("Administrador global");
        adminGlobal.setDescription("Acceso completo al sistema y a todas las sucursales");
        adminGlobal.setAllBranches(true);
        adminGlobal.setSystemRole(true);
        adminGlobal.setPermissions(new HashSet<>(permissionsByCode.values()));
        roleRepository.save(adminGlobal);

        Set<String> adminBranchCodes = new LinkedHashSet<>(Set.of(
                "menu.sales.create", "menu.sales.history", "menu.expenses",
                "menu.catalogs", "menu.catalogs.cylinders", "menu.catalogs.products",
                "menu.inventory", "menu.inventory.cylinders", "menu.inventory.products",
                "menu.users",
                "screen.sales.create", "screen.sales.history", "screen.expenses",
                "screen.cylinders", "screen.products", "screen.cylinder-inventory",
                "screen.product-inventory", "screen.users",
                "sales.create", "sales.history.view", "sales.inventory.view", "sales.kpis.view",
                "expenses.view", "expenses.create", "expenses.update", "expenses.delete", "expenses.date.manage", "expenses.kpis.view",
                "cylinders.view", "cylinders.create", "cylinders.update", "cylinders.delete",
                "products.view", "products.create", "products.update", "products.delete",
                "cylinder-inventory.view", "cylinder-inventory.create",
                "cylinder-inventory.update", "cylinder-inventory.delete",
                "product-inventory.view", "product-inventory.create",
                "product-inventory.update", "product-inventory.delete",
                "users.view", "users.create", "users.update", "users.delete",
                "audit.view"
        ));
        createSystemRoleIfMissing(roleRepository, roleRepository.findByCodeIgnoreCase("ADMIN_BRANCH")
                        .orElseGet(AccessRole::new),
                "ADMIN_BRANCH", "Administrador de sucursal",
                "Gestiona la operación, inventarios y usuarios de su sucursal",
                false, adminBranchCodes, permissionsByCode);

        Set<String> employeeCodes = new LinkedHashSet<>(Set.of(
                "menu.sales.create", "menu.sales.history", "menu.expenses",
                "screen.sales.create", "screen.sales.history", "screen.expenses",
                "sales.create", "sales.history.view", "sales.inventory.view",
                "expenses.view", "expenses.create"
        ));
        createSystemRoleIfMissing(roleRepository, roleRepository.findByCodeIgnoreCase("EMPLOYEE")
                        .orElseGet(AccessRole::new),
                "EMPLOYEE", "Empleado",
                "Registra ventas, consulta sus ventas y registra gastos",
                false, employeeCodes, permissionsByCode);

        Set<String> employeeInventoryCodes = new LinkedHashSet<>(employeeCodes);
        employeeInventoryCodes.addAll(Set.of(
                "menu.inventory", "menu.inventory.cylinders", "menu.inventory.products",
                "screen.cylinder-inventory", "screen.product-inventory",
                "cylinder-inventory.view", "product-inventory.view"
        ));
        createSystemRoleIfMissing(roleRepository, roleRepository.findByCodeIgnoreCase("EMPLOYEE_INVENTORY")
                        .orElseGet(AccessRole::new),
                "EMPLOYEE_INVENTORY", "Empleado con consulta de inventario",
                "Empleado con acceso de solo lectura al inventario de su sucursal",
                false, employeeInventoryCodes, permissionsByCode);

        Set<String> kpiCodes = Set.of("expenses.kpis.view", "sales.kpis.view");
        ensureRolePermissions(roleRepository, "ADMIN_BRANCH", kpiCodes, permissionsByCode);
        ensureRolePermissions(roleRepository, "ADMIN", kpiCodes, permissionsByCode);
    }

    private void ensureRolePermissions(
            AccessRoleRepository roleRepository,
            String roleCode,
            Set<String> permissionCodes,
            Map<String, Permission> permissionsByCode) {
        roleRepository.findByCodeIgnoreCase(roleCode).ifPresent(role -> {
            Set<Permission> permissions = role.getPermissions() == null
                    ? new HashSet<>()
                    : new HashSet<>(role.getPermissions());
            Set<String> currentCodes = permissions.stream()
                    .map(Permission::getCode)
                    .collect(Collectors.toSet());
            boolean changed = false;
            for (String permissionCode : permissionCodes) {
                Permission permission = permissionsByCode.get(permissionCode);
                if (permission != null && !currentCodes.contains(permissionCode)) {
                    permissions.add(permission);
                    changed = true;
                }
            }
            if (changed) {
                role.setPermissions(permissions);
                roleRepository.save(role);
            }
        });
    }

    private void createSystemRoleIfMissing(
            AccessRoleRepository roleRepository,
            AccessRole role,
            String code,
            String name,
            String description,
            boolean allBranches,
            Set<String> permissionCodes,
            Map<String, Permission> permissionsByCode) {
        if (role.getId() != null) {
            return;
        }
        role.setCode(code);
        role.setName(name);
        role.setDescription(description);
        role.setAllBranches(allBranches);
        role.setSystemRole(true);
        Set<Permission> permissions = new HashSet<>();
        for (String permissionCode : permissionCodes) {
            Permission permission = permissionsByCode.get(permissionCode);
            if (permission != null) permissions.add(permission);
        }
        role.setPermissions(permissions);
        roleRepository.save(role);
    }

    private void migrateLegacyUserRoles(
            UserRepository userRepository,
            AccessRoleRepository roleRepository,
            JdbcTemplate jdbcTemplate) {
        try {
            java.util.List<Map<String, Object>> legacyUsers = jdbcTemplate.queryForList(
                    "SELECT id_user, `role`, can_view_inventory FROM `user` WHERE `role` IS NOT NULL"
            );
            for (Map<String, Object> row : legacyUsers) {
                Long userId = ((Number) row.get("id_user")).longValue();
                String legacyCode = row.get("role") == null ? null : String.valueOf(row.get("role"));
                boolean canViewInventory = isTruthy(row.get("can_view_inventory"));
                if (legacyCode != null && !legacyCode.isBlank()) {
                    User user = userRepository.findById(userId).orElse(null);
                    if (user != null && (user.getRoles() == null || user.getRoles().isEmpty())) {
                        String roleCode = "EMPLOYEE".equalsIgnoreCase(legacyCode) && canViewInventory
                                ? "EMPLOYEE_INVENTORY"
                                : legacyCode;
                        roleRepository.findByCodeIgnoreCase(roleCode).ifPresent(role -> {
                            user.getRoles().add(role);
                            user.setCanViewInventory(false);
                            userRepository.save(user);
                        });
                    }
                }
                jdbcTemplate.update("UPDATE `user` SET `role` = NULL, can_view_inventory = 0 WHERE id_user = ?", userId);
            }
        } catch (DataAccessException exception) {
            log.debug("No se migraron roles legados (la columna role no existe o ya fue migrada): {}",
                    exception.getMessage());
        }
    }

    private boolean isTruthy(Object value) {
        if (value == null) return false;
        if (value instanceof Boolean bool) return bool;
        if (value instanceof Number number) return number.intValue() != 0;
        String text = String.valueOf(value);
        return "1".equals(text) || "true".equalsIgnoreCase(text);
    }
}
