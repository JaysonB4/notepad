import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_CONTENT_SIZE, MAX_FOLDER_LENGTH, MAX_TEXT_LENGTH, MAX_TITLE_LENGTH } from "@/lib/storage";

const sql = readFileSync(join(process.cwd(), "supabase/schema.sql"), "utf8");
/** The SQL without comment lines, so a commented-out rule doesn't count. */
const live = sql
  .split("\n")
  .filter((line) => !line.trim().startsWith("--"))
  .join("\n");

function limit(column: string): number {
  const re = new RegExp(`char_length\\(${column}\\)\\s*<=\\s*(\\d+)`);
  const m = live.match(re);
  if (!m) throw new Error(`no length check for ${column}`);
  return Number(m[1]);
}

describe("database limits match the app", () => {
  it("title, text and folder limits are the same as in the app", () => {
    expect(limit("title")).toBe(MAX_TITLE_LENGTH);
    expect(limit("plain_text")).toBe(MAX_TEXT_LENGTH);
    expect(limit("folder")).toBe(MAX_FOLDER_LENGTH);
  });

  it("the content size limit is the same as in the app", () => {
    const m = live.match(/pg_column_size\(content\)\s*<=\s*(\d+)/);
    expect(m).not.toBeNull();
    expect(Number(m![1])).toBe(MAX_CONTENT_SIZE);
  });
});

describe("row-level security", () => {
  it("is switched on for the notes table", () => {
    expect(live).toMatch(/alter table public\.notes enable row level security;/);
  });

  it("gives every operation a policy limited to the owner", () => {
    for (const op of ["select", "insert", "update", "delete"]) {
      const block = new RegExp(`create policy[\\s\\S]*?on public\\.notes\\s+for ${op}[\\s\\S]*?;`, "i");
      const match = live.match(block);
      expect(match, `policy for ${op}`).not.toBeNull();
      expect(match![0]).toContain("auth.uid() = user_id");
    }
  });

  it("gives anonymous visitors no access, and signed-in users only the needed operations", () => {
    expect(live).toMatch(/revoke all on public\.notes from anon;/);
    expect(live).toMatch(/grant select, insert, update, delete on public\.notes to authenticated;/);
    expect(live).not.toMatch(/to\s+anon\b/i);
    expect(live).not.toMatch(/grant[^;]*\bto\s+public\b/i);
  });

  it("ties every note to a real user, deleted with that user", () => {
    expect(live).toMatch(/user_id\s+uuid not null default auth\.uid\(\) references auth\.users \(id\) on delete cascade/);
  });
});
