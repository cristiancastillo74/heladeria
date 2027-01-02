package com.heladeria.heladeria.dto;

import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@NoArgsConstructor
@Data
public class BalanceReportDTO {
    private BigDecimal totalSale;
    private BigDecimal cardSales;
    private BigDecimal transferSales;
    private BigDecimal cashSales;
    private BigDecimal totalExpenses;
    private BigDecimal netBalance;
    private BigDecimal fixedExpenses;
    private BigDecimal variableExpenses;
    private List<BalanceSaleDTO> sales = new ArrayList<>();
    private List<BalanceExpenseDTO> expenses = new ArrayList<>();

    public BalanceReportDTO(
            BigDecimal totalSale,
            BigDecimal cardSales,
            BigDecimal transferSales,
            BigDecimal cashSales,
            BigDecimal totalExpenses,
            BigDecimal netBalance,
            BigDecimal fixedExpenses,
            BigDecimal variableExpenses
    ) {
        this(totalSale, cardSales, transferSales, cashSales, totalExpenses, netBalance,
                fixedExpenses, variableExpenses, new ArrayList<>(), new ArrayList<>());
    }

    public BalanceReportDTO(
            BigDecimal totalSale,
            BigDecimal cardSales,
            BigDecimal transferSales,
            BigDecimal cashSales,
            BigDecimal totalExpenses,
            BigDecimal netBalance,
            BigDecimal fixedExpenses,
            BigDecimal variableExpenses,
            List<BalanceSaleDTO> sales,
            List<BalanceExpenseDTO> expenses
    ) {
        this.totalSale = totalSale;
        this.cardSales = cardSales;
        this.transferSales = transferSales;
        this.cashSales = cashSales;
        this.totalExpenses = totalExpenses;
        this.netBalance = netBalance;
        this.fixedExpenses = fixedExpenses;
        this.variableExpenses = variableExpenses;
        this.sales = sales == null ? new ArrayList<>() : sales;
        this.expenses = expenses == null ? new ArrayList<>() : expenses;
    }
}
