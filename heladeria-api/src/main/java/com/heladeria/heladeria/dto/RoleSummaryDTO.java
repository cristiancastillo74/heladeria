package com.heladeria.heladeria.dto;

public record RoleSummaryDTO(
        Long id,
        String code,
        String name,
        String description,
        boolean allBranches,
        boolean systemRole
) {}
