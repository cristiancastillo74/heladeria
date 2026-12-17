import { createContext, useContext, useEffect, useState } from 'react';
import axios from 'axios';
import { requestLogin } from '../services/authService';
import { getUserBranches } from '../services/userService';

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

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => {
    const storedToken = localStorage.getItem(TOKEN_KEY);
    if (storedToken) {
      axios.defaults.headers.common.Authorization = `Bearer ${storedToken}`;
    }
    return storedToken;
  });
  const [currentUser, setCurrentUser] = useState(readStoredUser);
  const currentBranch = currentUser?.branch ?? null;
  const [availableBranches, setAvailableBranches] = useState([]);
  const [storedActiveBranchId, setStoredActiveBranchId] = useState(() => localStorage.getItem(BRANCH_KEY) || '');
  const isGlobalAdmin = currentUser?.role === 'ADMIN_GLOBAL';
  const activeBranchId = isGlobalAdmin
    ? storedActiveBranchId
    : currentBranch?.id ? String(currentBranch.id) : '';
  const activeBranch = availableBranches.find((branch) => String(branch.id) === String(activeBranchId))
    || currentBranch
    || null;
  const isAuthenticated = Boolean(token && currentUser);

  useEffect(() => {
    let active = true;
    if (!currentUser) {
      setAvailableBranches([]);
      return () => { active = false; };
    }

    getUserBranches().then((branches) => {
      if (!active) return;
      setAvailableBranches(branches);
      if (currentUser.role === 'ADMIN_GLOBAL') {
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
  }, [currentUser]);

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

  const logout = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    delete axios.defaults.headers.common.Authorization;
    setToken(null);
    setCurrentUser(null);
    setStoredActiveBranchId('');
    setAvailableBranches([]);
    localStorage.removeItem(BRANCH_KEY);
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
      login,
      logout
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
