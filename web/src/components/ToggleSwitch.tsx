import React from 'react';

interface ToggleSwitchProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
  description?: string;
}

export const ToggleSwitch: React.FC<ToggleSwitchProps> = ({
  checked,
  onChange,
  disabled = false,
  label,
  description,
}) => {
  return (
    <label className={`xh-switch-wrap ${disabled ? 'disabled' : ''}`}>
      {(label || description) && (
        <span className="xh-switch-text">
          {label && <span className="xh-switch-label">{label}</span>}
          {description && <span className="xh-switch-desc">{description}</span>}
        </span>
      )}
      <span className={`xh-switch ${checked ? 'on' : ''}`}>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span className="xh-switch-thumb" />
      </span>
    </label>
  );
};
