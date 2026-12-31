import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { requestLogin } from '../services/authService';
import { getUserBranches } from '../services/userService';
import { AUTH_URL } from '../config/api';

const TOKEN_KEY = 'authToken';
const USER_KEY = 'authUser';
const BRANCH_KEY = 'activeBranchId';
const AuthContext = createContext(null);

const readStoredUser = () => {
  try {
    const storedUser = localStorage.getItem(USER_KEY);
    return storedUser ? JSON.parse(storedUser) : null;
  } catch {
    return null;
  }
};

const getTokenExpiration = (token) => {
  try {
    const payload = token.split('.')[1];
    if (!payload) return null;
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
    const decoded = JSON.parse(atob(padded));
    return decoded?.exp ? decoded.exp * 1000 : null;
  } catch {
    return null;
  }
};

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (storedToken) {
      axios.defaults.headers.common.Authorization = `Bearer ${storedToken}`;
    }
    return storedToken;
  });
  const [currentUser, setCurrentUser] = useState(readStoredUser);
  const [isRefreshing, setIsRefreshing] = useState(() => Boolean(localStorage.getItem(TOKEN_KEY) && localStorage.getItem(USER_KEY)));
  const currentBranch = currentUser?.branch ?? null;
  const [availableBranches, setAvailableBranches] = useState([]);
  const [storedActiveBranchId, setStoredActiveBranchId] = useState(() => localStorage.getItem(BRANCH_KEY) || '');
  const isGlobalAdmin = Boolean(currentUser?.allBranches);
  const permissionSet = useMemo(
    () => new Set(Array.isArray(currentUser?.permissions) ? currentUser.permissions : []),
    [currentUser]
  );
  const hasPermission = useCallback((permission) => Boolean(permission) && permissionSet.has(permission), [permissionSet]);
  const hasAnyPermission = useCallback(
    (...permissions) => permissions.some((permission) => permissionSet.has(permission)),
    [permissionSet]
  );
  const hasAllPermissions = useCallback(
    (...permissions) => permissions.every((permission) => permissionSet.has(permission)),
    [permissionSet]
  );
  const activeBranchId = isGlobalAdmin
    ? storedActiveBranchId
    : currentBranch?.id ? String(currentBranch.id) : '';
  const activeBranch = availableBranches.find((branch) => String(branch.id) === String(activeBranchId))
    || currentBranch
    || null;
  const isAuthenticated = Boolean(token && currentUser);

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    delete axios.defaults.headers.common.Authorization;
    setToken(null);
    setCurrentUser(null);
    setStoredActiveBranchId('');
    setAvailableBranches([]);
    localStorage.removeItem(BRANCH_KEY);
  }, []);

  useEffect(() => {
    const interceptorId = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        const requestUrl = error.config?.url || '';
        const isLoginRequest = requestUrl.includes('/api/auth/login');
        if (error.response?.status === 401 && !isLoginRequest) {
          logout();
        }
        return Promise.reject(error);
      }
    );
    return () => axios.interceptors.response.eject(interceptorId);
  }, [logout]);

  useEffect(() => {
    if (!token) return undefined;
    const expiresAt = getTokenExpiration(token);
    if (!expiresAt) return undefined;
    const remaining = expiresAt - Date.now();
    if (remaining <= 0) {
      logout();
      return undefined;
    }
    const timerId = setTimeout(logout, Math.min(remaining, 2147483647));
    return () => clearTimeout(timerId);
  }, [token, logout]);

  const refreshCurrentUser = useCallback(async () => {
    const response = await axios.get(`${AUTH_URL}/me`);
    const user = response.data;
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    setCurrentUser(user);
    return user;
  }, []);

  useEffect(() => {
    let active = true;
    if (!token || !currentUser) {
      setIsRefreshing(false);
      return () => { active = false; };
    }
    setIsRefreshing(true);
    refreshCurrentUser()
      .catch((error) => {
        if (!active) return;
        if (error.response?.status === 401) {
          logout();
        }
      })
      .finally(() => {
        if (active) setIsRefreshing(false);
      });
    return () => { active = false; };
    // Solo se refresca al cambiar el token para evitar peticiones repetidas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, refreshCurrentUser, logout]);

  useEffect(() => {
    let active = true;
    if (!currentUser) {
      setAvailableBranches([]);
      return () => { active = false; };
    }

    getUserBranches().then((branches) => {
      if (!active) return;
      setAvailableBranches(branches);
      if (isGlobalAdmin) {
        const savedBranchId = localStorage.getItem(BRANCH_KEY) || '';
        const savedBranchExists = branches.some((branch) => String(branch.id) === String(savedBranchId));
        const nextBranchId = savedBranchExists ? savedBranchId : String(branches[0]?.id || '');
        setStoredActiveBranchId((current) => current === nextBranchId ? current : nextBranchId);
        if (nextBranchId) localStorage.setItem(BRANCH_KEY, nextBranchId);
        else localStorage.removeItem(BRANCH_KEY);
      }
    }).catch((error) => {
      console.error('No se pudieron cargar las sucursales disponibles:', error);
    });

    return () => { active = false; };
  }, [currentUser, isGlobalAdmin]);

  const setActiveBranchId = (branchId) => {
    if (!isGlobalAdmin) return;
    const normalizedId = branchId ? String(branchId) : '';
    setStoredActiveBranchId(normalizedId);
    if (normalizedId) localStorage.setItem(BRANCH_KEY, normalizedId);
    else localStorage.removeItem(BRANCH_KEY);
  };

  const login = async (username, password) => {
    const { token: newToken, user } = await requestLogin(username, password);
    localStorage.setItem(TOKEN_KEY, newToken);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    axios.defaults.headers.common.Authorization = `Bearer ${newToken}`;
    setToken(newToken);
    setCurrentUser(user);
  };

  return (
    <AuthContext.Provider value={{
      currentUser,
      currentBranch,
      activeBranch,
      activeBranchId,
      availableBranches,
      setActiveBranchId,
      isAuthenticated,
      isRefreshing,
      isGlobalAdmin,
      hasPermission,
      hasAnyPermission,
      hasAllPermissions,
      refreshCurrentUser,
      login,
      logout
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
