import React, { useState } from 'react';
import { ClockIcon } from '../assets/icons';
import { useAuth } from '../context/AuthContext';
import { getAuditEvents } from '../services/auditService';
import { useLoadingEffect } from '../context/LoadingContext';

const formatDateTime = (value) => new Date(value).toLocaleString('es-SV', {
  dateStyle: 'medium',
  timeStyle: 'medium'
});

export default function AuditLogButton({ targetType, targetId, targetLabel }) {
  const { hasPermission } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useLoadingEffect(loading, 'Cargando auditoría...');

  if (!hasPermission('audit.view')) return null;

  const openAudit = async () => {
    setIsOpen(true);
    setLoading(true);
    setError('');
    try {
      setEvents(await getAuditEvents(targetType, targetId));
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'No se pudo cargar la auditoría.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-outline btn-primary btn-sm"
        title="Ver auditoría"
        aria-label={`Ver auditoría${targetLabel ? ` de ${targetLabel}` : ''}`}
        onClick={openAudit}
      >
        <ClockIcon className="h-5 w-5" />
      </button>

      {isOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="presentation" onClick={() => setIsOpen(false)}>
          <section
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-base-100 p-5 shadow-xl"
            role="dialog"
            aria-modal="true"
            aria-labelledby="audit-dialog-title"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="mb-4 flex items-start justify-between gap-4 border-b border-base-300 pb-3">
              <div>
                <h2 id="audit-dialog-title" className="text-lg font-semibold">Auditoría</h2>
                <p className="text-sm text-base-content/65">{targetLabel || `Registro #${targetId}`}</p>
              </div>
              <button type="button" className="btn btn-ghost btn-sm" aria-label="Cerrar auditoría" onClick={() => setIsOpen(false)}>×</button>
            </header>

            {loading && <p className="py-8 text-center">Cargando acciones...</p>}
            {error && <p className="alert alert-error" role="alert">{error}</p>}
            {!loading && !error && events.length === 0 && (
              <p className="py-8 text-center text-sm text-base-content/65">No hay acciones registradas para este elemento.</p>
            )}
            {!loading && !error && events.length > 0 && (
              <ol className="divide-y divide-base-300">
                {events.map((event) => (
                  <li key={event.id} className="grid gap-2 py-3 sm:grid-cols-[1fr_auto] sm:gap-4">
                    <div className="min-w-0">
                      <p className="font-medium">{event.operation}</p>
                      <p className="mt-1 text-sm">{event.actorName}</p>
                      {event.details ? (
                        <p className="mt-2 whitespace-pre-line rounded-lg bg-base-200/70 px-3 py-2 text-sm leading-relaxed text-base-content/80">
                          {event.details}
                        </p>
                      ) : (
                        <p className="mt-2 text-xs text-base-content/45">Sin detalle de cambios registrado.</p>
                      )}
                    </div>
                    <time className="text-sm text-base-content/70 sm:text-right" dateTime={event.createdAt}>
                      {formatDateTime(event.createdAt)}
                    </time>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      )}
    </>
  );
}