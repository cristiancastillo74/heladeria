package com.heladeria.heladeria.dto;

public record PermissionDTO(
        Long id,
        String code,
        String name,
        String category,
        String description
) {}
