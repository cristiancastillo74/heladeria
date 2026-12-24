package com.heladeria.heladeria.dto;

import java.time.LocalDateTime;

public record AuditEventDTO(
        Long id,
        String operation,
        String endpoint,
        String actorUsername,
        String actorName,
        String details,
        LocalDateTime createdAt
) {}