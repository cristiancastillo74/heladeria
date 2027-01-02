package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.DailySalesDTO;
import com.heladeria.heladeria.dto.DashboardDTO;
import com.heladeria.heladeria.dto.InventoryAlertDTO;
import com.heladeria.heladeria.dto.FlavorSalesDTO;
import com.heladeria.heladeria.dto.ProductSalesDTO;
import com.heladeria.heladeria.model.CylinderInventory;
import com.heladeria.heladeria.model.ProductInventory;
import com.heladeria.heladeria.repository.CylinderInventoryRepository;
import com.heladeria.heladeria.repository.ExpenseRepository;
import com.heladeria.heladeria.repository.ProductInventoryRepository;
import com.heladeria.heladeria.repository.ProductRepository;
import com.heladeria.heladeria.repository.SaleItemRepository;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;

@Service
public class DashboardService {
    private final SaleItemRepository saleItemRepository;
    private final ExpenseRepository expenseRepository;
    private final ProductInventoryRepository productInventoryRepository;
    private final CylinderInventoryRepository cylinderInventoryRepository;
    private final ProductRepository productRepository;
    private static final List<String> EXCLUDED_PRODUCT_CODES = List.of(
        "BRQ", "MIEL", "CON", "V5", "V8",
        "DVT", "DPI", "R14", "R12", "ROL",
        "RBA", "RSU", "RSJ", "TVPC", "TME"
);

    public DashboardService(
            SaleItemRepository saleItemRepository,
            ExpenseRepository expenseRepository,
            ProductInventoryRepository productInventoryRepository,
            CylinderInventoryRepository cylinderInventoryRepository,
            ProductRepository productRepository) {
        this.saleItemRepository = saleItemRepository;
        this.expenseRepository = expenseRepository;
        this.productInventoryRepository = productInventoryRepository;
        this.cylinderInventoryRepository = cylinderInventoryRepository;
        this.productRepository = productRepository;
    }

    public DashboardDTO getDashboard(Long branchId, LocalDate date) {
        LocalDate selectedDate = date != null ? date : LocalDate.now();
        BigDecimal salesForDate = saleItemRepository.totalSalesBetween(
                selectedDate.atStartOfDay(), selectedDate.plusDays(1).atStartOfDay(), branchId);
        BigDecimal cardSalesForDate = saleItemRepository.totalCardSalesBetween(
                selectedDate.atStartOfDay(), selectedDate.plusDays(1).atStartOfDay(), branchId);
        BigDecimal transferSalesForDate = saleItemRepository.totalTransferSalesBetween(
                selectedDate.atStartOfDay(), selectedDate.plusDays(1).atStartOfDay(), branchId);
        BigDecimal electronicSalesForDate = cardSalesForDate.add(transferSalesForDate);
        BigDecimal cashSalesForDate = salesForDate.subtract(electronicSalesForDate);
        BigDecimal expensesForDate = expenseRepository.totalExpensesForDate(
                selectedDate, selectedDate.atStartOfDay(), selectedDate.plusDays(1).atStartOfDay(), branchId);

        List<DailySalesDTO> weeklySales = new ArrayList<>();
        LocalDate firstDay = selectedDate.minusDays(6);
        for (int day = 0; day < 7; day++) {
            LocalDate dayDate = firstDay.plusDays(day);
            BigDecimal total = saleItemRepository.totalSalesBetween(
                    dayDate.atStartOfDay(), dayDate.plusDays(1).atStartOfDay(), branchId);
            weeklySales.add(new DailySalesDTO(dayDate, total));
        }

        LocalDateTimeRange month = new LocalDateTimeRange(
                selectedDate.minusDays(29).atStartOfDay(),
                selectedDate.plusDays(1).atStartOfDay()
        );

        List<ProductSalesDTO> soldProducts = new ArrayList<>(
                saleItemRepository.getProductSalesExcluding(
                        month.start(),
                        month.end(),
                        branchId,
                        EXCLUDED_PRODUCT_CODES
                )
        );

        for (var product : productRepository.findAll()) {
        if (!EXCLUDED_PRODUCT_CODES.contains(product.getCode())
                && soldProducts.stream().noneMatch(
                        sold -> sold.product().equals(product.getName()))) {

                soldProducts.add(new ProductSalesDTO(
                        product.getName(),
                        0L,
                        BigDecimal.ZERO
                ));
        }
        }

        List<ProductSalesDTO> leastSelling = soldProducts.stream()
                .sorted(Comparator.comparing(ProductSalesDTO::quantity))
                .limit(5)
                .toList();
        List<ProductSalesDTO> bestSelling = saleItemRepository.getBestProductSales(
                month.start(),
                month.end(),
                branchId,
                EXCLUDED_PRODUCT_CODES,
                PageRequest.of(0, 10)
        );
        List<FlavorSalesDTO> bestSellingFlavors = saleItemRepository.getFlavorSales(
                month.start(), month.end(), branchId, PageRequest.of(0, 10));

        List<InventoryAlertDTO> alerts = new ArrayList<>();
        List<ProductInventory> products = branchId == null
                ? productInventoryRepository.findAll()
                : productInventoryRepository.findByBranch_Id(branchId);
        for (ProductInventory inventory : products) {
            if (inventory.getProduct() == null || inventory.getStock() == null) continue;
            int threshold = inventory.getProduct().getLowStockThreshold() == null
                    ? 0 : inventory.getProduct().getLowStockThreshold();
            if (threshold > 0 && inventory.getStock() <= threshold) {
                alerts.add(new InventoryAlertDTO(
                        inventory.getProduct().getName(),
                        inventory.getBranch() == null ? "Sin sucursal" : inventory.getBranch().getName(),
                        inventory.getStock().doubleValue(), threshold, "unidades", "PRODUCT"));
            }
        }

        List<CylinderInventory> cylinders = branchId == null
                ? cylinderInventoryRepository.findAll()
                : cylinderInventoryRepository.findByBranch_Id(branchId);
        java.util.Set<String> flavorsWithAvailableCylinder = new java.util.HashSet<>();
        for (CylinderInventory inventory : cylinders) {
            if (inventory.getCylinder() == null || inventory.getFraction() == null) continue;
            if (inventory.getFraction() > 0) {
                flavorsWithAvailableCylinder.add(cylinderFlavorKey(inventory));
            }
        }
        java.util.Set<String> reportedEmptyCylinders = new java.util.HashSet<>();
        for (CylinderInventory inventory : cylinders) {
            if (inventory.getCylinder() == null || inventory.getFraction() == null) continue;
            double threshold = inventory.getCylinder().getLowFractionThreshold() == null
                    ? 0.2 : inventory.getCylinder().getLowFractionThreshold();
            String flavorKey = cylinderFlavorKey(inventory);
            boolean isEmpty = inventory.getFraction() <= 0;
            if (isEmpty && flavorsWithAvailableCylinder.contains(flavorKey)) {
                continue;
            }
            if (isEmpty && !reportedEmptyCylinders.add(flavorKey)) {
                continue;
            }
            if (threshold > 0 && inventory.getFraction() <= threshold) {
                alerts.add(new InventoryAlertDTO(
                        inventory.getCylinder().getFlavor(),
                        inventory.getBranch() == null ? "Sin sucursal" : inventory.getBranch().getName(),
                        inventory.getFraction() * 100, threshold * 100, "%", "CYLINDER"));
            }
        }

        return new DashboardDTO(salesForDate, cardSalesForDate, transferSalesForDate,
                cashSalesForDate, expensesForDate, weeklySales,
                bestSelling, leastSelling, bestSellingFlavors, alerts.stream().limit(20).toList());
    }

    private String cylinderFlavorKey(CylinderInventory inventory) {
        Long branchId = inventory.getBranch() == null ? null : inventory.getBranch().getId();
        String flavor = inventory.getCylinder().getFlavor();
        return (branchId == null ? "sin-sucursal" : branchId)
                + ":" + (flavor == null ? "" : flavor.trim().toUpperCase());
    }

    private record LocalDateTimeRange(java.time.LocalDateTime start, java.time.LocalDateTime end) {}
}