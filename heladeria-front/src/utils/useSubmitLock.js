import { useCallback, useRef, useState } from 'react';
import { useLoading } from '../context/LoadingContext';

/**
 * Bloquea una acción asíncrona (guardar, actualizar, eliminar) para evitar
 * envíos duplicados por doble clic. El candado se toma de forma síncrona,
 * antes de que React vuelva a renderizar el botón deshabilitado.
 *
 * Si se indica `defaultMessage`, o se pasa un mensaje como segundo argumento
 * de la función bloqueada, se muestra el cargador global con ese mensaje.
 */
export default function useSubmitLock(defaultMessage) {
  const lockRef = useRef(false);
  const [isLocked, setIsLocked] = useState(false);
  const { runWithLoading } = useLoading();

  const runLocked = useCallback(async (task, message = defaultMessage) => {
    if (lockRef.current) return undefined;

    lockRef.current = true;
    setIsLocked(true);
    try {
      if (message) {
        return await runWithLoading(message, task);
      }
      return await task();
    } finally {
      lockRef.current = false;
      setIsLocked(false);
    }
  }, [runWithLoading, defaultMessage]);

  return [isLocked, runLocked];
}
