package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.LoginRequestDTO;
import com.heladeria.heladeria.model.Branch;
import com.heladeria.heladeria.dto.RegisterRequestDTO;
import com.heladeria.heladeria.dto.RoleSummaryDTO;
import com.heladeria.heladeria.model.AccessRole;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.AccessRoleRepository;
import com.heladeria.heladeria.repository.BranchRepository;
import com.heladeria.heladeria.repository.UserRepository;
import com.heladeria.heladeria.security.JwtUtil;
import com.heladeria.heladeria.security.UserAccessService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private BranchRepository branchRepository;

    @Autowired
    private AccessRoleRepository roleRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private JwtUtil jwtUtil;

    @Autowired
    private UserAccessService accessService;

    @PostMapping("/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequestDTO request) {
        Optional<User> userOpt = userRepository.findByUsername(request.getUsername());

        if (userOpt.isEmpty()) {
            return ResponseEntity.status(401).body("Usuario no encontrado");
        }

        User user = userOpt.get();

        if (!passwordEncoder.matches(request.getPassword(), user.getPassword())) {
            return ResponseEntity.status(401).body("Contraseña incorrecta");
        }

        List<AccessRole> roles = sortedRoles(user);
        String primaryRole = primaryRoleCode(roles);
        String token = jwtUtil.generateToken(user.getUsername(), primaryRole);

        return ResponseEntity.ok(Map.of("token", token, "user", toUserData(user)));
    }

    @GetMapping("/me")
    public ResponseEntity<?> currentUser(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            return ResponseEntity.status(401).build();
        }
        Optional<User> userOpt = userRepository.findByUsername(authentication.getName());
        if (userOpt.isEmpty()) {
            return ResponseEntity.status(401).build();
        }
        return ResponseEntity.ok(toUserData(userOpt.get()));
    }

    @PostMapping("/register")
    @PreAuthorize("hasAuthority('users.create')")
    public ResponseEntity<?> register(@RequestBody RegisterRequestDTO dto, Authentication authentication) {
        User actor = accessService.actor(authentication);
        accessService.requirePermission(actor, "users.create");

        if (userRepository.findByUsername(dto.getUsername()).isPresent()) {
            return ResponseEntity.badRequest().body("El usuario ya existe");
        }

        AccessRole role = roleRepository.findByCodeIgnoreCase(dto.getRole() == null ? "" : dto.getRole())
                .orElse(null);
        if (role == null) {
            return ResponseEntity.badRequest().body("Rol no válido");
        }

        boolean actorHasAllBranches = accessService.hasAllBranches(actor);
        if (!actorHasAllBranches) {
            if (role.isAllBranches()) {
                return ResponseEntity.status(403).body("No puedes asignar un rol con alcance global");
            }
            Set<String> actorPermissions = accessService.permissions(actor);
            boolean grantsMissing = role.getPermissions() != null && role.getPermissions().stream()
                    .anyMatch(permission -> !actorPermissions.contains(permission.getCode()));
            if (grantsMissing) {
                return ResponseEntity.status(403).body("No puedes asignar permisos que no posees");
            }
        }

        Branch branch;
        if (!actorHasAllBranches) {
            if (actor.getBranch() == null) {
                return ResponseEntity.status(403).body("Tu usuario no tiene sucursal asignada");
            }
            branch = actor.getBranch();
        } else if (dto.getBranchId() == null) {
            if (!role.isAllBranches()) {
                return ResponseEntity.badRequest().body("Selecciona una sucursal para este rol");
            }
            branch = null;
        } else {
            branch = branchRepository.findById(dto.getBranchId()).orElse(null);
            if (branch == null) {
                return ResponseEntity.badRequest().body("Sucursal no encontrada");
            }
        }

        User user = new User();
        user.setFirstName(dto.getFirstName());
        user.setLastName(dto.getLastName());
        user.setDui(dto.getDui());
        user.setPhone(dto.getPhone());
        user.setAddress(dto.getAddress());
        user.setWorkDays(dto.getWorkDays());
        user.setSalary(dto.getSalary());
        user.setUsername(dto.getUsername());
        user.setPassword(passwordEncoder.encode(dto.getPassword()));
        user.setRoles(new HashSet<>(Set.of(role)));
        user.setBranch(branch);
        user.setCanViewInventory(false);

        userRepository.save(user);

        return ResponseEntity.ok("Usuario registrado correctamente");
    }

    private List<AccessRole> sortedRoles(User user) {
        if (user.getRoles() == null) return List.of();
        return user.getRoles().stream()
                .filter(role -> role != null)
                .sorted(Comparator.comparing(AccessRole::getCode, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private String primaryRoleCode(List<AccessRole> roles) {
        if (roles.isEmpty()) return "NO_ROLE";
        return roles.stream().filter(AccessRole::isAllBranches)
                .findFirst()
                .orElse(roles.get(0))
                .getCode();
    }

    private Map<String, Object> toUserData(User user) {
        Map<String, Object> branchData = null;
        if (user.getBranch() != null) {
            branchData = Map.of(
                    "id", user.getBranch().getId(),
                    "name", user.getBranch().getName()
            );
        }

        List<AccessRole> roles = sortedRoles(user);
        List<RoleSummaryDTO> roleSummaries = roles.stream()
                .map(role -> new RoleSummaryDTO(
                        role.getId(),
                        role.getCode(),
                        role.getName(),
                        role.getDescription(),
                        role.isAllBranches(),
                        role.isSystemRole()))
                .toList();

        List<String> permissions = new ArrayList<>(accessService.permissions(user));

        Map<String, Object> userData = new HashMap<>();
        userData.put("id", user.getIdUser());
        userData.put("username", user.getUsername());
        userData.put("firstName", user.getFirstName());
        userData.put("lastName", user.getLastName());
        userData.put("role", primaryRoleCode(roles));
        userData.put("roles", roleSummaries);
        userData.put("permissions", permissions);
        userData.put("allBranches", accessService.hasAllBranches(user));
        userData.put("branch", branchData);
        userData.put("canViewInventory", user.isCanViewInventory());
        return userData;
    }
}
