export const DEFAULT_BRANDING = Object.freeze({
  systemName: 'El Sin Rival',
  tabTitle: 'El Sin Rival',
  primaryColor: '#2563EB',
  iceCreamButtonColor: '#0F766E',
  otherProductButtonColor: '#B45309',
  sidebarIcon: null,
  favicon: null
});

export const DEFAULT_LOGO_URL = `${process.env.PUBLIC_URL || ''}/logo.jpeg`;
export const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export const normalizeHexColor = (value) => {
  const text = String(value || '').trim();
  if (HEX_COLOR_PATTERN.test(text)) return text.toUpperCase();
  if (/^#[0-9A-Fa-f]{3}$/.test(text)) {
    return `#${text.slice(1).split('').map((char) => char + char).join('')}`.toUpperCase();
  }
  return '';
};

const hexToRgb = (hex) => {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;
  return [
    parseInt(normalized.slice(1, 3), 16),
    parseInt(normalized.slice(3, 5), 16),
    parseInt(normalized.slice(5, 7), 16)
  ];
};

const srgbToLinear = (channel) => {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
};

export const hexToOklch = (hex) => {
  const rgb = hexToRgb(hex);
  if (!rgb) return null;
  const [r, g, b] = rgb.map(srgbToLinear);
  const l = 0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b;
  const m = 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b;
  const s = 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b;
  const lRoot = Math.cbrt(l);
  const mRoot = Math.cbrt(m);
  const sRoot = Math.cbrt(s);
  const lightness = 0.2104542553 * lRoot + 0.7936177850 * mRoot - 0.0040720468 * sRoot;
  const a = 1.9779984951 * lRoot - 2.4285922050 * mRoot + 0.4505937099 * sRoot;
  const bAxis = 0.0259040371 * lRoot + 0.7827717662 * mRoot - 0.8086757660 * sRoot;
  const chroma = Math.sqrt(a * a + bAxis * bAxis);
  let hue = (Math.atan2(bAxis, a) * 180) / Math.PI;
  if (hue < 0) hue += 360;
  return `${(lightness * 100).toFixed(3)}% ${chroma.toFixed(5)} ${hue.toFixed(3)}`;
};

export const getRelativeLuminance = (hex) => {
  const rgb = hexToRgb(hex);
  if (!rgb) return 1;
  const [r, g, b] = rgb.map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const getPrimaryContentColor = (hex) => (
  getRelativeLuminance(hex) > 0.42 ? '#0B1220' : '#FFFFFF'
);

export const normalizeBranding = (value) => {
  const data = value && typeof value === 'object' ? value : {};
  const systemName = String(data.systemName || '').trim() || DEFAULT_BRANDING.systemName;
  const tabTitle = String(data.tabTitle || '').trim() || systemName;
  const primaryColor = normalizeHexColor(data.primaryColor) || DEFAULT_BRANDING.primaryColor;
  const iceCreamButtonColor = normalizeHexColor(data.iceCreamButtonColor)
    || DEFAULT_BRANDING.iceCreamButtonColor;
  const otherProductButtonColor = normalizeHexColor(data.otherProductButtonColor)
    || DEFAULT_BRANDING.otherProductButtonColor;
  const sidebarIcon = typeof data.sidebarIcon === 'string' && data.sidebarIcon.trim()
    ? data.sidebarIcon.trim()
    : null;
  const favicon = typeof data.favicon === 'string' && data.favicon.trim()
    ? data.favicon.trim()
    : null;
  return {
    systemName,
    tabTitle,
    primaryColor,
    iceCreamButtonColor,
    otherProductButtonColor,
    sidebarIcon,
    favicon
  };
};

export const applyBrandingToDocument = (branding) => {
  if (typeof document === 'undefined') return;
  const normalized = normalizeBranding(branding);
  const root = document.documentElement;
  const primaryOklch = hexToOklch(normalized.primaryColor);
  const contentColor = getPrimaryContentColor(normalized.primaryColor);
  const contentOklch = hexToOklch(contentColor);
  if (primaryOklch) root.style.setProperty('--p', primaryOklch);
  if (contentOklch) root.style.setProperty('--pc', contentOklch);
  root.style.setProperty('--brand-primary', normalized.primaryColor);
  root.style.setProperty('--brand-primary-content', contentColor);
  root.style.setProperty('--brand-ice-cream-button', normalized.iceCreamButtonColor);
  root.style.setProperty('--brand-other-product-button', normalized.otherProductButtonColor);

  document.title = normalized.tabTitle || normalized.systemName;

  let iconLink = document.querySelector('link[rel~="icon"]');
  if (!iconLink) {
    iconLink = document.createElement('link');
    iconLink.setAttribute('rel', 'icon');
    document.head.appendChild(iconLink);
  }
  iconLink.setAttribute('href', normalized.favicon || DEFAULT_LOGO_URL);

  const themeMeta = document.querySelector('meta[name="theme-color"]');
  if (themeMeta) themeMeta.setAttribute('content', normalized.primaryColor);
};

export const brandImageSource = (value, fallback = DEFAULT_LOGO_URL) => (
  typeof value === 'string' && value.trim() ? value : fallback
);
