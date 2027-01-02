package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.BalanceReportDTO;
import com.heladeria.heladeria.dto.CylinderBallsReportDTO;
import com.heladeria.heladeria.dto.CylinderInventoryReportDTO;
import com.heladeria.heladeria.dto.ProductInventoryReportDTO;
import com.heladeria.heladeria.dto.SalesReportDTO;
import com.heladeria.heladeria.dto.SalesTrendDTO;
import com.heladeria.heladeria.dto.SalesTrendPointDTO;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.CylinderInventoryRepository;
import com.heladeria.heladeria.repository.SaleItemRepository;
import com.heladeria.heladeria.repository.SaleRepository;
import com.heladeria.heladeria.security.UserAccessService;
import com.heladeria.heladeria.service.BalanceReportService;
import com.heladeria.heladeria.service.CylinderBallsReportService;
import com.heladeria.heladeria.service.ProductInventoryReportService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.sql.Date;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;


@RestController
@RequestMapping("api/reports")
@CrossOrigin(origins = "*")
public class ReportController {

    @Autowired
    private SaleItemRepository saleItemRepository;
    @Autowired
    private SaleRepository saleRepository;
    @Autowired
    private ProductInventoryReportService productInventoryReportServiceImp;
    @Autowired
    private CylinderInventoryRepository cylinderInventoryRepository;
    @Autowired
    private BalanceReportService balanceReportService;
    @Autowired
    private CylinderBallsReportService cylinderBallsReportService;
    @Autowired
    private UserAccessService accessService;

    @GetMapping("/sales")
    @PreAuthorize("hasAuthority('reports.sales.view')")
    public Page<SalesReportDTO> getSalesReport(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(value = "branchId", required = false) Long branchId,
            @PageableDefault(size = 10) Pageable pageable,
            Authentication authentication
    ) {
        Long scopedBranchId = scopedBranch(authentication, branchId);
        return saleItemRepository.getSalesReport(
                startDate.atStartOfDay(),
                endDate.plusDays(1).atStartOfDay(),
                scopedBranchId,
                pageable
        );
    }

    @GetMapping("/sales/total")
    @PreAuthorize("hasAuthority('reports.sales.view')")
    public BigDecimal getTotalSalesAmount(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endDate,
            @RequestParam(value = "branchId", required = false) Long branchId,
            Authentication authentication
    ) {
        Long scopedBranchId = scopedBranch(authentication, branchId);
        return saleItemRepository.getTotalSalesAmount(startDate, endDate, scopedBranchId);
    }

    @GetMapping("/sales/trend")
    @PreAuthorize("hasAuthority('reports.sales-trend.view')")
    public SalesTrendDTO getSalesTrend(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(value = "branchId", required = false) Long branchId,
            Authentication authentication
    ) {
        if (endDate.isBefore(startDate)) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "La fecha final debe ser igual o posterior a la fecha inicial");
        }

        Long scopedBranchId = scopedBranch(authentication, branchId);
        List<SalesTrendPointDTO> points = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        long count = 0;
        for (Object[] row : saleRepository.getDailySalesTrend(
                startDate.atStartOfDay(), endDate.plusDays(1).atStartOfDay(), scopedBranchId)) {
            LocalDate date = row[0] instanceof Date sqlDate
                    ? sqlDate.toLocalDate()
                    : (LocalDate) row[0];
            BigDecimal dailyTotal = row[1] instanceof BigDecimal amount
                    ? amount
                    : new BigDecimal(row[1].toString());
            long dailyCount = ((Number) row[2]).longValue();
            points.add(new SalesTrendPointDTO(date, dailyTotal, dailyCount));
            total = total.add(dailyTotal);
            count += dailyCount;
        }
        return new SalesTrendDTO(points, total, count);
    }


    @GetMapping("/inventory/products")
    @PreAuthorize("hasAuthority('reports.inventory-products.view')")
    public List<ProductInventoryReportDTO> getProductInventoryReport(
            @RequestParam(value = "branchId", required = false) Long branchId,
            Authentication authentication) {
        Long scopedBranchId = scopedBranch(authentication, branchId);
        return productInventoryReportServiceImp.getCurrentInventoryReport(scopedBranchId);
    }

    @GetMapping("/inventory/cylinders")
    @PreAuthorize("hasAuthority('reports.inventory-cylinders.view')")
    public List<CylinderInventoryReportDTO> getCylinderInventoryReport(
            @RequestParam(value = "branchId", required = false) Long branchId,
            Authentication authentication) {
        Long scopedBranchId = scopedBranch(authentication, branchId);
        return cylinderInventoryRepository.getCylinderInventoryReport(scopedBranchId);
    }

    @GetMapping("/cylinder-balls")
    @PreAuthorize("hasAuthority('reports.cylinder-balls.view')")
    public CylinderBallsReportDTO getCylinderBallsReport(
            @RequestParam(value = "startDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam(value = "endDate", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(value = "branchId", required = false) Long branchId,
            Authentication authentication) {
        if (startDate != null && endDate != null && endDate.isBefore(startDate)) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "La fecha final debe ser igual o posterior a la fecha inicial");
        }
        Long scopedBranchId = scopedBranch(authentication, branchId);
        return cylinderBallsReportService.getReport(scopedBranchId, startDate, endDate);
    }

    @GetMapping("/balance")
    @PreAuthorize("hasAuthority('reports.balance.view')")
    public BalanceReportDTO getBalanceReport(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(value = "branchId", required = false) Long branchId,
            @RequestParam(value = "includeFixedExpenses", defaultValue = "true") boolean includeFixedExpenses,
            Authentication authentication
    ) {
        Long scopedBranchId = scopedBranch(authentication, branchId);
        return balanceReportService.getBalance(startDate, endDate, scopedBranchId, includeFixedExpenses);
    }

    private Long scopedBranch(Authentication authentication, Long requestedBranchId) {
        User actor = accessService.actor(authentication);
        return accessService.resolveBranchScope(actor, requestedBranchId);
    }
}
