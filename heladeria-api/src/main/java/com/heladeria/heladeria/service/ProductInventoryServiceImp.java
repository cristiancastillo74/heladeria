package com.heladeria.heladeria.service;

import com.heladeria.heladeria.model.Product;
import com.heladeria.heladeria.model.ProductInventory;
import com.heladeria.heladeria.repository.ProductInventoryRepository;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Service
public class ProductInventoryServiceImp implements ProductInventoryService{

    @Autowired
    private ProductInventoryRepository productInventoryRepository;

    @Override
    public List<ProductInventory> getProductProductInventory() {
        return productInventoryRepository.findAll();
    }

    @Override
    public ProductInventory saveProductInventory(ProductInventory productInventory) {
        if (productInventory.getId() == null) {
            // Es nuevo, asignar createdAt y updatedAt
            productInventory.setCreatedAt(LocalDateTime.now());
            productInventory.setUpdatedAt(LocalDateTime.now());
        } else {
            productInventory.setUpdatedAt(LocalDateTime.now());
        }

        return productInventoryRepository.save(productInventory);
    }

    @Override
    @Transactional
    public ProductInventory addStockToExisting(ProductInventory productInventory) {
        ProductInventory existing = productInventoryRepository
                .findByProductAndBranch(productInventory.getProduct(), productInventory.getBranch())
                .orElse(null);

        if (existing == null) {
            return saveProductInventory(productInventory);
        }

        int currentStock = existing.getStock() == null ? 0 : existing.getStock();
        existing.setStock(currentStock + productInventory.getStock());
        existing.setUpdatedAt(LocalDateTime.now());
        return productInventoryRepository.save(existing);
    }

    @Override
    public ProductInventory findProductInventoryById(Long id) {
        return productInventoryRepository.findById(id).orElse(null);
    }

    @Override
    public boolean deleteProductInventory(Long id) {
        Optional<ProductInventory> eliminado = productInventoryRepository.findById(id);
        if (eliminado.isPresent()){
            productInventoryRepository.delete(eliminado.get());
            return true;
        }
        return false;
    }

    @Override
    @Transactional
    public void disminuirStock(Long id, int quantity) {
        ProductInventory productInventory = productInventoryRepository
                .findById(id).orElseThrow(() -> new RuntimeException("Product not found"));
        if(productInventory.getStock() < quantity){
            throw new RuntimeException("Stock insufficient");
        }
        productInventory.setStock(productInventory.getStock() - quantity);
        productInventoryRepository.save(productInventory);
    }
}
