import {
  useCallback,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import { createPortal } from "react-dom";

export type SelectOption = { value: string; label: string };
type Props = {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  name?: string;
  controlId?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  includePlaceholderOption?: boolean;
  onChange?: (value: string) => void;
};

export default function SelectControl({
  options,
  value,
  defaultValue = "",
  name,
  controlId,
  required = false,
  disabled = false,
  placeholder = "Choose an option",
  includePlaceholderOption = false,
  onChange,
}: Props) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [internalValue, setInternalValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [position, setPosition] = useState({
    top: 0,
    left: 0,
    width: 0,
    maxHeight: 240,
  });
  const selectedValue = value ?? internalValue;
  const selected = options.find((option) => option.value === selectedValue);
  const menuOptions = includePlaceholderOption
    ? [{ value: "", label: placeholder }, ...options]
    : options;

  const updatePosition = useCallback(() => {
    const rect = trigger.current?.getBoundingClientRect();
    if (!rect) return;
    const below = window.innerHeight - rect.bottom;
    const above = rect.top;
    const naturalHeight = menu.current?.scrollHeight ?? 180;
    const openAbove = below < 96 && above > below;
    const available = openAbove ? above : below;
    const maxHeight = Math.max(96, Math.min(280, available - 12));
    const visibleHeight = Math.min(naturalHeight, maxHeight);
    setPosition({
      top: openAbove
        ? Math.max(8, rect.top - visibleHeight - 6)
        : rect.bottom + 6,
      left: Math.max(
        8,
        Math.min(rect.left, window.innerWidth - rect.width - 8),
      ),
      width: rect.width,
      maxHeight,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const reposition = () => updatePosition();
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!trigger.current?.contains(target) && !menu.current?.contains(target))
        setOpen(false);
    };
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    document.addEventListener("pointerdown", closeOutside);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      document.removeEventListener("pointerdown", closeOutside);
    };
  }, [open, updatePosition]);

  useLayoutEffect(() => {
    if (open && position.width > 0) updatePosition();
  }, [open, position.width, updatePosition]);

  useLayoutEffect(() => {
    if (open)
      document
        .getElementById(`${id}-option-${activeIndex}`)
        ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, id, open]);

  function choose(option: SelectOption) {
    if (value === undefined) setInternalValue(option.value);
    onChange?.(option.value);
    setOpen(false);
    trigger.current?.focus();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled || options.length === 0) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setActiveIndex(
          Math.max(
            0,
            menuOptions.findIndex((option) => option.value === selectedValue),
          ),
        );
        setOpen(true);
      } else {
        setActiveIndex(
          (index) =>
            (index +
              (event.key === "ArrowDown" ? 1 : -1) +
              menuOptions.length) %
            menuOptions.length,
        );
      }
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) setOpen(true);
      else if (menuOptions[activeIndex]) choose(menuOptions[activeIndex]);
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Home" && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End" && open) {
      event.preventDefault();
      setActiveIndex(menuOptions.length - 1);
    }
  }

  return (
    <div className="select-control">
      <button
        ref={trigger}
        id={controlId}
        type="button"
        className={`select-control-trigger ${selected ? "" : "select-placeholder"}`}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={id}
        aria-activedescendant={open ? `${id}-option-${activeIndex}` : undefined}
        aria-required={required || undefined}
        disabled={disabled || options.length === 0}
        onClick={() => {
          if (!open) {
            const index = menuOptions.findIndex(
              (option) => option.value === selectedValue,
            );
            setActiveIndex(Math.max(index, 0));
          }
          setOpen((current) => !current);
        }}
        onKeyDown={onKeyDown}
      >
        <span>{selected?.label ?? placeholder}</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="m3 6 5 5 5-5" />
        </svg>
      </button>
      {(name || required) && (
        <select
          className="select-control-proxy"
          aria-hidden="true"
          tabIndex={-1}
          name={name}
          required={required}
          value={selectedValue}
          onChange={() => undefined}
        >
          <option value="">{placeholder}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
      {open &&
        createPortal(
          <div
            ref={menu}
            className="select-control-menu"
            id={id}
            role="listbox"
            style={{
              top: position.top,
              left: position.left,
              width: position.width,
              maxHeight: position.maxHeight,
            }}
          >
            {menuOptions.map((option, index) => (
              <div
                role="option"
                tabIndex={-1}
                id={`${id}-option-${index}`}
                aria-selected={option.value === selectedValue}
                className={`select-control-option ${index === activeIndex ? "active" : ""} ${option.value === selectedValue ? "selected" : ""}`}
                key={option.value || `option-${index}`}
                onMouseEnter={() => setActiveIndex(index)}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                {option.label}
              </div>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
