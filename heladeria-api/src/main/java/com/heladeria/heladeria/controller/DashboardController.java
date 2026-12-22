package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.DashboardDTO;
import com.heladeria.heladeria.model.User;
import com.heladeria.heladeria.security.UserAccessService;
import com.heladeria.heladeria.service.DashboardService;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {
    private final DashboardService dashboardService;
    private final UserAccessService accessService;

    public DashboardController(DashboardService dashboardService, UserAccessService accessService) {
        this.dashboardService = dashboardService;
        this.accessService = accessService;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('screen.dashboard')")
    public DashboardDTO getDashboard(
            @RequestParam(value = "branchId", required = false) Long branchId,
            @RequestParam(value = "date", required = false)
            @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
            Authentication authentication) {
        User actor = accessService.actor(authentication);
        Long scopedBranchId = accessService.resolveBranchScope(actor, branchId);
        return dashboardService.getDashboard(scopedBranchId, date);
    }
}
