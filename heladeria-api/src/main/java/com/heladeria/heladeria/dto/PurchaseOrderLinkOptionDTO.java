package com.heladeria.heladeria.dto;

public record PurchaseOrderLinkOptionDTO(
        Long id,
        String title,
        String code,
        Long linkedOrderId
) {}
