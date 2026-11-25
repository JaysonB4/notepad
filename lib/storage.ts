import type { JSONContent } from "@tiptap/react";
import { titleFromContent } from "./title";

export type Note = {
  id: string;
  title: string;
  /** Plain-text version of the note, used for search. */
  text: string;
  /** TipTap document JSON. */
  content: JSONContent | null;
  updatedAt: number;
  /** Folder name, or "" for notes that are not in a folder. */
  folder: string;
  /** Pinned notes are listed at the top of their group. */
  pinned: boolean;
};

/** Limits. The folder, title, text and content limits match the CHECK constraints in supabase/schema.sql. */
export const MAX_FOLDER_LENGTH = 40;
export const MAX_TITLE_LENGTH = 500;
export const MAX_TEXT_LENGTH = 200000;
/** Approximate size limit on a note's content, as the database measures it (see supabase/schema.sql). */
export const MAX_CONTENT_SIZE = 1000000;

/** Node types the editor knows. A document with any other type would fail to load, so it is refused. */
const ALLOWED_NODES = new Set([
  "doc",
  "paragraph",
  "heading",
  "text",
  "hardBreak",
  "bulletList",
  "orderedList",
  "listItem",
  "taskList",
  "taskItem",
  "blockquote",
  "codeBlock",
  "horizontalRule",
  "horizontalRule",
  "table",
  "tableRow",
  "tableCell",
  "tableHeader",
]);
/** Marks the editor knows: formatting and links. */
const ALLOWED_MARKS = new Set(["bold", "italic", "underline", "strike", "code", "link", "subscript", "superscript"]);
const MAX_DEPTH = 100;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidNode(node: unknown, depth: number): boolean {
  if (depth > MAX_DEPTH || !isPlainObject(node)) return false;
  if (typeof node.type !== "string" || !ALLOWED_NODES.has(node.type)) return false;
  if (node.type === "text" && typeof node.text !== "string") return false;
  if (node.text !== undefined && typeof node.text !== "string") return false;
  if (node.attrs !== undefined && !isPlainObject(node.attrs)) return false;
  if (node.marks !== undefined) {
    if (!Array.isArray(node.marks)) return false;
    for (const mark of node.marks) {
      if (!isPlainObject(mark) || typeof mark.type !== "string" || !ALLOWED_MARKS.has(mark.type)) return false;
    }
  }
  if (node.content !== undefined) {
    if (!Array.isArray(node.content)) return false;
    return node.content.every((child) => isValidNode(child, depth + 1));
  }
  return true;
}

/**
 * Returns the content if it is a document the editor can load, and null otherwise. Saved data is not
 * trusted: an unknown node type would crash the editor, so the whole document is refused.
 */
export function sanitizeContent(value: unknown): JSONContent | null {
  if (!isPlainObject(value) || value.type !== "doc") return null;
  return isValidNode(value, 0) ? (value as JSONContent) : null;
}

/**
 * Checks one saved note and fixes what can be fixed. Returns null for a note that can't be used
 * (no usable id). Bad content keeps the note's title and text, but drops the content.
 */
export function sanitizeNote(value: unknown): Note | null {
  if (!isPlainObject(value)) return null;
  const id = typeof value.id === "string" && value.id.length > 0 && value.id.length <= 100 ? value.id : null;
  if (!id) return null;

  const content = value.content == null ? null : sanitizeContent(value.content);
  const title = typeof value.title === "string" ? value.title.slice(0, MAX_TITLE_LENGTH) : "";
  const text = typeof value.text === "string" ? value.text.slice(0, MAX_TEXT_LENGTH) : "";
  const updatedAt =
    typeof value.updatedAt === "number" && Number.isFinite(value.updatedAt) ? value.updatedAt : Date.now();
  const folder = typeof value.folder === "string" ? value.folder.trim().slice(0, MAX_FOLDER_LENGTH) : "";

  return {
    id,
    title: content ? titleFromContent(content) : title,
    text,
    content,
    updatedAt,
    folder,
    pinned: value.pinned === true,
  };
}

export type StoredState = {
  notes: Note[];
  activeId: string | null;
};

const STORAGE_KEY = "notepad:v1";

export function createNote(): Note {
  return {
    id:
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    title: "",
    text: "",
    content: null,
    updatedAt: Date.now(),
    folder: "",
    pinned: false,
  };
}

export function loadState(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isPlainObject(parsed) && Array.isArray(parsed.notes)) {
        // Each saved note is checked on its own, so one bad note doesn't discard the rest.
        // Titles are recomputed, so notes saved before titles used only the first line are corrected.
        const notes = parsed.notes.map(sanitizeNote).filter((n): n is Note => n !== null);
        if (notes.length > 0) {
          const wanted = typeof parsed.activeId === "string" ? parsed.activeId : null;
          const activeId = wanted && notes.some((n) => n.id === wanted) ? wanted : notes[0].id;
          return { notes, activeId };
        }
      }
    }
  } catch {
    // Corrupt or unavailable storage: fall through to a fresh state.
  }
  const first = createNote();
  return { notes: [first], activeId: first.id };
}

const SIDEBAR_KEY = "notepad:sidebar";

export function loadSidebarCollapsed(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "collapsed";
  } catch {
    return false;
  }
}

export function saveSidebarCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(SIDEBAR_KEY, collapsed ? "collapsed" : "open");
  } catch {
    // Storage blocked: the sidebar still toggles for this visit.
  }
}

export function saveState(state: StoredState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or blocked (e.g. private mode). Nothing useful to do here.
  }
}
