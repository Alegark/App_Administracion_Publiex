import { useState } from "react";
import type { ChangeEvent, InputHTMLAttributes, KeyboardEvent } from "react";

import "./search-input.css";

export interface SearchInputProps extends InputHTMLAttributes<HTMLInputElement> {
  onClear?: () => void;
}

export function SearchInput({
  className = "",
  defaultValue = "",
  value: controlledValue,
  onChange,
  onKeyDown,
  onClear,
  ...props
}: SearchInputProps) {
  const isControlled = controlledValue !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const value = isControlled ? controlledValue : internalValue;

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (!isControlled) {
      setInternalValue(event.target.value);
    }
    onChange?.(event);
  };

  const clear = () => {
    if (!isControlled) {
      setInternalValue("");
    }
    onClear?.();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      clear();
    }
    onKeyDown?.(event);
  };

  return (
    <div className={`publiex-search-input ${className}`.trim()}>
      <svg
        className="publiex-search-input__icon"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        aria-hidden="true"
        focusable="false"
      >
        <path
          d="M11.2 11.2 14 14M7 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
      <input
        className="publiex-search-input__field"
        type="search"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        {...props}
      />
      {value !== "" ? (
        <button
          type="button"
          className="publiex-search-input__clear"
          aria-label="Limpiar búsqueda"
          onClick={clear}
        >
          ×
        </button>
      ) : null}
    </div>
  );
}
