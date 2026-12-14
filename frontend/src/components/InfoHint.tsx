import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

type Props = { children: ReactNode; label?: string };

export default function InfoHint({
  children,
  label = "More information",
}: Props) {
  const button = useRef<HTMLButtonElement>(null);
  const popover = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0, width: 300 });

  const placePopover = useCallback(() => {
    const rect = button.current?.getBoundingClientRect();
    if (!rect) return;
    const width = Math.min(320, window.innerWidth - 32);
    const left = Math.max(
      16,
      Math.min(rect.left, window.innerWidth - width - 16),
    );
    const below = window.innerHeight - rect.bottom;
    const height = popover.current?.offsetHeight ?? 120;
    const top =
      below > height + 16
        ? rect.bottom + 8
        : Math.max(12, rect.top - height - 8);
    setPosition({ top, left, width });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    placePopover();
    const reposition = () => placePopover();
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !button.current?.contains(target) &&
        !popover.current?.contains(target)
      )
        setOpen(false);
    };
    const closeEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, [open, placePopover]);

  return (
    <span className="info-hint">
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={open}
        className="info-hint-trigger"
        title={label}
        onClick={() => setOpen((current) => !current)}
      >
        ?
      </button>
      {open &&
        createPortal(
          <div
            ref={popover}
            className="info-hint-popover"
            role="note"
            style={{
              top: position.top,
              left: position.left,
              width: position.width,
            }}
          >
            {children}
          </div>,
          document.body,
        )}
    </span>
  );
}
