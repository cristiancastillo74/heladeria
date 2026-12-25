package com.heladeria.heladeria.dto;

public record SaleFlavorDetailDTO(
        Long cylinderId,
        Long cylinderInventoryId,
        String flavor,
        Integer balls
) {}
