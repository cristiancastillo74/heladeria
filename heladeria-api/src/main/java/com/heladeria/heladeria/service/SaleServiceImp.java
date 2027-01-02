
package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.BallSelection;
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
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Objects;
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

    @Autowired
    private ProductExtraRepository productExtraRepository;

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
    public Page<Sale> listarVentasPorSucursal(Long branchId, LocalDateTime startDate,
            LocalDateTime endDate, String username, String paymentMethod, Pageable pageable) {
        return saleRepository.buscarVentasPorSucursalFiltradas(
                branchId, startDate, endDate, username, paymentMethod, pageable);
    }

    @Override
    public Page<Sale> listarVentasPorUsuario(Long userId, LocalDateTime startDate,
            LocalDateTime endDate, String username, String paymentMethod, Pageable pageable) {
        return saleRepository.buscarVentasPorUsuarioFiltradas(
                userId, startDate, endDate, username, paymentMethod, pageable);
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

        LocalDateTime createdAt = replacement.getCreatedAt() != null
                ? replacement.getCreatedAt()
                : original.getCreatedAt();

        if (mismosArticulos(original, replacement)) {
            return actualizarVentaSinCambiarInventario(original, replacement, createdAt);
        }

        Long userId = original.getUser().getIdUser();
        Long branchId = original.getBranch().getId();

        restaurarInventario(original);

        saleRepository.delete(original);
        saleRepository.flush();

        return crearVenta(replacement, userId, branchId, createdAt);
    }

    private Sale actualizarVentaSinCambiarInventario(Sale original, Sale replacement,
            LocalDateTime createdAt) {
        BigDecimal total = original.getTotalAmount() == null
                ? BigDecimal.ZERO
                : original.getTotalAmount();
        boolean cardPayment = Boolean.TRUE.equals(replacement.getCardPayment());
        boolean transferPayment = Boolean.TRUE.equals(replacement.getTransferPayment());
        validarMetodoPago(cardPayment, transferPayment);
        BigDecimal payment = resolverPago(
                total,
                replacement.getPaymentAmount(),
                cardPayment || transferPayment
        );

        original.setPaymentAmount(payment);
        original.setChangeAmount(payment.subtract(total));
        original.setCardPayment(cardPayment);
        original.setTransferPayment(transferPayment);
        original.setCreatedAt(createdAt != null ? createdAt : original.getCreatedAt());

        return saleRepository.save(original);
    }

    private void validarMetodoPago(boolean cardPayment, boolean transferPayment) {
        if (cardPayment && transferPayment) {
            throw new RuntimeException("Selecciona un solo método de pago");
        }
    }

    private BigDecimal resolverPago(BigDecimal total, BigDecimal payment, boolean electronicPayment) {
        if (electronicPayment && (payment == null || payment.compareTo(BigDecimal.ZERO) <= 0)) {
            payment = total;
        }

        if (payment == null || payment.compareTo(BigDecimal.ZERO) <= 0) {
            throw new RuntimeException("Debe indicar con cuánto pagó el cliente");
        }

        if (payment.compareTo(total) < 0) {
            throw new RuntimeException("El pago es insuficiente");
        }

        return payment;
    }

    private boolean mismosArticulos(Sale original, Sale replacement) {
        return firmaItemsOriginales(original).equals(firmaItemsReemplazo(replacement));
    }

    private List<String> firmaItemsOriginales(Sale sale) {
        if (sale.getItems() == null) return List.of();
        return sale.getItems().stream()
                .filter(item -> item != null)
                .map(item -> {
                    Long productId = item.getProduct() == null ? null : item.getProduct().getId();
                    int quantity = item.getQuantity() == null ? 0 : item.getQuantity();
                    boolean ignorePrice = Boolean.TRUE.equals(item.getIgnorePrice());
                    List<String> sabores = item.getFlavorSelections() == null
                            ? List.of()
                            : item.getFlavorSelections().stream()
                                    .filter(selection -> selection != null)
                                    .map(selection -> {
                                        Long inventoryId = selection.getCylinderInventoryId();
                                        Long cylinderId = selection.getCylinder() == null
                                                ? null
                                                : selection.getCylinder().getId();
                                        String id = inventoryId != null
                                                ? "i" + inventoryId
                                                : cylinderId != null ? "c" + cylinderId : "x";
                                        int balls = selection.getBalls() == null
                                                ? 0
                                                : selection.getBalls();
                                        return id + ":" + balls;
                                    })
                                    .sorted()
                                    .toList();
                    return productId + "|" + quantity + "|" + ignorePrice
                            + "|" + String.join(",", sabores);
                })
                .sorted()
                .toList();
    }

    private List<String> firmaItemsReemplazo(Sale sale) {
        if (sale.getItems() == null) return List.of();
        return sale.getItems().stream()
                .filter(item -> item != null)
                .map(item -> {
                    Long productId = item.getProduct() == null ? null : item.getProduct().getId();
                    int quantity = item.getQuantity() == null ? 0 : item.getQuantity();
                    boolean ignorePrice = Boolean.TRUE.equals(item.getIgnorePrice());
                    List<String> sabores = item.getBallSelections() == null
                            ? List.of()
                            : item.getBallSelections().stream()
                                    .filter(selection -> selection != null)
                                    .map(selection -> "i" + selection.getCylinderId()
                                            + ":" + selection.getBalls())
                                    .sorted()
                                    .toList();
                    return productId + "|" + quantity + "|" + ignorePrice
                            + "|" + String.join(",", sabores);
                })
                .sorted()
                .toList();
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
        if (product == null || product.getId() == null) {
            return;
        }

        List<ProductExtra> adicionales = productExtraRepository
                .findByIceCreamProduct_IdOrderByExtraProduct_NameAscIdAsc(product.getId());

        for (ProductExtra adicional : adicionales) {
            Product adicionalProduct = adicional.getExtraProduct();
            if (adicionalProduct == null) continue;
            int cantidad = adicional.getQuantity() == null ? 0 : adicional.getQuantity();
            if (cantidad <= 0) continue;

            productInventoryRepository.findByProductAndBranch(adicionalProduct, branch)
                    .ifPresent(inventory -> {
                        inventory.setStock(inventory.getStock() + cantidad * item.getQuantity());
                        productInventoryRepository.save(inventory);
                    });
        }
    }

    private static final double CONSUMPTION_EPSILON = 1e-6;

    private void consumirBolasCilindro(
            SaleItem item,
            CylinderInventory selectedInventory,
            int balls,
            Branch branch
    ) {
        if (balls <= 0) {
            return;
        }

        int remainingBalls = balls;
        SaleFlavorSelection selectedSelection = null;

        List<CylinderInventory> candidates = obtenerCilindrosDisponiblesDelSabor(
                selectedInventory, branch);

        for (CylinderInventory inventory : candidates) {
            if (remainingBalls <= 0) {
                break;
            }

            double estimatedBalls = obtenerBolasEstimadas(inventory);
            if (estimatedBalls <= 0) {
                continue;
            }

            double currentFraction = inventory.getFraction() == null
                    ? 0
                    : Math.max(0, Math.min(1, inventory.getFraction()));

            if (currentFraction <= 0 || inventory.getStatus() == Status.CYLINDER_VACIO) {
                continue;
            }

            double availableBalls = currentFraction * estimatedBalls;
            int take;

            if (availableBalls + CONSUMPTION_EPSILON >= remainingBalls) {
                take = remainingBalls;
                double newFraction = currentFraction - ((double) take / estimatedBalls);

                if (newFraction <= 1e-9) {
                    inventory.setFraction(0.0);
                    inventory.setStatus(Status.CYLINDER_VACIO);
                } else {
                    inventory.setFraction(Math.min(1.0, newFraction));
                    if (inventory.getStatus() == Status.CYLINDER_LLENO) {
                        inventory.setStatus(Status.CYLINDER_EN_USO);
                    }
                }
            } else {
                // Se agota el resto disponible de este cilindro y se continúa
                // con el siguiente cilindro del mismo sabor.
                take = (int) Math.floor(availableBalls + CONSUMPTION_EPSILON);
                inventory.setFraction(0.0);
                inventory.setStatus(Status.CYLINDER_VACIO);
            }

            cylinderInventoryRepository.save(inventory);

            if (take <= 0) {
                continue;
            }

            SaleFlavorSelection flavorSelection =
                    registrarConsumoSeleccion(item, inventory, take);

            if (Objects.equals(inventory.getId(), selectedInventory.getId())) {
                selectedSelection = flavorSelection;
            }

            remainingBalls -= take;
        }

        if (remainingBalls > 0) {
            // No había más disponibilidad: se conserva el comportamiento
            // anterior, dejando el cilindro seleccionado en cero y vacío.
            selectedInventory.setFraction(0.0);
            selectedInventory.setStatus(Status.CYLINDER_VACIO);
            cylinderInventoryRepository.save(selectedInventory);

            if (selectedSelection == null) {
                registrarConsumoSeleccion(item, selectedInventory, remainingBalls);
            } else {
                selectedSelection.setBalls(selectedSelection.getBalls() + remainingBalls);
            }
        }
    }

    private List<CylinderInventory> obtenerCilindrosDisponiblesDelSabor(
            CylinderInventory selectedInventory,
            Branch branch
    ) {
        String flavor = selectedInventory.getCylinder() == null
                ? null
                : normalizarSabor(selectedInventory.getCylinder().getFlavor());

        List<CylinderInventory> sameBranch =
                cylinderInventoryRepository.findByBranch_Id(branch.getId());

        List<CylinderInventory> candidates = new ArrayList<>();
        for (CylinderInventory inventory : sameBranch) {
            if (inventory == null || inventory.getCylinder() == null) {
                continue;
            }
            if (inventory.getStatus() == Status.CYLINDER_VACIO) {
                continue;
            }
            if (inventory.getFraction() == null || inventory.getFraction() <= 0) {
                continue;
            }
            if (!Objects.equals(flavor, normalizarSabor(inventory.getCylinder().getFlavor()))) {
                continue;
            }
            candidates.add(inventory);
        }

        Long selectedId = selectedInventory.getId();
        candidates.sort(
                Comparator
                        // El cilindro seleccionado (el que el usuario estaba usando)
                        // siempre se consume primero; después se continúa con los
                        // demás cilindros disponibles del mismo sabor.
                        .comparing((CylinderInventory inventory) ->
                                !Objects.equals(inventory.getId(), selectedId))
                        .thenComparingInt(inventory ->
                                prioridadConsumo(inventory.getStatus()))
                        .thenComparingDouble(inventory ->
                                inventory.getStatus() == Status.CYLINDER_EN_USO
                                        ? (inventory.getFraction() == null
                                                ? Double.MAX_VALUE
                                                : inventory.getFraction())
                                        : 0d)
                        .thenComparing(
                                CylinderInventory::getCreatedAt,
                                Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(
                                CylinderInventory::getId,
                                Comparator.nullsLast(Comparator.naturalOrder()))
        );

        return candidates;
    }

    private int prioridadConsumo(Status status) {
        if (status == Status.CYLINDER_EN_USO) return 0;
        if (status == Status.CILINDRO_OTRO) return 1;
        if (status == Status.CYLINDER_LLENO) return 2;
        return 3;
    }

    private String normalizarSabor(String flavor) {
        return flavor == null ? "" : flavor.trim().toLowerCase();
    }

    private double obtenerBolasEstimadas(CylinderInventory inventory) {
        if (inventory.getCylinder() == null
                || inventory.getCylinder().getEstimatedBalls() == null) {
            return 0;
        }
        return inventory.getCylinder().getEstimatedBalls();
    }

    private SaleFlavorSelection registrarConsumoSeleccion(
            SaleItem item,
            CylinderInventory inventory,
            int balls
    ) {
        SaleFlavorSelection flavorSelection = new SaleFlavorSelection();
        flavorSelection.setSaleItem(item);
        flavorSelection.setCylinder(inventory.getCylinder());
        flavorSelection.setCylinderInventoryId(inventory.getId());
        flavorSelection.setBalls(balls);
        item.getFlavorSelections().add(flavorSelection);
        return flavorSelection;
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
        return crearVenta(sale, userId, branchId, null);
    }

    private Sale crearVenta(Sale sale, Long userId, Long branchId, LocalDateTime createdAt) {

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

                // Descontar bolas de cada cilindro, usando primero la fracción
                // disponible y continuando en el siguiente cilindro del mismo sabor.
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

                    consumirBolasCilindro(item, cylinderInventory, selection.getBalls(), branch);
                }

                // ==========================================
                // DESCONTAR ADICIONALES CONFIGURADOS
                // ==========================================

                List<ProductExtra> adicionales = productExtraRepository
                        .findByIceCreamProduct_IdOrderByExtraProduct_NameAscIdAsc(product.getId());

                for (ProductExtra adicional : adicionales) {

                    Product adicionalProduct = adicional.getExtraProduct();

                    if (adicionalProduct == null) {
                        throw new RuntimeException(
                                "No existe el producto adicional configurado para el helado: "
                                        + product.getName()
                        );
                    }

                    int cantidadAdicional = adicional.getQuantity() == null
                            ? 0
                            : adicional.getQuantity();

                    if (cantidadAdicional <= 0) {
                        continue;
                    }

                    ProductInventory pi = productInventoryRepository
                            .findByProductAndBranch(adicionalProduct, branch)
                            .orElseThrow(() -> new RuntimeException(
                                    "No hay inventario registrado para: "
                                            + adicionalProduct.getName()
                                            + " en la sucursal: "
                                            + branch.getName()
                            ));

                    int cantidadTotal = cantidadAdicional * item.getQuantity();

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

        // Validar pago. Con tarjeta o transferencia no se exige monto recibido:
        // se cobra el total exacto.
        boolean cardPayment = Boolean.TRUE.equals(sale.getCardPayment());
        boolean transferPayment = Boolean.TRUE.equals(sale.getTransferPayment());
        validarMetodoPago(cardPayment, transferPayment);
        BigDecimal payment = resolverPago(
                total,
                sale.getPaymentAmount(),
                cardPayment || transferPayment
        );

        // Calcular vuelto
        BigDecimal change = payment.subtract(total);

        sale.setTotalAmount(total);
        sale.setCardPayment(cardPayment);
        sale.setTransferPayment(transferPayment);
        sale.setDayClosed(false);
        sale.setCreatedAt(createdAt != null ? createdAt : LocalDateTime.now());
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
