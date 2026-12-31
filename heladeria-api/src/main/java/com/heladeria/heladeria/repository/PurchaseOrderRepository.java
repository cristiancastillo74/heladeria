package com.heladeria.heladeria.repository;

import com.heladeria.heladeria.model.PurchaseOrder;
import com.heladeria.heladeria.model.PurchaseOrderType;
import jakarta.persistence.LockModeType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface PurchaseOrderRepository extends JpaRepository<PurchaseOrder, Long> {
    List<PurchaseOrder> findByTypeOrderByUpdatedAtDesc(PurchaseOrderType type);
    Optional<PurchaseOrder> findByIdAndType(Long id, PurchaseOrderType type);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from PurchaseOrder o where o.id = :id and o.type = :type")
    Optional<PurchaseOrder> findByIdAndTypeForUpdate(@Param("id") Long id, @Param("type") PurchaseOrderType type);
    List<PurchaseOrder> findByTypeAndBranch_IdAndTitleIgnoreCaseAndOrderCodeIgnoreCase(
            PurchaseOrderType type, Long branchId, String title, String orderCode);
    List<PurchaseOrder> findByTypeAndBranch_IdOrderByTitleAsc(PurchaseOrderType type, Long branchId);
}