package com.heladeria.heladeria.dto;

import com.heladeria.heladeria.model.PurchaseOrderType;
import java.time.LocalDateTime;
import java.util.List;

public record PurchaseOrderResponseDTO(
        Long id,
        PurchaseOrderType type,
        String title,
        String code,
        Long branchId,
        String branchName,
        boolean includePrices,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        String createdBy,
        boolean inventoryApplied,
        LocalDateTime inventoryAppliedAt,
        String inventoryAppliedBy,
        Long linkedOrderId,
        PurchaseOrderType linkedOrderType,
        String linkedOrderTitle,
        String linkedOrderCode,
        List<PurchaseOrderItemResponseDTO> items
) {}