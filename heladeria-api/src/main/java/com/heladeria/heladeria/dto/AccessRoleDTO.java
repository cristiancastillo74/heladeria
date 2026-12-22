package com.heladeria.heladeria.dto;

import java.util.List;

public record AccessRoleDTO(
        Long id,
        String code,
        String name,
        String description,
        boolean allBranches,
        boolean systemRole,
        List<String> permissionCodes,
        List<PermissionDTO> permissions,
        long userCount
) {}
