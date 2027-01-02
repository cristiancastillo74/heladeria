package com.heladeria.heladeria.dto;

public record CylinderBallsFlavorSummaryDTO(
        String flavor,
        String branch,
        int cylinders,
        int emptyCylinders,
        int sampledEmptyCylinders,
        long ballsSold,
        double remainingBalls,
        double estimatedBalls,
        Double averageBallsPerEmptyCylinder
) {}
