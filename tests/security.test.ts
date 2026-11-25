import { beforeEach, describe, expect, it } from "vitest";
import { loadState, MAX_FOLDER_LENGTH, MAX_TITLE_LENGTH, sanitizeContent, sanitizeNote } from "@/lib/storage";
import { rowToNote } from "@/lib/cloudNotes";

const validDoc = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Hello", marks: [{ type: "bold" }] }] }],
};

describe("sanitizeContent", () => {
  it("accepts a normal document", () => {
    expect(sanitizeContent(validDoc)).toEqual(validDoc);
  });

  it("refuses node types the editor does not know", () => {
    expect(sanitizeContent({ type: "doc", content: [{ type: "iframe" }] })).toBeNull();
    expect(sanitizeContent({ type: "doc", content: [{ type: "script", text: "x" }] })).toBeNull();
  });

  it("refuses mark types the editor does not know", () => {
    const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "a", marks: [{ type: "onclick" }] }] }] };
    expect(sanitizeContent(doc)).toBeNull();
  });

  it("refuses a document that is not type doc at the top", () => {
    expect(sanitizeContent({ type: "paragraph", content: [] })).toBeNull();
    expect(sanitizeContent("<script>alert(1)</script>")).toBeNull();
    expect(sanitizeContent(["doc"])).toBeNull();
    expect(sanitizeContent(null)).toBeNull();
  });

  it("refuses text nodes without text, and text that is not a string", () => {
    expect(sanitizeContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text" }] }] })).toBeNull();
    expect(sanitizeContent({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: 5 }] }] })).toBeNull();
  });

  it("refuses shapes that would break the editor: content that is not a list, or attrs that are not an object", () => {
    expect(sanitizeContent({ type: "doc", content: "nope" })).toBeNull();
    expect(sanitizeContent({ type: "doc", content: [{ type: "heading", attrs: "x" }] })).toBeNull();
    expect(sanitizeContent({ type: "doc", content: [{ type: "paragraph", marks: "bold" }] })).toBeNull();
  });

  it("refuses absurdly deep nesting", () => {
    let node: Record<string, unknown> = { type: "paragraph" };
    for (let i = 0; i < 200; i++) node = { type: "blockquote", content: [node] };
    expect(sanitizeContent({ type: "doc", content: [node] })).toBeNull();
  });
});

describe("sanitizeNote", () => {
  it("drops a note without a usable id", () => {
    expect(sanitizeNote({ title: "no id" })).toBeNull();
    expect(sanitizeNote({ id: "", title: "x" })).toBeNull();
    expect(sanitizeNote({ id: 42, title: "x" })).toBeNull();
    expect(sanitizeNote({ id: "a".repeat(101) })).toBeNull();
    expect(sanitizeNote("just a string")).toBeNull();
    expect(sanitizeNote(null)).toBeNull();
  });

  it("keeps the note but drops content the editor cannot load", () => {
    const note = sanitizeNote({ id: "n1", title: "Kept title", text: "Kept text", content: { type: "doc", content: [{ type: "evil" }] } });
    expect(note?.content).toBeNull();
    expect(note?.title).toBe("Kept title");
    expect(note?.text).toBe("Kept text");
  });

  it("shortens over-long titles and folder names", () => {
    const note = sanitizeNote({ id: "n1", title: "t".repeat(MAX_TITLE_LENGTH + 50), folder: "f".repeat(MAX_FOLDER_LENGTH + 50) });
    expect(note?.title.length).toBe(MAX_TITLE_LENGTH);
    expect(note?.folder.length).toBe(MAX_FOLDER_LENGTH);
  });

  it("replaces wrong types with safe defaults", () => {
    const note = sanitizeNote({ id: "n1", title: 7, text: { a: 1 }, folder: ["x"], pinned: "yes", updatedAt: "soon" });
    expect(note).toMatchObject({ id: "n1", title: "", text: "", folder: "", pinned: false, content: null });
    expect(typeof note?.updatedAt).toBe("number");
  });
});

describe("loadState with saved data that is not trustworthy", () => {
  beforeEach(() => localStorage.clear());

  it("keeps the good notes when one note is malformed", () => {
    localStorage.setItem(
      "notepad:v1",
      JSON.stringify({
        notes: [
          { id: "good", title: "Good", text: "Good", content: validDoc, updatedAt: 1 },
          { title: "no id" },
          { id: "bad", title: "Bad", text: "Bad", content: { type: "doc", content: [{ type: "unknown" }] }, updatedAt: 2 },
        ],
        activeId: "good",
      }),
    );
    const state = loadState();
    expect(state.notes.map((n) => n.id)).toEqual(["good", "bad"]);
    expect(state.notes[1].content).toBeNull();
    expect(state.activeId).toBe("good");
  });

  it("starts fresh when nothing in the saved data is usable", () => {
    localStorage.setItem("notepad:v1", JSON.stringify({ notes: [{ nope: true }, null, 5] }));
    const state = loadState();
    expect(state.notes).toHaveLength(1);
    expect(state.notes[0].id).toBeTruthy();
  });

  it("ignores an active id that is not text", () => {
    localStorage.setItem("notepad:v1", JSON.stringify({ notes: [{ id: "a", title: "A" }], activeId: { evil: true } }));
    expect(loadState().activeId).toBe("a");
  });

  it("starts fresh when the saved value is not an object", () => {
    localStorage.setItem("notepad:v1", JSON.stringify(["not", "an", "object"]));
    expect(loadState().notes).toHaveLength(1);
  });
});

describe("account notes from the server", () => {
  it("does not pass unsafe content from the server to the editor", () => {
    const note = rowToNote({
      id: "row-1",
      title: "From server",
      plain_text: "text",
      content: { type: "doc", content: [{ type: "script" }] } as never,
      updated_at: "2026-11-01T00:00:00.000Z",
    });
    expect(note.content).toBeNull();
    expect(note.title).toBe("From server");
  });

  it("keeps safe content from the server", () => {
    const note = rowToNote({ id: "row-2", title: "", plain_text: "", content: validDoc as never, updated_at: "2026-11-01T00:00:00.000Z" });
    expect(note.content).toEqual(validDoc);
  });
});
