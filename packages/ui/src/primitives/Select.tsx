import {
  Children,
  Fragment,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ChangeEvent,
  ChangeEventHandler,
  KeyboardEvent,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

import "./select.css";

type SelectOptionProps = {
  value?: string | number;
  disabled?: boolean;
  children?: ReactNode;
};

interface SelectOption {
  value: string;
  label: ReactNode;
  disabled: boolean;
}

export interface SelectProps extends Omit<
  SelectHTMLAttributes<HTMLSelectElement>,
  "children" | "className" | "defaultValue" | "id" | "onChange" | "value"
> {
  label?: string;
  hint?: string;
  error?: string;
  className?: string;
  id?: string;
  value?: string | number | readonly string[];
  defaultValue?: string | number;
  onChange?: ChangeEventHandler<HTMLSelectElement>;
  children?: ReactNode;
}

function readOptions(children: ReactNode): SelectOption[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<SelectOptionProps>(child)) return [];
    if (child.type === Fragment) return readOptions(child.props.children);
    if (child.type !== "option") return [];

    return [
      {
        value: String(child.props.value ?? ""),
        label: child.props.children,
        disabled: Boolean(child.props.disabled),
      },
    ];
  });
}

function normalizeValue(value: SelectProps["value"]): string | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) return value[0] === undefined ? "" : String(value[0]);
  return String(value);
}

function createChangeEvent(value: string, name?: string): ChangeEvent<HTMLSelectElement> {
  const target = { value, name: name ?? "" } as HTMLSelectElement;
  return { target, currentTarget: target } as ChangeEvent<HTMLSelectElement>;
}

export function Select({
  className = "",
  label,
  hint,
  error,
  id,
  value,
  defaultValue,
  onChange,
  children,
  disabled = false,
  required = false,
  name,
  ...nativeProps
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const listboxId = `${selectId}__listbox`;
  const nativeId = `${selectId}__native`;
  const rootRef = useRef<HTMLDivElement>(null);
  const options = useMemo(() => readOptions(children), [children]);
  const controlledValue = normalizeValue(value);
  const initialValue = normalizeValue(defaultValue) ?? options[0]?.value ?? "";
  const [uncontrolledValue, setUncontrolledValue] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() => {
    const selected = options.findIndex((option) => option.value === initialValue);
    return selected >= 0 ? selected : options.findIndex((option) => !option.disabled);
  });
  const selectedValue = controlledValue ?? uncontrolledValue;
  const selectedIndex = options.findIndex((option) => option.value === selectedValue);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;
  const messageId = error ? `${selectId}-error` : hint ? `${selectId}-hint` : undefined;
  const describedBy =
    [nativeProps["aria-describedby"], messageId].filter(Boolean).join(" ") || undefined;

  useEffect(() => {
    if (!open) return undefined;

    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const handleDocumentKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [open]);

  const firstEnabledIndex = () => options.findIndex((option) => !option.disabled);
  const lastEnabledIndex = () => {
    for (let index = options.length - 1; index >= 0; index -= 1) {
      const option = options[index];
      if (option && !option.disabled) return index;
    }
    return -1;
  };

  const commit = (nextValue: string) => {
    const nextOption = options.find((option) => option.value === nextValue);
    if (disabled || nextOption?.disabled) return;
    if (controlledValue === undefined) setUncontrolledValue(nextValue);
    onChange?.(createChangeEvent(nextValue, name));
    setOpen(false);
  };

  const openMenu = (direction: 1 | -1 = 1) => {
    if (disabled) return;
    setActiveIndex((current) => {
      if (current >= 0 && !options[current]?.disabled) return current;
      return direction === 1 ? firstEnabledIndex() : lastEnabledIndex();
    });
    setOpen(true);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;

    if (!open) {
      if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openMenu(1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        openMenu(-1);
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      return;
    }
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = activeIndex >= 0 ? options[activeIndex] : undefined;
      if (option) commit(option.value);
      return;
    }
    if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(firstEnabledIndex());
      return;
    }
    if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(lastEnabledIndex());
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const direction = event.key === "ArrowDown" ? 1 : -1;
      let next = activeIndex;
      for (let count = 0; count < options.length; count += 1) {
        next = (next + direction + options.length) % options.length;
        const option = options[next];
        if (option && !option.disabled) {
          setActiveIndex(next);
          break;
        }
      }
    }
  };

  return (
    <div ref={rootRef} className={`publiex-field publiex-select-field ${className}`.trim()}>
      {label ? (
        <label className="publiex-field__label" htmlFor={selectId}>
          {label}
        </label>
      ) : null}
      <button
        id={selectId}
        type="button"
        className={`publiex-select ${error ? "publiex-select--error" : ""}`.trim()}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-activedescendant={
          open && activeIndex >= 0 ? `${selectId}__option_${activeIndex}` : undefined
        }
        aria-label={nativeProps["aria-label"]}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        aria-required={required ? true : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className="publiex-select__value">
          {selectedOption?.label ?? (selectedValue || "Selecciona una opción")}
        </span>
        <span
          className={`publiex-select__chevron ${open ? "publiex-select__chevron--open" : ""}`.trim()}
          aria-hidden="true"
        />
      </button>
      {open ? (
        <div id={listboxId} className="publiex-select__menu" role="listbox" aria-label={label}>
          {options.length > 0 ? (
            options.map((option, index) => (
              <button
                key={`${option.value}-${index}`}
                id={`${selectId}__option_${index}`}
                type="button"
                role="option"
                aria-selected={option.value === selectedValue}
                aria-disabled={option.disabled ? true : undefined}
                tabIndex={-1}
                className={`publiex-select__option ${index === activeIndex ? "publiex-select__option--active" : ""} ${option.value === selectedValue ? "publiex-select__option--selected" : ""}`.trim()}
                disabled={option.disabled}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => commit(option.value)}
              >
                {option.label}
              </button>
            ))
          ) : (
            <span className="publiex-select__empty">No hay opciones disponibles</span>
          )}
        </div>
      ) : null}
      <select
        {...nativeProps}
        id={nativeId}
        name={name}
        className="publiex-select__native"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        required={required}
        value={selectedValue}
        onChange={() => undefined}
      >
        {children}
      </select>
      {error ? (
        <p id={messageId} className="publiex-field__message publiex-field__message--error">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="publiex-field__message">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
