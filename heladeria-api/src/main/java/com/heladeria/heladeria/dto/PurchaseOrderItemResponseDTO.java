package com.heladeria.heladeria.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PurchaseOrderItemResponseDTO(
        Long itemId,
        String name,
        Double currentStock,
        String unit,
        BigDecimal quantity,
        BigDecimal unitPrice,
        Long lineId,
        boolean inventoryApplied,
        LocalDateTime inventoryAppliedAt,
        Double liveStock,
        Double resultingStock
) {}