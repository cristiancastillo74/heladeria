import React, { useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

export default function BranchFilter({ value, onChange }) {
  const { activeBranchId, activeBranch } = useAuth();

  useEffect(() => {
    if (activeBranchId !== undefined && String(value ?? '') !== String(activeBranchId ?? '')) {
      onChange?.(activeBranchId || '');
    }
  }, [activeBranchId]);

  return (
    <div className="form-control min-w-0">
      <span className="label-text mb-1">Sucursal de trabajo</span>
      <p className="flex min-h-12 items-center rounded border border-base-300 px-3 text-sm">
        {activeBranch?.name || (activeBranchId ? `Sucursal ${activeBranchId}` : 'Selecciona una sucursal arriba')}
      </p>
    </div>
  );
}
