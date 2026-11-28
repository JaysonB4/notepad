"use client";

import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import { CheckIcon, CopyIcon, ExternalLinkIcon, PencilIcon, UnlinkIcon } from "./icons";

type Hover = { href: string; pos: number; left: number; top: number };

/** Hover menu for a link: copy its address, edit it, or remove the link. */
export default function LinkPopover({
  editor,
  onEdit,
}: {
  editor: Editor;
  onEdit: (href: string, pos: number) => void;
}) {
  const [hover, setHover] = useState<Hover | null>(null);
  const [copied, setCopied] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);

  const hideSoon = () => {
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setHover(null), 250);
  };
  const keepOpen = () => window.clearTimeout(hideTimer.current);

  useEffect(() => {
    const dom = editor.view.dom;

    const onOver = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null | undefined;
      if (!a || !dom.contains(a)) return;
      const href = a.getAttribute("href");
      if (!href) return;
      let pos: number;
      try {
        pos = editor.view.posAtDOM(a, 0);
      } catch {
        return;
      }
      window.clearTimeout(hideTimer.current);
      const r = a.getBoundingClientRect();
      setCopied(false);
      setHover({ href, pos, left: r.left, top: r.bottom + 4 });
    };
    const onOut = (e: MouseEvent) => {
      if ((e.target as Element | null)?.closest?.("a")) hideTimer.current = window.setTimeout(() => setHover(null), 250);
    };
    const onScroll = () => setHover(null);

    dom.addEventListener("mouseover", onOver);
    dom.addEventListener("mouseout", onOut);
    document.addEventListener("scroll", onScroll, true);
    return () => {
      dom.removeEventListener("mouseover", onOver);
      dom.removeEventListener("mouseout", onOut);
      document.removeEventListener("scroll", onScroll, true);
      window.clearTimeout(hideTimer.current);
    };
  }, [editor]);

  if (!hover) return null;

  const iconButton =
    "inline-flex h-7 w-7 items-center justify-center rounded text-stone-700 hover:bg-stone-200 dark:text-stone-200 dark:hover:bg-warmblack-hover";
  // Keep the menu on screen when the link is near the right-hand edge.
  const left = Math.max(8, Math.min(hover.left, window.innerWidth - 300));

  return (
    <div
      role="menu"
      aria-label="Link options"
      onMouseEnter={keepOpen}
      onMouseLeave={hideSoon}
      style={{ position: "fixed", left, top: hover.top }}
      className="z-40 flex max-w-[18rem] items-center gap-1 rounded-lg border border-stone-300 bg-stone-50 p-1 text-sm shadow-lg dark:border-warmblack-edge dark:bg-warmblack"
    >
      <span className="max-w-[9rem] truncate px-2 text-xs text-stone-500" title={hover.href}>
        {hover.href.replace(/^https?:\/\//i, "")}
      </span>
      <button
        type="button"
        role="menuitem"
        aria-label="Open Link"
        title="Open Link"
        className={iconButton}
        onClick={() => {
          window.open(hover.href, "_blank", "noopener,noreferrer");
          setHover(null);
        }}
      >
        <ExternalLinkIcon />
      </button>
      <button
        type="button"
        role="menuitem"
        aria-label={copied ? "Copied" : "Copy Link"}
        title={copied ? "Copied" : "Copy Link"}
        className={iconButton}
        onClick={() => {
          navigator.clipboard
            ?.writeText(hover.href)
            .then(() => setCopied(true))
            .catch(() => {});
        }}
      >
        {copied ? <CheckIcon /> : <CopyIcon />}
      </button>
      <button
        type="button"
        role="menuitem"
        aria-label="Edit Link"
        title="Edit Link"
        className={iconButton}
        onClick={() => {
          onEdit(hover.href, hover.pos);
          setHover(null);
        }}
      >
        <PencilIcon />
      </button>
      <button
        type="button"
        role="menuitem"
        aria-label="Remove Link"
        title="Remove Link"
        className={`${iconButton} text-red-700 dark:text-red-300`}
        onClick={() => {
          editor.chain().focus().setTextSelection(hover.pos).extendMarkRange("link").unsetLink().run();
          setHover(null);
        }}
      >
        <UnlinkIcon />
      </button>
    </div>
  );
}
