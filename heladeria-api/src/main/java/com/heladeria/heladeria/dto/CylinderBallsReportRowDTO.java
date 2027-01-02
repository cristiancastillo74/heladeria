package com.heladeria.heladeria.dto;

import com.heladeria.heladeria.model.Status;

public record CylinderBallsReportRowDTO(
        Long inventoryId,
        Long cylinderId,
        String flavor,
        String branch,
        Status status,
        Double fraction,
        Double estimatedBalls,
        Double remainingBalls,
        long ballsSold,
        long salesCount,
        boolean empty
) {}
