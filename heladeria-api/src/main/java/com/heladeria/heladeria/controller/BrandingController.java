package com.heladeria.heladeria.controller;

import com.heladeria.heladeria.dto.BrandingDTO;
import com.heladeria.heladeria.dto.BrandingUpdateDTO;
import com.heladeria.heladeria.service.BrandingService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/branding")
public class BrandingController {
    private final BrandingService brandingService;

    public BrandingController(BrandingService brandingService) {
        this.brandingService = brandingService;
    }

    @GetMapping
    public BrandingDTO getBranding() {
        return brandingService.getBranding();
    }

    @PutMapping
    @PreAuthorize("hasAuthority('settings.branding.update')")
    public BrandingDTO updateBranding(@RequestBody BrandingUpdateDTO request) {
        return brandingService.updateBranding(request);
    }
}
