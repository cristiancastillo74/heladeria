package com.heladeria.heladeria.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;

public record ProductExtraRequestDTO(
        @NotNull Long iceCreamProductId,
        @NotNull Long extraProductId,
        @NotNull @Min(1) Integer quantity
) {}
