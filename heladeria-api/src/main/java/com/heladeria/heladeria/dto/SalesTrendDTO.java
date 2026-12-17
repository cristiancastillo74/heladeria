package com.heladeria.heladeria.dto;

import java.math.BigDecimal;
import java.util.List;

public record SalesTrendDTO(
        List<SalesTrendPointDTO> dailySales,
        BigDecimal totalSales,
        Long salesCount
) {}