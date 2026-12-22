package com.heladeria.heladeria.repository;

import com.heladeria.heladeria.model.AccessRole;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AccessRoleRepository extends JpaRepository<AccessRole, Long> {
    Optional<AccessRole> findByCodeIgnoreCase(String code);
    boolean existsByCodeIgnoreCase(String code);
    List<AccessRole> findAllByOrderByNameAsc();
}
