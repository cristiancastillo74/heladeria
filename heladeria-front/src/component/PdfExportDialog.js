import React, { useEffect, useMemo } from 'react';
import { PdfIcon } from '../assets/icons';

export default function PdfExportDialog({
  open,
  title = 'Configurar PDF',
  description = 'Desmarca las columnas que no quieres que se muestren en el reporte.',
  groups = [],
  selected = [],
  onChange,
  onCancel,
  onConfirm,
  confirmLabel = 'Generar PDF',
  footerToggle = null,
  busy = false
}) {
  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !busy) onCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, busy, onCancel]);

  const allColumns = useMemo(
    () => groups.flatMap((group) => group.columns || []),
    [groups]
  );
  const allKeys = useMemo(() => allColumns.map((column) => column.key), [allColumns]);
  const selectedSet = useMemo(() => new Set(selected || []), [selected]);

  if (!open) return null;

  const selectedCount = allKeys.filter((key) => selectedSet.has(key)).length;
  const allSelected = selectedCount === allKeys.length && allKeys.length > 0;

  const toggleColumn = (key) => {
    const next = selectedSet.has(key)
      ? selected.filter((selectedKey) => selectedKey !== key)
      : [...selected, key];
    onChange(next);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-export-dialog-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-base-100 p-4 shadow-xl sm:p-6"
      >
        <header className="mb-4 border-b border-base-300 pb-3">
          <p className="text-xs font-bold uppercase tracking-widest text-primary">Exportar PDF</p>
          <h2 id="pdf-export-dialog-title" className="mt-1 text-xl font-semibold">{title}</h2>
          <p className="mt-1 text-sm text-base-content/65">{description}</p>
        </header>

        <div className="space-y-4">
          {groups.map((group, groupIndex) => (
            <fieldset key={group.title || `group-${groupIndex}`} className="min-w-0">
              {group.title && (
                <legend className="mb-2 text-sm font-semibold">{group.title}</legend>
              )}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(group.columns || []).map((column) => (
                  <label
                    key={column.key}
                    className="flex min-w-0 cursor-pointer items-center gap-2 rounded border border-base-300 px-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      className="checkbox checkbox-primary checkbox-sm shrink-0"
                      checked={selectedSet.has(column.key)}
                      onChange={() => toggleColumn(column.key)}
                    />
                    <span className="min-w-0 break-words">{column.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
        </div>

        {footerToggle && (
          <label className="mt-4 flex cursor-pointer items-start gap-2 rounded border border-base-300 p-3 text-sm">
            <input
              type="checkbox"
              className="checkbox checkbox-primary checkbox-sm mt-0.5 shrink-0"
              checked={Boolean(footerToggle.checked)}
              onChange={(event) => footerToggle.onChange(event.target.checked)}
              disabled={busy}
            />
            <span className="min-w-0 break-words">{footerToggle.label}</span>
          </label>
        )}

        <p className="mt-4 text-xs text-base-content/60">
          Se mostrarán {selectedCount} de {allKeys.length} columnas.
        </p>
        {selectedCount === 0 && (
          <p className="mt-1 text-sm text-error" role="alert">
            Selecciona al menos una columna para generar el PDF.
          </p>
        )}

        <footer className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-base-300 pt-4">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => onChange(allKeys)}
            disabled={busy || allSelected}
          >
            Seleccionar todas
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={onCancel}
            disabled={busy}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onConfirm}
            disabled={busy || selectedCount === 0}
          >
            <PdfIcon className="h-4 w-4" />
            {busy ? 'Generando...' : confirmLabel}
          </button>
        </footer>
      </section>
    </div>
  );
}
