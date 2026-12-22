package com.heladeria.heladeria.repository;

import com.heladeria.heladeria.model.ProductExtra;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ProductExtraRepository extends JpaRepository<ProductExtra, Long> {
    List<ProductExtra> findAllByOrderByIceCreamProduct_NameAscExtraProduct_NameAscIdAsc();

    List<ProductExtra> findByIceCreamProduct_IdOrderByExtraProduct_NameAscIdAsc(Long iceCreamProductId);

    boolean existsByIceCreamProduct_IdAndExtraProduct_Id(Long iceCreamProductId, Long extraProductId);

    boolean existsByIceCreamProduct_IdAndExtraProduct_IdAndIdNot(
            Long iceCreamProductId, Long extraProductId, Long id);
}
