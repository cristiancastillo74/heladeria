package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.BranchRepository;
import com.heladeria.heladeria.repository.UserRepository;
import com.heladeria.heladeria.security.UserAccessService;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/branches")
public class BranchOptionsController {
    private final BranchRepository branchRepository;
    private final UserRepository userRepository;
    private final UserAccessService accessService;

    public BranchOptionsController(
            BranchRepository branchRepository,
            UserRepository userRepository,
            UserAccessService accessService) {
        this.branchRepository = branchRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
    }

    @GetMapping
    public List<com.heladeria.heladeria.dto.BranchOptionDTO> listBranches(Authentication authentication) {
        User user = accessService.actor(authentication);
        if (accessService.hasAllBranches(user)) {
            return branchRepository.findAll().stream()
                    .map(branch -> new com.heladeria.heladeria.dto.BranchOptionDTO(branch.getId(), branch.getName()))
                    .toList();
        }
        if (user.getBranch() == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes una sucursal asignada");
        }
        return List.of(new com.heladeria.heladeria.dto.BranchOptionDTO(
                user.getBranch().getId(), user.getBranch().getName()));
    }
}
