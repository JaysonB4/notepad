import type { Note } from "./storage";

/** Newest first, filtered by the search text (matched against the note's plain text). */
export function visibleSorted(notes: Note[], query: string): Note[] {
  const q = query.trim().toLowerCase();
  const sorted = [...notes].sort((a, b) => b.updatedAt - a.updatedAt);
  if (!q) return sorted;
  return sorted.filter((n) => n.text.toLowerCase().includes(q));
}

export type NoteGroups = {
  /** Pinned notes, whatever folder they are in. */
  pinned: Note[];
  /** Folders with at least one unpinned note, in name order. */
  folders: { name: string; notes: Note[] }[];
  /** Unpinned notes that are not in a folder. */
  unfiled: Note[];
};

/**
 * Splits a list (already sorted, newest first) into the sidebar's groups.
 * Pinned notes appear only in the pinned group. A folder exists only while it holds a note.
 */
export function groupNotes(list: Note[]): NoteGroups {
  const pinned: Note[] = [];
  const unfiled: Note[] = [];
  const byFolder = new Map<string, Note[]>();

  for (const note of list) {
    if (note.pinned) pinned.push(note);
    else if (note.folder) {
      const bucket = byFolder.get(note.folder) ?? [];
      bucket.push(note);
      byFolder.set(note.folder, bucket);
    } else unfiled.push(note);
  }

  const folders = [...byFolder.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, notes]) => ({ name, notes }));
  return { pinned, folders, unfiled };
}

/** Distinct folder names in use, sorted. */
export function folderNames(notes: Note[]): string[] {
  return [...new Set(notes.map((n) => n.folder).filter(Boolean))].sort((a, b) => a.localeCompare(b));
}

/** The notes in the order the sidebar shows them: pinned, then each folder, then the rest. */
export function displayOrder(list: Note[]): Note[] {
  const g = groupNotes(list);
  return [...g.pinned, ...g.folders.flatMap((f) => f.notes), ...g.unfiled];
}

/** The ids from `fromId` to `toId` inclusive, in display order. Either order of the two ids works. */
export function rangeIds(order: Note[], fromId: string, toId: string): string[] {
  const a = order.findIndex((n) => n.id === fromId);
  const b = order.findIndex((n) => n.id === toId);
  if (a < 0 || b < 0) return [toId];
  const [lo, hi] = a < b ? [a, b] : [b, a];
  return order.slice(lo, hi + 1).map((n) => n.id);
}
