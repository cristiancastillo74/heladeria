//const API_HOST = process.env.REACT_APP_API_URL ||
//  `http://${window.location.hostname}:8080`;

//export const API_URL = API_HOST;

//export const ADMIN_URL = `${API_URL}/api/admin`;
//export const CATALOG_URL = `${API_URL}/api/catalog`;
//export const AUTH_URL = `${API_URL}/api/auth`;

const isLocalHost = () => {
  if (typeof window === 'undefined') return false;
  const { hostname } = window.location;
  return hostname === 'localhost'
    || hostname === '127.0.0.1'
    || hostname === 'rival'
    || hostname.endsWith('.local')
    || /^192\.168\./.test(hostname)
    || /^10\./.test(hostname)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(hostname);
};

const API_HOST =
  process.env.REACT_APP_API_URL ||
  (isLocalHost()
    ? `http://${window.location.hostname}:8080`
    : "https://sinrivalplanesapi.duckdns.org");

export const API_URL = API_HOST;

export const ADMIN_URL = `${API_URL}/api/admin`;
export const CATALOG_URL = `${API_URL}/api/catalog`;
export const AUTH_URL = `${API_URL}/api/auth`;

//const API_HOST =
//  process.env.REACT_APP_API_URL ||
//  "https://heladeria-api-1ort.onrender.com";

//export const API_URL = API_HOST;

//export const ADMIN_URL = `${API_URL}/api/admin`;
//export const CATALOG_URL = `${API_URL}/api/catalog`;
//export const AUTH_URL = `${API_URL}/api/auth`; 