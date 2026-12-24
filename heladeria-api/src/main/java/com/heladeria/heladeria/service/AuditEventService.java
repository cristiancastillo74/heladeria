package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.AuditEventDTO;
import com.heladeria.heladeria.model.AuditEvent;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.repository.AuditEventRepository;
import com.heladeria.heladeria.repository.UserRepository;
import com.heladeria.heladeria.security.UserAccessService;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class AuditEventService {
    private final AuditEventRepository auditEventRepository;
    private final UserRepository userRepository;
    private final UserAccessService accessService;

    public AuditEventService(
            AuditEventRepository auditEventRepository,
            UserRepository userRepository,
            UserAccessService accessService) {
        this.auditEventRepository = auditEventRepository;
        this.userRepository = userRepository;
        this.accessService = accessService;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void record(String targetType, String targetId, String operation, String endpoint,
                      String username, Long branchId, String details) {
        User actor = userRepository.findByUsername(username).orElse(null);
        AuditEvent event = new AuditEvent();
        event.setTargetType(targetType);
        event.setTargetId(targetId);
        event.setOperation(operation);
        event.setEndpoint(endpoint);
        event.setActorUsername(username);
        String actorName = actor == null ? null
                : ((actor.getFirstName() == null ? "" : actor.getFirstName()) + " "
                + (actor.getLastName() == null ? "" : actor.getLastName())).trim();
        event.setActorName(actorName == null || actorName.isBlank() ? username : actorName);
        event.setDetails(details == null || details.isBlank() ? null : details);
        event.setBranchId(branchId == null && actor != null && actor.getBranch() != null
                ? actor.getBranch().getId()
                : branchId);
        event.setCreatedAt(LocalDateTime.now());
        auditEventRepository.save(event);
    }

    @Transactional(readOnly = true)
    public List<AuditEventDTO> list(String targetType, String targetId, String username) {
        User actor = userRepository.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED));
        if (!accessService.hasPermission(actor, "audit.view")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes permiso para consultar auditorías");
        }
        boolean allBranches = accessService.hasAllBranches(actor);

        return auditEventRepository.findByTargetTypeAndTargetIdOrderByCreatedAtDesc(targetType, targetId)
                .stream()
                .filter(event -> allBranches
                        || (actor.getBranch() != null && (event.getBranchId() == null
                        || actor.getBranch().getId().equals(event.getBranchId()))))
                .map(event -> new AuditEventDTO(
                        event.getId(), event.getOperation(), event.getEndpoint(),
                        event.getActorUsername(), event.getActorName(), event.getDetails(),
                        event.getCreatedAt()))
                .toList();
    }
}
