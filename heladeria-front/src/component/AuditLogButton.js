import React, { useState } from 'react';
import { ClockIcon } from '../assets/icons';
import { useAuth } from '../context/AuthContext';
import { getAuditEvents } from '../services/auditService';

const formatDateTime = (value) => new Date(value).toLocaleString('es-SV', {
  dateStyle: 'medium',
  timeStyle: 'medium'
});

export default function AuditLogButton({ targetType, targetId, targetLabel }) {
  const { currentUser } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!['ADMIN_GLOBAL', 'ADMIN_BRANCH'].includes(currentUser?.role)) return null;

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
                  <li key={event.id} className="grid gap-1 py-3 sm:grid-cols-[1fr_auto] sm:gap-4">
                    <div>
                      <p className="font-medium">{event.operation}</p>
                      <p className="mt-1 text-sm">{event.actorName}</p>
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