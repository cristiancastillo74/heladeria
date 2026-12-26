import React, { useEffect, useState } from "react";

let dialogQueue = [];
let notifyHost = null;

const enqueueDialog = (options) => new Promise((resolve) => {
  const dialog = { id: `${Date.now()}-${Math.random()}`, ...options, resolve };
  dialogQueue = [...dialogQueue, dialog];
  if (notifyHost) notifyHost();
});

export const showAlert = (options = {}) => enqueueDialog({
  kind: 'alert',
  title: 'Aviso',
  variant: 'info',
  acceptLabel: 'Aceptar',
  ...options
});

export const showPrompt = (options = {}) => enqueueDialog({
  kind: 'prompt',
  title: 'Ingresa un valor',
  variant: 'info',
  acceptLabel: 'Aceptar',
  rejectLabel: 'Cancelar',
  inputType: 'text',
  initialValue: '',
  ...options
});

const VARIANT_STYLES = {
  info: { title: 'text-primary', primary: 'bg-primary text-primary-content hover:brightness-95' },
  success: { title: 'text-green-700', primary: 'bg-green-600 hover:bg-green-700' },
  warning: { title: 'text-yellow-600', primary: 'bg-yellow-600 hover:bg-yellow-700' },
  error: { title: 'text-red-600', primary: 'bg-red-600 hover:bg-red-700' }
};

export default function DialogHost() {
  const [dialogs, setDialogs] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [checkboxValue, setCheckboxValue] = useState(false);

  useEffect(() => {
    notifyHost = () => setDialogs([...dialogQueue]);
    notifyHost();
    return () => {
      notifyHost = null;
    };
  }, []);

  const current = dialogs[0];

  useEffect(() => {
    if (current?.kind === 'prompt') {
      setInputValue(current.initialValue ?? '');
      setCheckboxValue(Boolean(current.checkboxInitialValue));
    }
  }, [current]);

  if (!current) return null;

  const closeDialog = (result) => {
    const dialogToClose = current;
    dialogQueue = dialogQueue.filter((dialog) => dialog.id !== dialogToClose.id);
    dialogToClose.resolve(result);
    if (notifyHost) notifyHost();
  };

  const handleAccept = () => {
    closeDialog(current.kind === 'prompt'
      ? current.checkboxLabel
        ? { value: inputValue, checked: checkboxValue }
        : inputValue
      : true);
  };

  const handleReject = () => {
    closeDialog(null);
  };

  const styles = VARIANT_STYLES[current.variant] || VARIANT_STYLES.info;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black bg-opacity-50 p-4"
      onClick={handleReject}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-dialog-title"
        className="relative w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <h3 id="app-dialog-title" className={`text-xl font-bold ${styles.title}`}>
          {current.title}
        </h3>

        {current.message && (
          <p className="mt-3 whitespace-pre-line break-words text-gray-700">
            {current.message}
          </p>
        )}

        {current.kind === 'prompt' ? (
          <form
            className="mt-5"
            onSubmit={(event) => {
              event.preventDefault();
              handleAccept();
            }}
          >
            <input
              autoFocus
              type={current.inputType}
              step={current.inputType === 'number' ? '0.01' : undefined}
              value={inputValue}
              disabled={Boolean(current.checkboxDisablesInput && checkboxValue)}
              onChange={(event) => setInputValue(event.target.value)}
              placeholder={
                current.checkboxDisablesInput && checkboxValue
                  ? 'No requerido con tarjeta'
                  : current.placeholder || ''
              }
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-lg focus:border-primary focus:outline-none disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
            />
            {current.checkboxLabel && (
              <label className="mt-3 flex cursor-pointer items-start justify-start gap-2 text-left text-sm font-medium text-gray-700">
                <input
                  type="checkbox"
                  className="checkbox checkbox-primary checkbox-sm mt-0.5"
                  checked={checkboxValue}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    setCheckboxValue(checked);
                    if (checked && current.checkboxDisablesInput) {
                      setInputValue('');
                    }
                  }}
                />
                <span>
                  {current.checkboxLabel}
                  {current.checkboxHint && (
                    <span className="mt-0.5 block text-xs font-normal text-gray-500">
                      {current.checkboxHint}
                    </span>
                  )}
                </span>
              </label>
            )}
            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-100"
                onClick={handleReject}
              >
                {current.rejectLabel}
              </button>
              <button
                type="submit"
                className={`rounded-lg px-4 py-2 text-white ${styles.primary}`}
              >
                {current.acceptLabel}
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {current.showReject && (
              <button
                type="button"
                className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-100"
                onClick={handleReject}
              >
                {current.rejectLabel || 'Rechazar'}
              </button>
            )}
            <button
              type="button"
              autoFocus
              className={`rounded-lg px-4 py-2 text-white ${styles.primary}`}
              onClick={handleAccept}
            >
              {current.acceptLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
