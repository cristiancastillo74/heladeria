package com.heladeria.heladeria.dto;

import java.math.BigDecimal;
import java.util.List;

public record UserResponseDTO(
        Long id,
        String firstName,
        String lastName,
        String dui,
        String phone,
        String address,
        BigDecimal salary,
        String workDays,
        String username,
        String role,
        List<RoleSummaryDTO> roles,
        List<String> permissions,
        boolean allBranches,
        Long branchId,
        String branchName,
        boolean canViewInventory
) {}
