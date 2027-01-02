package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.BalanceExpenseDTO;
import com.heladeria.heladeria.dto.BalanceReportDTO;
import com.heladeria.heladeria.dto.BalanceSaleDTO;
import com.heladeria.heladeria.model.Expense;
import com.heladeria.heladeria.model.Sale;
import com.heladeria.heladeria.model.TypeExpense;
import com.heladeria.heladeria.repository.ExpenseRepository;
import com.heladeria.heladeria.repository.SaleItemRepository;
import com.heladeria.heladeria.repository.SaleRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Service
public class BalanceReportServiceImp implements BalanceReportService{

    @Autowired
    private SaleItemRepository saleItemRepository;
    @Autowired
    private SaleRepository saleRepository;
    @Autowired
    private ExpenseRepository expenseRepository;

    @Override
    @Transactional(readOnly = true)
    public BalanceReportDTO getBalance(LocalDate startDate, LocalDate endDate, Long branchId, boolean includeFixedExpenses) {
        LocalDateTime startDateTime = startDate.atStartOfDay();
        LocalDateTime endDateTime = endDate.plusDays(1).atStartOfDay();
        BigDecimal totalSales       = saleItemRepository.getTotalSalesAmount(startDateTime, endDateTime, branchId);
        BigDecimal cardSales        = saleItemRepository.getTotalCardSalesAmount(startDateTime, endDateTime, branchId);
        BigDecimal transferSales    = saleItemRepository.getTotalTransferSalesAmount(startDateTime, endDateTime, branchId);
        BigDecimal allExpenses = expenseRepository.getTotalExpenses(
            startDate, endDate, startDateTime, endDateTime, branchId);
        BigDecimal fixedExpenses = expenseRepository.getTotalExpensesByTypeExpense(
            TypeExpense.GASTO_FIJO, startDate, endDate, startDateTime, endDateTime, branchId);
        BigDecimal variableExpenses = expenseRepository.getTotalExpensesByTypeExpense(
            TypeExpense.GASTO_VARIABLE, startDate, endDate, startDateTime, endDateTime, branchId);

        if (totalSales       == null) totalSales        = BigDecimal.ZERO;
        if (cardSales        == null) cardSales         = BigDecimal.ZERO;
        if (transferSales    == null) transferSales     = BigDecimal.ZERO;
        BigDecimal electronicSales = cardSales.add(transferSales);
        BigDecimal cashSales = totalSales.subtract(electronicSales);
        if (allExpenses      == null) allExpenses       = BigDecimal.ZERO;
        if (fixedExpenses    == null) fixedExpenses     = BigDecimal.ZERO;
        if (variableExpenses == null) variableExpenses  = BigDecimal.ZERO;

        BigDecimal totalExpenses = includeFixedExpenses
                ? allExpenses
                : allExpenses.subtract(fixedExpenses);
        BigDecimal netBalance = totalSales.subtract(totalExpenses);

        List<BalanceSaleDTO> sales = saleRepository
                .findSalesForBalance(startDateTime, endDateTime, branchId)
                .stream()
                .map(this::toBalanceSale)
                .toList();

        List<BalanceExpenseDTO> expenses = expenseRepository
                .findExpensesForBalance(startDate, endDate, startDateTime, endDateTime, branchId)
                .stream()
                .filter(expense -> includeFixedExpenses
                        || expense.getTypeExpense() != TypeExpense.GASTO_FIJO)
                .map(this::toBalanceExpense)
                .toList();

        return new BalanceReportDTO(totalSales, cardSales, transferSales, cashSales, totalExpenses,
                netBalance, fixedExpenses, variableExpenses, sales, expenses);
    }

    private BalanceSaleDTO toBalanceSale(Sale sale) {
        int itemCount = sale.getItems() == null
                ? 0
                : sale.getItems().stream()
                        .filter(item -> item != null && item.getQuantity() != null)
                        .mapToInt(item -> item.getQuantity())
                        .sum();

        return new BalanceSaleDTO(
                sale.getId(),
                sale.getCreatedAt(),
                sale.getUser() == null ? null : sale.getUser().getUsername(),
                sale.getBranch() == null ? null : sale.getBranch().getName(),
                itemCount,
                sale.getTotalAmount(),
                sale.getPaymentAmount(),
                sale.getChangeAmount(),
                Boolean.TRUE.equals(sale.getCardPayment()),
                Boolean.TRUE.equals(sale.getTransferPayment())
        );
    }

    private BalanceExpenseDTO toBalanceExpense(Expense expense) {
        return new BalanceExpenseDTO(
                expense.getId(),
                expense.getDescripcion(),
                expense.getAmount(),
                expense.getTypeExpense() == null ? null : expense.getTypeExpense().name(),
                expense.getClassification() == null ? null : expense.getClassification().name(),
                expense.getExpenseDate(),
                expense.getCreatedAt(),
                expense.getBranch() == null ? null : expense.getBranch().getName()
        );
    }
}
