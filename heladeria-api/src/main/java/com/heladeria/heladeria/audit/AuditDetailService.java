package com.heladeria.heladeria.audit;

import com.heladeria.heladeria.dto.AccessRoleDTO;
import com.heladeria.heladeria.dto.BrandingDTO;
import com.heladeria.heladeria.dto.CatalogOptionDTO;
import com.heladeria.heladeria.dto.InventoryThresholdDTO;
import com.heladeria.heladeria.dto.ProductExtraDTO;
import com.heladeria.heladeria.dto.PurchaseOrderItemResponseDTO;
import com.heladeria.heladeria.dto.PurchaseOrderResponseDTO;
import com.heladeria.heladeria.dto.RoleSummaryDTO;
import com.heladeria.heladeria.dto.SaleFlavorDetailDTO;
import com.heladeria.heladeria.dto.SaleHistoryDTO;
import com.heladeria.heladeria.dto.SaleItemDetailDTO;
import com.heladeria.heladeria.dto.UserResponseDTO;
import com.heladeria.heladeria.model.AccessRole;
import com.heladeria.heladeria.model.Branch;
import com.heladeria.heladeria.model.Cylinder;
import com.heladeria.heladeria.model.CylinderInventory;
import com.heladeria.heladeria.model.CylinderType;
import com.heladeria.heladeria.model.Expense;
import com.heladeria.heladeria.model.ExpenseClassification;
import com.heladeria.heladeria.model.Product;
import com.heladeria.heladeria.model.ProductCategory;
import com.heladeria.heladeria.model.ProductExtra;
import com.heladeria.heladeria.model.ProductInventory;
import com.heladeria.heladeria.model.ProductStatus;
import com.heladeria.heladeria.model.PurchaseOrder;
import com.heladeria.heladeria.model.PurchaseOrderItem;
import com.heladeria.heladeria.model.PurchaseOrderType;
import com.heladeria.heladeria.model.Sale;
import com.heladeria.heladeria.model.SaleFlavorSelection;
import com.heladeria.heladeria.model.SaleItem;
import com.heladeria.heladeria.model.Status;
import com.heladeria.heladeria.model.SystemBranding;
import com.heladeria.heladeria.model.TypeExpense;
import com.heladeria.heladeria.model.User;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.servlet.http.HttpServletRequest;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Captura el estado previo y posterior de las mutaciones para que la auditoría
 * indique exactamente qué cambió (valores anteriores y nuevos).
 */
@Service
public class AuditDetailService {

    private static final Logger logger = LoggerFactory.getLogger(AuditDetailService.class);
    private static final Pattern ID_SEGMENT = Pattern.compile("/(\\d+)(?=/|$)");
    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter.ofPattern("dd/MM/yyyy");
    private static final DateTimeFormatter DATE_TIME_FORMAT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");

    public enum Kind {
        PRODUCT_INVENTORY("inventario de productos", "el inventario de productos"),
        CYLINDER_INVENTORY("inventario de helados", "el inventario de helados"),
        PRODUCT("producto", "el producto"),
        CYLINDER("cilindro", "el cilindro"),
        EXPENSE("gasto", "el gasto"),
        SALE("venta", "la venta"),
        PURCHASE_ORDER("pedido", "el pedido"),
        USER("usuario", "el usuario"),
        ROLE("rol", "el rol"),
        BRANCH("sucursal", "la sucursal"),
        CATEGORY("categoría", "la categoría"),
        PRODUCT_STATUS("estado de producto", "el estado de producto"),
        CYLINDER_TYPE("tipo de cilindro", "el tipo de cilindro"),
        PRODUCT_EXTRA("producto extra", "la configuración de producto extra"),
        PRODUCT_THRESHOLD("mínimo de stock del producto", "el mínimo de stock del producto"),
        CYLINDER_THRESHOLD("alerta de cilindro", "la alerta de cilindro"),
        SYSTEM_BRANDING("configuración de marca", "la configuración de marca");

        private final String noun;
        private final String phrase;

        Kind(String noun, String phrase) {
            this.noun = noun;
            this.phrase = phrase;
        }

        public String noun() {
            return noun;
        }

        public String phrase() {
            return phrase;
        }
    }

    public record Field(String label, Object raw, String display) {}

    public static final class AuditSnapshot {
        private final Kind kind;
        private final Long id;
        private final Map<String, Field> fields = new LinkedHashMap<>();

        private AuditSnapshot(Kind kind, Long id) {
            this.kind = kind;
            this.id = id;
        }

        public Kind kind() {
            return kind;
        }

        public Long id() {
            return id;
        }

        public Map<String, Field> fields() {
            return fields;
        }

        void add(String key, String label, Object raw) {
            fields.put(key, new Field(label, raw, defaultDisplay(raw)));
        }

        void add(String key, String label, Object raw, String display) {
            fields.put(key, new Field(label, raw, display == null || display.isBlank() ? "—" : display));
        }

        public String display(String key) {
            Field field = fields.get(key);
            return field == null ? "—" : field.display();
        }

        public Object raw(String key) {
            Field field = fields.get(key);
            return field == null ? null : field.raw();
        }
    }

    public record AuditContext(AuditSnapshot before, boolean addToExisting) {}

    public record AuditEntry(String operation, String details) {}

    @PersistenceContext
    private EntityManager entityManager;

    private final TransactionTemplate readTransaction;

    public AuditDetailService(PlatformTransactionManager transactionManager) {
        this.readTransaction = new TransactionTemplate(transactionManager);
        this.readTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.readTransaction.setReadOnly(true);
    }

    public AuditContext capture(String controllerName, String routeKey, HttpServletRequest request,
                                Object[] arguments, String username) {
        try {
            boolean addToExisting = "true".equalsIgnoreCase(request.getParameter("addToExisting"));
            if ("ProductInventoryController".equals(controllerName) && addToExisting) {
                ProductInventory requestBody = firstArgument(arguments, ProductInventory.class);
                if (requestBody != null && requestBody.getId() == null) {
                    AuditSnapshot existing = findExistingProductInventory(requestBody, username);
                    return new AuditContext(existing, true);
                }
            }

            Class<?> entityClass = entityClass(controllerName, routeKey);
            if (entityClass == null) {
                return new AuditContext(null, addToExisting);
            }

            if (entityClass == SystemBranding.class) {
                AuditSnapshot existing = readTransaction.execute(status -> {
                    SystemBranding branding = entityManager.find(SystemBranding.class, SystemBranding.SINGLETON_ID);
                    return branding == null ? null : snapshotEntity(branding, routeKey);
                });
                return new AuditContext(existing, addToExisting);
            }

            Long id = pathId(request);
            if (id == null) id = argumentId(arguments);
            if (id == null) {
                return new AuditContext(null, addToExisting);
            }

            final Long targetId = id;
            AuditSnapshot before = readTransaction.execute(status -> {
                Object entity = entityManager.find(entityClass, targetId);
                return entity == null ? null : snapshotEntity(entity, routeKey);
            });
            return new AuditContext(before, addToExisting);
        } catch (RuntimeException exception) {
            logger.warn("No se pudo capturar el estado previo para auditoría: {}", exception.getMessage());
            return new AuditContext(null, false);
        }
    }

    public AuditEntry describe(AuditContext context, String routeKey, HttpServletRequest request,
                               Object[] arguments, Object result) {
        try {
            AuditSnapshot before = context == null ? null : context.before();
            boolean addToExisting = context != null && context.addToExisting();
            boolean isDelete = "DELETE".equalsIgnoreCase(request.getMethod());
            AuditSnapshot after = isDelete ? null : snapshotResult(result, routeKey, arguments);

            Kind kind = before != null ? before.kind() : after != null ? after.kind() : null;
            if (kind == null) {
                return new AuditEntry(null, null);
            }

            if (isDelete) {
                String operation = inventoryOperation(kind, "ELIMINAR", before, null, false);
                return new AuditEntry(operation, describeDelete(before));
            }

            if (before == null) {
                String details = after == null ? null : describeCreate(after);
                String operation = inventoryOperation(kind, "REGISTRAR", null, after, false);
                return new AuditEntry(operation, details);
            }

            if (after == null) {
                return new AuditEntry(null, null);
            }

            String details = describeUpdate(before, after, addToExisting);
            String operation = inventoryOperation(kind, "ACTUALIZAR", before, after, addToExisting);
            return new AuditEntry(operation, details);
        } catch (RuntimeException exception) {
            logger.warn("No se pudo generar el detalle de auditoría: {}", exception.getMessage());
            return new AuditEntry(null, null);
        }
    }

    private AuditSnapshot findExistingProductInventory(ProductInventory requestBody, String username) {
        return readTransaction.execute(status -> {
            if (requestBody.getProduct() == null || requestBody.getProduct().getId() == null) {
                return null;
            }
            Long branchId = requestBody.getBranch() == null ? null : requestBody.getBranch().getId();
            if (branchId == null && username != null) {
                List<Long> branchIds = entityManager.createQuery(
                                "select u.branch.id from User u where u.username = :username", Long.class)
                        .setParameter("username", username)
                        .setMaxResults(1)
                        .getResultList();
                branchId = branchIds.isEmpty() ? null : branchIds.get(0);
            }
            if (branchId == null) {
                return null;
            }
            List<ProductInventory> matches = entityManager.createQuery(
                            "select pi from ProductInventory pi "
                                    + "join fetch pi.product join fetch pi.branch "
                                    + "where pi.product.id = :productId and pi.branch.id = :branchId",
                            ProductInventory.class)
                    .setParameter("productId", requestBody.getProduct().getId())
                    .setParameter("branchId", branchId)
                    .setMaxResults(1)
                    .getResultList();
            return matches.isEmpty() ? null : snapshotEntity(matches.get(0), "helados-productInventory");
        });
    }

    private Class<?> entityClass(String controllerName, String routeKey) {
        return switch (controllerName) {
            case "ProductInventoryController" -> ProductInventory.class;
            case "CylinderInventoryController" -> CylinderInventory.class;
            case "ProductController" -> Product.class;
            case "CylinderController" -> Cylinder.class;
            case "ExpenseController" -> Expense.class;
            case "SaleController" -> Sale.class;
            case "PurchaseOrderController" -> PurchaseOrder.class;
            case "UserManagementController" -> User.class;
            case "AccessRoleController" -> AccessRole.class;
            case "AdminConfigurationController" -> adminEntityClass(routeKey);
            case "BrandingController" -> SystemBranding.class;
            default -> null;
        };
    }

    private Class<?> adminEntityClass(String routeKey) {
        if (routeKey.endsWith("api-admin-branches")) return Branch.class;
        if (routeKey.endsWith("api-admin-categories")) return ProductCategory.class;
        if (routeKey.endsWith("api-admin-product-statuses")) return ProductStatus.class;
        if (routeKey.endsWith("api-admin-cylinder-types")) return CylinderType.class;
        if (routeKey.endsWith("api-admin-product-extras")) return ProductExtra.class;
        if (routeKey.endsWith("api-admin-inventory-thresholds-products")) return Product.class;
        if (routeKey.endsWith("api-admin-inventory-thresholds-cylinders")) return Cylinder.class;
        return null;
    }

    private Long pathId(HttpServletRequest request) {
        Matcher matcher = ID_SEGMENT.matcher(request.getRequestURI());
        Long id = null;
        while (matcher.find()) {
            try {
                id = Long.valueOf(matcher.group(1));
            } catch (NumberFormatException ignored) {
                // continuar con el siguiente segmento
            }
        }
        return id;
    }

    private Long argumentId(Object[] arguments) {
        for (Object argument : arguments) {
            Long id = objectId(argument);
            if (id != null) return id;
        }
        return null;
    }

    private Long objectId(Object value) {
        if (value == null || value instanceof Collection<?> || value.getClass().isArray()) return null;
        for (String methodName : new String[] {"getId", "getIdUser", "id"}) {
            try {
                Object id = value.getClass().getMethod(methodName).invoke(value);
                if (id instanceof Number number) return number.longValue();
            } catch (ReflectiveOperationException ignored) {
                // probar el siguiente método
            }
        }
        return null;
    }

    private <T> T firstArgument(Object[] arguments, Class<T> type) {
        if (arguments == null) return null;
        for (Object argument : arguments) {
            if (type.isInstance(argument)) return type.cast(argument);
        }
        return null;
    }

    private AuditSnapshot snapshotResult(Object result, String routeKey, Object[] arguments) {
        Object value = result instanceof ResponseEntity<?> response ? response.getBody() : result;
        if (value == null) return null;
        try {
            if (value instanceof InventoryThresholdDTO dto) return snapshotThreshold(dto, routeKey);
            if (value instanceof ProductExtraDTO dto) return snapshotProductExtraDto(dto);
            if (value instanceof BrandingDTO dto) return snapshotBrandingDto(dto);
            if (value instanceof UserResponseDTO dto) return snapshotUserDto(dto);
            if (value instanceof AccessRoleDTO dto) return snapshotRoleDto(dto);
            if (value instanceof PurchaseOrderResponseDTO dto) return snapshotPurchaseOrderDto(dto);
            if (value instanceof SaleHistoryDTO dto) return snapshotSaleDto(dto);
            if (value instanceof CatalogOptionDTO dto) return snapshotCatalogDto(dto, routeKey);
            if (isEntity(value)) {
                AuditSnapshot snapshot = snapshotEntity(value, routeKey);
                if (snapshot != null && snapshot.kind() == Kind.SALE
                        && "—".equals(snapshot.display("articulos"))) {
                    Sale requestSale = firstArgument(arguments, Sale.class);
                    if (requestSale != null && requestSale != value) {
                        snapshot.add("articulos", "Artículos", null, safeText(() -> saleItemsSummary(requestSale)));
                    }
                }
                return snapshot;
            }
        } catch (RuntimeException exception) {
            logger.warn("No se pudo crear snapshot del resultado de auditoría: {}", exception.getMessage());
        }
        return null;
    }

    private boolean isEntity(Object value) {
        return value instanceof ProductInventory
                || value instanceof CylinderInventory
                || value instanceof Product
                || value instanceof Cylinder
                || value instanceof Expense
                || value instanceof Sale
                || value instanceof PurchaseOrder
                || value instanceof User
                || value instanceof AccessRole
                || value instanceof Branch
                || value instanceof ProductCategory
                || value instanceof ProductStatus
                || value instanceof CylinderType
                || value instanceof ProductExtra
                || value instanceof SystemBranding;
    }

    private AuditSnapshot snapshotEntity(Object entity, String routeKey) {
        if (entity instanceof ProductInventory value) return snapshotProductInventory(value);
        if (entity instanceof CylinderInventory value) return snapshotCylinderInventory(value);
        if (entity instanceof Product value) {
            if (routeKey != null && routeKey.endsWith("api-admin-inventory-thresholds-products")) {
                return snapshotProductThreshold(value);
            }
            return snapshotProduct(value);
        }
        if (entity instanceof Cylinder value) {
            if (routeKey != null && routeKey.endsWith("api-admin-inventory-thresholds-cylinders")) {
                return snapshotCylinderThreshold(value);
            }
            return snapshotCylinder(value);
        }
        if (entity instanceof Expense value) return snapshotExpense(value);
        if (entity instanceof Sale value) return snapshotSale(value);
        if (entity instanceof PurchaseOrder value) return snapshotPurchaseOrder(value);
        if (entity instanceof User value) return snapshotUser(value);
        if (entity instanceof AccessRole value) return snapshotRole(value);
        if (entity instanceof Branch value) return snapshotBranch(value);
        if (entity instanceof ProductCategory value) return snapshotNamed(Kind.CATEGORY, value.getId(), value.getName());
        if (entity instanceof ProductStatus value) return snapshotNamed(Kind.PRODUCT_STATUS, value.getId(), value.getName());
        if (entity instanceof CylinderType value) return snapshotCylinderType(value.getId(), value.getName(), value.getFraction());
        if (entity instanceof ProductExtra value) return snapshotProductExtra(value);
        if (entity instanceof SystemBranding value) return snapshotBranding(value);
        return null;
    }

    private AuditSnapshot snapshotProductInventory(ProductInventory value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.PRODUCT_INVENTORY, value.getId());
        snapshot.add("producto", "Producto", safeText(() -> value.getProduct() == null ? null : value.getProduct().getName()));
        snapshot.add("sucursal", "Sucursal", safeText(() -> value.getBranch() == null ? null : value.getBranch().getName()));
        int stock = value.getStock() == null ? 0 : value.getStock();
        snapshot.add("existencia", "Existencia", stock, units(stock));
        return snapshot;
    }

    private AuditSnapshot snapshotCylinderInventory(CylinderInventory value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.CYLINDER_INVENTORY, value.getId());
        snapshot.add("cilindro", "Cilindro", safeText(() -> value.getCylinder() == null ? null : value.getCylinder().getFlavor()));
        snapshot.add("sucursal", "Sucursal", safeText(() -> value.getBranch() == null ? null : value.getBranch().getName()));
        Double fraction = value.getFraction();
        snapshot.add("fraccion", "Contenido", fraction, percentFraction(fraction));
        snapshot.add("estado", "Estado", value.getStatus(), enumDisplay(value.getStatus()));
        return snapshot;
    }

    private AuditSnapshot snapshotProduct(Product value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.PRODUCT, value.getId());
        snapshot.add("nombre", "Nombre", value.getName());
        snapshot.add("codigo", "Código", value.getCode());
        snapshot.add("categoria", "Categoría", value.getCategory());
        snapshot.add("unidadMedida", "Unidad de medida", value.getUnitOfMeasure());
        snapshot.add("estado", "Estado", value.getStatus());
        snapshot.add("precioVenta", "Precio de venta", value.getPrice(), money(value.getPrice()));
        snapshot.add("precioCompra", "Precio de compra", value.getPurchasePrice(), money(value.getPurchasePrice()));
        snapshot.add("esHelado", "Es helado", value.getIsIceCream(), booleanDisplay(value.getIsIceCream()));
        snapshot.add("bolasPorUnidad", "Bolas por unidad", value.getBallsPerUnit());
        int threshold = value.getLowStockThreshold() == null ? 0 : value.getLowStockThreshold();
        snapshot.add("minimoStock", "Mínimo de stock", threshold, units(threshold));
        return snapshot;
    }

    private AuditSnapshot snapshotCylinder(Cylinder value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.CYLINDER, value.getId());
        snapshot.add("sabor", "Sabor", value.getFlavor());
        snapshot.add("bolasEstimadas", "Bolas estimadas", value.getEstimatedBalls());
        snapshot.add("precioCompra", "Precio de compra", value.getPurchasePrice(), money(value.getPurchasePrice()));
        double threshold = value.getLowFractionThreshold() == null ? 0.2 : value.getLowFractionThreshold();
        snapshot.add("umbralMinimo", "Umbral mínimo", threshold, percentFraction(threshold));
        return snapshot;
    }

    private AuditSnapshot snapshotExpense(Expense value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.EXPENSE, value.getId());
        snapshot.add("descripcion", "Descripción", value.getDescripcion());
        snapshot.add("monto", "Monto", value.getAmount(), money(value.getAmount()));
        snapshot.add("tipo", "Tipo", value.getTypeExpense(), enumDisplay(value.getTypeExpense()));
        snapshot.add("clasificacion", "Clasificación",
                value.getClassification() == null ? null : value.getClassification().name(),
                enumDisplay(value.getClassification()));
        snapshot.add("fecha", "Fecha del gasto",
                value.getExpenseDate() == null ? null : value.getExpenseDate().toString(),
                value.getExpenseDate() == null ? "—" : DATE_FORMAT.format(value.getExpenseDate()));
        snapshot.add("sucursal", "Sucursal", safeText(() -> value.getBranch() == null ? null : value.getBranch().getName()));
        return snapshot;
    }

    private AuditSnapshot snapshotSale(Sale value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.SALE, value.getId());
        snapshot.add("fecha", "Fecha de venta",
                value.getCreatedAt() == null ? null : value.getCreatedAt().toString(),
                value.getCreatedAt() == null ? "—" : DATE_TIME_FORMAT.format(value.getCreatedAt()));
        snapshot.add("sucursal", "Sucursal", safeText(() -> value.getBranch() == null ? null : value.getBranch().getName()));
        snapshot.add("usuario", "Usuario", safeText(() -> value.getUser() == null ? null : value.getUser().getUsername()));
        snapshot.add("total", "Total", value.getTotalAmount(), money(value.getTotalAmount()));
        snapshot.add("pago", "Pago", value.getPaymentAmount(), money(value.getPaymentAmount()));
        snapshot.add("cambio", "Cambio", value.getChangeAmount(), money(value.getChangeAmount()));
        String paymentMethod = salePaymentMethod(value.getCardPayment(), value.getTransferPayment());
        snapshot.add("metodoPago", "Método de pago", paymentMethod, salePaymentMethodLabel(paymentMethod));
        snapshot.add("articulos", "Artículos", null, safeText(() -> saleItemsSummary(value)));
        return snapshot;
    }

    private AuditSnapshot snapshotSaleDto(SaleHistoryDTO value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.SALE, value.id());
        snapshot.add("fecha", "Fecha de venta",
                value.createdAt() == null ? null : value.createdAt().toString(),
                value.createdAt() == null ? "—" : DATE_TIME_FORMAT.format(value.createdAt()));
        snapshot.add("sucursal", "Sucursal", value.branchName());
        snapshot.add("usuario", "Usuario", value.username());
        snapshot.add("total", "Total", value.totalAmount(), money(value.totalAmount()));
        snapshot.add("pago", "Pago", value.paymentAmount(), money(value.paymentAmount()));
        snapshot.add("cambio", "Cambio", value.changeAmount(), money(value.changeAmount()));
        String paymentMethod = salePaymentMethod(value.cardPayment(), value.transferPayment());
        snapshot.add("metodoPago", "Método de pago", paymentMethod, salePaymentMethodLabel(paymentMethod));
        snapshot.add("articulos", "Artículos", null, safeText(() -> saleItemsSummary(value.items())));
        return snapshot;
    }

    private String salePaymentMethod(Boolean cardPayment, Boolean transferPayment) {
        if (Boolean.TRUE.equals(transferPayment)) return "TRANSFER";
        if (Boolean.TRUE.equals(cardPayment)) return "CARD";
        return "CASH";
    }

    private String salePaymentMethodLabel(String paymentMethod) {
        if ("TRANSFER".equals(paymentMethod)) return "Transferencia";
        if ("CARD".equals(paymentMethod)) return "Tarjeta";
        return "Efectivo";
    }

    private AuditSnapshot snapshotPurchaseOrder(PurchaseOrder value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.PURCHASE_ORDER, value.getId());
        snapshot.add("tipo", "Tipo", value.getType(), enumDisplay(value.getType()));
        snapshot.add("titulo", "Título", value.getTitle());
        snapshot.add("codigo", "Código", value.getOrderCode());
        snapshot.add("sucursal", "Sucursal", safeText(() -> value.getBranch() == null ? null : value.getBranch().getName()));
        snapshot.add("incluyePrecios", "Incluye precios", value.isIncludePrices(), booleanDisplay(value.isIncludePrices()));
        snapshot.add("inventarioAplicado", "Agregado al inventario", value.isInventoryApplied(),
                booleanDisplay(value.isInventoryApplied()));
        snapshot.add("vinculo", "Pedido vinculado", null,
                safeText(() -> purchaseOrderLinkSummary(value.getLinkedOrder())));
        snapshot.add("articulos", "Artículos", null, safeText(() -> purchaseOrderItemsSummary(value.getItems())));
        return snapshot;
    }

    private AuditSnapshot snapshotPurchaseOrderDto(PurchaseOrderResponseDTO value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.PURCHASE_ORDER, value.id());
        snapshot.add("tipo", "Tipo", value.type(), enumDisplay(value.type()));
        snapshot.add("titulo", "Título", value.title());
        snapshot.add("codigo", "Código", value.code());
        snapshot.add("sucursal", "Sucursal", value.branchName());
        snapshot.add("incluyePrecios", "Incluye precios", value.includePrices(), booleanDisplay(value.includePrices()));
        snapshot.add("inventarioAplicado", "Agregado al inventario", value.inventoryApplied(),
                booleanDisplay(value.inventoryApplied()));
        snapshot.add("vinculo", "Pedido vinculado", value.linkedOrderId(),
                safeText(() -> purchaseOrderLinkSummary(value.linkedOrderType(),
                        value.linkedOrderTitle(), value.linkedOrderCode())));
        snapshot.add("articulos", "Artículos", null, safeText(() -> purchaseOrderItemsSummaryFromDto(value.items())));
        return snapshot;
    }

    private String purchaseOrderLinkSummary(PurchaseOrder linked) {
        if (linked == null) return null;
        return purchaseOrderLinkSummary(linked.getType(), linked.getTitle(), linked.getOrderCode());
    }

    private String purchaseOrderLinkSummary(PurchaseOrderType type, String title, String code) {
        if (type == null) return null;
        String label = enumDisplay(type) + ": " + (title == null || title.isBlank() ? "Sin título" : title);
        return code == null || code.isBlank() ? label : label + " (" + code + ")";
    }

    private AuditSnapshot snapshotUser(User value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.USER, value.getIdUser());
        snapshot.add("nombre", "Nombre", value.getFirstName());
        snapshot.add("apellido", "Apellido", value.getLastName());
        snapshot.add("usuario", "Usuario", value.getUsername());
        snapshot.add("dui", "DUI", value.getDui());
        snapshot.add("telefono", "Teléfono", value.getPhone());
        snapshot.add("direccion", "Dirección", value.getAddress());
        snapshot.add("salario", "Salario", value.getSalary(), money(value.getSalary()));
        snapshot.add("diasLaborales", "Días laborales", value.getWorkDays());
        List<String> roles = safeList(() -> value.getRoles() == null ? List.of()
                : value.getRoles().stream().filter(Objects::nonNull).map(AccessRole::getCode)
                .sorted(String.CASE_INSENSITIVE_ORDER).toList());
        snapshot.add("roles", "Roles", roles, roles.isEmpty() ? "Sin roles" : String.join(", ", roles));
        snapshot.add("sucursal", "Sucursal", safeText(() -> value.getBranch() == null ? null : value.getBranch().getName()));
        return snapshot;
    }

    private AuditSnapshot snapshotUserDto(UserResponseDTO value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.USER, value.id());
        snapshot.add("nombre", "Nombre", value.firstName());
        snapshot.add("apellido", "Apellido", value.lastName());
        snapshot.add("usuario", "Usuario", value.username());
        snapshot.add("dui", "DUI", value.dui());
        snapshot.add("telefono", "Teléfono", value.phone());
        snapshot.add("direccion", "Dirección", value.address());
        snapshot.add("salario", "Salario", value.salary(), money(value.salary()));
        snapshot.add("diasLaborales", "Días laborales", value.workDays());
        List<String> roles = safeList(() -> value.roles() == null ? List.of()
                : value.roles().stream().filter(Objects::nonNull).map(RoleSummaryDTO::code)
                .sorted(String.CASE_INSENSITIVE_ORDER).toList());
        snapshot.add("roles", "Roles", roles, roles.isEmpty() ? "Sin roles" : String.join(", ", roles));
        snapshot.add("sucursal", "Sucursal", value.branchName());
        return snapshot;
    }

    private AuditSnapshot snapshotRole(AccessRole value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.ROLE, value.getId());
        snapshot.add("codigo", "Código", value.getCode());
        snapshot.add("nombre", "Nombre", value.getName());
        snapshot.add("descripcion", "Descripción", value.getDescription());
        snapshot.add("alcance", "Alcance", value.isAllBranches(),
                value.isAllBranches() ? "Todas las sucursales" : "Sucursal asignada");
        List<String> permissions = safeList(() -> value.getPermissions() == null ? List.of()
                : value.getPermissions().stream().filter(Objects::nonNull)
                .map(permission -> permission.getCode()).sorted().toList());
        snapshot.add("permisos", "Permisos", permissions, permissionsDisplay(permissions));
        return snapshot;
    }

    private AuditSnapshot snapshotRoleDto(AccessRoleDTO value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.ROLE, value.id());
        snapshot.add("codigo", "Código", value.code());
        snapshot.add("nombre", "Nombre", value.name());
        snapshot.add("descripcion", "Descripción", value.description());
        snapshot.add("alcance", "Alcance", value.allBranches(),
                value.allBranches() ? "Todas las sucursales" : "Sucursal asignada");
        List<String> permissions = safeList(() -> value.permissionCodes() == null ? List.of()
                : value.permissionCodes().stream().filter(Objects::nonNull).sorted().toList());
        snapshot.add("permisos", "Permisos", permissions, permissionsDisplay(permissions));
        return snapshot;
    }

    private AuditSnapshot snapshotBranch(Branch value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.BRANCH, value.getId());
        snapshot.add("nombre", "Nombre", value.getName());
        snapshot.add("ubicacion", "Ubicación", value.getLocation());
        snapshot.add("telefono", "Teléfono", value.getPhone());
        return snapshot;
    }

    private AuditSnapshot snapshotNamed(Kind kind, Long id, String name) {
        AuditSnapshot snapshot = new AuditSnapshot(kind, id);
        snapshot.add("nombre", "Nombre", name);
        return snapshot;
    }

    private AuditSnapshot snapshotCylinderType(Long id, String name, Double fraction) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.CYLINDER_TYPE, id);
        snapshot.add("nombre", "Nombre", name);
        snapshot.add("fraccion", "Fracción", fraction);
        return snapshot;
    }

    private AuditSnapshot snapshotCatalogDto(CatalogOptionDTO dto, String routeKey) {
        if (routeKey != null && routeKey.endsWith("api-admin-cylinder-types")) {
            return snapshotCylinderType(dto.id(), dto.name(), dto.fraction());
        }
        if (routeKey != null && routeKey.endsWith("api-admin-categories")) {
            return snapshotNamed(Kind.CATEGORY, dto.id(), dto.name());
        }
        if (routeKey != null && routeKey.endsWith("api-admin-product-statuses")) {
            return snapshotNamed(Kind.PRODUCT_STATUS, dto.id(), dto.name());
        }
        return snapshotNamed(Kind.CATEGORY, dto.id(), dto.name());
    }

    private AuditSnapshot snapshotProductExtra(ProductExtra value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.PRODUCT_EXTRA, value.getId());
        snapshot.add("helado", "Helado", safeText(() -> value.getIceCreamProduct() == null ? null : value.getIceCreamProduct().getName()));
        snapshot.add("extra", "Producto extra", safeText(() -> value.getExtraProduct() == null ? null : value.getExtraProduct().getName()));
        snapshot.add("cantidad", "Cantidad", value.getQuantity());
        return snapshot;
    }

    private AuditSnapshot snapshotProductExtraDto(ProductExtraDTO value) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.PRODUCT_EXTRA, value.id());
        snapshot.add("helado", "Helado", value.iceCreamName());
        snapshot.add("extra", "Producto extra", value.extraName());
        snapshot.add("cantidad", "Cantidad", value.quantity());
        return snapshot;
    }

    private AuditSnapshot snapshotProductThreshold(Product product) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.PRODUCT_THRESHOLD, product.getId());
        snapshot.add("nombre", "Producto", product.getName());
        int threshold = product.getLowStockThreshold() == null ? 0 : product.getLowStockThreshold();
        snapshot.add("umbral", "Mínimo de stock", threshold, units(threshold));
        return snapshot;
    }

    private AuditSnapshot snapshotCylinderThreshold(Cylinder cylinder) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.CYLINDER_THRESHOLD, cylinder.getId());
        snapshot.add("nombre", "Cilindro", cylinder.getFlavor());
        double threshold = (cylinder.getLowFractionThreshold() == null ? 0.2 : cylinder.getLowFractionThreshold()) * 100;
        snapshot.add("umbral", "Porcentaje mínimo", threshold, formatNumber(threshold) + "%");
        return snapshot;
    }

    private AuditSnapshot snapshotThreshold(InventoryThresholdDTO dto, String routeKey) {
        boolean cylinder = routeKey != null && routeKey.endsWith("api-admin-inventory-thresholds-cylinders");
        AuditSnapshot snapshot = new AuditSnapshot(
                cylinder ? Kind.CYLINDER_THRESHOLD : Kind.PRODUCT_THRESHOLD, dto.id());
        snapshot.add("nombre", cylinder ? "Cilindro" : "Producto", dto.name());
        if (cylinder) {
            snapshot.add("umbral", "Porcentaje mínimo", dto.threshold(),
                    formatNumber(toDouble(dto.threshold())) + "%");
        } else {
            snapshot.add("umbral", "Mínimo de stock", dto.threshold(),
                    units(dto.threshold() == null ? 0 : toDouble(dto.threshold())));
        }
        return snapshot;
    }

    private AuditSnapshot snapshotBranding(SystemBranding value) {
        return brandingSnapshot(value.getSystemName(), value.getTabTitle(), value.getPrimaryColor(),
                value.getIceCreamButtonColor(), value.getOtherProductButtonColor(),
                value.getSidebarIcon(), value.getFavicon());
    }

    private AuditSnapshot snapshotBrandingDto(BrandingDTO value) {
        return brandingSnapshot(value.systemName(), value.tabTitle(), value.primaryColor(),
                value.iceCreamButtonColor(), value.otherProductButtonColor(),
                value.sidebarIcon(), value.favicon());
    }

    private AuditSnapshot brandingSnapshot(String systemName, String tabTitle, String primaryColor,
                                           String iceCreamButtonColor, String otherProductButtonColor,
                                           String sidebarIcon, String favicon) {
        AuditSnapshot snapshot = new AuditSnapshot(Kind.SYSTEM_BRANDING, SystemBranding.SINGLETON_ID);
        snapshot.add("nombreSistema", "Nombre del sistema", systemName);
        snapshot.add("tituloPestana", "Título de la pestaña", tabTitle);
        snapshot.add("colorPrimario", "Color primario", primaryColor);
        snapshot.add("colorBotonesHelado", "Color de botones de helados", iceCreamButtonColor);
        snapshot.add("colorBotonesOtrosProductos", "Color de botones de otros productos", otherProductButtonColor);
        addImageField(snapshot, "iconoMenu", "Ícono del menú lateral", sidebarIcon);
        addImageField(snapshot, "favicon", "Favicon", favicon);
        return snapshot;
    }

    private void addImageField(AuditSnapshot snapshot, String key, String label, String dataUrl) {
        if (dataUrl == null || dataUrl.isBlank()) {
            snapshot.add(key, label, "", "Predeterminado");
            return;
        }
        String fingerprint = Integer.toUnsignedString(dataUrl.hashCode(), 16);
        snapshot.add(key, label, fingerprint, "Personalizado (" + fingerprint + ")");
    }

    private String describeCreate(AuditSnapshot after) {
        return switch (after.kind()) {
            case PRODUCT_INVENTORY -> "Se registró " + after.display("producto") + " en " + after.display("sucursal")
                    + " con existencia inicial de " + after.display("existencia") + ".";
            case CYLINDER_INVENTORY -> "Se registró el cilindro " + after.display("cilindro")
                    + " en " + after.display("sucursal") + " con contenido " + after.display("fraccion")
                    + " y estado " + after.display("estado") + ".";
            case ROLE -> "Se registró " + after.kind().phrase()
                    + (after.id() == null ? "" : " #" + after.id()) + ": "
                    + after.display("codigo") + " (" + after.display("nombre") + "); "
                    + "Alcance: " + after.display("alcance") + "; Permisos: " + after.display("permisos") + ".";
            default -> "Se registró " + after.kind().phrase()
                    + (after.id() == null ? "" : " #" + after.id()) + ": "
                    + joinFields(after) + ".";
        };
    }

    private String describeUpdate(AuditSnapshot before, AuditSnapshot after, boolean addToExisting) {
        if (before.kind() == Kind.PRODUCT_INVENTORY) {
            return describeProductInventoryUpdate(before, after, addToExisting);
        }
        if (before.kind() == Kind.CYLINDER_INVENTORY) {
            return describeCylinderInventoryUpdate(before, after);
        }

        List<String> changes = new ArrayList<>();
        for (Map.Entry<String, Field> entry : after.fields().entrySet()) {
            String key = entry.getKey();
            Field newField = entry.getValue();
            Field oldField = before.fields().get(key);
            if (oldField == null) continue;

            if ("permisos".equals(key)) {
                if (!Objects.equals(stringList(oldField.raw()), stringList(newField.raw()))) {
                    changes.add(permissionChanges(stringList(oldField.raw()), stringList(newField.raw())));
                }
                continue;
            }

            if (!Objects.equals(oldField.display(), newField.display())) {
                changes.add(newField.label() + ": " + oldField.display() + " → " + newField.display());
            }
        }

        String subject = "Se actualizó " + after.kind().phrase()
                + (after.id() == null ? "" : " #" + after.id());
        if (changes.isEmpty()) {
            return subject + " sin cambios detectados.";
        }
        return subject + ": " + String.join("; ", changes) + ".";
    }

    private String describeProductInventoryUpdate(AuditSnapshot before, AuditSnapshot after, boolean addToExisting) {
        String oldProduct = before.display("producto");
        String newProduct = after.display("producto");
        String oldBranch = before.display("sucursal");
        String newBranch = after.display("sucursal");
        int oldStock = toInt(before.raw("existencia"));
        int newStock = toInt(after.raw("existencia"));
        int delta = newStock - oldStock;

        List<String> otherChanges = new ArrayList<>();
        if (!Objects.equals(oldProduct, newProduct)) {
            otherChanges.add("Producto: " + oldProduct + " → " + newProduct);
        }
        if (!Objects.equals(oldBranch, newBranch)) {
            otherChanges.add("Sucursal: " + oldBranch + " → " + newBranch);
        }

        if (delta != 0 && otherChanges.isEmpty()) {
            if (delta > 0 && addToExisting) {
                return "Se agregaron " + delta + " " + pluralUnit(delta) + " a " + newProduct + " en " + newBranch
                        + ": existencia anterior " + units(oldStock) + " → " + units(newStock) + ".";
            }
            if (delta > 0) {
                return "Se aumentó la existencia de " + newProduct + " en " + newBranch
                        + ": " + units(oldStock) + " → " + units(newStock) + " (+" + delta + " " + pluralUnit(delta) + ").";
            }
            return "Se disminuyó la existencia de " + newProduct + " en " + newBranch
                    + ": " + units(oldStock) + " → " + units(newStock) + " (" + delta + " " + pluralUnit(delta) + ").";
        }

        List<String> changes = new ArrayList<>(otherChanges);
        if (delta != 0) {
            String sign = delta > 0 ? "+" : "";
            changes.add("Existencia: " + units(oldStock) + " → " + units(newStock)
                    + " (" + sign + delta + " " + pluralUnit(delta) + ")");
        }
        if (changes.isEmpty()) {
            return "Se actualizó el inventario de " + newProduct + " en " + newBranch
                    + " sin cambios en la existencia (" + units(newStock) + ").";
        }
        return "Se actualizó el inventario: " + String.join("; ", changes) + ".";
    }

    private String describeCylinderInventoryUpdate(AuditSnapshot before, AuditSnapshot after) {
        String oldFlavor = before.display("cilindro");
        String newFlavor = after.display("cilindro");
        String oldBranch = before.display("sucursal");
        String newBranch = after.display("sucursal");
        Double oldFraction = toDoubleOrNull(before.raw("fraccion"));
        Double newFraction = toDoubleOrNull(after.raw("fraccion"));
        double oldPct = (oldFraction == null ? 0 : oldFraction) * 100;
        double newPct = (newFraction == null ? 0 : newFraction) * 100;
        double deltaPct = newPct - oldPct;
        boolean statusChanged = !Objects.equals(before.display("estado"), after.display("estado"));

        List<String> otherChanges = new ArrayList<>();
        if (!Objects.equals(oldFlavor, newFlavor)) {
            otherChanges.add("Cilindro: " + oldFlavor + " → " + newFlavor);
        }
        if (!Objects.equals(oldBranch, newBranch)) {
            otherChanges.add("Sucursal: " + oldBranch + " → " + newBranch);
        }
        if (statusChanged) {
            otherChanges.add("Estado: " + before.display("estado") + " → " + after.display("estado"));
        }

        if (Math.abs(deltaPct) >= 0.005 && otherChanges.isEmpty()) {
            String points = formatNumber(Math.abs(deltaPct));
            if (deltaPct > 0) {
                return "Se aumentó el contenido del cilindro " + newFlavor + " en " + newBranch
                        + ": " + formatNumber(oldPct) + "% → " + formatNumber(newPct)
                        + "% (+" + points + " puntos porcentuales).";
            }
            return "Se disminuyó el contenido del cilindro " + newFlavor + " en " + newBranch
                    + ": " + formatNumber(oldPct) + "% → " + formatNumber(newPct)
                    + "% (-" + points + " puntos porcentuales).";
        }

        List<String> changes = new ArrayList<>(otherChanges);
        if (Math.abs(deltaPct) >= 0.005) {
            String sign = deltaPct > 0 ? "+" : "";
            changes.add("Contenido: " + formatNumber(oldPct) + "% → " + formatNumber(newPct)
                    + "% (" + sign + formatNumber(deltaPct) + " puntos porcentuales)");
        }
        if (changes.isEmpty()) {
            return "Se actualizó el cilindro " + newFlavor + " en " + newBranch
                    + " sin cambios en contenido ni estado.";
        }
        return "Se actualizó el cilindro " + newFlavor + " en " + newBranch + ": "
                + String.join("; ", changes) + ".";
    }

    private String describeDelete(AuditSnapshot before) {
        if (before.kind() == Kind.PRODUCT_INVENTORY) {
            return "Se eliminó el inventario de " + before.display("producto") + " en " + before.display("sucursal")
                    + " (existencia: " + before.display("existencia") + ").";
        }
        if (before.kind() == Kind.CYLINDER_INVENTORY) {
            return "Se eliminó el cilindro " + before.display("cilindro") + " de " + before.display("sucursal")
                    + " (contenido: " + before.display("fraccion") + "; estado: " + before.display("estado") + ").";
        }
        return "Se eliminó " + before.kind().phrase()
                + (before.id() == null ? "" : " #" + before.id()) + ": "
                + joinFields(before) + ".";
    }

    private String inventoryOperation(Kind kind, String verb, AuditSnapshot before, AuditSnapshot after,
                                      boolean addToExisting) {
        if (kind == Kind.PRODUCT_INVENTORY) {
            if ("ELIMINAR".equals(verb)) return "ELIMINAR INVENTARIO PRODUCTOS";
            if ("REGISTRAR".equals(verb)) return "REGISTRAR INVENTARIO PRODUCTOS";
            int oldStock = toInt(before.raw("existencia"));
            int newStock = toInt(after.raw("existencia"));
            if (newStock > oldStock) return "AUMENTAR EXISTENCIA PRODUCTOS";
            if (newStock < oldStock) return "DISMINUIR EXISTENCIA PRODUCTOS";
            return "ACTUALIZAR INVENTARIO PRODUCTOS";
        }
        if (kind == Kind.CYLINDER_INVENTORY) {
            if ("ELIMINAR".equals(verb)) return "ELIMINAR INVENTARIO HELADOS";
            if ("REGISTRAR".equals(verb)) return "REGISTRAR INVENTARIO HELADOS";
            double oldFraction = toDouble(before.raw("fraccion"));
            double newFraction = toDouble(after.raw("fraccion"));
            if (newFraction > oldFraction + 0.00005) return "AUMENTAR EXISTENCIA HELADOS";
            if (newFraction < oldFraction - 0.00005) return "DISMINUIR EXISTENCIA HELADOS";
            return "ACTUALIZAR INVENTARIO HELADOS";
        }
        return null;
    }

    private String joinFields(AuditSnapshot snapshot) {
        return snapshot.fields().values().stream()
                .map(field -> field.label() + ": " + field.display())
                .collect(Collectors.joining("; "));
    }

    private String permissionChanges(List<String> oldPermissions, List<String> newPermissions) {
        Set<String> oldSet = new LinkedHashSet<>(oldPermissions);
        Set<String> newSet = new LinkedHashSet<>(newPermissions);
        List<String> added = newSet.stream().filter(code -> !oldSet.contains(code)).sorted().toList();
        List<String> removed = oldSet.stream().filter(code -> !newSet.contains(code)).sorted().toList();
        List<String> parts = new ArrayList<>();
        if (!added.isEmpty()) parts.add("Permisos agregados: " + String.join(", ", added));
        if (!removed.isEmpty()) parts.add("Permisos quitados: " + String.join(", ", removed));
        if (parts.isEmpty()) return "Permisos: sin cambios";
        return String.join("; ", parts);
    }

    private String saleItemsSummary(Sale sale) {
        if (sale == null) return "—";
        List<SaleItem> items = sale.getItems();
        if (items == null || items.isEmpty()) return "Sin artículos";
        List<String> parts = new ArrayList<>();
        for (SaleItem item : items) {
            if (item == null) continue;
            StringBuilder part = new StringBuilder();
            int quantity = item.getQuantity() == null ? 0 : item.getQuantity();
            String productName = item.getProduct() == null || item.getProduct().getName() == null
                    ? "Producto" : item.getProduct().getName();
            part.append(quantity).append("× ").append(productName);
            if (item.getPrice() != null) {
                part.append(" (").append(money(item.getPrice())).append(" c/u)");
            }
            try {
                if (item.getFlavorSelections() != null && !item.getFlavorSelections().isEmpty()) {
                    List<String> flavors = item.getFlavorSelections().stream()
                            .filter(Objects::nonNull)
                            .map(selection -> flavorSelectionText(selection))
                            .toList();
                    part.append(" [").append(String.join(", ", flavors)).append("]");
                }
            } catch (RuntimeException ignored) {
                // colección no disponible fuera de transacción
            }
            parts.add(part.toString());
        }
        return String.join("; ", parts);
    }

    private String flavorSelectionText(SaleFlavorSelection selection) {
        String flavor = selection.getCylinder() == null ? "Sabor" : selection.getCylinder().getFlavor();
        int balls = selection.getBalls() == null ? 0 : selection.getBalls();
        return flavor + ": " + balls + (balls == 1 ? " bola" : " bolas");
    }

    private String saleItemsSummary(List<SaleItemDetailDTO> items) {
        if (items == null || items.isEmpty()) return "Sin artículos";
        List<String> parts = new ArrayList<>();
        for (SaleItemDetailDTO item : items) {
            if (item == null) continue;
            StringBuilder part = new StringBuilder();
            int quantity = item.quantity() == null ? 0 : item.quantity();
            part.append(quantity).append("× ").append(item.productName() == null ? "Producto" : item.productName());
            if (item.unitPrice() != null) {
                part.append(" (").append(money(item.unitPrice())).append(" c/u)");
            }
            if (item.flavors() != null && !item.flavors().isEmpty()) {
                List<String> flavors = item.flavors().stream()
                        .filter(Objects::nonNull)
                        .map(this::flavorSelectionText)
                        .toList();
                part.append(" [").append(String.join(", ", flavors)).append("]");
            }
            parts.add(part.toString());
        }
        return String.join("; ", parts);
    }

    private String flavorSelectionText(SaleFlavorDetailDTO selection) {
        String flavor = selection.flavor() == null ? "Sabor" : selection.flavor();
        int balls = selection.balls() == null ? 0 : selection.balls();
        return flavor + ": " + balls + (balls == 1 ? " bola" : " bolas");
    }

    private String purchaseOrderItemsSummary(List<PurchaseOrderItem> items) {
        if (items == null || items.isEmpty()) return "Sin artículos";
        List<String> parts = new ArrayList<>();
        for (PurchaseOrderItem item : items) {
            if (item == null) continue;
            StringBuilder part = new StringBuilder();
            part.append(formatNumber(item.getRequestedQuantity()))
                    .append("× ").append(item.getItemName() == null ? "Artículo" : item.getItemName());
            if (item.getUnitPrice() != null) {
                part.append(" (").append(money(item.getUnitPrice())).append(" c/u)");
            }
            parts.add(part.toString());
        }
        return String.join("; ", parts);
    }

    private String purchaseOrderItemsSummaryFromDto(List<PurchaseOrderItemResponseDTO> items) {
        if (items == null || items.isEmpty()) return "Sin artículos";
        List<String> parts = new ArrayList<>();
        for (PurchaseOrderItemResponseDTO item : items) {
            if (item == null) continue;
            StringBuilder part = new StringBuilder();
            part.append(formatNumber(item.quantity()))
                    .append("× ").append(item.name() == null ? "Artículo" : item.name());
            if (item.unitPrice() != null) {
                part.append(" (").append(money(item.unitPrice())).append(" c/u)");
            }
            parts.add(part.toString());
        }
        return String.join("; ", parts);
    }

    private List<String> stringList(Object value) {
        if (!(value instanceof Collection<?> collection)) return List.of();
        return collection.stream().filter(Objects::nonNull).map(String::valueOf).toList();
    }

    private String permissionsDisplay(List<String> permissions) {
        if (permissions.isEmpty()) return "Sin permisos";
        return permissions.size() + (permissions.size() == 1 ? " permiso" : " permisos");
    }

    private String safeText(Supplier<String> supplier) {
        try {
            String value = supplier.get();
            return value == null || value.isBlank() ? "—" : value;
        } catch (RuntimeException exception) {
            return "—";
        }
    }

    private List<String> safeList(Supplier<List<String>> supplier) {
        try {
            List<String> value = supplier.get();
            return value == null ? List.of() : value;
        } catch (RuntimeException exception) {
            return List.of();
        }
    }

    private static String defaultDisplay(Object raw) {
        if (raw == null) return "—";
        if (raw instanceof Boolean bool) return booleanDisplay(bool);
        if (raw instanceof BigDecimal decimal) return formatNumber(decimal);
        if (raw instanceof Number number) return formatNumber(number);
        if (raw instanceof Enum<?> enumValue) return enumDisplay(enumValue);
        if (raw instanceof Collection<?> collection) {
            if (collection.isEmpty()) return "—";
            return collection.stream().map(String::valueOf).collect(Collectors.joining(", "));
        }
        String text = String.valueOf(raw);
        return text.isBlank() ? "—" : text;
    }

    private static String booleanDisplay(Boolean value) {
        if (value == null) return "—";
        return value ? "Sí" : "No";
    }

    private String money(Object raw) {
        if (raw == null) return "—";
        try {
            BigDecimal value = new BigDecimal(String.valueOf(raw)).setScale(2, RoundingMode.HALF_UP);
            DecimalFormat format = new DecimalFormat("#,##0.00", DecimalFormatSymbols.getInstance(Locale.US));
            return "$" + format.format(value);
        } catch (NumberFormatException exception) {
            return defaultDisplay(raw);
        }
    }

    private String units(Object raw) {
        double value = toDouble(raw);
        return formatNumber(value) + " " + pluralUnit(value);
    }

    private String pluralUnit(double value) {
        return Math.abs(value - 1) < 0.000001 ? "unidad" : "unidades";
    }

    private String percentFraction(Double raw) {
        if (raw == null) return "—";
        return formatNumber(raw * 100) + "%";
    }

    private static String formatNumber(Object raw) {
        if (raw == null) return "0";
        try {
            BigDecimal value;
            if (raw instanceof BigDecimal decimal) {
                value = decimal;
            } else if (raw instanceof Number number) {
                value = BigDecimal.valueOf(number.doubleValue()).setScale(2, RoundingMode.HALF_UP);
            } else {
                value = new BigDecimal(String.valueOf(raw)).setScale(2, RoundingMode.HALF_UP);
            }
            value = value.stripTrailingZeros();
            if (value.scale() < 0) value = value.setScale(0, RoundingMode.UNNECESSARY);
            return value.toPlainString();
        } catch (NumberFormatException exception) {
            return String.valueOf(raw);
        }
    }

    private int toInt(Object raw) {
        if (raw instanceof Number number) return number.intValue();
        try {
            return raw == null ? 0 : (int) Double.parseDouble(String.valueOf(raw));
        } catch (NumberFormatException exception) {
            return 0;
        }
    }

    private double toDouble(Object raw) {
        if (raw instanceof Number number) return number.doubleValue();
        try {
            return raw == null ? 0 : Double.parseDouble(String.valueOf(raw));
        } catch (NumberFormatException exception) {
            return 0;
        }
    }

    private Double toDoubleOrNull(Object raw) {
        if (raw instanceof Number number) return number.doubleValue();
        if (raw == null) return null;
        try {
            return Double.parseDouble(String.valueOf(raw));
        } catch (NumberFormatException exception) {
            return null;
        }
    }

    private static String enumDisplay(Enum<?> value) {
        if (value == null) return "—";
        if (value instanceof Status status) {
            return switch (status) {
                case CYLINDER_LLENO -> "Lleno";
                case CYLINDER_EN_USO -> "En uso";
                case CYLINDER_VACIO -> "Vacío";
                case CILINDRO_OTRO -> "Otro";
            };
        }
        if (value instanceof TypeExpense type) {
            return switch (type) {
                case GASTO_FIJO -> "Gasto fijo";
                case GASTO_VARIABLE -> "Gasto variable";
            };
        }
        if (value instanceof ExpenseClassification classification) {
            return classification.getLabel();
        }
        if (value instanceof PurchaseOrderType type) {
            return switch (type) {
                case PRODUCT -> "Productos";
                case ICE_CREAM -> "Helados";
            };
        }
        return value.name();
    }
}
