"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type MouseEvent } from "react";
import type { JSONContent } from "@tiptap/react";
import type { User } from "@supabase/supabase-js";
import Editor from "./Editor";
import SidebarToggle from "./SidebarToggle";
import PromptDialog from "./PromptDialog";
import ConfirmDialog from "./ConfirmDialog";
import { shortenTitle } from "@/lib/title";
import { TrashIcon } from "./icons";
import { deleteCloudNote, fetchNotes, upsertNote } from "@/lib/cloudNotes";
import { getSupabase } from "@/lib/supabase";
import { displayOrder, folderNames, groupNotes, rangeIds, visibleSorted } from "@/lib/notesView";
import { useAuthUser } from "@/lib/useAuthUser";
import { moveAccountNoteToDevice, moveLocalNoteToAccount } from "@/lib/moveNotes";
import {
  MAX_FOLDER_LENGTH,
  createNote,
  loadSidebarCollapsed,
  loadState,
  saveSidebarCollapsed,
  saveState,
  type Note,
} from "@/lib/storage";

/** Where a note lives: this browser, or the signed-in account. */
type Source = "local" | "cloud";
type Active = { source: Source; id: string };
type Status = { kind: "idle" | "saving" | "saved" | "error"; text: string };

/** Drag-and-drop payload type, so only note drags from this sidebar are accepted. */
const DRAG_TYPE = "application/x-notepad-note";
/** What a drag carries: the notes being moved and where they came from. */
type DragPayload = { source: Source; ids: string[] };
/** Drop targets for the group headings. A folder's target is its name, and "" is "not in a folder". */
const PINNED_TARGET = "\u0000pinned";
/** Remembers which groups are collapsed. */
const COLLAPSED_KEY = "notepad:collapsed-groups";
/** How long to wait after the last edit before saving to the account. */
const SAVE_DELAY_MS = 500;
const RETRY_DELAY_MS = 5000;

function formatDate(ts: number) {
  const d = new Date(ts);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  return sameDay
    ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString([], { month: "short", day: "numeric" });
}

function errorText(err: unknown) {
  return err instanceof Error ? err.message : "Something went wrong.";
}

export default function Notepad() {
  const { user, ready: authReady } = useAuthUser();
  // Notes on this device (localStorage) and notes in the account (Supabase).
  const [notes, setNotes] = useState<Note[]>([]);
  const [cloudNotes, setCloudNotes] = useState<Note[]>([]);
  const [cloudLoaded, setCloudLoaded] = useState(false);
  const [active, setActive] = useState<Active | null>(null);
  const [ready, setReady] = useState(false);
  const [query, setQuery] = useState("");
  // Mobile: the sidebar slides over the page.
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // Desktop: the sidebar can be collapsed with the arrow button.
  const [collapsed, setCollapsed] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle", text: "" });
  // Which drop target is under the pointer: "account", "device", or "<source>|<target>" for a group.
  const [dropKey, setDropKey] = useState<string | null>(null);
  // Notes picked with Ctrl/Cmd-click or Shift-click, as "<source>:<id>".
  const [selected, setSelected] = useState<string[]>([]);
  const [anchorKey, setAnchorKey] = useState<string | null>(null);
  // Group headings the user has collapsed, as "<source>|<group>".
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  // The drag in progress, read by drop targets (dataTransfer data can't be read during dragover).
  const dragRef = useRef<DragPayload | null>(null);
  // The note whose options menu (pin, folder) is open.
  const [menu, setMenu] = useState<Active | null>(null);
  // The note that is getting a new folder, while the folder dialog is open.
  const [folderFor, setFolderFor] = useState<Active | null>(null);

  // Latest values for callbacks and event listeners that outlive a render.
  const userRef = useRef<User | null>(null);
  userRef.current = user;
  const latest = useRef({ notes, cloudNotes, active });
  latest.current = { notes, cloudNotes, active };

  // Account notes waiting to be saved, keyed by id. Only the newest copy of each note is kept.
  const pending = useRef(new Map<string, Note>());
  // The note waiting for the person to confirm a delete.
  const [confirmDelete, setConfirmDelete] = useState<{ source: Source; id: string; title: string } | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load this device's notes after mount (localStorage doesn't exist during server rendering).
  useEffect(() => {
    const state = loadState();
    setNotes(state.notes);
    setActive(state.activeId ? { source: "local", id: state.activeId } : null);
    setCollapsed(loadSidebarCollapsed());
    setReady(true);
  }, []);

  // Remember whether the sidebar is collapsed.
  useEffect(() => {
    if (!ready) return;
    saveSidebarCollapsed(collapsed);
  }, [collapsed, ready]);

  // Save an account note, retrying after a failure. Nothing is lost if the request fails.
  const flushCloud = useCallback(async () => {
    const supabase = getSupabase();
    const u = userRef.current;
    if (!supabase || !u || pending.current.size === 0) return;

    setStatus({ kind: "saving", text: "Saving to your account…" });
    let failed = false;
    for (const note of [...pending.current.values()]) {
      try {
        await upsertNote(supabase, u.id, note);
        // Only clear it if nothing newer was queued while the request was running.
        if (pending.current.get(note.id) === note) pending.current.delete(note.id);
      } catch {
        failed = true;
      }
    }

    if (failed) {
      setStatus({ kind: "error", text: "Couldn't save to your account. Retrying…" });
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        saveTimer.current = null;
        void flushCloud();
      }, RETRY_DELAY_MS);
    } else if (pending.current.size === 0) {
      setStatus({ kind: "saved", text: "Saved to your account" });
    }
  }, []);

  const queueCloudSave = useCallback(
    (note: Note) => {
      pending.current.set(note.id, note);
      setStatus({ kind: "saving", text: "Saving to your account…" });
      if (saveTimer.current) clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        saveTimer.current = null;
        void flushCloud();
      }, SAVE_DELAY_MS);
    },
    [flushCloud],
  );

  // Debounced autosave of this device's notes. Account notes are saved separately above.
  useEffect(() => {
    if (!ready) return;
    const t = setTimeout(
      () => saveState({ notes, activeId: active?.source === "local" ? active.id : null }),
      250,
    );
    return () => clearTimeout(t);
  }, [notes, active, ready]);

  // Flush immediately if the tab is closed or hidden before a debounce fires.
  useEffect(() => {
    if (!ready) return;
    const flushAll = () => {
      const { notes: n, active: a } = latest.current;
      saveState({ notes: n, activeId: a?.source === "local" ? a.id : null });
      void flushCloud();
    };
    window.addEventListener("pagehide", flushAll);
    document.addEventListener("visibilitychange", flushAll);
    return () => {
      window.removeEventListener("pagehide", flushAll);
      document.removeEventListener("visibilitychange", flushAll);
    };
  }, [ready, flushCloud]);

  // Stop a pending save timer when the page goes away.
  useEffect(
    () => () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    },
    [],
  );

  // Load the account's notes on sign in, and forget them on sign out.
  const userId = user?.id ?? null;
  useEffect(() => {
    if (!authReady) return;
    const supabase = getSupabase();
    if (!userId || !supabase) {
      setCloudNotes([]);
      setCloudLoaded(false);
      pending.current.clear();
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        saveTimer.current = null;
      }
      setStatus({ kind: "idle", text: "" });
      return;
    }

    let cancelled = false;
    setCloudLoaded(false);
    fetchNotes(supabase)
      .then((list) => {
        if (cancelled) return;
        // Keep any note created while the list was still loading.
        setCloudNotes((prev) => {
          const fetched = new Set(list.map((n) => n.id));
          return [...list, ...prev.filter((n) => !fetched.has(n.id))];
        });
        setCloudLoaded(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus({ kind: "error", text: `Couldn't load your account notes. ${errorText(err)}` });
        setCloudLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [authReady, userId]);

  // The note on screen. If the active one is gone (e.g. after signing out), show the first local note.
  const current = useMemo<{ source: Source; note: Note } | null>(() => {
    if (active) {
      const found = (active.source === "cloud" ? cloudNotes : notes).find((n) => n.id === active.id);
      if (found) return { source: active.source, note: found };
    }
    const fallback = notes[0];
    return fallback ? { source: "local", note: fallback } : null;
  }, [active, notes, cloudNotes]);

  const handleChange = useCallback(
    (source: Source, id: string, content: JSONContent, title: string, text: string) => {
      // Only the text changes here. Folder and pin stay as they were.
      const changes = { title, text, content, updatedAt: Date.now() };
      if (source === "local") {
        setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...changes } : n)));
      } else {
        const found = latest.current.cloudNotes.find((n) => n.id === id);
        if (!found) return;
        const next: Note = { ...found, ...changes };
        setCloudNotes((prev) => prev.map((n) => (n.id === id ? next : n)));
        queueCloudSave(next);
      }
    },
    [queueCloudSave],
  );

  const addNote = () => {
    setQuery("");
    setSidebarOpen(false);
    const note = createNote();
    if (userRef.current) {
      // Signed in: new notes go straight to the account.
      setCloudNotes((prev) => [note, ...prev]);
      setActive({ source: "cloud", id: note.id });
      queueCloudSave(note);
    } else {
      setNotes((prev) => [note, ...prev]);
      setActive({ source: "local", id: note.id });
    }
  };

  /** Asks first. The delete itself happens in performDelete once the person confirms. */
  const deleteNote = (source: Source, id: string) => {
    const list = source === "cloud" ? cloudNotes : notes;
    const note = list.find((n) => n.id === id);
    if (!note) return;
    setConfirmDelete({ source, id, title: note.title });
  };

  /** Removes an account note from the list and the database, putting it back if the delete fails. */
  const removeCloudNote = async (note: Note) => {
    const id = note.id;
    pending.current.delete(id);
    setCloudNotes((prev) => prev.filter((n) => n.id !== id));
    if (active?.id === id) setActive(null);
    const supabase = getSupabase();
    if (!supabase) return;
    try {
      await deleteCloudNote(supabase, id);
    } catch (err) {
      // Put it back, since it is still in the account.
      setCloudNotes((prev) => [note, ...prev]);
      setStatus({ kind: "error", text: `Couldn't delete “${note.title || "untitled note"}”. ${errorText(err)}` });
    }
  };

  const performDelete = async (source: Source, id: string) => {
    const list = source === "cloud" ? cloudNotes : notes;
    const note = list.find((n) => n.id === id);
    if (!note) return;

    if (source === "local") {
      const remaining = notes.filter((n) => n.id !== id);
      if (remaining.length === 0) {
        const fresh = createNote();
        setNotes([fresh]);
        setActive({ source: "local", id: fresh.id });
        return;
      }
      setNotes(remaining);
      if (active?.id === id) {
        const next = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt)[0];
        setActive({ source: "local", id: next.id });
      }
      return;
    }

    await removeCloudNote(note);
  };

  /** A blank account note is discarded when the person moves on to another note. */
  const discardIfBlank = (note: Note) => {
    if (note.title.trim() || note.text.trim()) return;
    void removeCloudNote(note);
  };

  /** Changes a note's pin or folder. Account notes are saved like any other edit. */
  const patchNote = (source: Source, id: string, patch: Partial<Pick<Note, "folder" | "pinned">>) => {
    if (source === "local") {
      setNotes((prev) => prev.map((n) => (n.id === id ? { ...n, ...patch } : n)));
      return;
    }
    const found = latest.current.cloudNotes.find((n) => n.id === id);
    if (!found) return;
    const next: Note = { ...found, ...patch };
    setCloudNotes((prev) => prev.map((n) => (n.id === id ? next : n)));
    queueCloudSave(next);
  };


  /** Copies an account note onto this device, then removes the account copy. */
  const moveToDevice = async (cloudId: string) => {
    const supabase = getSupabase();
    const note = latest.current.cloudNotes.find((n) => n.id === cloudId);
    if (!supabase || !note) return;

    const label = note.title || "untitled note";
    setStatus({ kind: "saving", text: `Moving “${label}” to this device…` });
    // The local copy gets a fresh id, so it can't clash with the account copy.
    const local: Note = {
      ...createNote(),
      title: note.title,
      text: note.text,
      content: note.content,
      updatedAt: note.updatedAt,
      folder: note.folder,
      pinned: note.pinned,
    };
    setActive((a) => (a?.id === cloudId ? { source: "local", id: local.id } : a));
    const result = await moveAccountNoteToDevice(note, local, {
      addLocal: (n) => setNotes((prev) => [n, ...prev]),
      removeLocal: (id) => setNotes((prev) => prev.filter((n) => n.id !== id)),
      removeAccount: (id) => {
        pending.current.delete(id);
        setCloudNotes((prev) => prev.filter((n) => n.id !== id));
      },
      restoreAccount: (n) => setCloudNotes((prev) => [n, ...prev]),
      deleteAccount: (id) => deleteCloudNote(supabase, id),
    });
    if (result.ok) {
      setStatus({ kind: "saved", text: `Moved “${label}” to this device.` });
    } else {
      setActive((a) => (a?.id === local.id ? { source: "cloud", id: cloudId } : a));
      setStatus({ kind: "error", text: `Couldn't move “${label}”. It's still in your account. ${errorText(result.error)}` });
    }
  };

  /** Copies a note from this device into the account, then removes the local copy. */
  const moveToAccount = async (localId: string) => {
    const supabase = getSupabase();
    const u = userRef.current;
    const note = notes.find((n) => n.id === localId);
    if (!supabase || !u || !note) return;

    const label = note.title || "untitled note";
    setStatus({ kind: "saving", text: `Moving “${label}” to your account…` });
    // The account copy gets a fresh id, so it can't clash with an id from another device.
    const copy: Note = {
      ...createNote(),
      title: note.title,
      text: note.text,
      content: note.content,
      updatedAt: note.updatedAt,
      folder: note.folder,
      pinned: note.pinned,
    };
    const result = await moveLocalNoteToAccount(note, copy, {
      saveAccount: (n) => upsertNote(supabase, u.id, n),
      addAccount: (n) => setCloudNotes((prev) => [n, ...prev]),
      removeLocal: (id) =>
        setNotes((prev) => {
          const remaining = prev.filter((n) => n.id !== id);
          return remaining.length > 0 ? remaining : [createNote()];
        }),
    });
    if (!result.ok) {
      // Nothing was removed, so the note is still on this device.
      setStatus({ kind: "error", text: `Couldn't move “${label}”. It's still on this device. ${errorText(result.error)}` });
      return;
    }
    setActive((a) => (a?.id === localId ? { source: "cloud", id: copy.id } : a));
    setStatus({ kind: "saved", text: `Moved “${label}” to your account.` });
  };

  // The options menu closes on a click elsewhere or Escape.
  useEffect(() => {
    if (!menu) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest?.("[data-note-menu], [data-note-menu-button]")) setMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menu]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(COLLAPSED_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setCollapsedGroups(parsed.filter((x): x is string => typeof x === "string"));
    } catch {
      // Unreadable or blocked storage: every group starts expanded.
    }
  }, []);

  const toggleCollapsed = (key: string) => {
    const next = collapsedGroups.includes(key) ? collapsedGroups.filter((k) => k !== key) : [...collapsedGroups, key];
    setCollapsedGroups(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
    } catch {
      // Not remembered if storage is unavailable.
    }
  };

  // Escape clears the selection.
  useEffect(() => {
    if (selected.length === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelected([]);
        setAnchorKey(null);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [selected.length]);

  const noteKey = (source: Source, id: string) => `${source}:${id}`;
  const selectedIds = (source: Source) =>
    selected.filter((k) => k.startsWith(`${source}:`)).map((k) => k.slice(source.length + 1));

  /** Dragging a selected note moves the whole selection from the same list. Otherwise only that note moves. */
  const onNoteDragStart = (e: DragEvent<HTMLLIElement>, source: Source, id: string) => {
    const inSelection = selectedIds(source);
    const ids = inSelection.includes(id) ? inSelection : [id];
    const payload: DragPayload = { source, ids };
    dragRef.current = payload;
    e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = "move";
  };

  const onNoteDragEnd = () => {
    dragRef.current = null;
    setDropKey(null);
  };

  /** Only drags from this same list are accepted by a folder or group. Others pass on to the section. */
  const canDropHere = (source: Source) => dragRef.current?.source === source;

  const draggedIds = (e: DragEvent<HTMLElement>): string[] => {
    if (dragRef.current) return dragRef.current.ids;
    try {
      const parsed = JSON.parse(e.dataTransfer.getData(DRAG_TYPE)) as DragPayload;
      return Array.isArray(parsed.ids) ? parsed.ids : [];
    } catch {
      return [];
    }
  };

  /** Drop handlers for a group heading or list: put the dragged notes into that folder, or pin them. */
  const groupDrop = (source: Source, target: string) => ({
    onDragOver: (e: DragEvent<HTMLElement>) => {
      if (!canDropHere(source)) return;
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = "move";
      setDropKey(`${source}|${target}`);
    },
    onDragLeave: (e: DragEvent<HTMLElement>) => {
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropKey(null);
    },
    onDrop: (e: DragEvent<HTMLElement>) => {
      if (!canDropHere(source)) return;
      e.preventDefault();
      e.stopPropagation();
      setDropKey(null);
      const ids = draggedIds(e);
      dragRef.current = null;
      for (const id of ids) {
        if (target === PINNED_TARGET) patchNote(source, id, { pinned: true });
        else patchNote(source, id, { folder: target, pinned: false });
      }
      setSelected([]);
      setAnchorKey(null);
    },
  });

  /** The "My account" and "On this device" sections move notes between the two. */
  const sectionDrop = (kind: "account" | "device") => {
    const from: Source = kind === "account" ? "local" : "cloud";
    return {
      onDragOver: (e: DragEvent<HTMLElement>) => {
        if (!userRef.current || !canDropHere(from)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "move";
        setDropKey(kind);
      },
      onDragLeave: (e: DragEvent<HTMLElement>) => {
        // Only clear the highlight when the pointer leaves the section, not when it moves over a child.
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropKey((k) => (k === kind ? null : k));
      },
      onDrop: async (e: DragEvent<HTMLElement>) => {
        if (!canDropHere(from)) return;
        e.preventDefault();
        setDropKey(null);
        const ids = draggedIds(e);
        dragRef.current = null;
        setSelected([]);
        setAnchorKey(null);
        for (const id of ids) {
          if (kind === "account") await moveToAccount(id);
          else await moveToDevice(id);
        }
      },
    };
  };

  /** Plain click opens the note. Ctrl/Cmd-click toggles it in the selection. Shift-click selects a range. */
  const onNoteClick = (e: MouseEvent<HTMLButtonElement>, source: Source, id: string) => {
    const key = noteKey(source, id);
    if (e.shiftKey && anchorKey?.startsWith(`${source}:`)) {
      const list = source === "local" ? notes : cloudNotes;
      const order = displayOrder(visibleSorted(list, query));
      const ids = rangeIds(order, anchorKey.slice(source.length + 1), id);
      setSelected(ids.map((i) => noteKey(source, i)));
      return;
    }
    if (e.metaKey || e.ctrlKey) {
      setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
      setAnchorKey(key);
      return;
    }
    setSelected([]);
    setAnchorKey(null);
    if (current?.source === "cloud" && current.note.id !== id) discardIfBlank(current.note);
    setActive({ source, id });
    setSidebarOpen(false);
  };

  // What the status bar says about the note on screen.
  let statusLine = "";
  let statusTone: "normal" | "error" = "normal";
  if (current?.source === "cloud") {
    statusLine = status.kind === "idle" ? "Saved to your account" : status.text;
    statusTone = status.kind === "error" ? "error" : "normal";
  } else if (status.kind === "error") {
    statusLine = status.text;
    statusTone = "error";
  } else if (user) {
    statusLine = "On this device";
  }

  const localList = visibleSorted(notes, query);
  const cloudList = visibleSorted(cloudNotes, query);

  const renderItem = (note: Note, source: Source, folders: string[]) => {
    const isActive = current?.source === source && current.note.id === note.id;
    const isSelected = selected.includes(noteKey(source, note.id));
    const label = note.title || "untitled note";
    const menuOpen = menu?.source === source && menu.id === note.id;
    // The move arrow sits beside the trash can only when the person is signed in.
    const hasMoveButton = source === "cloud" || (source === "local" && !!user);
    const menuItem =
      "block w-full rounded px-2 py-1.5 text-left hover:bg-stone-200 dark:hover:bg-warmblack-hover";
    return (
      <li
        key={`${source}:${note.id}`}
        className="group relative"
        draggable
        onDragStart={(e) => onNoteDragStart(e, source, note.id)}
        onDragEnd={onNoteDragEnd}
      >
        <button
          type="button"
          // Shift-click selects a range; stop the browser from also selecting text in the sidebar.
          onMouseDown={(e) => {
            if (e.shiftKey) e.preventDefault();
          }}
          onClick={(e) => onNoteClick(e, source, note.id)}
          aria-pressed={isSelected}
          className={[
            "w-full rounded-md px-3 py-2 text-left",
            isSelected
              ? "bg-amber-100 ring-1 ring-amber-400 dark:bg-amber-900/30"
              : isActive
                ? "bg-stone-200 dark:bg-warmblack-hover"
                : "hover:bg-stone-200/60 dark:hover:bg-warmblack-hover/60",
          ].join(" ")}
        >
          <span className="block truncate pr-20 text-sm font-medium">{note.title || "Untitled"}</span>
          <span className="block truncate text-xs text-stone-500">
            {formatDate(note.updatedAt)}
            {note.folder ? ` · ${note.folder}` : ""}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMenu(menuOpen ? null : { source, id: note.id })}
          aria-label={`Pin, folder and more for ${label}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          title="Pin Or Folder"
          data-note-menu-button
          className={[
            "absolute top-2 rounded px-1.5 text-stone-400 hover:bg-stone-300 hover:text-stone-700 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-warmblack-edge",
            hasMoveButton ? "right-[74px]" : "right-[42px]",
          menuOpen ? "opacity-100" : "opacity-0",
          ].join(" ")}
        >
          ⋯
        </button>
        {source === "local" && user && (
          <button
            type="button"
            onClick={() => void moveToAccount(note.id)}
            aria-label={`Move ${label} to my account`}
            title="Move To My Account"
            className="absolute right-[42px] top-2 rounded px-1.5 text-stone-400 opacity-0 hover:bg-stone-300 hover:text-amber-700 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-warmblack-edge"
          >
            ↓
          </button>
        )}
        {source === "cloud" && (
          <button
            type="button"
            onClick={() => void moveToDevice(note.id)}
            aria-label={`Move ${label} to this device`}
            title="Move Locally To Only On This Device"
            className="absolute right-[42px] top-2 rounded px-1.5 text-stone-400 opacity-0 hover:bg-stone-300 hover:text-amber-700 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-warmblack-edge"
          >
            ↑
          </button>
        )}
        <button
          type="button"
          onClick={() => deleteNote(source, note.id)}
          aria-label={`Delete ${label}`}
          title="Delete Note"
          className="absolute right-2 top-2 rounded px-1.5 py-0.5 text-stone-400 opacity-0 hover:bg-stone-300 hover:text-red-600 focus:opacity-100 group-hover:opacity-100 dark:hover:bg-warmblack-edge"
        >
          <TrashIcon />
        </button>

        {menuOpen && (
          <div
            role="menu"
            data-note-menu
            className="absolute right-2 top-9 z-30 w-48 rounded-lg border border-stone-300 bg-stone-50 p-1 text-sm shadow-lg dark:border-warmblack-edge dark:bg-warmblack"
          >
            <button
              type="button"
              role="menuitem"
              className={menuItem}
              onClick={() => {
                patchNote(source, note.id, { pinned: !note.pinned });
                setMenu(null);
              }}
            >
              {note.pinned ? "Unpin" : "Pin To Top"}
            </button>
            <p className="px-2 pb-1 pt-2 text-xs text-stone-500">Folder</p>
            {folders.map((name) => (
              <button
                key={name}
                type="button"
                role="menuitem"
                className={menuItem}
                onClick={() => {
                  patchNote(source, note.id, { folder: name });
                  setMenu(null);
                }}
              >
                {name}
                {note.folder === name ? " ✓" : ""}
              </button>
            ))}
            <button
              type="button"
              role="menuitem"
              className={menuItem}
              onClick={() => {
                setMenu(null);
                setFolderFor({ source, id: note.id });
              }}
            >
              New Folder…
            </button>
            {note.folder && (
              <button
                type="button"
                role="menuitem"
                className={menuItem}
                onClick={() => {
                  patchNote(source, note.id, { folder: "" });
                  setMenu(null);
                }}
              >
                Remove From Folder
              </button>
            )}
          </div>
        )}
      </li>
    );
  };

  /** One list of notes, split into Pinned, one group per folder, and the rest. */
  const renderGroups = (list: Note[], source: Source, folders: string[]) => {
    const groups = groupNotes(list);
    // Headings (and so collapsing) only exist when the list is split into groups.
    const headed = groups.pinned.length > 0 || groups.folders.length > 0;
    const group = (collapseName: string, title: string, target: string, notes: Note[]) => {
      const collapseKey = `${source}|${collapseName}`;
      const isCollapsed = headed && collapsedGroups.includes(collapseKey);
      const dropping = dropKey === `${source}|${target}`;
      return (
        <div
          key={collapseKey}
          className={["rounded-md pt-2 transition-colors", dropping ? "bg-amber-100 ring-2 ring-amber-400 dark:bg-amber-900/30" : ""].join(" ")}
          {...groupDrop(source, target)}
        >
          {headed && (
            <h3 className={sectionHeading}>
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={() => toggleCollapsed(collapseKey)}
                className="flex w-full items-center gap-1 rounded text-left hover:text-stone-700 dark:hover:text-stone-300"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden
                  className={["w-4 flex-none text-stone-600 transition-transform dark:text-stone-300", isCollapsed ? "" : "rotate-90"].join(" ")}
                >
                  <path d="M9 6l6 6-6 6" />
                </svg>
                <span className="min-w-0 flex-1 truncate">{title}</span>
              </button>
            </h3>
          )}
          {!isCollapsed && <ul className="space-y-0.5">{notes.map((n) => renderItem(n, source, folders))}</ul>}
        </div>
      );
    };
    return (
      <>
        {groups.pinned.length > 0 && group("pinned", "Pinned", PINNED_TARGET, groups.pinned)}
        {groups.folders.map((f) => group(`folder:${f.name}`, f.name, f.name, f.notes))}
        {groups.unfiled.length > 0 && group("unfiled", "Notes", "", groups.unfiled)}
      </>
    );
  };

  const sectionHeading = "px-2 pb-1 text-xs font-medium text-stone-500";

  if (!ready) {
    return <div className="h-screen" aria-busy="true" />;
  }

  return (
    <div className="flex h-screen overflow-hidden">
      {/* Sidebar */}
      <aside
        id="sidebar"
        className={[
          "fixed inset-y-0 left-0 z-20 flex w-72 border-r border-stone-200 bg-stone-100 transition-transform",
          "dark:border-warmblack-line dark:bg-warmblack",
          "md:static md:translate-x-0 md:overflow-hidden md:transition-[width,visibility] md:duration-200",
          // Collapsed: width animates to 0, then the contents are hidden from keyboard and screen readers.
          collapsed ? "md:invisible md:w-0 md:border-r-0" : "md:w-72",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        ].join(" ")}
      >
        {/* Fixed-width inner column so the contents clip instead of squashing while the sidebar animates. */}
        <div className="flex w-[calc(18rem-1px)] flex-none flex-col">
          <div className="flex items-center gap-2 p-3">
            <h1 className="flex-1 px-1 text-lg font-semibold">Notepad</h1>
            <button
              type="button"
              onClick={addNote}
              className="rounded-md bg-amber-400 px-3 py-1.5 text-sm font-semibold text-stone-900 hover:bg-amber-300"
            >
              + New
            </button>
          </div>

          <div className="px-3 pb-2">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes"
              aria-label="Search notes"
              className="w-full rounded-md border border-stone-300 bg-white px-3 py-1.5 text-sm outline-none focus:border-amber-500 dark:border-warmblack-edge dark:bg-warmblack-deep"
            />
          </div>

          {selected.length > 0 && (
            <div
              role="status"
              className="mx-3 mb-2 flex items-center justify-between gap-2 rounded-md bg-amber-100 px-3 py-1.5 text-sm dark:bg-amber-900/30"
            >
              <span>{selected.length} selected. Drag them onto a folder.</span>
              <button
                type="button"
                onClick={() => {
                  setSelected([]);
                  setAnchorKey(null);
                }}
                className="text-stone-700 underline hover:text-stone-900 dark:text-stone-200"
              >
                Clear
              </button>
            </div>
          )}

          <nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" aria-label="Notes">
            {user ? (
              <>
                <div
                  className={["rounded-md pt-1 transition-colors", dropKey === "device" ? "bg-amber-100 ring-2 ring-amber-400 dark:bg-amber-900/30" : ""].join(" ")}
                  {...sectionDrop("device")}
                >
                  <h2 className={sectionHeading}>On this device</h2>
                  {localList.length === 0 ? (
                    <p className="px-2 py-2 text-sm text-stone-500">
                      {query ? `No notes match “${query}”.` : "No notes on this device."}
                    </p>
                  ) : (
                    renderGroups(localList, "local", folderNames(notes))
                  )}
                </div>

                <section
                  aria-label="My account notes"
                  {...sectionDrop("account")}
                  className={[
                    "mt-3 rounded-md p-1 transition-colors",
                    dropKey === "account" ? "bg-amber-100 ring-2 ring-amber-400 dark:bg-amber-900/30" : "",
                  ].join(" ")}
                >
                  <h2 className={sectionHeading}>My account</h2>
                  {!cloudLoaded ? (
                    <p className="px-2 py-2 text-sm text-stone-500">Loading your notes…</p>
                  ) : cloudList.length === 0 ? (
                    <p className="px-2 py-2 text-sm text-stone-500">
                      {query ? `No notes match “${query}”.` : "Drag notes here to save them to your account."}
                    </p>
                  ) : (
                    renderGroups(cloudList, "cloud", folderNames(cloudNotes))
                  )}
                </section>
              </>
            ) : localList.length === 0 ? (
              <p className="px-2 py-4 text-sm text-stone-500">
                {query ? `No notes match “${query}”.` : "No notes yet."}
              </p>
            ) : (
              renderGroups(localList, "local", folderNames(notes))
            )}
          </nav>

          <p className="border-t border-stone-200 px-4 py-2 text-center text-xs text-stone-500 dark:border-warmblack-line">
            {user ? "Account notes sync across your devices." : "Saved in this browser only."}
          </p>
        </div>
      </aside>

      {/* Backdrop for mobile sidebar */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Close sidebar"
          className="fixed inset-0 z-10 bg-black/30 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main editor area */}
      <main className="relative flex min-w-0 flex-1 flex-col">
        {/* Arrow tab on the sidebar's outer edge, overlapping the toolbar (desktop). */}
        <SidebarToggle collapsed={collapsed} onClick={() => setCollapsed((c) => !c)} />

        {/* Phones: the "Notes" button opens the sidebar as a slide-over. */}
        <div className="flex items-center gap-2 border-b border-stone-200 bg-stone-100 px-3 py-2 md:hidden dark:bg-warmblack dark:border-warmblack-line">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="rounded-md px-2 py-1 text-sm hover:bg-stone-200 dark:hover:bg-warmblack-hover"
          >
            ☰ Notes
          </button>
          <span className="truncate text-sm text-stone-500">{current?.note.title || "Untitled"}</span>
        </div>

        <ConfirmDialog
          open={confirmDelete !== null}
          title={confirmDelete?.title.trim() ? `Delete ${shortenTitle(confirmDelete.title)}?` : "Delete this note?"}
          message="This action can't be undone."
          confirmLabel="Delete"
          onConfirm={() => {
            const target = confirmDelete;
            setConfirmDelete(null);
            if (target) void performDelete(target.source, target.id);
          }}
          onClose={() => setConfirmDelete(null)}
        />
        <PromptDialog
          open={folderFor !== null}
          title="New Folder"
          label="Folder Name"
          placeholder="Work, Recipes, …"
          maxLength={MAX_FOLDER_LENGTH}
          submitLabel="Create Folder"
          onSubmit={(value) => {
            const name = value.trim();
            if (!name) return "Enter a folder name.";
            if (folderFor) patchNote(folderFor.source, folderFor.id, { folder: name.slice(0, MAX_FOLDER_LENGTH) });
            setFolderFor(null);
            return null;
          }}
          onClose={() => setFolderFor(null)}
        />

        {current && (
          <div className="flex min-h-0 flex-1 flex-col">
            <Editor
              key={`${current.source}:${current.note.id}`}
              initialContent={current.note.content}
              onChange={(content, title, text) => handleChange(current.source, current.note.id, content, title, text)}
              status={statusLine}
              statusTone={statusTone}
            />
          </div>
        )}
      </main>
    </div>
  );
}
