package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.AccessRoleDTO;
import com.heladeria.heladeria.dto.AccessRoleRequestDTO;
import com.heladeria.heladeria.dto.PermissionDTO;
import com.heladeria.heladeria.model.AccessRole;
import com.heladeria.heladeria.model.Permission;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.AccessRoleRepository;
import com.heladeria.heladeria.repository.PermissionRepository;
import com.heladeria.heladeria.repository.UserRepository;
import com.heladeria.heladeria.security.UserAccessService;
import jakarta.validation.Valid;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/roles")
public class AccessRoleController {

    private static final String ADMIN_GLOBAL_CODE = "ADMIN_GLOBAL";
    private static final java.util.regex.Pattern CODE_PATTERN = java.util.regex.Pattern.compile("^[A-Z][A-Z0-9_]*$");

    private final AccessRoleRepository roleRepository;
    private final PermissionRepository permissionRepository;
    private final UserRepository userRepository;
    private final UserAccessService accessService;

    public AccessRoleController(
            AccessRoleRepository roleRepository,
            PermissionRepository permissionRepository,
            UserRepository userRepository,
            UserAccessService accessService) {
        this.roleRepository = roleRepository;
        this.permissionRepository = permissionRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('roles.view')")
    public List<AccessRoleDTO> listRoles() {
        return roleRepository.findAllByOrderByNameAsc().stream().map(this::toDto).toList();
    }

    @GetMapping("/permissions")
    @PreAuthorize("hasAuthority('roles.view')")
    public List<PermissionDTO> listPermissions() {
        return permissionRepository.findAllByOrderByCategoryAscNameAsc().stream()
                .map(this::toPermissionDto)
                .toList();
    }

    @PostMapping
    @PreAuthorize("hasAuthority('roles.create')")
    public AccessRoleDTO createRole(
            @Valid @RequestBody AccessRoleRequestDTO request,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        String code = normalizeCode(request.code());
        if (roleRepository.existsByCodeIgnoreCase(code)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe un rol con ese código");
        }
        boolean allBranches = Boolean.TRUE.equals(request.allBranches());
        Set<Permission> permissions = resolvePermissions(request.permissionCodes());
        ensureCanGrant(actor, allBranches, permissions);

        AccessRole role = new AccessRole();
        role.setCode(code);
        role.setName(request.name().trim());
        role.setDescription(cleanDescription(request.description()));
        role.setAllBranches(allBranches);
        role.setSystemRole(false);
        role.setPermissions(permissions);
        return toDto(roleRepository.save(role));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('roles.update')")
    public AccessRoleDTO updateRole(
            @PathVariable Long id,
            @Valid @RequestBody AccessRoleRequestDTO request,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        AccessRole role = roleRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rol no encontrado"));
        if (ADMIN_GLOBAL_CODE.equalsIgnoreCase(role.getCode())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "El rol ADMIN_GLOBAL es administrado por el sistema y no puede modificarse");
        }
        ensureCanManageRole(actor, role);

        String code = normalizeCode(request.code());
        if (role.isSystemRole() && !role.getCode().equalsIgnoreCase(code)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El código de un rol del sistema no puede modificarse");
        }
        roleRepository.findByCodeIgnoreCase(code).ifPresent(existing -> {
            if (!existing.getId().equals(id)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "Ya existe un rol con ese código");
            }
        });

        boolean allBranches = Boolean.TRUE.equals(request.allBranches());
        Set<Permission> permissions = resolvePermissions(request.permissionCodes());
        ensureCanGrant(actor, allBranches, permissions);

        role.setCode(role.isSystemRole() ? role.getCode() : code);
        role.setName(request.name().trim());
        role.setDescription(cleanDescription(request.description()));
        role.setAllBranches(allBranches);
        role.setPermissions(permissions);
        return toDto(roleRepository.save(role));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('roles.delete')")
    public void deleteRole(@PathVariable Long id, Authentication authentication) {
        User actor = accessService.actor(authentication);
        AccessRole role = roleRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Rol no encontrado"));
        if (role.isSystemRole()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No se puede eliminar un rol del sistema");
        }
        ensureCanManageRole(actor, role);
        if (userRepository.existsByRoles_Id(id)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "El rol está asignado a uno o más usuarios. Reasígnalos antes de eliminarlo");
        }
        roleRepository.delete(role);
    }

    private void ensureCanManageRole(User actor, AccessRole role) {
        if (accessService.hasAllBranches(actor)) return;
        Set<String> actorPermissions = accessService.permissions(actor);
        boolean roleHasForbiddenPermission = role.getPermissions() != null && role.getPermissions().stream()
                .anyMatch(permission -> !actorPermissions.contains(permission.getCode()));
        if (role.isAllBranches() || roleHasForbiddenPermission) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "No puedes administrar un rol con alcance o permisos superiores a los tuyos");
        }
    }

    private void ensureCanGrant(User actor, boolean allBranches, Set<Permission> permissions) {
        if (accessService.hasAllBranches(actor)) return;
        if (allBranches) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Solo un usuario con alcance global puede crear roles con acceso a todas las sucursales");
        }
        Set<String> actorPermissions = accessService.permissions(actor);
        boolean grantsMissing = permissions.stream()
                .anyMatch(permission -> !actorPermissions.contains(permission.getCode()));
        if (grantsMissing) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "No puedes asignar permisos que no posees");
        }
    }

    private Set<Permission> resolvePermissions(List<String> permissionCodes) {
        if (permissionCodes == null || permissionCodes.isEmpty()) {
            return new HashSet<>();
        }
        Set<String> missing = new HashSet<>();
        Set<Permission> permissions = new HashSet<>();
        for (String code : permissionCodes) {
            if (code == null || code.isBlank()) continue;
            Permission permission = permissionRepository.findByCode(code.trim()).orElse(null);
            if (permission == null) {
                missing.add(code);
            } else {
                permissions.add(permission);
            }
        }
        if (!missing.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Permiso no encontrado: " + String.join(", ", missing));
        }
        return permissions;
    }

    private String normalizeCode(String rawCode) {
        String code = rawCode == null ? "" : rawCode.trim().toUpperCase(Locale.ROOT);
        if (!CODE_PATTERN.matcher(code).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El código debe iniciar con una letra y contener solo letras mayúsculas, números o guion bajo");
        }
        return code;
    }

    private String cleanDescription(String description) {
        return description == null ? null : description.trim();
    }

    private PermissionDTO toPermissionDto(Permission permission) {
        return new PermissionDTO(
                permission.getId(), permission.getCode(), permission.getName(),
                permission.getCategory(), permission.getDescription());
    }

    private AccessRoleDTO toDto(AccessRole role) {
        List<Permission> permissions = role.getPermissions() == null
                ? List.of()
                : role.getPermissions().stream()
                        .sorted(Comparator.comparing(Permission::getCategory, String.CASE_INSENSITIVE_ORDER)
                                .thenComparing(Permission::getName, String.CASE_INSENSITIVE_ORDER))
                        .toList();
        List<String> permissionCodes = permissions.stream().map(Permission::getCode).sorted().toList();
        List<PermissionDTO> permissionDtos = permissions.stream().map(this::toPermissionDto).toList();
        long userCount = userRepository.findByRoles_Id(role.getId()).size();
        return new AccessRoleDTO(
                role.getId(), role.getCode(), role.getName(), role.getDescription(),
                role.isAllBranches(), role.isSystemRole(),
                permissionCodes, permissionDtos, userCount);
    }
}
