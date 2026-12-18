import { isPlaceholder, PLACEHOLDER } from '../core/config.js';

/**
 * Turns a step's text into Janet's script: short "parts" that she reveals one
 * at a time, so a long analysis never appears as one big block.
 *
 * Splitting rules (automatic, so the JSON needs no special markup):
 *  - A blank line (new paragraph) always starts a new part.
 *  - Inside a paragraph, whole sentences are packed into parts of at most
 *    MAX_PART_WORDS words (MAX_QUOTE_WORDS for quotes, so a quotation stays in
 *    one piece unless it is very long). A longer sentence is cut into near-equal pieces,
 *    at a comma, semicolon, colon or dash when one is close to the cut.
 *  - In analysis and janet text, a single newline (the authors' paragraph
 *    break) also starts a new part; in a quote it stays a line break inside
 *    its part. An ellipsis (…) does not end a sentence.
 *  - A step's optional "monologue" ({ after, lines }) inserts Janet speaking
 *    for herself: the part ending with the sentence "after" is closed there,
 *    then each line becomes its own part (Janet centered, a speech bubble).
 * Formatting is the same as everywhere else: *italic*, **bold**, \* for a
 * literal asterisk (see src/core/format.js).
 *
 * The words are never changed. A quote that is written WITH its own
 * quotation marks (and usually its in-text citation) is shown exactly as
 * written, with only the works-cited entry as a caption. A quote written
 * without marks gets typographic marks around the whole quotation and a
 * caption with the works-cited entry and location.
 */
export const MAX_PART_WORDS = 40;
export const MAX_QUOTE_WORDS = 70;

/** Interface labels shown on the text panel and the step card (UI, not content). */
export const KIND_LABELS = Object.freeze({ quote: 'Quote', analysis: 'Analysis', janet: 'Janet' });

const STAR = '\u0000';
const BOLD_ON = '\u0001';
const BOLD_OFF = '\u0002';
const ITALIC_ON = '\u0003';
const ITALIC_OFF = '\u0004';

/**
 * @typedef {{ text: string, italic: boolean, bold: boolean }} Run
 * @typedef {{ runs: Run[] } | { br: true }} Token   a word (one or more styled runs) or a line break
 * @typedef {{ words: Token[], caption: Token[] | null, plain: string, spoken: string }} Part
 *   plain = words + caption (for screen readers); spoken = the words alone
 */

/** Paragraphs of tokens, with the same markup rules as formatBlocks/formatInline. */
export function parseRich(value) {
  return String(value ?? '')
    .replace(/\r\n/g, '\n')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map(parseParagraph);
}

function parseParagraph(text) {
  const marked = text
    .replace(/\\\*/g, STAR)
    .replace(/\*\*(.+?)\*\*/gs, `${BOLD_ON}$1${BOLD_OFF}`)
    .replace(/\*(.+?)\*/gs, `${ITALIC_ON}$1${ITALIC_OFF}`);
  const tokens = [];
  let bold = false;
  let italic = false;
  let word = null;
  const flush = () => {
    if (word) tokens.push(word);
    word = null;
  };
  for (const ch of marked) {
    if (ch === BOLD_ON) bold = true;
    else if (ch === BOLD_OFF) bold = false;
    else if (ch === ITALIC_ON) italic = true;
    else if (ch === ITALIC_OFF) italic = false;
    else if (ch === '\n') {
      flush();
      tokens.push({ br: true });
    } else if (/\s/.test(ch)) flush();
    else {
      word ??= { runs: [] };
      let run = word.runs.at(-1);
      if (!run || run.bold !== bold || run.italic !== italic) {
        run = { text: '', bold, italic };
        word.runs.push(run);
      }
      run.text += ch === STAR ? '*' : ch;
    }
  }
  flush();
  return tokens;
}

export const wordText = (token) => (token.br ? '' : token.runs.map((r) => r.text).join(''));
const countWords = (tokens) => tokens.reduce((n, t) => n + (t.br ? 0 : 1), 0);

/** Splits one paragraph into parts of at most `max` words (see the rules above). */
export function splitParagraph(tokens, max = MAX_PART_WORDS) {
  const sentences = [];
  let current = [];
  for (const token of tokens) {
    current.push(token);
    if (!token.br && /[.!?]["'”’)\]]*$/.test(wordText(token)) && !/(\.\.\.|…)["'”’)\]]*$/.test(wordText(token))) {
      sentences.push(current);
      current = [];
    }
  }
  if (current.length) sentences.push(current);

  const parts = [];
  let part = [];
  for (const piece of sentences.flatMap((s) => splitLong(s, max))) {
    if (part.length && countWords(part) + countWords(piece) > max) {
      parts.push(part);
      part = [];
    }
    part.push(...piece);
  }
  if (part.length) parts.push(part);
  return parts.map(trimBreaks).filter((p) => countWords(p) > 0);
}

function splitLong(sentence, max) {
  const total = countWords(sentence);
  if (total <= max) return [sentence];
  const pieces = Math.ceil(total / max);
  const wordAt = []; // token index of the n-th word
  sentence.forEach((t, i) => {
    if (!t.br) wordAt.push(i);
  });
  const cuts = [];
  for (let k = 1; k < pieces; k++) {
    let cut = Math.round((total * k) / pieces); // number of words before the cut
    for (let d = 0; d <= 4; d++) {
      const options = [cut + d, cut - d].filter((n) => n > (cuts.at(-1) ?? 0) && n < total);
      const hit = options.find((n) => /[,;:—–-]["'”’)]*$/.test(wordText(sentence[wordAt[n - 1]])));
      if (hit) {
        cut = hit;
        break;
      }
    }
    cuts.push(cut);
  }
  const result = [];
  let start = 0;
  for (const cut of [...cuts, total]) {
    const from = start === 0 ? 0 : wordAt[start];
    const to = cut === total ? sentence.length : wordAt[cut];
    result.push(sentence.slice(from, to));
    start = cut;
  }
  return result;
}

function trimBreaks(tokens) {
  let a = 0;
  let b = tokens.length;
  while (a < b && tokens[a].br) a++;
  while (b > a && tokens[b - 1].br) b--;
  return tokens.slice(a, b);
}

export function plainText(tokens) {
  return tokens
    .map((t) => (t.br ? '\n' : wordText(t)))
    .join(' ')
    .replace(/ ?\n ?/g, ' ')
    .trim();
}

/** Splits a paragraph's tokens at its line breaks. */
function splitLines(tokens) {
  const lines = [[]];
  for (const token of tokens) {
    if (token.br) lines.push([]);
    else lines.at(-1).push(token);
  }
  return lines.filter((line) => line.length);
}

/** Parts for a piece of text, following the rules above. */
function partsOf(text, kind) {
  const max = kind === 'quote' ? MAX_QUOTE_WORDS : MAX_PART_WORDS;
  const paragraphs = parseRich(text);
  const blocks = kind === 'quote' ? paragraphs : paragraphs.flatMap(splitLines);
  return blocks.flatMap((p) => splitParagraph(p, max)).map((words) => ({ words, caption: null, plain: '' }));
}

/**
 * Where a step's monologue goes: the index in its text right after the
 * "after" sentence, or -1 when the monologue is missing or the sentence does
 * not occur exactly once (npm run validate reports that).
 */
export function monologueCut(step) {
  const m = step?.monologue;
  const text = step?.type === 'quote' ? step?.text : step?.body;
  if (!m || typeof m.after !== 'string' || !m.after.trim() || typeof text !== 'string') return -1;
  const after = m.after.trim();
  const at = text.indexOf(after);
  if (at < 0 || text.indexOf(after, at + 1) >= 0) return -1;
  return at + after.length;
}

/**
 * The script for a narrated step ("quote", "analysis" or "janet").
 * Monologue parts carry `monologue: true` and their own kind/label ("janet").
 * @returns {{ kind: string, label: string, parts: Part[] }}
 */
export function buildScript(step, { sourcesById, dev = false } = {}) {
  const kind = step.type;
  const raw = kind === 'quote' ? step.text : step.body;
  const source = isPlaceholder(raw) ? PLACEHOLDER : raw;
  const cut = source === raw ? monologueCut(step) : -1;
  let parts;
  if (cut >= 0) {
    const lines = (step.monologue.lines ?? []).filter((line) => typeof line === 'string' && line.trim());
    const spoken = lines.flatMap((line) =>
      partsOf(line, 'janet').map((part) => ({ ...part, monologue: true, kind: 'janet', label: KIND_LABELS.janet })),
    );
    parts = [...partsOf(source.slice(0, cut), kind), ...spoken, ...partsOf(source.slice(cut), kind)];
  } else {
    parts = partsOf(source, kind);
  }
  if (parts.length === 0) parts.push({ words: parseRich(PLACEHOLDER)[0], caption: null, plain: '' });

  if (kind === 'quote') {
    const own = parts.filter((p) => !p.monologue);
    const verbatim = isVerbatimQuote(source);
    if (!verbatim) {
      addMark(own[0].words.find((t) => !t.br), '“', 'start');
      addMark(own.at(-1).words.findLast((t) => !t.br), '”', 'end');
    }
    own.at(-1).caption = citation(step, sourcesById, dev, !verbatim);
  }
  for (const part of parts) {
    part.spoken = plainText(part.words);
    part.plain = part.spoken + (part.caption ? ` ${plainText(part.caption)}` : '');
  }
  const backdrop = step.backdrop && typeof step.backdrop === 'object' ? { ...step.backdrop } : null;
  return { kind, label: KIND_LABELS[kind] ?? kind, parts, backdrop };
}

function addMark(word, mark, where) {
  if (!word) return;
  const run = where === 'start' ? word.runs[0] : word.runs.at(-1);
  if (where === 'start') run.text = mark + run.text;
  else run.text += mark;
}

/** True when the quote text brings its own opening quotation mark: it is then shown exactly as written. */
export function isVerbatimQuote(text) {
  return /^\s*["“‘']/.test(String(text ?? ''));
}

/** "— <works-cited entry> · <location>" (the location only when the text has no citation of its own). */
function citation(step, sourcesById, dev, withLocation = true) {
  const source = sourcesById?.get(step.sourceId);
  const location = withLocation ? String(step.location ?? '').trim() : '';
  let entry;
  if (source) entry = parseRich(String(source.mla ?? '').replace(/\s*\n+\s*/g, ' '))[0] ?? [];
  else if (dev) entry = parseRich(`Missing works-cited entry "${step.sourceId}"`)[0];
  else entry = [];
  const mark = (text) => ({ runs: [{ text, italic: false, bold: false }] });
  const caption = entry.length ? [mark('—'), ...entry] : [];
  if (location) caption.push(...(caption.length ? [mark('·')] : []), ...parseRich(location)[0]);
  return caption.length ? caption : null;
}
