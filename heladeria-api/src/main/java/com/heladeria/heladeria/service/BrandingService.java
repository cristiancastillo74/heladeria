package com.heladeria.heladeria.service;

import com.heladeria.heladeria.dto.BrandingDTO;
import com.heladeria.heladeria.dto.BrandingUpdateDTO;
import com.heladeria.heladeria.model.SystemBranding;
import com.heladeria.heladeria.repository.SystemBrandingRepository;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@Transactional
public class BrandingService {
    public static final String DEFAULT_SYSTEM_NAME = "El Sin Rival";
    public static final String DEFAULT_TAB_TITLE = "El Sin Rival";
    public static final String DEFAULT_PRIMARY_COLOR = "#2563EB";
    public static final String DEFAULT_ICE_CREAM_BUTTON_COLOR = "#0F766E";
    public static final String DEFAULT_OTHER_PRODUCT_BUTTON_COLOR = "#B45309";

    private static final Pattern HEX_COLOR = Pattern.compile("^#[0-9A-Fa-f]{6}$");
    private static final Pattern IMAGE_DATA_URL = Pattern.compile(
            "^data:image/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\\r\\n]+$");
    private static final int MAX_IMAGE_DATA_URL_LENGTH = 3_000_000;
    private static final int MAX_NAME_LENGTH = 120;
    private static final int MAX_TITLE_LENGTH = 160;

    private final SystemBrandingRepository repository;

    public BrandingService(SystemBrandingRepository repository) {
        this.repository = repository;
    }

    @Transactional(readOnly = true)
    public BrandingDTO getBranding() {
        return repository.findById(SystemBranding.SINGLETON_ID)
                .map(this::toDto)
                .orElseGet(() -> new BrandingDTO(
                        DEFAULT_SYSTEM_NAME,
                        DEFAULT_TAB_TITLE,
                        DEFAULT_PRIMARY_COLOR,
                        DEFAULT_ICE_CREAM_BUTTON_COLOR,
                        DEFAULT_OTHER_PRODUCT_BUTTON_COLOR,
                        null,
                        null));
    }

    public BrandingDTO updateBranding(BrandingUpdateDTO request) {
        if (request == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La configuración de marca es obligatoria");
        }
        String systemName = cleanText(request.systemName());
        String tabTitle = cleanText(request.tabTitle());
        String primaryColor = cleanText(request.primaryColor()).toUpperCase();
        SystemBranding branding = repository.findById(SystemBranding.SINGLETON_ID)
                .orElseGet(SystemBranding::new);
        String iceCreamButtonColor = resolveColor(
                request.iceCreamButtonColor(),
                branding.getIceCreamButtonColor(),
                DEFAULT_ICE_CREAM_BUTTON_COLOR,
                "El color de botones de helados");
        String otherProductButtonColor = resolveColor(
                request.otherProductButtonColor(),
                branding.getOtherProductButtonColor(),
                DEFAULT_OTHER_PRODUCT_BUTTON_COLOR,
                "El color de botones de otros productos");

        if (systemName.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El nombre del sistema es obligatorio");
        }
        if (systemName.length() > MAX_NAME_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El nombre del sistema no puede superar " + MAX_NAME_LENGTH + " caracteres");
        }
        if (tabTitle.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "El título de la pestaña es obligatorio");
        }
        if (tabTitle.length() > MAX_TITLE_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El título de la pestaña no puede superar " + MAX_TITLE_LENGTH + " caracteres");
        }
        if (!HEX_COLOR.matcher(primaryColor).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "El color primario debe tener formato hexadecimal (#RRGGBB)");
        }

        String sidebarIcon = validateImage(request.sidebarIcon(), "El ícono del menú lateral");
        String favicon = validateImage(request.favicon(), "El favicon");

        branding.setId(SystemBranding.SINGLETON_ID);
        branding.setSystemName(systemName);
        branding.setTabTitle(tabTitle);
        branding.setPrimaryColor(primaryColor);
        branding.setIceCreamButtonColor(iceCreamButtonColor);
        branding.setOtherProductButtonColor(otherProductButtonColor);
        branding.setSidebarIcon(sidebarIcon);
        branding.setFavicon(favicon);
        return toDto(repository.save(branding));
    }

    private BrandingDTO toDto(SystemBranding branding) {
        return new BrandingDTO(
                valueOrDefault(branding.getSystemName(), DEFAULT_SYSTEM_NAME),
                valueOrDefault(branding.getTabTitle(), DEFAULT_TAB_TITLE),
                valueOrDefault(branding.getPrimaryColor(), DEFAULT_PRIMARY_COLOR),
                valueOrDefault(branding.getIceCreamButtonColor(), DEFAULT_ICE_CREAM_BUTTON_COLOR),
                valueOrDefault(branding.getOtherProductButtonColor(), DEFAULT_OTHER_PRODUCT_BUTTON_COLOR),
                branding.getSidebarIcon(),
                branding.getFavicon());
    }

    private String resolveColor(String requested, String current, String fallback, String label) {
        String value = cleanText(requested).toUpperCase();
        if (value.isEmpty()) {
            return valueOrDefault(current, fallback);
        }
        if (!HEX_COLOR.matcher(value).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    label + " debe tener formato hexadecimal (#RRGGBB)");
        }
        return value;
    }

    private String validateImage(String raw, String label) {
        if (raw == null || raw.isBlank()) return null;
        String value = raw.trim();
        if (value.length() > MAX_IMAGE_DATA_URL_LENGTH) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    label + " es demasiado grande. Usa una imagen más ligera.");
        }
        if (!IMAGE_DATA_URL.matcher(value).matches()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    label + " debe ser una imagen PNG, JPG, WEBP o GIF válida.");
        }
        return value;
    }

    private String cleanText(String value) {
        return value == null ? "" : value.trim();
    }

    private String valueOrDefault(String value, String fallback) {
        return value == null || value.isBlank() ? fallback : value;
    }
}
