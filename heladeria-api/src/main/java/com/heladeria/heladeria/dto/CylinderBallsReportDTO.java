package com.heladeria.heladeria.dto;

import java.util.List;

public record CylinderBallsReportDTO(
        List<CylinderBallsReportRowDTO> rows,
        List<CylinderBallsFlavorSummaryDTO> summary
) {}
