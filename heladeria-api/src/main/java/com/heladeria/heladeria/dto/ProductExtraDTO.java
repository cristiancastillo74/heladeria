package com.heladeria.heladeria.dto;

import com.heladeria.heladeria.model.ProductExtra;

public record ProductExtraDTO(
        Long id,
        Long iceCreamProductId,
        String iceCreamName,
        String iceCreamCode,
        Long extraProductId,
        String extraName,
        String extraCode,
        Integer quantity
) {
    public static ProductExtraDTO from(ProductExtra value) {
        return new ProductExtraDTO(
                value.getId(),
                value.getIceCreamProduct() == null ? null : value.getIceCreamProduct().getId(),
                value.getIceCreamProduct() == null ? null : value.getIceCreamProduct().getName(),
                value.getIceCreamProduct() == null ? null : value.getIceCreamProduct().getCode(),
                value.getExtraProduct() == null ? null : value.getExtraProduct().getId(),
                value.getExtraProduct() == null ? null : value.getExtraProduct().getName(),
                value.getExtraProduct() == null ? null : value.getExtraProduct().getCode(),
                value.getQuantity()
        );
    }
}
