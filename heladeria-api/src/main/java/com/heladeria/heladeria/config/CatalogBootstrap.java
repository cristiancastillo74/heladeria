package com.heladeria.heladeria.config;

import com.heladeria.heladeria.model.Category;
import com.heladeria.heladeria.model.CylinderType;
import com.heladeria.heladeria.model.Product;
import com.heladeria.heladeria.model.ProductCategory;
import com.heladeria.heladeria.model.ProductExtra;
import com.heladeria.heladeria.model.ProductStatus;
import com.heladeria.heladeria.repository.CylinderTypeRepository;
import com.heladeria.heladeria.repository.ProductCategoryRepository;
import com.heladeria.heladeria.repository.ProductExtraRepository;
import com.heladeria.heladeria.repository.ProductRepository;
import com.heladeria.heladeria.repository.ProductStatusRepository;
import java.util.List;
import java.util.Optional;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class CatalogBootstrap {
    @Bean
    CommandLineRunner initializeCatalogs(
            ProductCategoryRepository categoryRepository,
            ProductStatusRepository statusRepository,
            CylinderTypeRepository cylinderTypeRepository,
            ProductRepository productRepository,
            ProductExtraRepository productExtraRepository) {
        return args -> {
            if (categoryRepository.count() == 0) {
                for (Category category : Category.values()) {
                    ProductCategory value = new ProductCategory();
                    value.setName(category.name());
                    categoryRepository.save(value);
                }
            }
            if (statusRepository.count() == 0) {
                for (String name : List.of("ACTIVO", "INACTIVO")) {
                    ProductStatus value = new ProductStatus();
                    value.setName(name);
                    statusRepository.save(value);
                }
            }
            if (cylinderTypeRepository.count() == 0) {
                seedCylinderType(cylinderTypeRepository, "CILINDRO_COMPLETO", 1.0);
                seedCylinderType(cylinderTypeRepository, "CILINDRO_MEDIO", 0.5);
                seedCylinderType(cylinderTypeRepository, "CILINDRO_VACIO", 0.0);
            }

            List<Product> products = productRepository.findAll().stream()
                    .filter(product -> product.getStatus() == null || product.getStatus().isBlank())
                    .toList();
            products.forEach(product -> product.setStatus("ACTIVO"));
            productRepository.saveAll(products);

            seedProductExtras(productExtraRepository, productRepository);
        };
    }

    private void seedProductExtras(
            ProductExtraRepository productExtraRepository,
            ProductRepository productRepository) {
        if (productExtraRepository.count() > 0) return;

        seedProductExtra(productExtraRepository, productRepository, "VT", "DVT", 1);
        seedProductExtra(productExtraRepository, productRepository, "VT", "TVPC", 1);
        seedProductExtra(productExtraRepository, productRepository, "PI", "DPI", 1);
        seedProductExtra(productExtraRepository, productRepository, "PI", "BRQ", 1);
        seedProductExtra(productExtraRepository, productRepository, "PI", "MIEL", 1);
        seedProductExtra(productExtraRepository, productRepository, "PI", "TVPC", 1);
        seedProductExtra(productExtraRepository, productRepository, "H14", "R14", 1);
        seedProductExtra(productExtraRepository, productRepository, "H14", "BRQ", 2);
        seedProductExtra(productExtraRepository, productRepository, "H14", "TVPC", 1);
        seedProductExtra(productExtraRepository, productRepository, "H12", "R12", 1);
        seedProductExtra(productExtraRepository, productRepository, "H12", "BRQ", 3);
        seedProductExtra(productExtraRepository, productRepository, "H12", "MIEL", 1);
        seedProductExtra(productExtraRepository, productRepository, "H12", "TME", 1);
        seedProductExtra(productExtraRepository, productRepository, "BA", "RBA", 1);
        seedProductExtra(productExtraRepository, productRepository, "SUN", "RSU", 1);
        seedProductExtra(productExtraRepository, productRepository, "SUNJ", "RSJ", 1);
    }

    private void seedProductExtra(
            ProductExtraRepository productExtraRepository,
            ProductRepository productRepository,
            String iceCreamCode,
            String extraCode,
            int quantity) {
        Optional<Product> iceCream = productRepository.findByCode(iceCreamCode);
        Optional<Product> extraProduct = productRepository.findByCode(extraCode);
        if (iceCream.isEmpty() || extraProduct.isEmpty()) return;

        ProductExtra value = new ProductExtra();
        value.setIceCreamProduct(iceCream.get());
        value.setExtraProduct(extraProduct.get());
        value.setQuantity(quantity);
        productExtraRepository.save(value);
    }

    private void seedCylinderType(CylinderTypeRepository repository, String name, double fraction) {
        repository.findByNameIgnoreCase(name).orElseGet(() -> {
            CylinderType value = new CylinderType();
            value.setName(name);
            value.setFraction(fraction);
            return repository.save(value);
        });
    }
}