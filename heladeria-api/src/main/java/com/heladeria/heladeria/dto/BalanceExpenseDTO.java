package com.heladeria.heladeria.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record BalanceExpenseDTO(
        Long id,
        String descripcion,
        BigDecimal amount,
        String typeExpense,
        String classification,
        LocalDate expenseDate,
        LocalDateTime createdAt,
        String branchName
) {}
