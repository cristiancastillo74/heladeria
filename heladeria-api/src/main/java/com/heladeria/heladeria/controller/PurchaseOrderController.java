package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.PurchaseOrderCandidateDTO;
import com.heladeria.heladeria.dto.PurchaseOrderItemRequestDTO;
import com.heladeria.heladeria.dto.PurchaseOrderInventoryRequestDTO;
import com.heladeria.heladeria.dto.PurchaseOrderItemResponseDTO;
import com.heladeria.heladeria.dto.PurchaseOrderLinkOptionDTO;
import com.heladeria.heladeria.dto.PurchaseOrderRequestDTO;
import com.heladeria.heladeria.dto.PurchaseOrderResponseDTO;
import com.heladeria.heladeria.model.Branch;
import com.heladeria.heladeria.model.Cylinder;
import com.heladeria.heladeria.model.CylinderInventory;
import com.heladeria.heladeria.model.Product;
import com.heladeria.heladeria.model.ProductInventory;
import com.heladeria.heladeria.model.PurchaseOrder;
import com.heladeria.heladeria.model.PurchaseOrderItem;
import com.heladeria.heladeria.model.PurchaseOrderType;
import com.heladeria.heladeria.model.Status;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.BranchRepository;
import com.heladeria.heladeria.repository.CylinderInventoryRepository;
import com.heladeria.heladeria.repository.CylinderRepository;
import com.heladeria.heladeria.repository.ProductInventoryRepository;
import com.heladeria.heladeria.repository.ProductRepository;
import com.heladeria.heladeria.repository.PurchaseOrderRepository;
import com.heladeria.heladeria.security.UserAccessService;
import jakarta.validation.Valid;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/purchase-orders")
@Transactional
public class PurchaseOrderController {
    private final PurchaseOrderRepository orderRepository;
    private final ProductRepository productRepository;
    private final ProductInventoryRepository productInventoryRepository;
    private final CylinderRepository cylinderRepository;
    private final CylinderInventoryRepository cylinderInventoryRepository;
    private final BranchRepository branchRepository;
    private final UserAccessService accessService;
    private static final String DEFAULT_PRODUCT_UNIT = "unidad";
    private static final String CYLINDER_UNIT = "cilindro";

    public PurchaseOrderController(
            PurchaseOrderRepository orderRepository,
            ProductRepository productRepository,
            ProductInventoryRepository productInventoryRepository,
            CylinderRepository cylinderRepository,
            CylinderInventoryRepository cylinderInventoryRepository,
            BranchRepository branchRepository,
            UserAccessService accessService) {
        this.orderRepository = orderRepository;
        this.productRepository = productRepository;
        this.productInventoryRepository = productInventoryRepository;
        this.cylinderRepository = cylinderRepository;
        this.cylinderInventoryRepository = cylinderInventoryRepository;
        this.branchRepository = branchRepository;
        this.accessService = accessService;
    }

    @GetMapping("/{type}/candidates")
    public List<PurchaseOrderCandidateDTO> candidates(
            @PathVariable PurchaseOrderType type,
            @RequestParam Long branchId,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        accessService.requireAnyPermission(actor,
                viewPermission(type), createPermission(type), updatePermission(type));
        Long scopedBranchId = accessService.resolveBranchScope(actor, branchId);
        if (scopedBranchId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona una sucursal");
        }
        findBranch(scopedBranchId);
        return buildCandidates(type, scopedBranchId);
    }

    @GetMapping("/{type}/link-options")
    public List<PurchaseOrderLinkOptionDTO> linkOptions(
            @PathVariable PurchaseOrderType type,
            @RequestParam Long branchId,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        PurchaseOrderType targetType = oppositeType(type);
        accessService.requireAnyPermission(actor,
                viewPermission(type), createPermission(type), updatePermission(type),
                viewPermission(targetType), "purchase-orders.overview.view");
        Long scopedBranchId = accessService.resolveBranchScope(actor, branchId);
        if (scopedBranchId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona una sucursal");
        }
        findBranch(scopedBranchId);
        return orderRepository.findByTypeAndBranch_IdOrderByTitleAsc(targetType, scopedBranchId).stream()
                .map(order -> new PurchaseOrderLinkOptionDTO(
                        order.getId(), order.getTitle(), order.getOrderCode(),
                        order.getLinkedOrder() == null ? null : order.getLinkedOrder().getId()))
                .sorted(Comparator
                        .comparing((PurchaseOrderLinkOptionDTO option) ->
                                option.code() == null ? "" : option.code(), String.CASE_INSENSITIVE_ORDER)
                        .thenComparing(option ->
                                option.title() == null ? "" : option.title(), String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @GetMapping("/{type}")
    public List<PurchaseOrderResponseDTO> list(
            @PathVariable PurchaseOrderType type,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        accessService.requireAnyPermission(actor, viewPermission(type), "purchase-orders.overview.view");
        boolean allBranches = accessService.hasAllBranches(actor);
        Long actorBranchId = actor.getBranch() == null ? null : actor.getBranch().getId();
        return orderRepository.findByTypeOrderByUpdatedAtDesc(type).stream()
                .filter(order -> allBranches
                        || (actorBranchId != null && order.getBranch() != null
                        && actorBranchId.equals(order.getBranch().getId())))
                .map(this::toResponse)
                .toList();
    }

    @GetMapping("/{type}/{id}")
    public PurchaseOrderResponseDTO get(
            @PathVariable PurchaseOrderType type,
            @PathVariable Long id,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        accessService.requireAnyPermission(actor, viewPermission(type), "purchase-orders.overview.view");
        PurchaseOrder order = findOrder(type, id);
        ensureBranchAccessible(actor, order.getBranch());
        return toResponse(order);
    }

    @PostMapping("/{type}")
    public PurchaseOrderResponseDTO create(
            @PathVariable PurchaseOrderType type,
            @Valid @RequestBody PurchaseOrderRequestDTO request,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        accessService.requirePermission(actor, createPermission(type));
        Branch branch = resolveOrderBranch(actor, request.branchId());
        PurchaseOrder order = new PurchaseOrder();
        order.setType(type);
        order.setBranch(branch);
        order.setCreatedBy(actor);
        order.setCreatedAt(LocalDateTime.now());
        order.setUpdatedAt(order.getCreatedAt());
        applyRequest(order, request);
        PurchaseOrder saved = orderRepository.save(order);
        applyLink(saved, request, true);
        return toResponse(orderRepository.save(saved));
    }

    @PutMapping("/{type}/{id}")
    public PurchaseOrderResponseDTO update(
            @PathVariable PurchaseOrderType type,
            @PathVariable Long id,
            @Valid @RequestBody PurchaseOrderRequestDTO request,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        accessService.requirePermission(actor, updatePermission(type));
        PurchaseOrder order = findOrder(type, id);
        ensureBranchAccessible(actor, order.getBranch());
        if (hasAppliedInventory(order)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "No se puede editar un pedido que ya fue agregado al inventario");
        }
        order.setBranch(resolveOrderBranch(actor, request.branchId()));
        order.setUpdatedAt(LocalDateTime.now());
        applyRequest(order, request);
        applyLink(order, request, false);
        return toResponse(orderRepository.save(order));
    }

    @PostMapping("/{type}/{id}/inventory")
    public PurchaseOrderResponseDTO applyToInventory(
            @PathVariable PurchaseOrderType type,
            @PathVariable Long id,
            @RequestBody(required = false) PurchaseOrderInventoryRequestDTO request,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        accessService.requireAnyPermission(actor, viewPermission(type), "purchase-orders.overview.view");
        accessService.requirePermission(actor,
                type == PurchaseOrderType.PRODUCT ? "product-inventory.update" : "cylinder-inventory.update");
        PurchaseOrder order = orderRepository.findByIdAndTypeForUpdate(id, type)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reporte de pedido no encontrado"));
        ensureBranchAccessible(actor, order.getBranch());
        if (order.isInventoryApplied()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Este pedido ya fue agregado al inventario");
        }
        if (order.getItems() == null || order.getItems().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El pedido no tiene artículos para agregar al inventario");
        }

        List<PurchaseOrderItem> pendingItems = order.getItems().stream()
                .filter(item -> !isItemInventoryApplied(item))
                .toList();
        if (pendingItems.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Todas las líneas del pedido ya fueron agregadas al inventario");
        }

        List<PurchaseOrderItem> itemsToApply;
        if (request != null && request.itemIds() != null && !request.itemIds().isEmpty()) {
            Set<Long> requestedLineIds = new LinkedHashSet<>();
            for (Long lineId : request.itemIds()) {
                if (lineId != null) requestedLineIds.add(lineId);
            }
            if (requestedLineIds.isEmpty()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Selecciona al menos un artículo para agregar al inventario");
            }
            itemsToApply = new ArrayList<>();
            for (Long lineId : requestedLineIds) {
                PurchaseOrderItem match = order.getItems().stream()
                        .filter(item -> lineId.equals(item.getId()))
                        .findFirst()
                        .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                                "El artículo seleccionado no pertenece a este pedido"));
                if (isItemInventoryApplied(match)) {
                    throw new ResponseStatusException(HttpStatus.CONFLICT,
                            "El artículo " + match.getItemName() + " ya fue agregado al inventario");
                }
                itemsToApply.add(match);
            }
        } else {
            itemsToApply = new ArrayList<>(pendingItems);
        }

        LocalDateTime now = LocalDateTime.now();
        Branch branch = order.getBranch();
        for (PurchaseOrderItem item : itemsToApply) {
            if (type == PurchaseOrderType.PRODUCT) {
                applyProductItem(item, branch, now);
            } else {
                applyIceCreamItem(item, branch, actor, now);
            }
            item.setInventoryApplied(Boolean.TRUE);
            item.setInventoryAppliedAt(now);
        }
        order.setUpdatedAt(now);
        boolean allApplied = order.getItems().stream().allMatch(this::isItemInventoryApplied);
        if (allApplied) {
            markOrderInventoryApplied(order, actor, now);
        }
        return toResponse(orderRepository.save(order));
    }

    private void markOrderInventoryApplied(PurchaseOrder order, User actor, LocalDateTime now) {
        order.setInventoryApplied(Boolean.TRUE);
        order.setInventoryAppliedAt(now);
        order.setInventoryAppliedBy(actor);
        order.setUpdatedAt(now);
    }

    private boolean isItemInventoryApplied(PurchaseOrderItem item) {
        return item != null && Boolean.TRUE.equals(item.getInventoryApplied());
    }

    private boolean hasAppliedInventory(PurchaseOrder order) {
        if (order == null) return false;
        if (order.isInventoryApplied()) return true;
        return order.getItems() != null && order.getItems().stream().anyMatch(this::isItemInventoryApplied);
    }

    private void applyProductItem(PurchaseOrderItem item, Branch branch, LocalDateTime now) {
        Product product = item.getProduct();
        if (product == null || product.getId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El artículo " + item.getItemName() + " ya no existe");
        }
        BigDecimal quantity = item.getRequestedQuantity();
        if (quantity == null || quantity.signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "La cantidad del artículo " + item.getItemName() + " no es válida");
        }
        int amount = quantity.setScale(0, RoundingMode.HALF_UP).intValue();
        if (amount <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "La cantidad del artículo " + item.getItemName() + " no es válida");
        }
        ProductInventory inventory = productInventoryRepository
                .findByProductAndBranch(product, branch)
                .orElse(null);
        if (inventory == null) {
            inventory = new ProductInventory();
            inventory.setProduct(product);
            inventory.setBranch(branch);
            inventory.setStock(amount);
            inventory.setCreatedAt(now);
            inventory.setUpdatedAt(now);
        } else {
            int currentStock = inventory.getStock() == null ? 0 : inventory.getStock();
            inventory.setStock(currentStock + amount);
            inventory.setUpdatedAt(now);
        }
        productInventoryRepository.save(inventory);
    }

    private void applyIceCreamItem(PurchaseOrderItem item, Branch branch, User actor, LocalDateTime now) {
        Cylinder cylinder = item.getCylinder();
        if (cylinder == null || cylinder.getId() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El artículo " + item.getItemName() + " ya no existe");
        }
        BigDecimal quantity = item.getRequestedQuantity();
        if (quantity == null || quantity.signum() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "La cantidad del artículo " + item.getItemName() + " no es válida");
        }
        double total = quantity.doubleValue();
        int wholeCylinders = (int) Math.floor(total + 1e-9);
        double remainder = total - wholeCylinders;
        List<Double> purchasedSizes = new ArrayList<>();
        for (int index = 0; index < wholeCylinders; index++) {
            purchasedSizes.add(1.0);
        }
        if (remainder > 1e-9) {
            purchasedSizes.add(Math.min(1.0, remainder));
        }

        List<CylinderInventory> existing = cylinderInventoryRepository
                .findAllByCylinderAndBranchOrderByCreatedAtAsc(cylinder, branch);
        List<CylinderInventory> emptyRecords = new ArrayList<>();
        for (CylinderInventory inventory : existing) {
            if (inventory.getStatus() == Status.CYLINDER_VACIO
                    || inventory.getFraction() == null
                    || inventory.getFraction() <= 0) {
                emptyRecords.add(inventory);
            }
        }

        int nextEmpty = 0;
        for (double size : purchasedSizes) {
            CylinderInventory inventory;
            if (nextEmpty < emptyRecords.size()) {
                inventory = emptyRecords.get(nextEmpty++);
                inventory.setStatus(Status.CYLINDER_LLENO);
                inventory.setFraction(size);
                inventory.setUser(actor);
                inventory.setUpdatedAt(now);
            } else {
                inventory = new CylinderInventory();
                inventory.setCylinder(cylinder);
                inventory.setBranch(branch);
                inventory.setStatus(Status.CYLINDER_LLENO);
                inventory.setFraction(size);
                inventory.setUser(actor);
                inventory.setCreatedAt(now);
                inventory.setUpdatedAt(now);
            }
            cylinderInventoryRepository.save(inventory);
        }
    }

    private List<PurchaseOrderCandidateDTO> buildCandidates(PurchaseOrderType type, Long branchId) {
        if (type == PurchaseOrderType.PRODUCT) {
            Map<Long, Integer> stockByProduct = new HashMap<>();
            for (ProductInventory inventory : productInventoryRepository.findByBranch_Id(branchId)) {
                if (inventory.getProduct() != null && inventory.getStock() != null) {
                    stockByProduct.merge(inventory.getProduct().getId(), inventory.getStock(), Integer::sum);
                }
            }
            return productRepository.findAll().stream()
                    .filter(product -> !Boolean.TRUE.equals(product.getIsIceCream()))
                    .map(product -> new PurchaseOrderCandidateDTO(
                            product.getId(), product.getName(),
                            stockByProduct.getOrDefault(product.getId(), 0).doubleValue(),
                            productUnit(product), product.getPurchasePrice()))
                    .sorted(Comparator.comparing(PurchaseOrderCandidateDTO::currentStock)
                            .thenComparing(PurchaseOrderCandidateDTO::name, String.CASE_INSENSITIVE_ORDER))
                    .toList();
        }

        Map<Long, Double> stockByCylinder = new HashMap<>();
        for (CylinderInventory inventory : cylinderInventoryRepository.findByBranch_Id(branchId)) {
            if (inventory.getCylinder() != null && inventory.getFraction() != null) {
                stockByCylinder.merge(inventory.getCylinder().getId(), inventory.getFraction(), Double::sum);
            }
        }
        return cylinderRepository.findAllByOrderByFlavorAsc().stream()
                .map(cylinder -> new PurchaseOrderCandidateDTO(
                        cylinder.getId(), cylinder.getFlavor(),
                        stockByCylinder.getOrDefault(cylinder.getId(), 0.0),
                        CYLINDER_UNIT, cylinder.getPurchasePrice()))
                .sorted(Comparator.comparing(PurchaseOrderCandidateDTO::currentStock)
                        .thenComparing(PurchaseOrderCandidateDTO::name, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    private void applyRequest(PurchaseOrder order, PurchaseOrderRequestDTO request) {
        if (request.items() == null || request.items().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Agrega al menos un artículo al pedido");
        }
        order.setTitle(request.title() == null || request.title().isBlank()
                ? (order.getType() == PurchaseOrderType.PRODUCT ? "Pedido de productos" : "Pedido de helados")
                : request.title().trim());
        String orderCode = normalize(request.code());
        if (orderCode != null && orderCode.length() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El código del pedido no puede superar 100 caracteres");
        }
        order.setOrderCode(orderCode);
        order.setIncludePrices(request.includePrices());
        order.getItems().clear();

        Map<Long, PurchaseOrderCandidateDTO> candidates = new HashMap<>();
        buildCandidates(order.getType(), order.getBranch().getId())
                .forEach(candidate -> candidates.put(candidate.id(), candidate));
        for (PurchaseOrderItemRequestDTO lineRequest : request.items()) {
            PurchaseOrderCandidateDTO candidate = candidates.get(lineRequest.itemId());
            if (candidate == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El artículo no pertenece al tipo de pedido seleccionado");
            }
            BigDecimal price = lineRequest.unitPrice();
            if (request.includePrices() && (price == null || price.signum() < 0)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Indica un precio unitario válido para cada línea");
            }

            PurchaseOrderItem item = new PurchaseOrderItem();
            item.setPurchaseOrder(order);
            item.setItemName(candidate.name());
            item.setCurrentStock(candidate.currentStock());
            item.setUnitOfMeasure(candidate.unit());
            item.setRequestedQuantity(lineRequest.quantity());
            item.setUnitPrice(request.includePrices() ? price : null);
            if (order.getType() == PurchaseOrderType.PRODUCT) {
                Product product = productRepository.findById(candidate.id()).orElseThrow();
                item.setProduct(product);
            } else {
                Cylinder cylinder = cylinderRepository.findById(candidate.id()).orElseThrow();
                item.setCylinder(cylinder);
            }
            order.getItems().add(item);
        }
    }

    private void applyLink(PurchaseOrder order, PurchaseOrderRequestDTO request, boolean isNew) {
        PurchaseOrderType targetType = oppositeType(order.getType());
        PurchaseOrder target = null;
        if (request.linkedOrderId() != null) {
            target = orderRepository.findByIdAndType(request.linkedOrderId(), targetType)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "No se encontró un pedido de " + typeLabel(targetType) + " para vincular"));
            if (target.getBranch() == null || order.getBranch() == null
                    || !target.getBranch().getId().equals(order.getBranch().getId())) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "El pedido a vincular debe pertenecer a la misma sucursal");
            }
        } else {
            String linkedTitle = normalize(request.linkedOrderTitle());
            String linkedCode = normalize(request.linkedOrderCode());
            if ((linkedTitle == null) != (linkedCode == null)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Indica el nombre y el código del pedido para vincularlo");
            }
            if (linkedTitle != null) {
                List<PurchaseOrder> matches = orderRepository
                        .findByTypeAndBranch_IdAndTitleIgnoreCaseAndOrderCodeIgnoreCase(
                                targetType, order.getBranch().getId(), linkedTitle, linkedCode);
                if (matches.isEmpty()) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "No se encontró un pedido de " + typeLabel(targetType)
                                    + " con ese nombre y código en la sucursal seleccionada");
                }
                if (matches.size() > 1) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Hay más de un pedido de " + typeLabel(targetType)
                                    + " con ese nombre y código; ajusta el código para identificar uno solo");
                }
                target = matches.get(0);
            }
        }
        if (target == null) {
            unlink(order);
            return;
        }

        PurchaseOrder current = order.getLinkedOrder();
        if (current != null && current.getId() != null && current.getId().equals(target.getId())) {
            target.setLinkedOrder(order);
            syncLinkedIdentity(order, target, request, isNew);
            return;
        }
        PurchaseOrder existingTargetLink = target.getLinkedOrder();
        if (existingTargetLink != null && (existingTargetLink.getId() == null
                || !existingTargetLink.getId().equals(order.getId()))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "El pedido de " + typeLabel(targetType) + " seleccionado ya está vinculado con otro pedido");
        }

        unlink(order);
        order.setLinkedOrder(target);
        target.setLinkedOrder(order);
        syncLinkedIdentity(order, target, request, isNew);
    }

    private void syncLinkedIdentity(
            PurchaseOrder order, PurchaseOrder target, PurchaseOrderRequestDTO request, boolean isNew) {
        boolean titleProvided = request.title() != null && !request.title().isBlank();
        String canonicalTitle;
        if (titleProvided) {
            canonicalTitle = order.getTitle();
        } else if (isNew && target.getTitle() != null && !target.getTitle().isBlank()) {
            canonicalTitle = target.getTitle();
        } else {
            canonicalTitle = order.getTitle();
        }

        String canonicalCode;
        if (order.getOrderCode() != null) {
            canonicalCode = order.getOrderCode();
        } else if (isNew && target.getOrderCode() != null) {
            canonicalCode = target.getOrderCode();
        } else {
            canonicalCode = null;
        }

        String nowTitle = order.getTitle();
        String nowCode = order.getOrderCode();
        String targetTitle = target.getTitle();
        String targetCode = target.getOrderCode();
        order.setTitle(canonicalTitle);
        order.setOrderCode(canonicalCode);
        target.setTitle(canonicalTitle);
        target.setOrderCode(canonicalCode);
        if (!java.util.Objects.equals(nowTitle, canonicalTitle)
                || !java.util.Objects.equals(nowCode, canonicalCode)) {
            order.setUpdatedAt(LocalDateTime.now());
        }
        if (!java.util.Objects.equals(targetTitle, canonicalTitle)
                || !java.util.Objects.equals(targetCode, canonicalCode)) {
            target.setUpdatedAt(LocalDateTime.now());
        }
    }

    private void unlink(PurchaseOrder order) {
        PurchaseOrder current = order.getLinkedOrder();
        order.setLinkedOrder(null);
        if (current == null || current.getLinkedOrder() == null) return;
        PurchaseOrder currentLink = current.getLinkedOrder();
        if (currentLink.getId() == null || order.getId() == null
                || currentLink.getId().equals(order.getId())) {
            current.setLinkedOrder(null);
        }
    }

    private String normalize(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private PurchaseOrderType oppositeType(PurchaseOrderType type) {
        return type == PurchaseOrderType.PRODUCT ? PurchaseOrderType.ICE_CREAM : PurchaseOrderType.PRODUCT;
    }

    private String typeLabel(PurchaseOrderType type) {
        return type == PurchaseOrderType.PRODUCT ? "productos" : "helados";
    }

    private Branch resolveOrderBranch(User actor, Long requestedBranchId) {
        if (!accessService.hasAllBranches(actor)) {
            if (actor.getBranch() == null) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tu usuario no tiene sucursal asignada");
            }
            if (requestedBranchId != null && !actor.getBranch().getId().equals(requestedBranchId)) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes crear pedidos para otra sucursal");
            }
            return actor.getBranch();
        }
        if (requestedBranchId == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona la sucursal del pedido");
        }
        return findBranch(requestedBranchId);
    }

    private void ensureBranchAccessible(User actor, Branch branch) {
        if (accessService.hasAllBranches(actor)) return;
        if (branch == null || actor.getBranch() == null
                || !actor.getBranch().getId().equals(branch.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes acceder a pedidos de otra sucursal");
        }
    }

    private String productUnit(Product product) {
        if (product == null) return DEFAULT_PRODUCT_UNIT;
        String unit = product.getUnitOfMeasure();
        return unit == null || unit.isBlank() ? DEFAULT_PRODUCT_UNIT : unit.trim();
    }

    private String itemUnit(PurchaseOrderItem item, PurchaseOrder order) {
        String unit = item.getUnitOfMeasure();
        if (unit != null && !unit.isBlank()) return unit.trim();
        if (order.getType() == PurchaseOrderType.PRODUCT) {
            return item.getProduct() != null ? productUnit(item.getProduct()) : DEFAULT_PRODUCT_UNIT;
        }
        return CYLINDER_UNIT;
    }

    private String typeKey(PurchaseOrderType type) {
        return type == PurchaseOrderType.PRODUCT ? "products" : "ice-creams";
    }

    private String viewPermission(PurchaseOrderType type) {
        return "purchase-orders." + typeKey(type) + ".view";
    }

    private String createPermission(PurchaseOrderType type) {
        return "purchase-orders." + typeKey(type) + ".create";
    }

    private String updatePermission(PurchaseOrderType type) {
        return "purchase-orders." + typeKey(type) + ".update";
    }

    private Branch findBranch(Long branchId) {
        return branchRepository.findById(branchId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sucursal no encontrada"));
    }

    private PurchaseOrder findOrder(PurchaseOrderType type, Long id) {
        return orderRepository.findByIdAndType(id, type)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Reporte de pedido no encontrado"));
    }

    private PurchaseOrderResponseDTO toResponse(PurchaseOrder order) {
        Map<Long, Integer> productStockByProduct = new HashMap<>();
        Map<Long, Double> cylinderStockByCylinder = new HashMap<>();
        if (order.getBranch() != null && order.getBranch().getId() != null) {
            for (ProductInventory inventory : productInventoryRepository.findByBranch_Id(order.getBranch().getId())) {
                if (inventory.getProduct() != null && inventory.getProduct().getId() != null) {
                    int stock = inventory.getStock() == null ? 0 : inventory.getStock();
                    productStockByProduct.merge(inventory.getProduct().getId(), stock, Integer::sum);
                }
            }
            for (CylinderInventory inventory : cylinderInventoryRepository.findByBranch_Id(order.getBranch().getId())) {
                if (inventory.getCylinder() != null && inventory.getCylinder().getId() != null) {
                    double fraction = inventory.getFraction() == null ? 0 : inventory.getFraction();
                    cylinderStockByCylinder.merge(inventory.getCylinder().getId(), fraction, Double::sum);
                }
            }
        }
        List<PurchaseOrderItemResponseDTO> items = order.getItems().stream()
                .map(item -> {
                    Long catalogId = item.getProduct() != null
                            ? item.getProduct().getId() : item.getCylinder().getId();
                    double liveStock = order.getType() == PurchaseOrderType.PRODUCT
                            ? productStockByProduct.getOrDefault(catalogId, 0).doubleValue()
                            : cylinderStockByCylinder.getOrDefault(catalogId, 0.0);
                    boolean itemApplied = order.isInventoryApplied() || isItemInventoryApplied(item);
                    double resultingStock = liveStock
                            + (itemApplied ? 0.0 : requestedInventoryQuantity(order.getType(), item));
                    return new PurchaseOrderItemResponseDTO(
                            catalogId, item.getItemName(), item.getCurrentStock(),
                            itemUnit(item, order), item.getRequestedQuantity(), item.getUnitPrice(),
                            item.getId(), itemApplied, item.getInventoryAppliedAt(),
                            liveStock, resultingStock);
                })
                .toList();
        PurchaseOrder linked = order.getLinkedOrder();
        return new PurchaseOrderResponseDTO(
                order.getId(), order.getType(), order.getTitle(), order.getOrderCode(),
                order.getBranch().getId(), order.getBranch().getName(), order.isIncludePrices(),
                order.getCreatedAt(), order.getUpdatedAt(), order.getCreatedBy().getUsername(),
                order.isInventoryApplied(), order.getInventoryAppliedAt(),
                order.getInventoryAppliedBy() == null ? null : order.getInventoryAppliedBy().getUsername(),
                linked == null ? null : linked.getId(),
                linked == null ? null : linked.getType(),
                linked == null ? null : linked.getTitle(),
                linked == null ? null : linked.getOrderCode(),
                items);
    }

    private double requestedInventoryQuantity(PurchaseOrderType type, PurchaseOrderItem item) {
        BigDecimal quantity = item.getRequestedQuantity();
        if (quantity == null || quantity.signum() <= 0) return 0.0;
        if (type == PurchaseOrderType.PRODUCT) {
            return quantity.setScale(0, RoundingMode.HALF_UP).doubleValue();
        }
        return quantity.doubleValue();
    }
}
