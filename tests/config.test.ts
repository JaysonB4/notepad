import { describe, expect, it, vi } from "vitest";

/** The response headers Next.js sends, as set in next.config.mjs. */
async function headersFor(env: "production" | "development") {
  vi.resetModules();
  vi.stubEnv("NODE_ENV", env);
  // @ts-expect-error -- .mjs config has no type declarations; the shape is checked below
  const mod: { default: { headers: () => Promise<{ headers: { key: string; value: string }[] }[]> } } = await import("../next.config.mjs");
  const entries = await mod.default.headers();
  const all = new Map<string, string>();
  for (const entry of entries) for (const h of entry.headers) all.set(h.key, h.value);
  vi.unstubAllEnvs();
  return all;
}

describe("security headers", () => {
  it("sends the headers that stop framing, MIME sniffing and referrer leaks", async () => {
    const h = await headersFor("production");
    expect(h.get("X-Frame-Options")).toBe("DENY");
    expect(h.get("X-Content-Type-Options")).toBe("nosniff");
    expect(h.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(h.get("Strict-Transport-Security")).toMatch(/max-age=\d{8,}/);
  });

  it("does not allow eval in production scripts", async () => {
    const csp = (await headersFor("production")).get("Content-Security-Policy") ?? "";
    const scriptSrc = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("script-src")) ?? "";
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it("blocks plugins, framing and foreign form targets", async () => {
    const csp = (await headersFor("production")).get("Content-Security-Policy") ?? "";
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("default-src 'self'");
  });

  it("only lets the page connect to its own origin and Supabase", async () => {
    const csp = (await headersFor("production")).get("Content-Security-Policy") ?? "";
    const connect = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("connect-src")) ?? "";
    expect(connect).toBe("connect-src 'self' https://*.supabase.co wss://*.supabase.co");
  });
});
