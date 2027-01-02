package com.heladeria.heladeria.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record BalanceSaleDTO(
        Long id,
        LocalDateTime createdAt,
        String username,
        String branchName,
        Integer itemCount,
        BigDecimal totalAmount,
        BigDecimal paymentAmount,
        BigDecimal changeAmount,
        Boolean cardPayment,
        Boolean transferPayment
) {}
