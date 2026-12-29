package com.heladeria.heladeria.dto;

public record BrandingUpdateDTO(
        String systemName,
        String tabTitle,
        String primaryColor,
        String iceCreamButtonColor,
        String otherProductButtonColor,
        String sidebarIcon,
        String favicon
) {}
