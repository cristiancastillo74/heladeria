package com.heladeria.heladeria.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "audit_event")
@Getter
@Setter
@NoArgsConstructor
public class AuditEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 220)
    private String targetType;

    @Column(nullable = false, length = 100)
    private String targetId;

    @Column(nullable = false, length = 40)
    private String operation;

    @Column(nullable = false, length = 300)
    private String endpoint;

    @Column(nullable = false, length = 100)
    private String actorUsername;

    @Column(nullable = false, length = 180)
    private String actorName;

    @Column(columnDefinition = "TEXT")
    private String details;

    private Long branchId;

    @Column(nullable = false)
    private LocalDateTime createdAt;
}