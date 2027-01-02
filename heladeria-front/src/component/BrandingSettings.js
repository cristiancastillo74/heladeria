import React, { useEffect, useMemo, useRef, useState } from 'react';
import AuditLogButton from './AuditLogButton';
import { useAuth } from '../context/AuthContext';
import { useBranding } from '../context/BrandingContext';
import {
  DEFAULT_BRANDING,
  DEFAULT_LOGO_URL,
  brandImageSource,
  getPrimaryContentColor,
  normalizeHexColor
} from '../utils/branding';
import { fileToResizedDataUrl } from '../utils/imageUpload';
import ButtonSpinner from './ButtonSpinner';
import useSubmitLock from '../utils/useSubmitLock';

const COLOR_PRESETS = ['#2563EB', '#0EA5E9', '#059669', '#DC2626', '#D97706', '#7C3AED', '#DB2777', '#0F766E'];
const ICE_CREAM_COLOR_PRESETS = ['#0F766E', '#0D9488', '#14B8A6', '#059669', '#0284C7', '#2563EB'];
const OTHER_PRODUCT_COLOR_PRESETS = ['#B45309', '#D97706', '#CA8A04', '#9A3412', '#C2410C', '#A16207'];
const COLOR_FIELDS = ['primaryColor', 'iceCreamButtonColor', 'otherProductButtonColor'];

const toForm = (branding) => ({
  systemName: branding.systemName || DEFAULT_BRANDING.systemName,
  tabTitle: branding.tabTitle || branding.systemName || DEFAULT_BRANDING.tabTitle,
  primaryColor: normalizeHexColor(branding.primaryColor) || DEFAULT_BRANDING.primaryColor,
  iceCreamButtonColor: normalizeHexColor(branding.iceCreamButtonColor)
    || DEFAULT_BRANDING.iceCreamButtonColor,
  otherProductButtonColor: normalizeHexColor(branding.otherProductButtonColor)
    || DEFAULT_BRANDING.otherProductButtonColor,
  sidebarIcon: branding.sidebarIcon || null,
  favicon: branding.favicon || null
});

const toColorTexts = (form) => COLOR_FIELDS.reduce((acc, field) => {
  acc[field] = form[field];
  return acc;
}, {});

const ColorField = ({
  label,
  hint,
  field,
  previewColor,
  textValue,
  disabled,
  presets,
  onChangeText,
  onBlurText,
  onPick
}) => (
  <div className="form-control">
    <span className="label-text mb-1 font-medium">{label}</span>
    <div className="flex flex-wrap items-center gap-2">
      <input
        type="color"
        aria-label={`Selector de ${label.toLowerCase()}`}
        className="h-10 w-14 cursor-pointer rounded-lg border border-base-300 bg-base-100 p-1"
        disabled={disabled}
        value={previewColor}
        onChange={(event) => onPick(event.target.value.toUpperCase())}
      />
      <input
        type="text"
        aria-label={`Código hexadecimal de ${label.toLowerCase()}`}
        className="input input-bordered w-32 font-mono uppercase"
        maxLength={7}
        disabled={disabled}
        value={textValue}
        onChange={(event) => onChangeText(event.target.value)}
        onBlur={onBlurText}
        placeholder={DEFAULT_BRANDING[field]}
      />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Colores sugeridos">
        {presets.map((color) => (
          <button
            key={color}
            type="button"
            disabled={disabled}
            className={`h-8 w-8 rounded-full border-2 transition-transform hover:scale-105 ${previewColor === color ? 'border-base-content' : 'border-base-300'}`}
            style={{ backgroundColor: color }}
            title={color}
            aria-label={`Usar color ${color}`}
            onClick={() => onPick(color)}
          />
        ))}
      </div>
    </div>
    <span className="label-text-alt mt-1 text-base-content/55">{hint}</span>
  </div>
);

export default function BrandingSettings() {
  const { hasPermission } = useAuth();
  const { branding, saveBranding } = useBranding();
  const canUpdate = hasPermission('settings.branding.update');
  const [form, setForm] = useState(() => toForm(branding));
  const [colorTexts, setColorTexts] = useState(() => toColorTexts(toForm(branding)));
  const [isSaving, runLockedSave] = useSubmitLock('Guardando...');
  const [uploadingField, setUploadingField] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const sidebarInputRef = useRef(null);
  const faviconInputRef = useRef(null);

  useEffect(() => {
    const next = toForm(branding);
    setForm(next);
    setColorTexts(toColorTexts(next));
  }, [branding]);

  const previewColors = useMemo(() => COLOR_FIELDS.reduce((acc, field) => {
    acc[field] = normalizeHexColor(colorTexts[field]) || form[field] || DEFAULT_BRANDING[field];
    return acc;
  }, {}), [colorTexts, form]);
  const previewColor = previewColors.primaryColor;
  const previewContent = useMemo(() => getPrimaryContentColor(previewColor), [previewColor]);
  const sidebarPreview = brandImageSource(form.sidebarIcon, DEFAULT_LOGO_URL);
  const faviconPreview = brandImageSource(form.favicon, DEFAULT_LOGO_URL);

  const updateField = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setSuccess('');
    setError('');
  };

  const handleColorText = (field, value) => {
    setColorTexts((current) => ({ ...current, [field]: value }));
    const normalized = normalizeHexColor(value);
    if (normalized) updateField(field, normalized);
    else setSuccess('');
  };

  const handleColorBlur = (field) => {
    const normalized = normalizeHexColor(colorTexts[field]);
    if (!normalized) {
      setColorTexts((current) => ({
        ...current,
        [field]: form[field] || DEFAULT_BRANDING[field]
      }));
      const labels = {
        primaryColor: 'El color primario',
        iceCreamButtonColor: 'El color de botones de helados',
        otherProductButtonColor: 'El color de botones de otros productos'
      };
      setError(`${labels[field]} debe tener formato hexadecimal (#RRGGBB).`);
    } else {
      setColorTexts((current) => ({ ...current, [field]: normalized }));
      updateField(field, normalized);
    }
  };

  const handlePickColor = (field, color) => {
    const normalized = normalizeHexColor(color) || color;
    setColorTexts((current) => ({ ...current, [field]: normalized }));
    updateField(field, normalized);
  };

  const handleImageUpload = async (field, file, maxDimension) => {
    setError('');
    setSuccess('');
    if (!file) return;
    setUploadingField(field);
    try {
      const dataUrl = await fileToResizedDataUrl(file, maxDimension);
      updateField(field, dataUrl);
    } catch (uploadError) {
      setError(uploadError.message || 'No se pudo procesar la imagen.');
    } finally {
      setUploadingField('');
      if (field === 'sidebarIcon' && sidebarInputRef.current) sidebarInputRef.current.value = '';
      if (field === 'favicon' && faviconInputRef.current) faviconInputRef.current.value = '';
    }
  };

  const clearImage = (field) => {
    updateField(field, null);
    setSuccess('');
    setError('');
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    return runLockedSave(async () => {
      setError('');
      setSuccess('');

      const systemName = form.systemName.trim();
      const tabTitle = form.tabTitle.trim();
      const primaryColor = normalizeHexColor(colorTexts.primaryColor);
      const iceCreamButtonColor = normalizeHexColor(colorTexts.iceCreamButtonColor);
      const otherProductButtonColor = normalizeHexColor(colorTexts.otherProductButtonColor);
      if (!systemName) {
        setError('El nombre del sistema es obligatorio.');
        return;
      }
      if (systemName.length > 120) {
        setError('El nombre del sistema no puede superar 120 caracteres.');
        return;
      }
      if (!tabTitle) {
        setError('El título de la pestaña es obligatorio.');
        return;
      }
      if (tabTitle.length > 160) {
        setError('El título de la pestaña no puede superar 160 caracteres.');
        return;
      }
      if (!primaryColor) {
        setError('El color primario debe tener formato hexadecimal (#RRGGBB).');
        return;
      }
      if (!iceCreamButtonColor) {
        setError('El color de botones de helados debe tener formato hexadecimal (#RRGGBB).');
        return;
      }
      if (!otherProductButtonColor) {
        setError('El color de botones de otros productos debe tener formato hexadecimal (#RRGGBB).');
        return;
      }

      try {
        const saved = await saveBranding({
          systemName,
          tabTitle,
          primaryColor,
          iceCreamButtonColor,
          otherProductButtonColor,
          sidebarIcon: form.sidebarIcon,
          favicon: form.favicon
        });
        const next = toForm(saved);
        setForm(next);
        setColorTexts(toColorTexts(next));
        setSuccess('Personalización guardada y aplicada al sistema.');
      } catch (requestError) {
        setError(
          requestError.response?.data?.message ||
          requestError.response?.data?.detail ||
          'No se pudo guardar la personalización del sistema.'
        );
      }
    });
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <section>
        <h2 className="mb-1 text-lg font-semibold">Marca y apariencia</h2>
        <p className="mb-5 text-sm text-base-content/65">
          Personaliza el nombre, los íconos, el título de la pestaña y el color primario del sistema.
        </p>

        {!canUpdate && (
          <div className="alert alert-info mb-4 text-sm" role="status">
            Tienes acceso de solo lectura a la personalización de marca.
          </div>
        )}
        {error && <div className="alert alert-error mb-4" role="alert">{error}</div>}
        {success && <div className="alert alert-success mb-4" role="status">{success}</div>}

        <form className="space-y-5 rounded-xl border border-base-300 bg-base-100 p-5 shadow-sm" onSubmit={handleSubmit}>
          <label className="form-control">
            <span className="label-text mb-1 font-medium">Nombre del sistema</span>
            <input
              className="input input-bordered w-full"
              type="text"
              maxLength={120}
              required
              disabled={!canUpdate}
              value={form.systemName}
              onChange={(event) => updateField('systemName', event.target.value)}
              placeholder="Ej. El Sin Rival"
            />
            <span className="label-text-alt mt-1 text-base-content/55">
              Se muestra en el menú lateral, la pantalla de inicio de sesión y el pie de página.
            </span>
          </label>

          <label className="form-control">
            <span className="label-text mb-1 font-medium">Título de la pestaña del navegador</span>
            <input
              className="input input-bordered w-full"
              type="text"
              maxLength={160}
              required
              disabled={!canUpdate}
              value={form.tabTitle}
              onChange={(event) => updateField('tabTitle', event.target.value)}
              placeholder="Ej. El Sin Rival"
            />
            <span className="label-text-alt mt-1 text-base-content/55">
              Texto que aparece en la pestaña del navegador.
            </span>
          </label>

          <ColorField
            label="Color primario del sistema"
            hint="Se aplica a botones principales, enlaces activos, menú lateral y pantalla de inicio de sesión."
            field="primaryColor"
            previewColor={previewColors.primaryColor}
            textValue={colorTexts.primaryColor}
            disabled={!canUpdate}
            presets={COLOR_PRESETS}
            onChangeText={(value) => handleColorText('primaryColor', value)}
            onBlurText={() => handleColorBlur('primaryColor')}
            onPick={(color) => handlePickColor('primaryColor', color)}
          />

          <ColorField
            label="Color de botones de helados"
            hint="Define el tono de los botones rápidos de productos tipo helado en la pantalla de ventas."
            field="iceCreamButtonColor"
            previewColor={previewColors.iceCreamButtonColor}
            textValue={colorTexts.iceCreamButtonColor}
            disabled={!canUpdate}
            presets={ICE_CREAM_COLOR_PRESETS}
            onChangeText={(value) => handleColorText('iceCreamButtonColor', value)}
            onBlurText={() => handleColorBlur('iceCreamButtonColor')}
            onPick={(color) => handlePickColor('iceCreamButtonColor', color)}
          />

          <ColorField
            label="Color de botones de otros productos"
            hint="Define el tono de los botones rápidos de recipientes y toppings en la pantalla de ventas."
            field="otherProductButtonColor"
            previewColor={previewColors.otherProductButtonColor}
            textValue={colorTexts.otherProductButtonColor}
            disabled={!canUpdate}
            presets={OTHER_PRODUCT_COLOR_PRESETS}
            onChangeText={(value) => handleColorText('otherProductButtonColor', value)}
            onBlurText={() => handleColorBlur('otherProductButtonColor')}
            onPick={(color) => handlePickColor('otherProductButtonColor', color)}
          />

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="rounded-xl border border-base-300 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">Ícono del menú lateral</p>
                  <p className="mt-1 text-xs text-base-content/55">
                    También se usa como imagen en la pantalla de inicio de sesión.
                  </p>
                </div>
                <img
                  src={sidebarPreview}
                  alt="Vista previa del ícono del menú lateral"
                  className="h-14 w-14 shrink-0 rounded-xl border border-base-300 object-cover"
                />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <input
                  ref={sidebarInputRef}
                  id="branding-sidebar-icon"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  className="hidden"
                  disabled={!canUpdate || Boolean(uploadingField)}
                  onChange={(event) => handleImageUpload('sidebarIcon', event.target.files?.[0], 512)}
                />
                <label
                  htmlFor="branding-sidebar-icon"
                  className={`btn btn-outline btn-sm ${!canUpdate || uploadingField ? 'btn-disabled' : ''}`}
                >
                  {uploadingField === 'sidebarIcon' ? 'Procesando...' : 'Subir imagen'}
                </label>
                {form.sidebarIcon && canUpdate && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => clearImage('sidebarIcon')}>
                    Quitar
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs text-base-content/50">PNG, JPG, WEBP o GIF. Máximo 5 MB.</p>
            </div>

            <div className="rounded-xl border border-base-300 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">Favicon</p>
                  <p className="mt-1 text-xs text-base-content/55">
                    Ícono que se muestra en la pestaña del navegador.
                  </p>
                </div>
                <img
                  src={faviconPreview}
                  alt="Vista previa del favicon"
                  className="h-14 w-14 shrink-0 rounded-xl border border-base-300 object-cover"
                />
              </div>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <input
                  ref={faviconInputRef}
                  id="branding-favicon"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,image/svg+xml"
                  className="hidden"
                  disabled={!canUpdate || Boolean(uploadingField)}
                  onChange={(event) => handleImageUpload('favicon', event.target.files?.[0], 256)}
                />
                <label
                  htmlFor="branding-favicon"
                  className={`btn btn-outline btn-sm ${!canUpdate || uploadingField ? 'btn-disabled' : ''}`}
                >
                  {uploadingField === 'favicon' ? 'Procesando...' : 'Subir imagen'}
                </label>
                {form.favicon && canUpdate && (
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => clearImage('favicon')}>
                    Quitar
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs text-base-content/50">PNG, JPG, WEBP o GIF. Máximo 5 MB.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 border-t border-base-300 pt-4">
            <button type="submit" className="btn btn-primary" disabled={!canUpdate || isSaving || Boolean(uploadingField)} aria-busy={isSaving}>
              {isSaving && <ButtonSpinner />}
              {isSaving ? 'Guardando...' : 'Guardar personalización'}
            </button>
            <AuditLogButton
              targetType="BrandingController:api-branding"
              targetId="collection"
              targetLabel="personalización de marca"
            />
          </div>
        </form>
      </section>

      <aside className="space-y-4">
        <div className="rounded-xl border border-base-300 bg-base-100 p-4 shadow-sm">
          <h3 className="text-sm font-semibold uppercase tracking-wide text-base-content/60">Vista previa</h3>

          <div className="mt-4 overflow-hidden rounded-xl border border-base-300">
            <div className="flex">
              <div className="w-20 shrink-0 border-r border-base-300 bg-base-100 p-2">
                <div className="flex flex-col items-center gap-2">
                  <img src={sidebarPreview} alt="" className="h-10 w-10 rounded-lg object-cover" />
                  <span className="w-full truncate text-center text-[10px] font-semibold" title={form.systemName}>
                    {form.systemName || 'Sistema'}
                  </span>
                </div>
                <div
                  className="mt-3 rounded-md px-2 py-1.5 text-center text-[10px] font-semibold"
                  style={{ backgroundColor: previewColor, color: previewContent }}
                >
                  Dashboard
                </div>
                <div className="mt-1 rounded-md px-2 py-1.5 text-center text-[10px] text-base-content/65">
                  Ventas
                </div>
              </div>
              <div className="min-w-0 flex-1 bg-base-200/60 p-3">
                <div className="flex items-center gap-1.5 rounded-t-lg border border-b-0 border-base-300 bg-base-100 px-2 py-1.5">
                  <img src={faviconPreview} alt="" className="h-4 w-4 rounded object-cover" />
                  <span className="truncate text-[10px] text-base-content/80">{form.tabTitle || 'Título'}</span>
                </div>
                <div className="rounded-b-lg border border-base-300 bg-base-100 p-3">
                  <div className="h-2 w-2/3 rounded bg-base-300" />
                  <div className="mt-2 h-2 w-1/2 rounded bg-base-300/70" />
                  <div
                    className="mt-3 inline-block rounded-md px-2 py-1 text-[10px] font-semibold"
                    style={{ backgroundColor: previewColor, color: previewContent }}
                  >
                    Acción principal
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <span
                      className="pos-product-chip pos-product-chip-active px-2 py-1 text-[10px] font-semibold"
                      style={{ '--chip-color': previewColors.iceCreamButtonColor }}
                    >
                      Helado
                    </span>
                    <span
                      className="pos-product-chip px-2 py-1 text-[10px] font-semibold"
                      style={{ '--chip-color': previewColors.otherProductButtonColor }}
                    >
                      Topping
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 rounded-xl border border-base-300 p-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-base-content/55">Inicio de sesión</p>
            <div className="mt-2 flex items-center gap-3 rounded-lg p-3" style={{ backgroundColor: previewColor }}>
              {form.sidebarIcon ? (
                <img src={form.sidebarIcon} alt="" className="h-10 w-10 rounded-lg border border-white/60 bg-white object-cover" />
              ) : (
                <span
                  className="grid h-10 w-10 place-items-center rounded-lg border text-sm font-bold"
                  style={{ borderColor: `${previewContent}77`, color: previewContent }}
                >
                  {(form.systemName || 'H').trim().charAt(0).toUpperCase() || 'H'}
                </span>
              )}
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold" style={{ color: previewContent }}>
                  {form.systemName || 'Sistema'}
                </p>
                <p className="text-[11px] opacity-80" style={{ color: previewContent }}>
                  Acceso al sistema
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-base-content/55">
          Los cambios se guardan en el servidor y se aplican a todos los usuarios, incluida la pantalla de inicio de sesión.
        </p>
      </aside>
    </div>
  );
}
