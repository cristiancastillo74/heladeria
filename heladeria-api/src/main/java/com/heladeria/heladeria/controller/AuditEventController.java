package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.AuditEventDTO;
import com.heladeria.heladeria.service.AuditEventService;
import java.security.Principal;
import java.util.List;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/audit")
public class AuditEventController {
    private final AuditEventService auditEventService;

    public AuditEventController(AuditEventService auditEventService) {
        this.auditEventService = auditEventService;
    }

    @GetMapping("/{targetType}/{targetId}")
    @PreAuthorize("hasAuthority('audit.view')")
    public List<AuditEventDTO> list(
            @PathVariable String targetType,
            @PathVariable String targetId,
            Principal principal) {
        return auditEventService.list(targetType, targetId, principal.getName());
    }
}
