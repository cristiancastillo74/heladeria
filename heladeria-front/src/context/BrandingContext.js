import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { getBranding, updateBranding } from '../services/brandingService';
import {
  DEFAULT_BRANDING,
  applyBrandingToDocument,
  normalizeBranding
} from '../utils/branding';

const BrandingContext = createContext(null);

export function BrandingProvider({ children }) {
  const [branding, setBranding] = useState(DEFAULT_BRANDING);
  const [isLoadingBranding, setIsLoadingBranding] = useState(true);

  const refreshBranding = useCallback(async () => {
    try {
      const data = await getBranding();
      const normalized = normalizeBranding(data);
      setBranding(normalized);
      return normalized;
    } catch (error) {
      return null;
    } finally {
      setIsLoadingBranding(false);
    }
  }, []);

  useEffect(() => {
    refreshBranding();
  }, [refreshBranding]);

  useEffect(() => {
    applyBrandingToDocument(branding);
  }, [branding]);

  const saveBranding = useCallback(async (payload) => {
    const data = await updateBranding(payload);
    const normalized = normalizeBranding(data);
    setBranding(normalized);
    return normalized;
  }, []);

  const value = useMemo(() => ({
    branding,
    isLoadingBranding,
    refreshBranding,
    saveBranding
  }), [branding, isLoadingBranding, refreshBranding, saveBranding]);

  return (
    <BrandingContext.Provider value={value}>
      {children}
    </BrandingContext.Provider>
  );
}

export const useBranding = () => {
  const context = useContext(BrandingContext);
  if (!context) {
    throw new Error('useBranding debe usarse dentro de BrandingProvider');
  }
  return context;
};
