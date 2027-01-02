package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.CylinderBallsFlavorSummaryDTO;
import com.heladeria.heladeria.dto.CylinderBallsReportDTO;
import com.heladeria.heladeria.dto.CylinderBallsReportRowDTO;
import com.heladeria.heladeria.model.Cylinder;
import com.heladeria.heladeria.model.CylinderInventory;
import com.heladeria.heladeria.model.Status;
import com.heladeria.heladeria.repository.CylinderInventoryRepository;
import com.heladeria.heladeria.repository.SaleItemRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class CylinderBallsReportServiceImp implements CylinderBallsReportService {

    private final CylinderInventoryRepository cylinderInventoryRepository;
    private final SaleItemRepository saleItemRepository;

    public CylinderBallsReportServiceImp(
            CylinderInventoryRepository cylinderInventoryRepository,
            SaleItemRepository saleItemRepository
    ) {
        this.cylinderInventoryRepository = cylinderInventoryRepository;
        this.saleItemRepository = saleItemRepository;
    }

    @Override
    @Transactional(readOnly = true)
    public CylinderBallsReportDTO getReport(Long branchId, LocalDate startDate, LocalDate endDate) {
        var start = startDate == null ? null : startDate.atStartOfDay();
        var end = endDate == null ? null : endDate.plusDays(1).atStartOfDay();

        Map<Long, ConsumptionAggregate> aggregates = new HashMap<>();
        for (Object[] row : saleItemRepository.getCylinderBallsAggregates(start, end, branchId)) {
            if (row[0] == null) {
                continue;
            }
            Long inventoryId = ((Number) row[0]).longValue();
            long balls = row[1] == null ? 0L : ((Number) row[1]).longValue();
            long sales = row[2] == null ? 0L : ((Number) row[2]).longValue();
            aggregates.put(inventoryId, new ConsumptionAggregate(balls, sales));
        }

        List<CylinderInventory> inventories = branchId == null
                ? cylinderInventoryRepository.findAll()
                : cylinderInventoryRepository.findByBranch_Id(branchId);

        List<CylinderBallsReportRowDTO> rows = new ArrayList<>();
        for (CylinderInventory inventory : inventories) {
            Cylinder cylinder = inventory.getCylinder();
            String flavor = cylinder == null || cylinder.getFlavor() == null
                    || cylinder.getFlavor().isBlank()
                    ? "Sin sabor"
                    : cylinder.getFlavor().trim();
            String branchName = inventory.getBranch() == null
                    || inventory.getBranch().getName() == null
                    ? "Sin sucursal"
                    : inventory.getBranch().getName();
            double fraction = inventory.getFraction() == null
                    ? 0
                    : Math.max(0, Math.min(1, inventory.getFraction()));
            double estimatedBalls = cylinder == null || cylinder.getEstimatedBalls() == null
                    ? 0
                    : Math.max(0, cylinder.getEstimatedBalls());
            double remainingBalls = round2(fraction * estimatedBalls);
            boolean empty = inventory.getStatus() == Status.CYLINDER_VACIO || fraction <= 1e-9;
            ConsumptionAggregate aggregate = aggregates.getOrDefault(
                    inventory.getId(), new ConsumptionAggregate(0L, 0L));

            rows.add(new CylinderBallsReportRowDTO(
                    inventory.getId(),
                    cylinder == null ? null : cylinder.getId(),
                    flavor,
                    branchName,
                    inventory.getStatus(),
                    fraction,
                    round2(estimatedBalls),
                    remainingBalls,
                    aggregate.balls(),
                    aggregate.sales(),
                    empty
            ));
        }

        rows.sort(
                Comparator
                        .comparing(CylinderBallsReportRowDTO::flavor,
                                Comparator.comparing(String::toLowerCase))
                        .thenComparing(CylinderBallsReportRowDTO::branch,
                                Comparator.comparing(String::toLowerCase))
                        .thenComparing(CylinderBallsReportRowDTO::inventoryId,
                                Comparator.nullsLast(Comparator.naturalOrder()))
        );

        List<CylinderBallsFlavorSummaryDTO> summary = buildSummary(rows);
        return new CylinderBallsReportDTO(rows, summary);
    }

    private List<CylinderBallsFlavorSummaryDTO> buildSummary(List<CylinderBallsReportRowDTO> rows) {
        Map<String, SummaryAccumulator> grouped = new LinkedHashMap<>();
        for (CylinderBallsReportRowDTO row : rows) {
            String key = row.flavor() + "\u0000" + row.branch();
            SummaryAccumulator accumulator = grouped.computeIfAbsent(
                    key,
                    ignored -> new SummaryAccumulator(row.flavor(), row.branch(), row.estimatedBalls()));
            accumulator.add(row);
        }

        List<CylinderBallsFlavorSummaryDTO> summary = new ArrayList<>();
        for (SummaryAccumulator accumulator : grouped.values()) {
            summary.add(accumulator.toDto());
        }
        summary.sort(
                Comparator
                        .comparing(CylinderBallsFlavorSummaryDTO::flavor,
                                Comparator.comparing(String::toLowerCase))
                        .thenComparing(CylinderBallsFlavorSummaryDTO::branch,
                                Comparator.comparing(String::toLowerCase))
        );
        return summary;
    }

    private static double round2(double value) {
        return BigDecimal.valueOf(value)
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();
    }

    private record ConsumptionAggregate(long balls, long sales) {}

    private static final class SummaryAccumulator {
        private final String flavor;
        private final String branch;
        private final double estimatedBalls;
        private int cylinders;
        private int emptyCylinders;
        private int sampledEmptyCylinders;
        private long ballsSold;
        private long sampledEmptyBalls;
        private double remainingBalls;

        private SummaryAccumulator(String flavor, String branch, double estimatedBalls) {
            this.flavor = flavor;
            this.branch = branch;
            this.estimatedBalls = estimatedBalls;
        }

        private void add(CylinderBallsReportRowDTO row) {
            cylinders += 1;
            ballsSold += row.ballsSold();
            remainingBalls += row.remainingBalls() == null ? 0 : row.remainingBalls();
            if (row.empty()) {
                emptyCylinders += 1;
                if (row.ballsSold() > 0) {
                    sampledEmptyCylinders += 1;
                    sampledEmptyBalls += row.ballsSold();
                }
            }
        }

        private CylinderBallsFlavorSummaryDTO toDto() {
            Double average = sampledEmptyCylinders > 0
                    ? round2((double) sampledEmptyBalls / sampledEmptyCylinders)
                    : null;
            return new CylinderBallsFlavorSummaryDTO(
                    flavor,
                    branch,
                    cylinders,
                    emptyCylinders,
                    sampledEmptyCylinders,
                    ballsSold,
                    round2(remainingBalls),
                    estimatedBalls,
                    average
            );
        }
    }
}
