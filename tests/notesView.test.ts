import { describe, expect, it } from "vitest";
import { displayOrder, folderNames, groupNotes, rangeIds, visibleSorted } from "@/lib/notesView";
import type { Note } from "@/lib/storage";

const make = (id: string, text: string, updatedAt: number, extra: Partial<Note> = {}): Note => ({
  id,
  title: text,
  text,
  content: null,
  updatedAt,
  folder: "",
  pinned: false,
  ...extra,
});

describe("visibleSorted", () => {
  const notes = [make("a", "Milk and eggs", 1), make("b", "Trip plans", 3), make("c", "Milk for the cat", 2)];

  it("sorts newest first", () => {
    expect(visibleSorted(notes, "").map((n) => n.id)).toEqual(["b", "c", "a"]);
  });

  it("filters on the plain text, ignoring case and surrounding spaces", () => {
    expect(visibleSorted(notes, "  MILK ").map((n) => n.id)).toEqual(["c", "a"]);
  });

  it("returns nothing when no note matches", () => {
    expect(visibleSorted(notes, "zebra")).toEqual([]);
  });

  it("does not change the order of the array it is given", () => {
    const copy = [...notes];
    visibleSorted(notes, "");
    expect(notes).toEqual(copy);
  });
});

describe("groupNotes", () => {
  const notes = [
    make("p", "Pinned one", 5, { pinned: true, folder: "Work" }),
    make("w", "Work item", 4, { folder: "Work" }),
    make("h", "Home item", 3, { folder: "Home" }),
    make("u", "Loose", 2),
  ];

  it("puts pinned notes in their own group, even inside a folder", () => {
    const g = groupNotes(notes);
    expect(g.pinned.map((n) => n.id)).toEqual(["p"]);
    expect(g.folders.find((f) => f.name === "Work")?.notes.map((n) => n.id)).toEqual(["w"]);
  });

  it("sorts folders by name and keeps unfiled notes apart", () => {
    const g = groupNotes(notes);
    expect(g.folders.map((f) => f.name)).toEqual(["Home", "Work"]);
    expect(g.unfiled.map((n) => n.id)).toEqual(["u"]);
  });

  it("lists folders only while they hold notes", () => {
    expect(folderNames(notes)).toEqual(["Home", "Work"]);
    expect(folderNames([make("x", "x", 1)])).toEqual([]);
  });
});

describe("displayOrder and rangeIds", () => {
  const notes = [
    make("p", "Pinned", 9, { pinned: true }),
    make("w1", "Work 1", 8, { folder: "Work" }),
    make("w2", "Work 2", 7, { folder: "Work" }),
    make("u", "Loose", 6),
    make("h", "Home", 5, { folder: "Home" }),
  ];

  it("lists pinned, then folders by name, then unfiled notes", () => {
    expect(displayOrder(notes).map((n) => n.id)).toEqual(["p", "h", "w1", "w2", "u"]);
  });

  it("selects the range between two notes in either direction", () => {
    const order = displayOrder(notes);
    expect(rangeIds(order, "h", "w2")).toEqual(["h", "w1", "w2"]);
    expect(rangeIds(order, "w2", "h")).toEqual(["h", "w1", "w2"]);
  });
});
