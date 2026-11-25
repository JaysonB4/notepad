/** Web addresses the editor will link to. Anything else (such as javascript:) is refused. */
const SAFE_SCHEMES = new Set(["http:", "https:", "mailto:"]);

/**
 * Turns what someone typed into a link target.
 * "example.com" becomes "https://example.com". Returns null for empty or unsafe input.
 */
export function normalizeLink(input: string): string | null {
  const text = input.trim();
  if (!text) return null;

  // A scheme such as "https:" or "javascript:". A colon followed by a digit is a port (localhost:3000), not a scheme.
  const scheme = /^([a-z][a-z0-9+.-]*:)(?!\d)/i.exec(text);
  if (scheme) {
    return SAFE_SCHEMES.has(scheme[1].toLowerCase()) ? text : null;
  }
  // No scheme: assume a web address, and add https://.
  return `https://${text}`;
}
