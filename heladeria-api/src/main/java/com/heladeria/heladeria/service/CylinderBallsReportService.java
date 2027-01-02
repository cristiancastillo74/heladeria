package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.CylinderBallsReportDTO;
import java.time.LocalDate;

public interface CylinderBallsReportService {

    CylinderBallsReportDTO getReport(Long branchId, LocalDate startDate, LocalDate endDate);
}
