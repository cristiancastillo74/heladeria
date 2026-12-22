package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.model.Product;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.security.UserAccessService;
import com.heladeria.heladeria.service.ProductService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("helados")
@CrossOrigin(value = "*")
public class ProductController {
    @Autowired
    private ProductService productService;

    @Autowired
    private UserAccessService accessService;

    @GetMapping("/product")
    @PreAuthorize("hasAnyAuthority('products.view','product-inventory.view','sales.create','settings.product-extras.view')")
    public List<Product> getProducts(){
        return productService.getProduct();
    }

    @PostMapping("/product")
    public Product saveProduct(@RequestBody Product product, Authentication authentication){
        User actor = accessService.actor(authentication);
        accessService.requirePermission(actor,
                product.getId() == null ? "products.create" : "products.update");
        return productService.saveProduct(product);
    }

    @GetMapping("/product/{id}")
    @PreAuthorize("hasAnyAuthority('products.view','product-inventory.view','sales.create','settings.product-extras.view')")
    public ResponseEntity<Product> getProductByID(@PathVariable Long id) {
        Product product = productService.findProductById(id);
        return ResponseEntity.ok(product);
    }

    @DeleteMapping("product/{id}")
    @PreAuthorize("hasAuthority('products.delete')")
    public ResponseEntity<Void> deleteProduct(@PathVariable Long id){
        boolean eliminado = productService.deleteProduct(id);
        if (eliminado) {
            return ResponseEntity.noContent().build();
        } else {
            return ResponseEntity.notFound().build();
        }
    }
}
