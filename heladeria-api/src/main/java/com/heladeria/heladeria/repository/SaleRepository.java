package com.heladeria.heladeria.repository;

import com.heladeria.heladeria.model.Sale;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;


public interface SaleRepository extends JpaRepository<Sale,Long> {

    List<Sale> findByBranch_IdOrderByCreatedAtDesc(Long branchId);
    List<Sale> findByUser_IdUserOrderByCreatedAtDesc(Long userId);
        Page<Sale> findByBranch_Id(Long branchId, Pageable pageable);
        Page<Sale> findByUser_IdUser(Long userId, Pageable pageable);

        @Query("""
                SELECT s FROM Sale s
                WHERE s.branch.id = :branchId
                  AND (:startDate IS NULL OR s.createdAt >= :startDate)
                  AND (:endDate IS NULL OR s.createdAt < :endDate)
                  AND (:username IS NULL OR LOWER(s.user.username) LIKE LOWER(CONCAT('%', :username, '%')))
                  AND (:paymentMethod IS NULL OR
                       (:paymentMethod = 'CASH' AND COALESCE(s.cardPayment, false) = false AND COALESCE(s.transferPayment, false) = false)
                    OR (:paymentMethod = 'CARD' AND COALESCE(s.cardPayment, false) = true)
                    OR (:paymentMethod = 'TRANSFER' AND COALESCE(s.transferPayment, false) = true))
                """)
        Page<Sale> buscarVentasPorSucursalFiltradas(
                @Param("branchId") Long branchId,
                @Param("startDate") LocalDateTime startDate,
                @Param("endDate") LocalDateTime endDate,
                @Param("username") String username,
                @Param("paymentMethod") String paymentMethod,
                Pageable pageable
        );

        @Query("""
                SELECT s FROM Sale s
                WHERE s.user.idUser = :userId
                  AND (:startDate IS NULL OR s.createdAt >= :startDate)
                  AND (:endDate IS NULL OR s.createdAt < :endDate)
                  AND (:username IS NULL OR LOWER(s.user.username) LIKE LOWER(CONCAT('%', :username, '%')))
                  AND (:paymentMethod IS NULL OR
                       (:paymentMethod = 'CASH' AND COALESCE(s.cardPayment, false) = false AND COALESCE(s.transferPayment, false) = false)
                    OR (:paymentMethod = 'CARD' AND COALESCE(s.cardPayment, false) = true)
                    OR (:paymentMethod = 'TRANSFER' AND COALESCE(s.transferPayment, false) = true))
                """)
        Page<Sale> buscarVentasPorUsuarioFiltradas(
                @Param("userId") Long userId,
                @Param("startDate") LocalDateTime startDate,
                @Param("endDate") LocalDateTime endDate,
                @Param("username") String username,
                @Param("paymentMethod") String paymentMethod,
                Pageable pageable
        );

    List<Sale> findByBranchIdAndCreatedAtBetween(
            Long branchId,
            LocalDateTime start,
            LocalDateTime end
    );

        @Query("""
                SELECT COALESCE(SUM(s.totalAmount), 0)
                FROM Sale s
                WHERE s.createdAt >= :startDate AND s.createdAt < :endDate
                  AND (:branchId IS NULL OR s.branch.id = :branchId)
                  AND (:userId IS NULL OR s.user.idUser = :userId)
                """)
        java.math.BigDecimal totalAmountForScope(
                @Param("startDate") LocalDateTime startDate,
                @Param("endDate") LocalDateTime endDate,
                @Param("branchId") Long branchId,
                @Param("userId") Long userId
        );

        @Query("""
                SELECT COUNT(s)
                FROM Sale s
                WHERE s.createdAt >= :startDate AND s.createdAt < :endDate
                  AND (:branchId IS NULL OR s.branch.id = :branchId)
                  AND (:userId IS NULL OR s.user.idUser = :userId)
                """)
        long countSalesForScope(
                @Param("startDate") LocalDateTime startDate,
                @Param("endDate") LocalDateTime endDate,
                @Param("branchId") Long branchId,
                @Param("userId") Long userId
        );

        @Query("""
                SELECT s FROM Sale s
                WHERE s.createdAt >= :startDate AND s.createdAt < :endDate
                  AND (:branchId IS NULL OR s.branch.id = :branchId)
                  AND (:userId IS NULL OR s.user.idUser = :userId)
                ORDER BY s.createdAt DESC, s.id DESC
                """)
        List<Sale> findLatestSalesForScope(
                @Param("startDate") LocalDateTime startDate,
                @Param("endDate") LocalDateTime endDate,
                @Param("branchId") Long branchId,
                @Param("userId") Long userId,
                Pageable pageable
        );

        @Query("""
                SELECT s FROM Sale s
                WHERE s.createdAt BETWEEN :startDate AND :endDate
                  AND (:branchId IS NULL OR s.branch.id = :branchId)
                ORDER BY s.createdAt DESC, s.id DESC
                """)
        List<Sale> findSalesForBalance(
                @Param("startDate") LocalDateTime startDate,
                @Param("endDate") LocalDateTime endDate,
                @Param("branchId") Long branchId
        );

        @Query(value = """
                SELECT DATE(s.created_at) AS sale_date,
                             COALESCE(SUM(s.total_amount), 0) AS sales_total,
                             COUNT(s.id) AS sales_count
                FROM sale s
                WHERE s.created_at >= :startDate
                    AND s.created_at < :endDate
                    AND (:branchId IS NULL OR s.branch_id = :branchId)
                GROUP BY DATE(s.created_at)
                ORDER BY DATE(s.created_at)
                """, nativeQuery = true)
        List<Object[]> getDailySalesTrend(
                        @Param("startDate") LocalDateTime startDate,
                        @Param("endDate") LocalDateTime endDate,
                        @Param("branchId") Long branchId
        );

}
