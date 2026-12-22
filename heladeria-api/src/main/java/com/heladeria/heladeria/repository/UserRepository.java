package com.heladeria.heladeria.repository;

import com.heladeria.heladeria.model.User;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsername(String username);
    boolean existsByUsername(String username);
    List<User> findByBranch_Id(Long branchId);
    List<User> findByRoles_Id(Long roleId);
    boolean existsByRoles_Id(Long roleId);
}
