"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import type { Editor } from "@tiptap/react";
import { AlignCenterIcon, AlignLeftIcon, AlignRightIcon } from "./icons";
import { SHORTCUTS, shortcutLabel } from "@/lib/shortcuts";

type Align = "left" | "center" | "right";

const OPTIONS: { value: Align; label: string; keys: string; Icon: ComponentType }[] = [
  { value: "left", label: "Left", keys: SHORTCUTS.alignLeft, Icon: AlignLeftIcon },
  { value: "center", label: "Center", keys: SHORTCUTS.alignCenter, Icon: AlignCenterIcon },
  { value: "right", label: "Right", keys: SHORTCUTS.alignRight, Icon: AlignRightIcon },
];

function ChevronIcon() {
  return (
    <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2 3.5l3 3 3-3" />
    </svg>
  );
}

/**
 * Shows the alignment of the table cell the cursor is in. Cells start out left-aligned.
 * The dropdown is a row of Left, Center and Right icons (like Google Docs). Each icon's tooltip
 * gives its name and shortcut, and the current alignment is shaded.
 */
export default function AlignMenu({ editor, apple }: { editor: Editor; apple: boolean }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  const current: Align =
    ((editor.getAttributes("tableCell").textAlign ?? editor.getAttributes("tableHeader").textAlign) as Align | undefined) ??
    "left";
  const currentOption = OPTIONS.find((o) => o.value === current) ?? OPTIONS[0];

  // Close on a click elsewhere, or on Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (value: Align) => {
    editor.chain().focus().setTextAlign(value).run();
    setOpen(false);
  };

  const hint = (label: string, keys: string) => `${label} (${shortcutLabel(keys, apple)})`;
  const CurrentIcon = currentOption.Icon;

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        aria-label={`Alignment: ${hint(currentOption.label, currentOption.keys)}`}
        title={`Alignment: ${hint(currentOption.label, currentOption.keys)}`}
        aria-haspopup="menu"
        aria-expanded={open}
        // Keep focus in the editor, as the other toolbar buttons do.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setOpen((o) => !o)}
        className={[
          "inline-flex h-8 items-center gap-1 rounded-md px-2 text-sm transition-colors hover:bg-stone-200 dark:hover:bg-warmblack-hover",
          open ? "bg-stone-200 dark:bg-warmblack-hover" : "",
        ].join(" ")}
      >
        <CurrentIcon />
        <ChevronIcon />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Alignment"
          className="absolute left-0 top-full z-30 mt-1 flex gap-0.5 rounded-lg border border-stone-300 bg-stone-50 p-1 shadow-lg dark:border-warmblack-edge dark:bg-warmblack"
        >
          {OPTIONS.map(({ value, label, keys, Icon }) => {
            const active = current === value;
            return (
              <button
                key={value}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                aria-label={hint(label, keys)}
                title={hint(label, keys)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(value)}
                className={[
                  "inline-flex h-8 w-8 items-center justify-center rounded-md transition-colors hover:bg-stone-200 dark:hover:bg-warmblack-hover",
                  active ? "bg-stone-200 dark:bg-warmblack-hover" : "",
                ].join(" ")}
              >
                <Icon />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
