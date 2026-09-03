const FOCUSABLE_SELECTOR = [
  "a[href]",
  "area[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type=hidden])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "iframe",
  "object",
  "embed",
  "[contenteditable=true]",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
    (element) => !element.hidden && element.getAttribute("aria-hidden") !== "true",
  );
}

export function focusFirstElement(container: HTMLElement): void {
  const active = document.activeElement;
  const alreadyFocused =
    active instanceof HTMLElement && container.contains(active) ? active : null;
  const autofocus = getFocusableElements(container).find(
    (element) =>
      "autofocus" in element &&
      Boolean((element as HTMLInputElement).autofocus) &&
      !element.hasAttribute("disabled"),
  );
  const first = alreadyFocused ?? autofocus ?? getFocusableElements(container)[0];
  (first ?? container).focus();
}

export function trapFocus(event: globalThis.KeyboardEvent, container: HTMLElement): void {
  if (event.key !== "Tab") return;

  const focusable = getFocusableElements(container);
  if (focusable.length === 0) {
    event.preventDefault();
    container.focus();
    return;
  }

  const active = document.activeElement;
  if (!active || !container.contains(active)) {
    event.preventDefault();
    focusable[0]?.focus();
    return;
  }

  const first = focusable[0];
  const last = focusable.at(-1);
  if (event.shiftKey && active === first) {
    event.preventDefault();
    last?.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first?.focus();
  }
}
