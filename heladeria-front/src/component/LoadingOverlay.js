import React, { useEffect, useRef } from 'react';
import { useBranding } from '../context/BrandingContext';
import { useLoading } from '../context/LoadingContext';
import { brandImageSource } from '../utils/branding';
import './LoadingOverlay.css';

export default function LoadingOverlay() {
  const { active, message } = useLoading();
  const { branding } = useBranding();
  const dialogRef = useRef(null);
  const logoSrc = brandImageSource(branding.sidebarIcon);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return undefined;

    if (active) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch (error) {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      dialog.close();
    }

    return () => {
      if (dialog.open) dialog.close();
    };
  }, [active]);

  return (
    <dialog
      ref={dialogRef}
      className="app-loading-dialog"
      aria-label={active ? message : undefined}
      aria-hidden={!active}
      onCancel={(event) => event.preventDefault()}
    >
      {active && (
        <div
          className="flex flex-col items-center gap-4 rounded-3xl border border-base-300/80 bg-base-100/95 px-8 py-7 text-base-content shadow-2xl"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="relative flex h-24 w-24 items-center justify-center">
            <span className="app-loading-ring" aria-hidden="true" />
            <span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-base-200/80 p-2 shadow-inner">
              <img src={logoSrc} alt="" className="h-full w-full object-contain" />
            </span>
          </div>
          <p className="text-sm font-semibold sm:text-base">{message}</p>
        </div>
      )}
    </dialog>
  );
}
