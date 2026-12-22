import React, { useMemo, useState } from 'react';

const emptyDraft = (fields = []) => fields.reduce((acc, field) => {
  acc[field.key] = '';
  return acc;
}, {});

const FilterIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    className="h-5 w-5"
    aria-hidden="true"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      d="M3 5h18l-7 8v6l-4-2v-4L3 5z"
    />
  </svg>
);

export default function TableFilter({
  fields = [],
  values = {},
  onApply,
  onClear,
  title = 'Filtrar'
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(() => emptyDraft(fields));

  const activeCount = useMemo(
    () => fields.filter((field) => String(values[field.key] ?? '').trim() !== '').length,
    [fields, values]
  );

  const openFilter = () => {
    setDraft(fields.reduce((acc, field) => {
      acc[field.key] = values[field.key] ?? '';
      return acc;
    }, {}));
    setOpen(true);
  };

  const updateDraft = (key, value) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const applyFilters = (event) => {
    event.preventDefault();
    onApply?.(draft);
    setOpen(false);
  };

  const clearFilters = () => {
    setDraft(emptyDraft(fields));
    onClear?.();
    setOpen(false);
  };

  return (
    <>
      <button
        type="button"
        className={`btn btn-outline btn-primary btn-sm sm:btn-md ${activeCount > 0 ? 'btn-active' : ''}`}
        title={title}
        aria-label={title}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={openFilter}
      >
        <FilterIcon />
        <span className="hidden sm:inline">Filtros</span>
        {activeCount > 0 && (
          <span className="badge badge-primary badge-sm">{activeCount}</span>
        )}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4"
          role="presentation"
          onClick={() => setOpen(false)}
        >
          <form
            className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-lg bg-base-100 p-5 shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="table-filter-title"
            onClick={(event) => event.stopPropagation()}
            onSubmit={applyFilters}
          >
            <header className="mb-4 flex items-start justify-between gap-4 border-b border-base-300 pb-3">
              <div>
                <h2 id="table-filter-title" className="text-lg font-semibold">{title}</h2>
                <p className="mt-1 text-sm text-base-content/65">
                  Completa los criterios que deseas aplicar.
                </p>
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                aria-label="Cerrar filtros"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </header>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {fields.map((field) => {
                const fieldId = `table-filter-${field.key}`;
                const fieldValue = draft[field.key] ?? '';

                return (
                  <label key={field.key} className="form-control">
                    <span className="label-text mb-1 text-xs font-semibold uppercase tracking-wide text-base-content/70">
                      {field.label}
                    </span>

                    {field.type === 'select' ? (
                      <select
                        id={fieldId}
                        className="select select-bordered select-sm w-full"
                        value={fieldValue}
                        onChange={(event) => updateDraft(field.key, event.target.value)}
                      >
                        <option value="">{field.allLabel || 'Todos'}</option>
                        {(field.options || []).map((option) => {
                          const value = typeof option === 'object' ? option.value : option;
                          const label = typeof option === 'object' ? option.label : option;
                          return (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          );
                        })}
                      </select>
                    ) : (
                      <input
                        id={fieldId}
                        type={field.type || 'text'}
                        step={field.type === 'number' ? (field.step || 'any') : undefined}
                        min={field.min}
                        className="input input-bordered input-sm w-full"
                        placeholder={field.placeholder || ''}
                        value={fieldValue}
                        onChange={(event) => updateDraft(field.key, event.target.value)}
                      />
                    )}
                  </label>
                );
              })}
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
                Limpiar
              </button>
              <button type="submit" className="btn btn-primary btn-sm">
                Aplicar filtros
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
