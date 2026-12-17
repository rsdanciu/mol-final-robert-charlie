/**
 * Safe text formatting for content loaded from JSON.
 *
 * All JSON text is HTML-escaped first, so content can never inject markup.
 * After escaping, a tiny markup subset is supported:
 *   *italic*      → <em>   (MLA italicizes titles of books, films, and series)
 *   **bold**      → <strong>
 *   \*            → a literal asterisk
 *   blank line    → new paragraph (formatBlocks only)
 *   single newline → line break
 */
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const LITERAL_STAR = '\u0000';

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ESCAPES[c]);
}

export function formatInline(value) {
  return escapeHtml(String(value ?? '').replace(/\\\*/g, LITERAL_STAR))
    .replace(/\*\*(.+?)\*\*/gs, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/gs, '<em>$1</em>')
    .replace(/\r?\n/g, '<br>')
    .replaceAll(LITERAL_STAR, '*');
}

export function formatBlocks(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${formatInline(p)}</p>`)
    .join('');
}

/** Plain text without markup characters (used for sorting and console messages). */
export function stripMarkup(value) {
  return String(value ?? '')
    .replace(/\\\*/g, LITERAL_STAR)
    .replace(/\*\*?/g, '')
    .replaceAll(LITERAL_STAR, '*')
    .trim();
}
