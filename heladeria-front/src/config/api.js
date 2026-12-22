const PRODUCTION_API_URL = "https://sinrivalplanesapi.duckdns.org";

const isLocalHostname = (hostname) => {
  if (!hostname) return false;

  const normalized = hostname.toLowerCase();

  if (
    normalized === "localhost" ||
    normalized === "127.0.0.1" ||
    normalized === "::1" ||
    normalized === "[::1]" ||
    normalized.endsWith(".local")
  ) {
    return true;
  }

  if (
    /^10\./.test(normalized) ||
    /^192\.168\./.test(normalized) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(normalized)
  ) {
    return true;
  }

  // Nombres de equipo locales (por ejemplo: rival, mi-pc)
  return !normalized.includes(".");
};

const getDefaultApiHost = () => {
  if (typeof window !== "undefined" && isLocalHostname(window.location.hostname)) {
    const hostname = ["127.0.0.1", "::1", "[::1]"].includes(window.location.hostname)
      ? "localhost"
      : window.location.hostname;

    return `http://${hostname}:8080`;
  }

  return PRODUCTION_API_URL;
};

const API_HOST = process.env.REACT_APP_API_URL || getDefaultApiHost();

export const API_URL = API_HOST;

export const ADMIN_URL = `${API_URL}/api/admin`;
export const CATALOG_URL = `${API_URL}/api/catalog`;
export const AUTH_URL = `${API_URL}/api/auth`;