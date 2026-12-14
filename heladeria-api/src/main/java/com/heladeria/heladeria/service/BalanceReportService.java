package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.BalanceReportDTO;

import java.time.LocalDate;

public interface BalanceReportService {
    public BalanceReportDTO getBalance(LocalDate startDate, LocalDate endDate, Long branchId, boolean includeFixedExpenses);
}
