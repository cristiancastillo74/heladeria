package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.RoleSummaryDTO;
import com.heladeria.heladeria.dto.UserManagementRequestDTO;
import com.heladeria.heladeria.dto.UserResponseDTO;
import com.heladeria.heladeria.model.AccessRole;
import com.heladeria.heladeria.model.Branch;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.AccessRoleRepository;
import com.heladeria.heladeria.repository.BranchRepository;
import com.heladeria.heladeria.repository.UserRepository;
import com.heladeria.heladeria.security.UserAccessService;
import jakarta.validation.Valid;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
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
@RequestMapping("/api/users")
public class UserManagementController {
    private final UserRepository userRepository;
    private final BranchRepository branchRepository;
    private final AccessRoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;
    private final UserAccessService accessService;

    public UserManagementController(
            UserRepository userRepository,
            BranchRepository branchRepository,
            AccessRoleRepository roleRepository,
            PasswordEncoder passwordEncoder,
            UserAccessService accessService) {
        this.userRepository = userRepository;
        this.branchRepository = branchRepository;
        this.roleRepository = roleRepository;
        this.passwordEncoder = passwordEncoder;
        this.accessService = accessService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('users.view')")
    public List<UserResponseDTO> listUsers(Authentication authentication) {
        User actor = accessService.actor(authentication);
        List<User> users;
        if (accessService.hasAllBranches(actor)) {
            users = userRepository.findAll();
        } else {
            users = userRepository.findByBranch_Id(requireActorBranch(actor).getId()).stream()
                    .filter(user -> isManageableBy(actor, user))
                    .toList();
        }
        return users.stream().map(this::toResponse).toList();
    }

    @GetMapping("/roles")
    @PreAuthorize("hasAnyAuthority('users.view','users.create','users.update')")
    public List<RoleSummaryDTO> listAssignableRoles(Authentication authentication) {
        User actor = accessService.actor(authentication);
        Set<String> actorPermissions = accessService.permissions(actor);
        boolean allBranches = accessService.hasAllBranches(actor);
        return roleRepository.findAllByOrderByNameAsc().stream()
                .filter(role -> allBranches || isRoleAssignableBy(role, actorPermissions))
                .map(this::toRoleSummary)
                .toList();
    }

    @PostMapping
    @PreAuthorize("hasAuthority('users.create')")
    public UserResponseDTO createUser(
            @Valid @RequestBody UserManagementRequestDTO request,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        if (request.password() == null || request.password().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La contraseña es obligatoria");
        }
        if (userRepository.existsByUsername(request.username())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "El nombre de usuario ya existe");
        }

        Set<AccessRole> roles = resolveRoles(request);
        ensureAssignableRoles(actor, roles);

        User user = new User();
        applyRequest(user, request, roles, resolveBranch(actor, roles, request.branchId()));
        user.setPassword(passwordEncoder.encode(request.password()));
        return toResponse(userRepository.save(user));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('users.update')")
    public UserResponseDTO updateUser(
            @PathVariable Long id,
            @Valid @RequestBody UserManagementRequestDTO request,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));
        ensureManageable(actor, user);

        userRepository.findByUsername(request.username()).ifPresent(existing -> {
            if (!existing.getIdUser().equals(id)) {
                throw new ResponseStatusException(HttpStatus.CONFLICT, "El nombre de usuario ya existe");
            }
        });

        Set<AccessRole> roles = resolveRoles(request);
        ensureAssignableRoles(actor, roles);

        if (user.getIdUser().equals(actor.getIdUser()) && !sameRoles(user.getRoles(), roles)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No puedes cambiar tus propios roles");
        }

        applyRequest(user, request, roles, resolveBranch(actor, roles, request.branchId()));
        if (request.password() != null && !request.password().isBlank()) {
            user.setPassword(passwordEncoder.encode(request.password()));
        }
        return toResponse(userRepository.save(user));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('users.delete')")
    public void deleteUser(@PathVariable Long id, Authentication authentication) {
        User actor = accessService.actor(authentication);
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Usuario no encontrado"));
        if (user.getIdUser().equals(actor.getIdUser())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "No puedes eliminar tu propio usuario");
        }
        ensureManageable(actor, user);
        try {
            userRepository.delete(user);
            userRepository.flush();
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "No se puede eliminar este usuario porque tiene registros asociados."
            );
        }
    }

    private Branch requireActorBranch(User actor) {
        if (actor.getBranch() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "El usuario administrador no tiene sucursal asignada");
        }
        return actor.getBranch();
    }

    private boolean isRoleAssignableBy(AccessRole role, Set<String> actorPermissions) {
        if (role.isAllBranches()) return false;
        if (role.getPermissions() == null) return true;
        return role.getPermissions().stream().allMatch(permission -> actorPermissions.contains(permission.getCode()));
    }

    private void ensureManageable(User actor, User target) {
        if (accessService.hasAllBranches(actor)) return;
        Branch branch = requireActorBranch(actor);
        if (!isManageableBy(actor, target)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Solo puedes administrar usuarios de tu sucursal con roles que puedas asignar");
        }
    }

    private boolean isManageableBy(User actor, User target) {
        if (accessService.hasAllBranches(actor)) return true;
        Branch branch = actor.getBranch();
        if (branch == null || target.getBranch() == null
                || !target.getBranch().getId().equals(branch.getId())) {
            return false;
        }
        if (target.getRoles() == null || target.getRoles().isEmpty()) return false;
        Set<String> actorPermissions = accessService.permissions(actor);
        return target.getRoles().stream()
                .filter(role -> role != null)
                .allMatch(role -> isRoleAssignableBy(role, actorPermissions));
    }

    private void ensureAssignableRoles(User actor, Set<AccessRole> roles) {
        if (accessService.hasAllBranches(actor)) return;
        Set<String> actorPermissions = accessService.permissions(actor);
        for (AccessRole role : roles) {
            if (role.isAllBranches() || !isRoleAssignableBy(role, actorPermissions)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                        "No puedes asignar un rol con permisos que no posees o con alcance global");
            }
        }
    }

    private Set<AccessRole> resolveRoles(UserManagementRequestDTO request) {
        Map<Long, AccessRole> selected = new LinkedHashMap<>();
        if (request.roleIds() != null && !request.roleIds().isEmpty()) {
            for (Long roleId : request.roleIds()) {
                if (roleId == null) continue;
                AccessRole role = roleRepository.findById(roleId)
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rol no encontrado"));
                selected.put(role.getId(), role);
            }
        } else if (request.role() != null && !request.role().isBlank()) {
            AccessRole role = roleRepository.findByCodeIgnoreCase(request.role().trim())
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Rol no válido"));
            selected.put(role.getId(), role);
        }
        if (selected.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona al menos un rol");
        }
        return new HashSet<>(selected.values());
    }

    private Branch resolveBranch(User actor, Set<AccessRole> roles, Long requestedBranchId) {
        if (!accessService.hasAllBranches(actor)) {
            return requireActorBranch(actor);
        }
        boolean includesGlobalRole = roles.stream().anyMatch(AccessRole::isAllBranches);
        if (requestedBranchId == null) {
            if (includesGlobalRole) return null;
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona una sucursal para este usuario");
        }
        return branchRepository.findById(requestedBranchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sucursal no encontrada"));
    }

    private boolean sameRoles(Set<AccessRole> current, Set<AccessRole> next) {
        Set<Long> currentIds = current == null ? Set.of()
                : current.stream().filter(role -> role != null).map(AccessRole::getId).collect(Collectors.toSet());
        Set<Long> nextIds = next.stream().map(AccessRole::getId).collect(Collectors.toSet());
        return currentIds.equals(nextIds);
    }

    private void applyRequest(User user, UserManagementRequestDTO request, Set<AccessRole> roles, Branch branch) {
        user.setFirstName(request.firstName().trim());
        user.setLastName(request.lastName().trim());
        user.setDui(request.dui());
        user.setPhone(request.phone());
        user.setAddress(request.address());
        user.setSalary(request.salary());
        user.setWorkDays(request.workDays());
        user.setUsername(request.username().trim());
        user.setRoles(new HashSet<>(roles));
        user.setBranch(branch);
        user.setCanViewInventory(false);
    }

    private List<AccessRole> sortedRoles(User user) {
        if (user.getRoles() == null) return List.of();
        return user.getRoles().stream()
                .filter(role -> role != null)
                .sorted(Comparator.comparing(AccessRole::getName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private RoleSummaryDTO toRoleSummary(AccessRole role) {
        return new RoleSummaryDTO(
                role.getId(), role.getCode(), role.getName(), role.getDescription(),
                role.isAllBranches(), role.isSystemRole());
    }

    private UserResponseDTO toResponse(User user) {
        List<AccessRole> roles = sortedRoles(user);
        List<RoleSummaryDTO> roleSummaries = roles.stream().map(this::toRoleSummary).toList();
        List<String> permissions = new ArrayList<>(accessService.permissions(user));
        String primaryRole = roles.stream().filter(AccessRole::isAllBranches).findFirst()
                .or(() -> roles.stream().findFirst())
                .map(AccessRole::getCode)
                .orElse(null);
        return new UserResponseDTO(
                user.getIdUser(), user.getFirstName(), user.getLastName(), user.getDui(),
                user.getPhone(), user.getAddress(), user.getSalary(), user.getWorkDays(),
                user.getUsername(), primaryRole, roleSummaries, permissions,
                accessService.hasAllBranches(user),
                user.getBranch() == null ? null : user.getBranch().getId(),
                user.getBranch() == null ? null : user.getBranch().getName(),
                user.isCanViewInventory());
    }
}
