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

    List<Sale> findByBranchIdAndCreatedAtBetween(
            Long branchId,
            LocalDateTime start,
            LocalDateTime end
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
