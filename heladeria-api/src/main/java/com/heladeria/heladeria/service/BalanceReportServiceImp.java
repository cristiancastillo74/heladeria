package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.BalanceReportDTO;
import com.heladeria.heladeria.model.TypeExpense;
import com.heladeria.heladeria.repository.ExpenseRepository;
import com.heladeria.heladeria.repository.SaleItemRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;

@Service
public class BalanceReportServiceImp implements BalanceReportService{

    @Autowired
    private SaleItemRepository saleItemRepository;
    @Autowired
    private ExpenseRepository expenseRepository;

    public BalanceReportDTO getBalance(LocalDate startDate, LocalDate endDate, Long branchId, boolean includeFixedExpenses) {
        LocalDateTime startDateTime = startDate.atStartOfDay();
        LocalDateTime endDateTime = endDate.plusDays(1).atStartOfDay();
        BigDecimal totalSales       = saleItemRepository.getTotalSalesAmount(startDateTime, endDateTime, branchId);
        BigDecimal cardSales        = saleItemRepository.getTotalCardSalesAmount(startDateTime, endDateTime, branchId);
        BigDecimal allExpenses = expenseRepository.getTotalExpenses(
            startDate, endDate, startDateTime, endDateTime, branchId);
        BigDecimal fixedExpenses = expenseRepository.getTotalExpensesByTypeExpense(
            TypeExpense.GASTO_FIJO, startDate, endDate, startDateTime, endDateTime, branchId);
        BigDecimal variableExpenses = expenseRepository.getTotalExpensesByTypeExpense(
            TypeExpense.GASTO_VARIABLE, startDate, endDate, startDateTime, endDateTime, branchId);

        if (totalSales       == null) totalSales        = BigDecimal.ZERO;
        if (cardSales        == null) cardSales         = BigDecimal.ZERO;
        BigDecimal cashSales = totalSales.subtract(cardSales);
        if (allExpenses      == null) allExpenses       = BigDecimal.ZERO;
        if (fixedExpenses    == null) fixedExpenses     = BigDecimal.ZERO;
        if (variableExpenses == null) variableExpenses  = BigDecimal.ZERO;

        BigDecimal totalExpenses = includeFixedExpenses
                ? allExpenses
                : allExpenses.subtract(fixedExpenses);
        BigDecimal netBalance = totalSales.subtract(totalExpenses);

        return new BalanceReportDTO(totalSales, cardSales, cashSales, totalExpenses, netBalance, fixedExpenses, variableExpenses);
    }
}
