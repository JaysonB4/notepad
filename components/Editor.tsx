"use client";

import { useEffect, useRef, useState } from "react";
import {
  EditorContent,
  Extension,
  useEditor,
  type Editor as TipTapEditor,
  type JSONContent,
} from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";
import Placeholder from "@tiptap/extension-placeholder";
import { Table, TableRow } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import Subscript from "@tiptap/extension-subscript";
import Superscript from "@tiptap/extension-superscript";
import Toolbar from "./Toolbar";
import TableControls from "./TableControls";
import { TabIndent } from "@/lib/tabIndent";
import { titleFromContent } from "@/lib/title";
import { SHORTCUTS } from "@/lib/shortcuts";
import { FixedWidthCell, FixedWidthHeader } from "@/lib/tableCells";
import { ResizableCodeBlock } from "@/lib/resizableCodeBlock";
import { normalizeLink } from "@/lib/link";
import { LinkCleanup } from "@/lib/linkCleanup";
import { AutoPair } from "@/lib/autoPair";
import PromptDialog from "./PromptDialog";
import LinkPopover from "./LinkPopover";
import type { EditorView } from "@tiptap/pm/view";
import { Plugin } from "@tiptap/pm/state";

/**
 * The browser reports a selection change a moment after the key or mouse action that made it.
 * ProseMirror only learns about it then, so a shortcut or paste right after selecting could act on
 * the old cursor position. Reading the browser's selection now closes that gap.
 */
function readSelectionNow(view: EditorView) {
  // flush() is ProseMirror's own selection reader. It isn't in the public types, so it is checked first.
  const observer = (view as unknown as { domObserver?: { flush?: () => void } }).domObserver;
  observer?.flush?.();
  return false;
}

/** Opens the table size panel from the keyboard. */
const TableShortcut = Extension.create<{ onOpen: () => void }>({
  name: "tableShortcut",
  addOptions() {
    return { onOpen: () => {} };
  },
  addKeyboardShortcuts() {
    return {
      [SHORTCUTS.table]: () => {
        this.options.onOpen();
        return true;
      },
    };
  },
});

/** Opens the link dialog from the keyboard. */
const LinkShortcut = Extension.create<{ onOpen: () => void }>({
  name: "linkShortcut",
  addOptions() {
    return { onOpen: () => {} };
  },
  addKeyboardShortcuts() {
    return {
      [SHORTCUTS.link]: () => {
        this.options.onOpen();
        return true;
      },
    };
  },
});

/**
 * Clicking a link opens it in a new tab. The click still places the cursor, so text can be edited.
 * The new tab gets noopener, so the page it opens can't reach this one.
 */
const OpenLinks = Extension.create({
  name: "openLinks",
  addProseMirrorPlugins() {
    return [
      new Plugin({
        props: {
          handleClick(_view, _pos, event) {
            // A plain click places the cursor in the link's text. Ctrl/Cmd-click opens the link.
            if (!(event.ctrlKey || event.metaKey)) return false;
            const target = event.target as HTMLElement | null;
            const href = target?.closest?.("a")?.getAttribute("href");
            if (!href) return false;
            window.open(href, "_blank", "noopener,noreferrer");
            return true;
          },
        },
      }),
    ];
  },
});

/** Inserts a horizontal rule from the keyboard. */
const HorizontalRuleShortcut = Extension.create({
  name: "horizontalRuleShortcut",
  addKeyboardShortcuts() {
    return {
      [SHORTCUTS.horizontalRule]: () => this.editor.chain().focus().setHorizontalRule().run(),
    };
  },
});

/** Alignment shortcuts. They only act inside a table, the same as the alignment buttons. */
const AlignShortcuts = Extension.create({
  name: "alignShortcuts",
  addKeyboardShortcuts() {
    const align = (value: "left" | "center" | "right") => () => {
      if (!this.editor.isActive("table")) return false;
      return this.editor.commands.setTextAlign(value);
    };
    return {
      [SHORTCUTS.alignLeft]: align("left"),
      [SHORTCUTS.alignCenter]: align("center"),
      [SHORTCUTS.alignRight]: align("right"),
    };
  },
});

type Props = {
  /** Initial document. The editor is meant to be remounted (via `key`) when switching notes. */
  initialContent: JSONContent | null;
  onChange: (content: JSONContent, title: string, text: string) => void;
  /** Shown at the right of the status bar, such as "Saved to your account". */
  status?: string;
  statusTone?: "normal" | "error";
};

function Stats({ editor, status, statusTone }: { editor: TipTapEditor; status?: string; statusTone?: "normal" | "error" }) {
  const text = editor.getText({ blockSeparator: "\n" });
  const words = text.match(/\S+/g)?.length ?? 0;
  const characters = text.replace(/\n/g, "").length;

  return (
    // The status-bar class starts the text just after the red margin line, so the counts sit where the writing starts.
    <div className="status-bar flex flex-none items-center gap-4 border-t border-stone-200 bg-stone-100 py-2 pr-4 text-xs text-stone-500 dark:border-warmblack-line dark:bg-warmblack">
      <span>
        {words.toLocaleString()} {words === 1 ? "word" : "words"}
      </span>
      <span>
        {characters.toLocaleString()} {characters === 1 ? "character" : "characters"}
      </span>
      {status && (
        <span role="status" className={["ml-auto truncate", statusTone === "error" ? "text-red-700 dark:text-red-300" : ""].join(" ")}>
          {status}
        </span>
      )}
    </div>
  );
}

export default function Editor({ initialContent, onChange, status, statusTone }: Props) {
  // Always call the latest onChange without recreating the editor.
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const [tableOpen, setTableOpen] = useState(false);
  // The link dialog: null when closed. `href` is the address already set ("" for none). `pos` is set
  // when editing a specific link from its hover menu, so the change applies to that link.
  const [linkDialog, setLinkDialog] = useState<{ href: string; pos?: number } | null>(null);
  // The keyboard shortcut is set up once with the editor, so it calls through this ref.
  const openLinkRef = useRef<() => void>(() => {});
  // The scrolling sheet, which the table "+" buttons are placed over.
  const sheetRef = useRef<HTMLDivElement>(null);

  const editor = useEditor({
    extensions: [
      // The code block is replaced by ResizableCodeBlock below, which adds a draggable width.
      // StarterKit also provides underline (Ctrl+U) and links.
      StarterKit.configure({
        codeBlock: false,
        link: {
          // Clicks are handled by OpenLinks below, which adds noopener to the new tab.
          openOnClick: false,
          autolink: true,
          HTMLAttributes: { rel: "noopener noreferrer nofollow", target: "_blank" },
        },
      }),
      // Left, centre and right alignment for table cells only.
      TextAlign.configure({ types: ["tableCell", "tableHeader"] }),
      AlignShortcuts,
      // Subscript and superscript are marks: Ctrl+, and Ctrl+. (TipTap defaults).
      Subscript,
      Superscript,
      HorizontalRuleShortcut,
      LinkShortcut.configure({ onOpen: () => openLinkRef.current() }),
      OpenLinks,
      LinkCleanup,
      AutoPair,
      ResizableCodeBlock,
      TaskList,
      TaskItem.configure({ nested: true }),
      // Columns can be resized by dragging their borders.
      Table.configure({ resizable: true }),
      TableRow,
      FixedWidthHeader,
      FixedWidthCell,
      TableShortcut.configure({ onOpen: () => setTableOpen(true) }),
      Placeholder.configure({
        placeholder: "Start typing… try “- ” for a list or “[ ] ” for a checklist",
      }),
      TabIndent,
    ],
    content: initialContent ?? undefined,
    autofocus: "start",
    // Avoids a hydration mismatch with Next.js server rendering.
    immediatelyRender: false,
    // Re-render the toolbar and word count on every transaction so they stay in sync.
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        "aria-label": "Note editor",
        spellcheck: "true",
      },
      handleDOMEvents: {
        keydown: (view) => readSelectionNow(view),
        paste: (view) => readSelectionNow(view),
      },
    },
    onUpdate: ({ editor }) => {
      const json = editor.getJSON();
      onChangeRef.current(json, titleFromContent(json), editor.getText({ blockSeparator: "\n" }));
    },
  });

  if (!editor) return null;

  openLinkRef.current = () =>
    setLinkDialog({ href: (editor.getAttributes("link").href as string | undefined) ?? "" });
  const closeLink = () => setLinkDialog(null);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Toolbar
        editor={editor}
        tableOpen={tableOpen}
        onTableOpen={() => setTableOpen(true)}
        onTableClose={() => setTableOpen(false)}
        onLink={() => openLinkRef.current()}
      />
      {/* Clicks on the empty paper leave the cursor where it is. Cancelling the mouse-down stops the browser
          from moving the selection to whatever text is nearby, such as the word count. */}
      <div
        ref={sheetRef}
        className="pad-sheet"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) e.preventDefault();
        }}
      >
        <EditorContent editor={editor} />
        <TableControls editor={editor} containerRef={sheetRef} />
      </div>
      <Stats editor={editor} status={status} statusTone={statusTone} />

      <LinkPopover
        editor={editor}
        onEdit={(href, pos) => setLinkDialog({ href, pos })}
      />

      <PromptDialog
        open={linkDialog !== null}
        title={linkDialog?.href ? "Edit Link" : "Add Link"}
        label="Web Address"
        initialValue={linkDialog?.href ?? ""}
        placeholder="example.com"
        submitLabel="Save Link"
        secondaryLabel={linkDialog?.href ? "Remove Link" : undefined}
        onSecondary={() => {
          const chain = editor.chain().focus();
          if (linkDialog?.pos !== undefined) chain.setTextSelection(linkDialog.pos);
          chain.extendMarkRange("link").unsetLink().run();
          closeLink();
        }}
        onSubmit={(value) => {
          if (!value.trim()) return "Enter a web address, or choose Remove link.";
          // "example.com" becomes "https://example.com". The address is checked before it is saved.
          const href = normalizeLink(value);
          if (!href) return "That address can't be used. Enter a web address such as example.com.";
          const chain = editor.chain().focus();
          if (linkDialog?.pos !== undefined) chain.setTextSelection(linkDialog.pos);
          chain.extendMarkRange("link").setLink({ href }).run();
          closeLink();
          return null;
        }}
        onClose={closeLink}
      />
    </div>
  );
}
