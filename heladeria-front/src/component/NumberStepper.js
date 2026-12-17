import React from 'react';
import './NumberStepper.css';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export default function NumberStepper({
  label = 'Bolas',
  value,
  onChange,
  min = 0,
  max = 99,
  step = 1
}) {
  const safeMin = Number.isFinite(Number(min)) ? Number(min) : 0;
  const safeMax = Number.isFinite(Number(max)) ? Math.max(safeMin, Number(max)) : 99;
  const safeStep = Number.isFinite(Number(step)) && Number(step) > 0 ? Number(step) : 1;
  const isEmpty = value === '' || value === null || value === undefined;
  const currentValue = isEmpty ? safeMin : clamp(Number(value) || safeMin, safeMin, safeMax);

  const emitChange = (nextValue) => {
    onChange(clamp(nextValue, safeMin, safeMax));
  };

  const handleInputChange = (event) => {
    const rawValue = event.target.value;
    if (rawValue === '') {
      onChange('');
      return;
    }

    const numericValue = Number(rawValue);
    if (Number.isFinite(numericValue)) emitChange(numericValue);
  };

  const handleBlur = () => {
    if (isEmpty) onChange(safeMin);
    else emitChange(Number(value));
  };

  const increment = () => {
    const emptyBase = safeMin < 0 ? safeMin : Math.max(safeMin - safeStep, 0);
    emitChange((isEmpty ? emptyBase : currentValue) + safeStep);
  };

  const getAccessibleLabel = (action) => `${label || 'Cantidad'} ${action}`;

  return (
    <div className="number-stepper-field">
      {label && <span className="number-stepper-label">{label}</span>}
      <div className="number-stepper" data-testid="number-stepper">
        <button
          type="button"
          className="number-stepper-button"
          aria-label={getAccessibleLabel('disminuir')}
          disabled={isEmpty || currentValue <= safeMin}
          onClick={() => emitChange((isEmpty ? safeMin : currentValue) - safeStep)}
        >
          −
        </button>
        <input
          type="number"
          className="number-stepper-input"
          aria-label={label || 'Cantidad'}
          min={safeMin}
          max={safeMax}
          step={safeStep}
          value={isEmpty ? '' : currentValue}
          onChange={handleInputChange}
          onBlur={handleBlur}
        />
        <button
          type="button"
          className="number-stepper-button"
          aria-label={getAccessibleLabel('aumentar')}
          disabled={!isEmpty && currentValue >= safeMax}
          onClick={increment}
        >
          +
        </button>
      </div>
    </div>
  );
}