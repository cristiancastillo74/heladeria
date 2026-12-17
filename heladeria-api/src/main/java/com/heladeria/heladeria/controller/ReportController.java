package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.BalanceReportDTO;
import com.heladeria.heladeria.dto.CylinderInventoryReportDTO;
import com.heladeria.heladeria.dto.ProductInventoryReportDTO;
import com.heladeria.heladeria.dto.SalesReportDTO;
import com.heladeria.heladeria.dto.SalesTrendDTO;
import com.heladeria.heladeria.dto.SalesTrendPointDTO;
import com.heladeria.heladeria.repository.CylinderInventoryRepository;
import com.heladeria.heladeria.repository.SaleItemRepository;
import com.heladeria.heladeria.repository.SaleRepository;
import com.heladeria.heladeria.service.BalanceReportService;
import com.heladeria.heladeria.service.ProductInventoryReportService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.web.PageableDefault;
import org.springframework.format.annotation.DateTimeFormat;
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



    @GetMapping("/sales")
    public Page<SalesReportDTO> getSalesReport(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(value = "branchId", required = false) Long branchId,
            @PageableDefault(size = 10) Pageable pageable
    ) {
        return saleItemRepository.getSalesReport(
                startDate.atStartOfDay(),
                endDate.plusDays(1).atStartOfDay(),
                branchId,
                pageable
        );
    }


    @GetMapping("/sales/total")
    public BigDecimal getTotalSalesAmount(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) LocalDateTime endDate,
            @RequestParam(value = "branchId", required = false) Long branchId
    ) {
        return saleItemRepository.getTotalSalesAmount(startDate, endDate, branchId);
    }

    @GetMapping("/sales/trend")
    public SalesTrendDTO getSalesTrend(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(value = "branchId", required = false) Long branchId
    ) {
        if (endDate.isBefore(startDate)) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.BAD_REQUEST,
                    "La fecha final debe ser igual o posterior a la fecha inicial");
        }

        List<SalesTrendPointDTO> points = new ArrayList<>();
        BigDecimal total = BigDecimal.ZERO;
        long count = 0;
        for (Object[] row : saleRepository.getDailySalesTrend(
                startDate.atStartOfDay(), endDate.plusDays(1).atStartOfDay(), branchId)) {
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
    public List<ProductInventoryReportDTO> getProductInventoryReport(
            @RequestParam(value = "branchId", required = false) Long branchId) {
        return productInventoryReportServiceImp.getCurrentInventoryReport(branchId);
    }

    @GetMapping("/inventory/cylinders")
    public List<CylinderInventoryReportDTO> getCylinderInventoryReport(
            @RequestParam(value = "branchId", required = false) Long branchId) {
        return cylinderInventoryRepository.getCylinderInventoryReport(branchId);
    }

    @GetMapping("/balance")
    public BalanceReportDTO getBalanceReport(
            @RequestParam("startDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate startDate,
            @RequestParam("endDate") @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate endDate,
            @RequestParam(value = "branchId", required = false) Long branchId,
            @RequestParam(value = "includeFixedExpenses", defaultValue = "true") boolean includeFixedExpenses
    ) {
        return balanceReportService.getBalance(startDate, endDate, branchId, includeFixedExpenses);
    }



}
