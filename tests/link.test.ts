import { describe, expect, it } from "vitest";
import { normalizeLink } from "@/lib/link";

describe("normalizeLink", () => {
  it("adds https to a bare address", () => {
    expect(normalizeLink("example.com")).toBe("https://example.com");
  });

  it("keeps an address that already has a safe scheme", () => {
    expect(normalizeLink("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(normalizeLink("mailto:someone@example.com")).toBe("mailto:someone@example.com");
  });

  it("treats a port as part of the address, not a scheme", () => {
    expect(normalizeLink("localhost:3000")).toBe("https://localhost:3000");
  });

  it("refuses unsafe schemes", () => {
    expect(normalizeLink("javascript:alert(1)")).toBeNull();
    expect(normalizeLink("data:text/html,hi")).toBeNull();
  });

  it("returns null for empty input", () => {
    expect(normalizeLink("   ")).toBeNull();
  });
});

describe("normalizeLink security", () => {
  it("refuses unsafe schemes whatever their case", () => {
    expect(normalizeLink("JAVASCRIPT:alert(1)")).toBeNull();
    expect(normalizeLink("JaVaScRiPt:alert(1)")).toBeNull();
    expect(normalizeLink("  javascript:alert(1)  ")).toBeNull();
    expect(normalizeLink("vbscript:msgbox")).toBeNull();
    expect(normalizeLink("file:///etc/passwd")).toBeNull();
    expect(normalizeLink("data:text/html;base64,PHNjcmlwdD4=")).toBeNull();
  });

  it("never returns an address that starts with an unsafe scheme", () => {
    const tricks = ["java\tscript:alert(1)", "java\nscript:alert(1)", "\u0000javascript:x", "javascript :x"];
    for (const trick of tricks) {
      const out = normalizeLink(trick);
      expect(out === null || /^https?:|^mailto:/i.test(out)).toBe(true);
    }
  });

  it("only returns http, https or mailto addresses", () => {
    expect(normalizeLink("ftp://example.com")).toBeNull();
    expect(normalizeLink("https://example.com")).toBe("https://example.com");
    expect(normalizeLink("HTTP://example.com")).toBe("HTTP://example.com");
  });
});
