package com.heladeria.heladeria.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.NoArgsConstructor;

@Entity
@Table(
        name = "product_extras",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_product_extra",
                columnNames = {"ice_cream_product_id", "extra_product_id"}
        )
)
@NoArgsConstructor
@AllArgsConstructor
@Data
public class ProductExtra {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false)
    @JoinColumn(name = "ice_cream_product_id", nullable = false)
    private Product iceCreamProduct;

    @ManyToOne(optional = false)
    @JoinColumn(name = "extra_product_id", nullable = false)
    private Product extraProduct;

    @Column(nullable = false)
    private Integer quantity = 1;
}
