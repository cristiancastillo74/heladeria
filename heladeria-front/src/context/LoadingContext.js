import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

const LoadingContext = createContext(null);

export function LoadingProvider({ children }) {
  const activeCountRef = useRef(0);
  const [state, setState] = useState({ active: false, message: 'Procesando...' });

  const showLoading = useCallback((message = 'Procesando...') => {
    activeCountRef.current += 1;
    setState({ active: true, message });
  }, []);

  const hideLoading = useCallback(() => {
    activeCountRef.current = Math.max(0, activeCountRef.current - 1);
    if (activeCountRef.current === 0) {
      setState({ active: false, message: 'Procesando...' });
    }
  }, []);

  const runWithLoading = useCallback(async (message, task) => {
    showLoading(message);
    try {
      return await task();
    } finally {
      hideLoading();
    }
  }, [showLoading, hideLoading]);

  const value = useMemo(() => ({
    ...state,
    showLoading,
    hideLoading,
    runWithLoading
  }), [state, showLoading, hideLoading, runWithLoading]);

  return (
    <LoadingContext.Provider value={value}>
      {children}
    </LoadingContext.Provider>
  );
}

export const useLoading = () => {
  const context = useContext(LoadingContext);
  if (!context) {
    throw new Error('useLoading debe usarse dentro de LoadingProvider');
  }
  return context;
};

export const useLoadingEffect = (active, message = 'Cargando...') => {
  const { showLoading, hideLoading } = useLoading();

  useEffect(() => {
    if (!active) return undefined;
    showLoading(message);
    return () => hideLoading();
  }, [active, message, showLoading, hideLoading]);
};
