package com.heladeria.heladeria.repository;

import com.heladeria.heladeria.model.Expense;
import com.heladeria.heladeria.model.TypeExpense;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public interface ExpenseRepository extends JpaRepository<Expense, Long> {
        List<Expense> findByBranch_Id(Long branchId);

    @Query("""
    SELECT COALESCE(SUM(e.amount), 0)
    FROM Expense e
                WHERE (
                        e.expenseDate BETWEEN :startDate AND :endDate
                        OR (e.expenseDate IS NULL AND e.createdAt >= :startDateTime AND e.createdAt < :endDateTime)
                )
        AND (:branchId IS NULL OR e.branch.id = :branchId)
    """)
    BigDecimal getTotalExpenses(
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
                        @Param("startDateTime") LocalDateTime startDateTime,
                        @Param("endDateTime") LocalDateTime endDateTime,
            @Param("branchId") Long branchId
            );

    @Query("""
            SELECT COALESCE(SUM(e.amount),0)
            FROM Expense e
            WHERE e.typeExpense = :typeExpense
                        AND (
                                e.expenseDate BETWEEN :startDate AND :endDate
                                OR (e.expenseDate IS NULL AND e.createdAt >= :startDateTime AND e.createdAt < :endDateTime)
                        )
            AND (:branchId IS NULL OR e.branch.id = :branchId)
            """)
    BigDecimal getTotalExpensesByTypeExpense(
            @Param("typeExpense") TypeExpense typeExpense,
            @Param("startDate") LocalDate startDate,
            @Param("endDate") LocalDate endDate,
            @Param("startDateTime") LocalDateTime startDateTime,
            @Param("endDateTime") LocalDateTime endDateTime,
            @Param("branchId") Long branchId
            );

    @Query("""
    SELECT COALESCE(SUM(e.amount), 0)
    FROM Expense e
    WHERE e.createdAt >= :startDate AND e.createdAt < :endDate
    AND (:branchId IS NULL OR e.branch.id = :branchId)
    """)
    BigDecimal totalExpensesBetween(
            @Param("startDate") LocalDateTime startDate,
            @Param("endDate") LocalDateTime endDate,
            @Param("branchId") Long branchId
    );

        @Query("""
        SELECT COALESCE(SUM(e.amount), 0)
        FROM Expense e
        WHERE (
                e.expenseDate = :expenseDate
                OR (e.expenseDate IS NULL AND e.createdAt >= :startDateTime AND e.createdAt < :endDateTime)
        )
        AND (:branchId IS NULL OR e.branch.id = :branchId)
        """)
        BigDecimal totalExpensesForDate(
                        @Param("expenseDate") LocalDate expenseDate,
                        @Param("startDateTime") LocalDateTime startDateTime,
                        @Param("endDateTime") LocalDateTime endDateTime,
                        @Param("branchId") Long branchId
        );

        @Query("""
        SELECT e FROM Expense e
        WHERE (
                e.expenseDate BETWEEN :startDate AND :endDate
                OR (e.expenseDate IS NULL AND e.createdAt >= :startDateTime AND e.createdAt < :endDateTime)
        )
        AND (:branchId IS NULL OR e.branch.id = :branchId)
        ORDER BY e.expenseDate DESC, e.createdAt DESC, e.id DESC
        """)
        List<Expense> findExpensesForBalance(
                        @Param("startDate") LocalDate startDate,
                        @Param("endDate") LocalDate endDate,
                        @Param("startDateTime") LocalDateTime startDateTime,
                        @Param("endDateTime") LocalDateTime endDateTime,
                        @Param("branchId") Long branchId
        );
}
