import type { Note } from "./storage";

export type MoveResult = { ok: true } | { ok: false; error: unknown };

/**
 * Moves a note from this device into the account. The account copy is saved first. The local note is
 * removed only after that save succeeds, so a failed save loses nothing.
 */
export async function moveLocalNoteToAccount(
  local: Note,
  copy: Note,
  deps: {
    saveAccount(note: Note): Promise<void>;
    addAccount(note: Note): void;
    removeLocal(id: string): void;
  },
): Promise<MoveResult> {
  try {
    await deps.saveAccount(copy);
  } catch (error) {
    return { ok: false, error };
  }
  deps.addAccount(copy);
  deps.removeLocal(local.id);
  return { ok: true };
}

/**
 * Moves an account note onto this device. The local copy is added first, then the account copy is
 * deleted. If the delete fails, the local copy is removed and the account note is put back.
 */
export async function moveAccountNoteToDevice(
  account: Note,
  local: Note,
  deps: {
    addLocal(note: Note): void;
    removeLocal(id: string): void;
    removeAccount(id: string): void;
    restoreAccount(note: Note): void;
    deleteAccount(id: string): Promise<void>;
  },
): Promise<MoveResult> {
  deps.addLocal(local);
  deps.removeAccount(account.id);
  try {
    await deps.deleteAccount(account.id);
    return { ok: true };
  } catch (error) {
    deps.removeLocal(local.id);
    deps.restoreAccount(account);
    return { ok: false, error };
  }
}
