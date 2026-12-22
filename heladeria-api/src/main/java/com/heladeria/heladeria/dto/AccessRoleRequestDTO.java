package com.heladeria.heladeria.dto;

import jakarta.validation.constraints.NotBlank;
import java.util.List;

public record AccessRoleRequestDTO(
        @NotBlank String code,
        @NotBlank String name,
        String description,
        Boolean allBranches,
        List<String> permissionCodes
) {}
