import { describe, expect, it, vi } from "vitest";
import { moveAccountNoteToDevice, moveLocalNoteToAccount } from "@/lib/moveNotes";
import type { Note } from "@/lib/storage";

const note = (id: string): Note => ({ id, title: id, text: id, content: null, updatedAt: 1, folder: "", pinned: false });

describe("moving a note to the account", () => {
  it("saves the account copy before removing the local note", async () => {
    const calls: string[] = [];
    const result = await moveLocalNoteToAccount(note("local"), note("copy"), {
      saveAccount: async () => void calls.push("save"),
      addAccount: () => calls.push("add"),
      removeLocal: () => calls.push("remove-local"),
    });
    expect(result).toEqual({ ok: true });
    expect(calls).toEqual(["save", "add", "remove-local"]);
  });

  it("keeps the local note when the save fails", async () => {
    const addAccount = vi.fn();
    const removeLocal = vi.fn();
    const result = await moveLocalNoteToAccount(note("local"), note("copy"), {
      saveAccount: async () => {
        throw new Error("offline");
      },
      addAccount,
      removeLocal,
    });
    expect(result.ok).toBe(false);
    expect(addAccount).not.toHaveBeenCalled();
    expect(removeLocal).not.toHaveBeenCalled();
  });
});

describe("moving a note to this device", () => {
  it("adds the local copy, then deletes the account copy", async () => {
    const calls: string[] = [];
    const result = await moveAccountNoteToDevice(note("acc"), note("local"), {
      addLocal: () => calls.push("add-local"),
      removeLocal: () => calls.push("remove-local"),
      removeAccount: () => calls.push("remove-account"),
      restoreAccount: () => calls.push("restore-account"),
      deleteAccount: async () => void calls.push("delete"),
    });
    expect(result).toEqual({ ok: true });
    expect(calls).toEqual(["add-local", "remove-account", "delete"]);
  });

  it("puts the account note back and removes the local copy when the delete fails", async () => {
    const account = note("acc");
    const calls: string[] = [];
    const restoreAccount = vi.fn((n: Note) => calls.push(`restore:${n.id}`));
    const removeLocal = vi.fn((id: string) => calls.push(`remove-local:${id}`));
    const result = await moveAccountNoteToDevice(account, note("local"), {
      addLocal: () => calls.push("add-local"),
      removeLocal,
      removeAccount: () => calls.push("remove-account"),
      restoreAccount,
      deleteAccount: async () => {
        throw new Error("network");
      },
    });
    expect(result.ok).toBe(false);
    expect(restoreAccount).toHaveBeenCalledWith(account);
    expect(removeLocal).toHaveBeenCalledWith("local");
    expect(calls).toEqual(["add-local", "remove-account", "remove-local:local", "restore:acc"]);
  });
});
