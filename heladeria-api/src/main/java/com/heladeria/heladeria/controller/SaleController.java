package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.model.Sale;
import com.heladeria.heladeria.model.SaleItem;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.dto.FlavorSalesDTO;
import com.heladeria.heladeria.dto.ProductSalesDTO;
import com.heladeria.heladeria.dto.SaleFlavorDetailDTO;
import com.heladeria.heladeria.dto.SaleHistoryDTO;
import com.heladeria.heladeria.dto.SaleItemDetailDTO;
import com.heladeria.heladeria.dto.SalesStatsDTO;
import com.heladeria.heladeria.repository.BranchRepository;
import com.heladeria.heladeria.repository.SaleItemRepository;
import com.heladeria.heladeria.repository.SaleRepository;
import com.heladeria.heladeria.repository.UserRepository;
import com.heladeria.heladeria.security.UserAccessService;
import com.heladeria.heladeria.service.SaleService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/helados")
@CrossOrigin(value = "*")
@RequiredArgsConstructor
public class SaleController {

    @Autowired
    private SaleService saleService;
    @Autowired
    private SaleRepository saleRepository;
    @Autowired
    private SaleItemRepository saleItemRepository;
    @Autowired
    private UserRepository userRepository;
    @Autowired
    private BranchRepository branchRepository;
    @Autowired
    private UserAccessService accessService;

    @GetMapping("/sale")
    @PreAuthorize("hasAuthority('sales.history.view')")
    public Page<SaleHistoryDTO> getSales(
            @RequestParam(value = "branchId", required = false) Long branchId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size,
            @RequestParam(value = "date", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            @RequestParam(value = "username", required = false) String username,
            @RequestParam(value = "paymentMethod", required = false) String paymentMethod,
            @RequestParam(value = "cardPayment", required = false) Boolean cardPayment,
            Authentication authentication){
        User actor = getActor(authentication);
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 50);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt"));
        LocalDateTime startDate = date == null ? null : date.atStartOfDay();
        LocalDateTime endDate = date == null ? null : date.plusDays(1).atStartOfDay();
        String normalizedUsername = username == null || username.isBlank() ? null : username.trim();
        String normalizedPaymentMethod = normalizePaymentMethod(paymentMethod, cardPayment);
        Page<Sale> sales;
        if (accessService.hasAllBranches(actor)) {
            if (branchId == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona una sucursal");
            }
            if (!branchRepository.existsById(branchId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Sucursal no encontrada");
            }
            sales = saleService.listarVentasPorSucursal(
                    branchId, startDate, endDate, normalizedUsername, normalizedPaymentMethod, pageable);
        } else {
            sales = saleService.listarVentasPorUsuario(
                    actor.getIdUser(), startDate, endDate, normalizedUsername, normalizedPaymentMethod, pageable);
        }
        return sales.map(this::toHistory);
    }

    @GetMapping("/sale/stats")
    @PreAuthorize("hasAuthority('sales.history.view') and hasAuthority('sales.kpis.view')")
    public SalesStatsDTO getSalesStats(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(value = "branchId", required = false) Long branchId,
            Authentication authentication) {
        User actor = getActor(authentication);
        Long scopedBranchId = null;
        Long scopedUserId = null;
        if (accessService.hasAllBranches(actor)) {
            if (branchId == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona una sucursal");
            }
            if (!branchRepository.existsById(branchId)) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Sucursal no encontrada");
            }
            scopedBranchId = branchId;
        } else {
            scopedUserId = actor.getIdUser();
        }

        if (endDate.isBefore(startDate)) {
            return new SalesStatsDTO(BigDecimal.ZERO, 0L, null, null, null,
                    null, null, null, null, null, null);
        }

        LocalDateTime start = startDate.atStartOfDay();
        LocalDateTime end = endDate.plusDays(1).atStartOfDay();

        BigDecimal totalSales = saleRepository.totalAmountForScope(start, end, scopedBranchId, scopedUserId);
        long salesCount = saleRepository.countSalesForScope(start, end, scopedBranchId, scopedUserId);
        List<Sale> latest = saleRepository.findLatestSalesForScope(
                start, end, scopedBranchId, scopedUserId, PageRequest.of(0, 1));
        Sale lastSale = latest.isEmpty() ? null : latest.get(0);

        List<ProductSalesDTO> topProducts = saleItemRepository.getTopProductForScope(
                start, end, scopedBranchId, scopedUserId, PageRequest.of(0, 1));
        ProductSalesDTO topProduct = topProducts.isEmpty() ? null : topProducts.get(0);

        List<FlavorSalesDTO> topFlavors = saleItemRepository.getTopFlavorForScope(
                start, end, scopedBranchId, scopedUserId, PageRequest.of(0, 1));
        FlavorSalesDTO topFlavor = topFlavors.isEmpty() ? null : topFlavors.get(0);

        List<FlavorSalesDTO> leastFlavors = saleItemRepository.getLeastFlavorForScope(
                start, end, scopedBranchId, scopedUserId, PageRequest.of(0, 1));
        FlavorSalesDTO leastFlavor = leastFlavors.isEmpty() ? null : leastFlavors.get(0);

        return new SalesStatsDTO(
                totalSales == null ? BigDecimal.ZERO : totalSales,
                salesCount,
                lastSale == null ? null : lastSale.getId(),
                lastSale == null ? null : lastSale.getCreatedAt(),
                lastSale == null || lastSale.getTotalAmount() == null
                        ? null : lastSale.getTotalAmount(),
                topProduct == null ? null : topProduct.product(),
                topProduct == null ? null : topProduct.quantity(),
                topFlavor == null ? null : topFlavor.flavor(),
                topFlavor == null ? null : topFlavor.ballsSold(),
                leastFlavor == null ? null : leastFlavor.flavor(),
                leastFlavor == null ? null : leastFlavor.ballsSold()
        );
    }

    @GetMapping("/sale/{id}")
    @PreAuthorize("hasAuthority('sales.history.view')")
    public SaleHistoryDTO getSale(@PathVariable Long id, Authentication authentication) {
        User actor = getActor(authentication);
        Sale sale = saleService.buscarSalePorId(id);
        if (sale == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Venta no encontrada");
        if (!accessService.hasAllBranches(actor) && !sale.getUser().getIdUser().equals(actor.getIdUser())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Solo puedes consultar tus propias ventas");
        }
        return toHistory(sale);
    }

    @PostMapping("/sale")
    @PreAuthorize("hasAuthority('sales.create')")
    public ResponseEntity<Sale> crearVenta(
        @RequestBody Sale sale,
        @RequestParam(value = "branchId", required = false) Long requestedBranchId,
        Authentication authentication
        ){
        User user = getActor(authentication);

        Long branchId;
        if (accessService.hasAllBranches(user)) {
            if (requestedBranchId == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Selecciona la sucursal para la venta");
            }
            branchId = branchRepository.findById(requestedBranchId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sucursal no encontrada"))
                    .getId();
        } else {
            if (user.getBranch() == null) {
                throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Tu usuario no tiene sucursal asignada");
            }
            branchId = user.getBranch().getId();
        }

        Sale ventaCreada = saleService.crearVenta(sale, user.getIdUser(), branchId);
        return ResponseEntity.ok(ventaCreada);
    }

    @PutMapping("/sale/{id}")
    @PreAuthorize("hasAuthority('sales.update')")
    public SaleHistoryDTO correctSale(@PathVariable Long id, @RequestBody Sale replacement, Authentication authentication) {
        User actor = getActor(authentication);
        Sale sale = saleService.buscarSalePorId(id);
        if (sale == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Venta no encontrada");
        ensureCanManageSale(actor, sale);
        return toHistory(saleService.corregirVenta(id, replacement));
    }

    @DeleteMapping("/sale/{id}")
    @PreAuthorize("hasAuthority('sales.delete')")
    public ResponseEntity<Void> deleteSale(@PathVariable Long id, Authentication authentication) {
        User actor = getActor(authentication);
        Sale sale = saleService.buscarSalePorId(id);
        if (sale == null) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Venta no encontrada");
        ensureCanManageSale(actor, sale);
        saleService.eliminarVentaRestaurandoInventario(id);
        return ResponseEntity.noContent().build();
    }

    private User getActor(Authentication authentication) {
        return accessService.actor(authentication);
    }

    private void ensureCanManageSale(User actor, Sale sale) {
        if (accessService.hasAllBranches(actor)) return;
        if (actor.getBranch() == null || sale.getBranch() == null
                || !actor.getBranch().getId().equals(sale.getBranch().getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No puedes modificar ventas de otra sucursal");
        }
    }

    private String normalizePaymentMethod(String paymentMethod, Boolean cardPayment) {
        if (paymentMethod != null && !paymentMethod.isBlank()) {
            String normalized = paymentMethod.trim().toUpperCase();
            if (!normalized.equals("CASH") && !normalized.equals("CARD") && !normalized.equals("TRANSFER")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Método de pago inválido");
            }
            return normalized;
        }
        if (cardPayment == null) return null;
        return Boolean.TRUE.equals(cardPayment) ? "CARD" : "CASH";
    }

    private SaleHistoryDTO toHistory(Sale sale) {
        List<SaleItemDetailDTO> items = sale.getItems().stream().map(this::toItemDetail).toList();
        return new SaleHistoryDTO(sale.getId(), sale.getCreatedAt(), sale.getUser().getUsername(),
                sale.getBranch().getName(), sale.getTotalAmount(), sale.getPaymentAmount(),
                sale.getChangeAmount(), Boolean.TRUE.equals(sale.getCardPayment()),
                Boolean.TRUE.equals(sale.getTransferPayment()), items);
    }

    private SaleItemDetailDTO toItemDetail(SaleItem item) {
        List<SaleFlavorDetailDTO> flavors = item.getFlavorSelections().stream()
                .map(selection -> new SaleFlavorDetailDTO(selection.getCylinder().getId(),
                        selection.getCylinderInventoryId(),
                        selection.getCylinder().getFlavor(), selection.getBalls()))
                .toList();
        return new SaleItemDetailDTO(item.getProduct().getId(), item.getProduct().getName(),
            item.getQuantity(), item.getPrice(), flavors,
            Boolean.TRUE.equals(item.getProduct().getIsIceCream()), Boolean.TRUE.equals(item.getIgnorePrice()));
    }
}
