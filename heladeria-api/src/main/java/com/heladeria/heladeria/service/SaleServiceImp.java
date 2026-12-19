
package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.BallSelection;
import com.heladeria.heladeria.dto.ProductQuantity;
import com.heladeria.heladeria.model.*;
import com.heladeria.heladeria.repository.*;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
public class SaleServiceImp implements SaleService {

    @Autowired
    private SaleRepository saleRepository;

    @Autowired
    private ProductInventoryService productInventoryService;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private BranchRepository branchRepository;

    @Autowired
    private ProductRepository productRepository;

    @Autowired
    private ProductInventoryRepository productInventoryRepository;

    @Autowired
    private CylinderInventoryRepository cylinderInventoryRepository;

    @Autowired
    private CylinderRepository cylinderRepository;

    // Configuración de adicionales obligatorios por tipo de helado
    private static final Map<String, List<ProductQuantity>> HELADO_ADICIONALES = Map.of(
            "VT", List.of(
                    new ProductQuantity("DVT", 1),
                    new ProductQuantity("TVPC", 1)
            ),
            "PI", List.of(
                    new ProductQuantity("DPI", 1),
                    new ProductQuantity("BRQ", 1),
                    new ProductQuantity("MIEL", 1),
                    new ProductQuantity("TVPC", 1)
            ),
            "H14", List.of(
                    new ProductQuantity("R14", 1),
                    new ProductQuantity("BRQ", 2),
                    new ProductQuantity("TVPC", 1)
            ),
            "H12", List.of(
                    new ProductQuantity("R12", 1),
                    new ProductQuantity("BRQ", 3),
                    new ProductQuantity("MIEL", 1),
                    new ProductQuantity("TME", 1)
            ),
            "SE", List.of(),
            "DO", List.of(),
            "TR", List.of(),
            "BA", List.of(
                new ProductQuantity("RBA", 1)
            ),
            "SUN", List.of(
                new ProductQuantity("RSU", 1)
            ),
            "SUNJ", List.of(
                new ProductQuantity("RSJ", 1)
            )
    );

    @Override
    public List<Sale> listarSale() {
        return saleRepository.findAll();
    }

    @Override
    public List<Sale> listarVentasPorSucursal(Long branchId) {
        return saleRepository.findByBranch_IdOrderByCreatedAtDesc(branchId);
    }

    @Override
    public List<Sale> listarVentasPorUsuario(Long userId) {
        return saleRepository.findByUser_IdUserOrderByCreatedAtDesc(userId);
    }

    @Override
    public Page<Sale> listarVentasPorSucursal(Long branchId, Pageable pageable) {
        return saleRepository.findByBranch_Id(branchId, pageable);
    }

    @Override
    public Page<Sale> listarVentasPorUsuario(Long userId, Pageable pageable) {
        return saleRepository.findByUser_IdUser(userId, pageable);
    }

    @Override
    public Sale buscarSalePorId(Long idSale) {
        return saleRepository.findById(idSale).orElse(null);
    }

    @Override
    @Transactional
    public Sale guardarSale(Sale sale) {
        return saleRepository.save(sale);
    }

    @Override
    @Transactional
    public boolean eliminarSale(Long id) {
        Optional<Sale> sale = saleRepository.findById(id);

        if (sale.isPresent()) {
            saleRepository.delete(sale.get());
            return true;
        }

        return false;
    }

    @Override
    @Transactional
    public Sale corregirVenta(Long saleId, Sale replacement) {
        Sale original = saleRepository.findById(saleId)
                .orElseThrow(() -> new RuntimeException("Venta no encontrada"));

        Long userId = original.getUser().getIdUser();
        Long branchId = original.getBranch().getId();

        restaurarInventario(original);

        saleRepository.delete(original);
        saleRepository.flush();

        return crearVenta(replacement, userId, branchId);
    }

    @Override
    @Transactional
    public void eliminarVentaRestaurandoInventario(Long saleId) {
        Sale sale = saleRepository.findById(saleId)
                .orElseThrow(() -> new RuntimeException("Venta no encontrada"));

        restaurarInventario(sale);
        saleRepository.delete(sale);
    }

    private void restaurarInventario(Sale sale) {

        for (SaleItem item : sale.getItems()) {

            Product product = item.getProduct();

            if (product == null) {
                continue;
            }

            if (Boolean.TRUE.equals(product.getIsIceCream())) {

                for (SaleFlavorSelection selection : item.getFlavorSelections()) {

                    Long consumedInventoryId = selection.getCylinderInventoryId();

                    if (consumedInventoryId != null) {

                        cylinderInventoryRepository.findById(consumedInventoryId)
                                .ifPresent(inventory ->
                                        restoreCylinderInventory(inventory, selection.getBalls())
                                );

                    } else {

                        cylinderInventoryRepository
                                .findAllByCylinderAndBranchOrderByCreatedAtAsc(
                                        selection.getCylinder(),
                                        sale.getBranch()
                                )
                                .stream()
                                .filter(inventory ->
                                        inventory.getFraction() == null
                                                || inventory.getFraction() < 1.0
                                )
                                .findFirst()
                                .ifPresent(inventory ->
                                        restoreCylinderInventory(inventory, selection.getBalls())
                                );
                    }
                }

                restaurarAdicionalesHelado(product, item, sale.getBranch());

            } else {

                productInventoryRepository.findByProductAndBranch(product, sale.getBranch())
                        .ifPresent(inventory -> {
                            inventory.setStock(inventory.getStock() + item.getQuantity());
                            productInventoryRepository.save(inventory);
                        });
            }
        }
    }

    private void restaurarAdicionalesHelado(Product product, SaleItem item, Branch branch) {
        String codigoHelado = product.getCode() == null
                ? ""
                : product.getCode().trim().toUpperCase();
        List<ProductQuantity> adicionales = HELADO_ADICIONALES.get(codigoHelado);

        if (adicionales == null) {
            return;
        }

        for (ProductQuantity adicional : adicionales) {
            productRepository.findByCode(adicional.getProductCode())
                    .flatMap(adicionalProduct ->
                            productInventoryRepository.findByProductAndBranch(adicionalProduct, branch))
                    .ifPresent(inventory -> {
                        inventory.setStock(inventory.getStock()
                                + adicional.getQuantity() * item.getQuantity());
                        productInventoryRepository.save(inventory);
                    });
        }
    }

    private void restoreCylinderInventory(CylinderInventory inventory, Integer balls) {

        double estimatedBalls = inventory.getCylinder().getEstimatedBalls();

        if (estimatedBalls <= 0) {
            return;
        }

        double restored = inventory.getFraction() + (balls / estimatedBalls);

        inventory.setFraction(Math.min(1.0, restored));

        inventory.setStatus(
                restored >= 1.0
                        ? Status.CYLINDER_LLENO
                        : restored > 0
                        ? Status.CYLINDER_EN_USO
                        : Status.CYLINDER_VACIO
        );

        cylinderInventoryRepository.save(inventory);
    }

    @Override
    @Transactional
    public Sale crearVenta(Sale sale, Long userId, Long branchId) {

        // Validar que haya items
        if (sale.getItems() == null || sale.getItems().isEmpty()) {
            throw new RuntimeException("No hay items en la venta");
        }

        // Obtener usuario
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new RuntimeException("Usuario no encontrado"));

        // Obtener sucursal
        Branch branch = branchRepository.findById(branchId)
                .orElseThrow(() -> new RuntimeException("Sucursal no encontrada"));

        sale.setUser(user);
        sale.setBranch(branch);

        BigDecimal total = BigDecimal.ZERO;

        // Procesar items de la venta
        for (SaleItem item : sale.getItems()) {

            Product product = productRepository.findById(item.getProduct().getId())
                    .orElseThrow(() -> new RuntimeException("Producto no encontrado"));

            item.setProduct(product);

            BigDecimal price = product.getPrice();

            // CASO 1: Producto normal
            if (!Boolean.TRUE.equals(product.getIsIceCream())) {

                ProductInventory pi = productInventoryRepository
                        .findByProductAndBranch(product, branch)
                        .orElseThrow(() -> new RuntimeException(
                                "No hay inventario para producto: "
                                        + product.getName()
                                        + " en esta sucursal"
                        ));

                if (pi.getStock() < item.getQuantity()) {
                    throw new RuntimeException(
                            "Stock insuficiente para producto: "
                                    + product.getName()
                    );
                }

                productInventoryService.disminuirStock(
                        pi.getId(),
                        item.getQuantity()
                );

            } else {

                // CASO 2: Producto tipo helado

                // Validar selecciones de bolas
                if (item.getBallSelections() == null
                        || item.getBallSelections().isEmpty()) {

                    throw new RuntimeException(
                            "Debe seleccionar un sorbete para el producto: "
                                    + product.getName()
                    );
                }

                // Calcular bolas esperadas
                int bolasEsperadas = product.getBallsPerUnit() * item.getQuantity();

                int bolasSeleccionadas = item.getBallSelections()
                        .stream()
                        .mapToInt(BallSelection::getBalls)
                        .sum();

                boolean triple = "TR".equalsIgnoreCase(
                    product.getCode() == null ? "" : product.getCode().trim());
                boolean bolaExtraTriple = triple && bolasSeleccionadas == bolasEsperadas + 1;

                if (bolasEsperadas != bolasSeleccionadas && !bolaExtraTriple) {
                    throw new RuntimeException(
                            "El producto " + product.getName()
                            + " requiere " + bolasEsperadas
                            + (triple ? " o " + (bolasEsperadas + 1) : "")
                                    + " bolas, pero seleccionó " + bolasSeleccionadas
                    );
                }

                // Descontar bolas de cada cilindro
                for (BallSelection selection : item.getBallSelections()) {

                    CylinderInventory cylinderInventory =
                            cylinderInventoryRepository.findById(selection.getCylinderId())
                                    .orElseThrow(() -> new RuntimeException(
                                            "Cilindro no encontrado: "
                                                    + selection.getCylinderId()
                                    ));

                    if (cylinderInventory.getBranch() == null
                            || !cylinderInventory.getBranch().getId().equals(branch.getId())) {

                        throw new RuntimeException(
                                "El cilindro seleccionado no pertenece a la sucursal de la venta"
                        );
                    }

                    SaleFlavorSelection flavorSelection = new SaleFlavorSelection();

                    flavorSelection.setSaleItem(item);
                    flavorSelection.setCylinder(cylinderInventory.getCylinder());
                    flavorSelection.setCylinderInventoryId(cylinderInventory.getId());
                    flavorSelection.setBalls(selection.getBalls());

                    item.getFlavorSelections().add(flavorSelection);

                    int bolasConsumidas = selection.getBalls();

                    double fraccionConsumida = (double) bolasConsumidas
                            / (double) cylinderInventory.getCylinder().getEstimatedBalls();

                    double nuevaFraccion = cylinderInventory.getFraction()
                            - fraccionConsumida;

                    cylinderInventory.setFraction(Math.max(0, nuevaFraccion));

                    if (nuevaFraccion <= 0) {
                        cylinderInventory.setStatus(Status.CYLINDER_VACIO);

                    } else if (cylinderInventory.getStatus() == Status.CYLINDER_LLENO) {
                        cylinderInventory.setStatus(Status.CYLINDER_EN_USO);
                    }

                    cylinderInventoryRepository.save(cylinderInventory);
                }

                // ==========================================
                // DESCONTAR ADICIONALES OBLIGATORIOS
                // ==========================================

                String codigoHelado = product.getCode() == null
                        ? ""
                        : product.getCode().trim().toUpperCase();

                List<ProductQuantity> adicionales =
                        HELADO_ADICIONALES.get(codigoHelado);

                // Error únicamente si el código no está configurado
                if (adicionales == null) {
                    throw new RuntimeException(
                            "No existen productos adicionales configurados para el helado: "
                                    + product.getName()
                                    + " (Código: " + codigoHelado + ")"
                    );
                }

                // Si la lista está vacía (SE, DO, TR),
                // no se descuenta ningún adicional.
                for (ProductQuantity adicional : adicionales) {

                    Product adicionalProduct = productRepository
                            .findByCode(adicional.getProductCode())
                            .orElseThrow(() -> new RuntimeException(
                                    "No existe el producto adicional con código: "
                                            + adicional.getProductCode()
                            ));

                    ProductInventory pi = productInventoryRepository
                            .findByProductAndBranch(adicionalProduct, branch)
                            .orElseThrow(() -> new RuntimeException(
                                    "No hay inventario registrado para: "
                                            + adicionalProduct.getName()
                                            + " en la sucursal: "
                                            + branch.getName()
                            ));

                    int cantidadTotal = adicional.getQuantity() * item.getQuantity();

                    if (pi.getStock() < cantidadTotal) {
                        throw new RuntimeException(
                                "Stock insuficiente para: "
                                        + adicionalProduct.getName()
                                        + ". Disponible: " + pi.getStock()
                                        + ", requerido: " + cantidadTotal
                        );
                    }

                    productInventoryService.disminuirStock(
                            pi.getId(),
                            cantidadTotal
                    );
                }
            }

            // ==========================================
            // CALCULAR PRECIO Y SUBTOTAL
            // ==========================================

                BigDecimal itemPrice = price;
                if (Boolean.TRUE.equals(product.getIsIceCream())
                    && "TR".equalsIgnoreCase(product.getCode() == null ? "" : product.getCode().trim())
                    && item.getBallSelections() != null
                    && item.getBallSelections().stream().mapToInt(BallSelection::getBalls).sum()
                        == product.getBallsPerUnit() * item.getQuantity() + 1) {
                itemPrice = itemPrice.add(new BigDecimal("0.50"));
                }

                item.setPrice(itemPrice);
            item.setSale(sale);

            if (Boolean.TRUE.equals(item.getIgnorePrice())) {

                // No sumar al total
                item.setPrice(BigDecimal.ZERO);

            } else {

                BigDecimal subTotal = itemPrice.multiply(
                        BigDecimal.valueOf(item.getQuantity())
                );

                total = total.add(subTotal);
            }
        }

        // Vincular items con la venta
        for (SaleItem item : sale.getItems()) {
            item.setSale(sale);
        }

        // Validar pago
        BigDecimal payment = sale.getPaymentAmount();

        if (payment == null || payment.compareTo(BigDecimal.ZERO) <= 0) {
            throw new RuntimeException(
                    "Debe indicar con cuánto pagó el cliente"
            );
        }

        if (payment.compareTo(total) < 0) {
            throw new RuntimeException("El pago es insuficiente");
        }

        // Calcular vuelto
        BigDecimal change = payment.subtract(total);

        sale.setTotalAmount(total);
        sale.setDayClosed(false);
        sale.setCreatedAt(LocalDateTime.now());
        sale.setPaymentAmount(payment);
        sale.setChangeAmount(change);

        return saleRepository.save(sale);
    }

    @Override
    @Transactional
    public void cerrarDia(Long branchId) {

        // Cerrar todas las ventas del día para una sucursal
        List<Sale> ventasHoy = saleRepository.findByBranchIdAndCreatedAtBetween(
                branchId,
                LocalDate.now().atStartOfDay(),
                LocalDate.now().atTime(23, 59, 59)
        );

        for (Sale sale : ventasHoy) {
            sale.setDayClosed(true);
        }

        saleRepository.saveAll(ventasHoy);
    }
}
