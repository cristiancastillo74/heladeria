package com.heladeria.heladeria.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record SalesStatsDTO(
        BigDecimal totalSales,
        Long salesCount,
        Long lastSaleId,
        LocalDateTime lastSaleAt,
        BigDecimal lastSaleAmount,
        String topProduct,
        Long topProductQuantity,
        String topFlavor,
        Long topFlavorBalls,
        String leastFlavor,
        Long leastFlavorBalls
) {}
