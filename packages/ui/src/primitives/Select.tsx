import { Children, isValidElement, useEffect, useId, useMemo, useRef, useState } from "react";
import type { ChangeEvent, KeyboardEvent, ReactNode, SelectHTMLAttributes } from "react";

import "./select.css";

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  hint?: string;
  error?: string;
  options?: SelectOption[];
  placeholder?: string;
}

function parseOptionsFromChildren(children: ReactNode): SelectOption[] {
  const out: SelectOption[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const type = child.type as unknown as string;
    if (type === "option") {
      const props = child.props as {
        value?: string | number;
        children?: ReactNode;
        disabled?: boolean;
      };
      const rawValue = props.value;
      const labelNode = props.children;
      let label = "";
      if (typeof labelNode === "string" || typeof labelNode === "number") label = String(labelNode);
      else if (Array.isArray(labelNode)) label = labelNode.join("");
      else if (labelNode != null) label = String(labelNode);
      const value = rawValue !== undefined && rawValue !== null ? String(rawValue) : label;
      const finalLabel = label || value;
      out.push({ value, label: finalLabel, disabled: Boolean(props.disabled) });
      return;
    }
    if (type === "optgroup") {
      const props = child.props as { children?: ReactNode };
      out.push(...parseOptionsFromChildren(props.children));
      return;
    }
    // fragments or other wrappers: recurse into children if not option/optgroup
    const maybeProps = child.props as { children?: ReactNode };
    if (maybeProps.children && typeof child.type !== "string") {
      const childType = String(child.type);
      if (childType.includes("Fragment") || childType.includes("Symbol")) {
        out.push(...parseOptionsFromChildren(maybeProps.children));
        return;
      }
    }
  });
  return out;
}

export function Select({
  className = "",
  label,
  hint,
  error,
  id,
  options: optionsProp,
  placeholder,
  children,
  value: valueProp,
  defaultValue,
  disabled,
  name,
  required,
  onChange,
  onBlur,
  onFocus,
  autoFocus,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
  ...rest
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const listboxId = `${selectId}-listbox`;
  const describedBy = error ? `${selectId}-error` : hint ? `${selectId}-hint` : undefined;

  const parsedFromChildren = useMemo(() => parseOptionsFromChildren(children), [children]);

  const options: SelectOption[] = useMemo(() => {
    if (optionsProp) return optionsProp.map((o) => ({ ...o, value: String(o.value) }));
    return parsedFromChildren;
  }, [optionsProp, parsedFromChildren]);

  const isControlled = valueProp !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = useState<string>(() => {
    if (isControlled) return String(valueProp as string);
    if (defaultValue !== undefined) return String(defaultValue);
    if (placeholder) return "";
    const first = options.find((o) => !o.disabled);
    return first ? String(first.value) : "";
  });

  const currentValue = isControlled ? String(valueProp as string) : uncontrolledValue;

  // Keep uncontrolled in sync when options first load and no placeholder/defaultValue
  useEffect(() => {
    if (isControlled) return;
    if (uncontrolledValue !== "" || placeholder || defaultValue !== undefined) return;
    const first = options.find((o) => !o.disabled);
    if (first) setUncontrolledValue(String(first.value));
    // only on mount/options change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options]);

  const selectedOption = options.find((o) => o.value === currentValue);
  const displayLabel =
    selectedOption?.label ?? (placeholder && currentValue === "" ? placeholder : currentValue);

  const [open, setOpen] = useState(false);
  const [focusedIndex, setFocusedIndex] = useState<number>(-1);

  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  const enabledIndices = useMemo(
    () => options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i !== -1),
    [options],
  );

  useEffect(() => {
    if (!open) return;
    const selectedIdx = options.findIndex((o) => o.value === currentValue && !o.disabled);
    if (selectedIdx >= 0) setFocusedIndex(selectedIdx);
    else if (enabledIndices.length > 0) setFocusedIndex(enabledIndices[0] as number);
    else setFocusedIndex(-1);
  }, [open, currentValue, options, enabledIndices]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleKeyGlobal = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyGlobal);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyGlobal);
    };
  }, [open]);

  useEffect(() => {
    if (!open || focusedIndex < 0) return;
    const el = document.getElementById(`${selectId}-opt-${focusedIndex}`);
    el?.scrollIntoView({ block: "nearest" });
  }, [focusedIndex, open, selectId]);

  function emitChange(newValue: string) {
    if (!isControlled) setUncontrolledValue(newValue);
    if (onChange) {
      const synthetic = {
        target: { value: newValue, name: name ?? "" },
        currentTarget: { value: newValue, name: name ?? "" },
      } as unknown as ChangeEvent<HTMLSelectElement>;
      onChange(synthetic);
    }
  }

  function handleToggle() {
    if (disabled) return;
    setOpen((v) => !v);
  }

  function handleSelect(value: string) {
    emitChange(value);
    setOpen(false);
    buttonRef.current?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    const first = enabledIndices[0] as number | undefined;
    const last = enabledIndices[enabledIndices.length - 1] as number | undefined;
    if (first === undefined || last === undefined) return;

    const selectedIdx = options.findIndex((o) => o.value === currentValue && !o.disabled);
    const currentFocused =
      focusedIndex >= 0 ? focusedIndex : selectedIdx >= 0 ? selectedIdx : first;

    const nextIndex = (curr: number) => {
      const pos = enabledIndices.indexOf(curr);
      if (pos === -1) return first;
      return enabledIndices[(pos + 1) % enabledIndices.length] as number;
    };
    const prevIndex = (curr: number) => {
      const pos = enabledIndices.indexOf(curr);
      if (pos === -1) return last;
      return enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length] as number;
    };

    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " ", "Home", "End"].includes(event.key)) {
        event.preventDefault();
        setOpen(true);
        if (event.key === "ArrowUp") setFocusedIndex(last);
        else if (event.key === "Home") setFocusedIndex(first);
        else if (event.key === "End") setFocusedIndex(last);
        else setFocusedIndex(currentFocused);
      }
      return;
    }

    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setFocusedIndex((prev) => nextIndex(prev >= 0 ? prev : currentFocused));
        break;
      case "ArrowUp":
        event.preventDefault();
        setFocusedIndex((prev) => prevIndex(prev >= 0 ? prev : currentFocused));
        break;
      case "Home":
        event.preventDefault();
        setFocusedIndex(first);
        break;
      case "End":
        event.preventDefault();
        setFocusedIndex(last);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (focusedIndex >= 0) {
          const opt = options[focusedIndex];
          if (opt && !opt.disabled) handleSelect(opt.value);
        }
        break;
      case "Escape":
        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        break;
    }
  }

  const isPlaceholderVisible = !selectedOption && !!placeholder && currentValue === "";
  const hasError = Boolean(error);

  // forward data/aria attrs from rest to button
  const ariaAndDataProps: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(rest)) {
    if (k.startsWith("aria-") || k.startsWith("data-")) ariaAndDataProps[k] = v;
  }

  return (
    <div className={`publiex-field ${className}`.trim()}>
      {label ? (
        <label className="publiex-field__label" htmlFor={selectId}>
          {label}
          {required ? <span aria-hidden="true"> *</span> : null}
        </label>
      ) : null}
      <div ref={rootRef} className="publiex-select-wrap">
        <button
          ref={buttonRef}
          id={selectId}
          type="button"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-invalid={hasError || undefined}
          aria-describedby={describedBy}
          aria-required={required || undefined}
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          aria-activedescendant={
            open && focusedIndex >= 0 ? `${selectId}-opt-${focusedIndex}` : undefined
          }
          disabled={disabled}
          autoFocus={autoFocus}
          className={`publiex-select ${hasError ? "publiex-select--error" : ""} ${open ? "publiex-select--open" : ""} ${isPlaceholderVisible ? "publiex-select--placeholder" : ""}`.trim()}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          onBlur={onBlur as unknown as React.FocusEventHandler<HTMLButtonElement>}
          onFocus={onFocus as unknown as React.FocusEventHandler<HTMLButtonElement>}
          {...ariaAndDataProps}
        >
          <span className="publiex-select__value">{displayLabel}</span>
          <span className="publiex-select__chevron" aria-hidden="true" />
        </button>
        {open ? (
          <ul
            ref={listRef}
            id={listboxId}
            role="listbox"
            aria-label={label ?? ariaLabel ?? "Opciones"}
            className="publiex-select__listbox"
            tabIndex={-1}
          >
            {options.length === 0 ? (
              <li className="publiex-select__empty" role="option" aria-selected={false}>
                Sin opciones
              </li>
            ) : (
              options.map((opt, idx) => {
                const isSelected = opt.value === currentValue;
                const isFocused = idx === focusedIndex;
                return (
                  <li
                    key={`${opt.value}-${idx}`}
                    id={`${selectId}-opt-${idx}`}
                    role="option"
                    aria-selected={isSelected}
                    aria-disabled={opt.disabled || undefined}
                    data-disabled={opt.disabled ? "" : undefined}
                    data-selected={isSelected ? "" : undefined}
                    data-focused={isFocused ? "" : undefined}
                    className={`publiex-select__option ${isSelected ? "publiex-select__option--selected" : ""} ${isFocused ? "publiex-select__option--focused" : ""} ${opt.disabled ? "publiex-select__option--disabled" : ""}`.trim()}
                    onClick={() => {
                      if (!opt.disabled) handleSelect(opt.value);
                    }}
                    onMouseMove={() => {
                      if (!opt.disabled) setFocusedIndex(idx);
                    }}
                  >
                    <span className="publiex-select__option-label">{opt.label}</span>
                    {isSelected ? (
                      <span className="publiex-select__check" aria-hidden="true" />
                    ) : null}
                  </li>
                );
              })
            )}
          </ul>
        ) : null}
        {name ? (
          <input
            type="hidden"
            name={name}
            value={currentValue}
            required={required ? true : undefined}
            disabled={disabled}
          />
        ) : null}
      </div>
      {error ? (
        <p
          id={`${selectId}-error`}
          className="publiex-field__message publiex-field__message--error"
        >
          {error}
        </p>
      ) : hint ? (
        <p id={`${selectId}-hint`} className="publiex-field__message">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
