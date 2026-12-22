package com.heladeria.heladeria.security;

import com.heladeria.heladeria.model.Branch;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.UserRepository;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

@Service
public class UserAccessService {

    private final UserRepository userRepository;

    public UserAccessService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    public User actor(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
        }
        return userRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
    }

    public Set<String> permissions(User user) {
        if (user == null || user.getRoles() == null) return Set.of();
        return user.getRoles().stream()
                .filter(role -> role != null && role.getPermissions() != null)
                .flatMap(role -> role.getPermissions().stream())
                .map(permission -> permission.getCode())
                .collect(Collectors.toCollection(java.util.TreeSet::new));
    }

    public Set<String> permissionCodes(User user) {
        return permissions(user);
    }

    public boolean hasPermission(User user, String permissionCode) {
        return permissions(user).contains(permissionCode);
    }

    public boolean hasAnyPermission(User user, String... permissionCodes) {
        Set<String> permissions = permissions(user);
        return Arrays.stream(permissionCodes).anyMatch(permissions::contains);
    }

    public boolean hasAllBranches(User user) {
        if (user == null || user.getRoles() == null) return false;
        return user.getRoles().stream().anyMatch(role -> role != null && role.isAllBranches());
    }

    public void requirePermission(User user, String permissionCode) {
        if (!hasPermission(user, permissionCode)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No tienes permiso para realizar esta acción (" + permissionCode + ")"
            );
        }
    }

    public void requireAnyPermission(User user, String... permissionCodes) {
        if (!hasAnyPermission(user, permissionCodes)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "No tienes permiso para realizar esta acción"
            );
        }
    }

    public Branch requireAssignedBranch(User user) {
        if (user.getBranch() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tu usuario no tiene sucursal asignada");
        }
        return user.getBranch();
    }

    /**
     * Devuelve la sucursal que el usuario puede consultar.
     * Si el usuario tiene alcance de todas las sucursales se respeta el valor solicitado (puede ser null = todas);
     * de lo contrario se fuerza su sucursal asignada.
     */
    public Long resolveBranchScope(User actor, Long requestedBranchId) {
        if (hasAllBranches(actor)) {
            return requestedBranchId;
        }
        Branch branch = requireAssignedBranch(actor);
        if (requestedBranchId != null && !branch.getId().equals(requestedBranchId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes consultar información de otra sucursal");
        }
        return branch.getId();
    }

    public Set<String> allPermissionCodes() {
        return new HashSet<>(PermissionCatalog.definitions().stream()
                .map(PermissionCatalog.Definition::code)
                .toList());
    }
}
