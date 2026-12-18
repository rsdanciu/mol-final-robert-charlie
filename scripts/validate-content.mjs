/**
 * Content and video checks. Run with `npm run validate`; the deploy workflow
 * runs it before every build, so a broken reference or an oversized video
 * never reaches GitHub Pages. Errors exit with code 1; warnings do not.
 *
 * Checks
 *  - every JSON file parses; modules, steps and works-cited follow the schema
 *    (same rules the browser uses: src/content/validate.js)
 *  - a module has at most one quiz (its last step), and every quiz file has the required shape
 *  - public/json/interactions/swordfight.json has the sword fight's shape and known clip names
 *  - every quote's sourceId exists in works-cited.json
 *  - every referenced video / poster / captions file exists ([PLACEHOLDER] is skipped)
 *  - every MP4 in public/assets/videos is under 50 MB, H.264, at most 720p (shorter side,
 *    so portrait video works),
 *    and "faststart" (moov box before mdat, so playback starts before the full download)
 *  - the published site stays well under GitHub Pages' 1 GB limit
 */
import { open, readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { swordfightProblems, validateContent } from '../src/content/validate.js';
import { isPlaceholder, PATHS, VIDEO_RULES } from '../src/core/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PUBLIC = path.join(ROOT, 'public');
const SITE_WARN_BYTES = 750_000_000;
const SITE_MAX_BYTES = 1_000_000_000;

const errors = [];
const warnings = [];
const logger = { error: (m) => errors.push(m), warn: (m) => warnings.push(m), info() {}, log() {} };

// ---- JSON ------------------------------------------------------------------------

async function readJson(relative) {
  const shown = `public/${relative}`;
  let text;
  try {
    text = await readFile(path.join(PUBLIC, relative), 'utf8');
  } catch {
    logger.error(`[files] Missing ${shown}`);
    return undefined;
  }
  try {
    return JSON.parse(text.replace(/^﻿/, ''));
  } catch (err) {
    logger.error(`[json] ${shown} is not valid JSON: ${err.message}`);
    return undefined;
  }
}

const modulesIndex = await readJson(`${PATHS.json}modules.json`);
const worksCited = await readJson(`${PATHS.json}works-cited.json`);
await readJson(`${PATHS.json}site.json`);

const quizzesById = new Map();
const modules = Array.isArray(modulesIndex) ? modulesIndex.map((m) => (m && typeof m === 'object' ? { ...m } : m)) : modulesIndex;
if (Array.isArray(modules)) {
  for (const mod of modules) {
    if (!mod || typeof mod !== 'object') continue;
    const steps = typeof mod.file === 'string' ? await readJson(`${PATHS.modules}${mod.file}`) : undefined;
    mod.steps = steps === undefined ? [] : steps;
    if (!Array.isArray(mod.steps)) continue;
    mod.steps.sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0)); // same order as the site
    for (const step of mod.steps) {
      if (step?.type === 'quiz') quizzesById.set(step.quizId, await readJson(`${PATHS.quizzes}${step.quizId}.json`));
    }
  }
  modules.sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0));

  // Module files nobody lists are probably a typo in modules.json.
  const listed = new Set(modules.map((m) => m?.file));
  for (const name of await listFiles(path.join(PUBLIC, PATHS.modules))) {
    if (name.endsWith('.json') && !listed.has(name)) logger.warn(`[files] public/${PATHS.modules}${name} is not listed in modules.json.`);
  }
  for (const name of await listFiles(path.join(PUBLIC, PATHS.quizzes))) {
    if (name.endsWith('.json') && !quizzesById.has(name.slice(0, -5))) logger.warn(`[files] public/${PATHS.quizzes}${name} is not used by any quiz step.`);
  }
}
validateContent({ modules: modules ?? [], worksCited: worksCited ?? [], quizzesById }, logger);

// ---- interaction data files --------------------------------------------------------
const usesSwordfight = (modules ?? []).some((m) => Array.isArray(m?.steps) && m.steps.some((s) => s?.type === 'interaction' && s.interactionId === 'swordfight'));
if (usesSwordfight) {
  const fight = await readJson(`${PATHS.interactions}swordfight.json`);
  if (fight !== undefined) for (const p of swordfightProblems(fight)) logger.error(`[swordfight] public/${PATHS.interactions}swordfight.json ${p}`);
}

// ---- files referenced by video steps -------------------------------------------------

for (const mod of Array.isArray(modules) ? modules : []) {
  for (const step of Array.isArray(mod?.steps) ? mod.steps : []) {
    if (step?.type !== 'video') continue;
    const where = `Step "${mod.id}/${step.id}"`;
    for (const [field, dir, extension] of [
      ['file', PATHS.videos, '.mp4'],
      ['poster', PATHS.posters, null],
      ['captions', PATHS.captions, '.vtt'],
    ]) {
      const value = step[field];
      if (typeof value !== 'string' || isPlaceholder(value)) continue;
      if (/^([a-z]+:)?\/\//i.test(value) || value.startsWith('/') || value.includes('..')) {
        logger.error(`[video] ${where}: "${field}" must be a plain file name inside public/${dir}, not a URL or path.`);
        continue;
      }
      if (extension && !value.toLowerCase().endsWith(extension)) logger.error(`[video] ${where}: "${field}" must be a ${extension} file.`);
      const full = path.join(PUBLIC, dir, value);
      if (!(await isFile(full))) {
        logger.error(`[video] ${where}: ${field} "${value}" was not found in public/${dir}`);
        continue;
      }
      if (field === 'captions') {
        const head = (await readFile(full, 'utf8')).replace(/^﻿/, '').slice(0, 6);
        if (head !== 'WEBVTT') logger.error(`[video] ${where}: captions "${value}" must start with "WEBVTT".`);
      }
    }
  }
}

// ---- every MP4 in the videos folder --------------------------------------------------

const videoDir = path.join(PUBLIC, PATHS.videos);
for (const name of await listFiles(videoDir)) {
  const shown = `public/${PATHS.videos}${name}`;
  if (/\.(mov|webm|mkv|avi|m4v|wmv)$/i.test(name)) logger.warn(`[video] ${shown}: only H.264 .mp4 files are used; convert it (see CLAUDE.md).`);
  if (!/\.mp4$/i.test(name)) continue;
  const { size } = await stat(path.join(videoDir, name));
  if (size >= VIDEO_RULES.maxBytes) logger.error(`[video] ${shown} is ${mb(size)} MB; every video must be under ${mb(VIDEO_RULES.maxBytes)} MB.`);
  const info = await inspectMp4(path.join(videoDir, name));
  if (!info.ok) {
    logger.error(`[video] ${shown} could not be read as an MP4: ${info.reason}.`);
    continue;
  }
  if (!info.h264) logger.error(`[video] ${shown} is not H.264 (found: ${info.codecs.join(', ') || 'no video track'}).`);
  if (Math.min(info.width, info.height) > VIDEO_RULES.maxShortSide) {
    logger.error(`[video] ${shown} is ${info.width}x${info.height}; the maximum is 720p (shorter side at most ${VIDEO_RULES.maxShortSide} px).`);
  }
  if (!info.faststart) {
    logger.error(`[video] ${shown} is not "faststart" (its index is at the end), so playback waits for the whole download. Re-encode with -movflags +faststart.`);
  }
}

// ---- site size budget ----------------------------------------------------------------

const siteBytes = await folderSize(PUBLIC);
if (siteBytes > SITE_MAX_BYTES) logger.error(`[size] public/ is ${mb(siteBytes)} MB; GitHub Pages sites must stay under 1 GB.`);
else if (siteBytes > SITE_WARN_BYTES) logger.warn(`[size] public/ is ${mb(siteBytes)} MB; GitHub Pages allows 1 GB in total.`);

// ---- report --------------------------------------------------------------------------

const inCI = process.env.GITHUB_ACTIONS === 'true';
for (const w of warnings) console.warn(inCI ? `::warning ::${w}` : `warning  ${w}`);
for (const e of errors) console.error(inCI ? `::error ::${e}` : `error    ${e}`);
console.log(`\nContent check: ${errors.length} error(s), ${warnings.length} warning(s). public/ is ${mb(siteBytes)} MB.`);
process.exit(errors.length > 0 ? 1 : 0);

// ---- helpers -------------------------------------------------------------------------

async function listFiles(dir) {
  try {
    const entries = await readdir(dir, { withFileTypes: true });
    return entries.filter((e) => e.isFile() && !e.name.startsWith('.')).map((e) => e.name);
  } catch {
    return [];
  }
}

async function isFile(file) {
  try {
    return (await stat(file)).isFile();
  } catch {
    return false;
  }
}

async function folderSize(dir) {
  let total = 0;
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await folderSize(full);
    else if (entry.isFile()) total += (await stat(full)).size;
  }
  return total;
}

function mb(bytes) {
  return (bytes / 1_000_000).toFixed(1);
}

/**
 * Walks the top-level MP4 boxes (without reading the media data) to find out
 * whether moov comes before mdat, which video codec the sample entries use,
 * and the largest track width/height (from the tkhd boxes).
 */
async function inspectMp4(file) {
  const handle = await open(file, 'r');
  try {
    const { size } = await handle.stat();
    const header = Buffer.alloc(16);
    let offset = 0;
    let moov = null;
    let moovAt = -1;
    let mdatAt = -1;
    while (offset + 8 <= size) {
      const { bytesRead } = await handle.read(header, 0, 16, offset);
      if (bytesRead < 8) break;
      let boxSize = header.readUInt32BE(0);
      const type = header.toString('latin1', 4, 8);
      let headerSize = 8;
      if (boxSize === 1) {
        if (bytesRead < 16) return { ok: false, reason: `truncated "${type}" box` };
        boxSize = Number(header.readBigUInt64BE(8));
        headerSize = 16;
      } else if (boxSize === 0) {
        boxSize = size - offset; // box runs to the end of the file
      }
      if (boxSize < headerSize) return { ok: false, reason: `corrupt "${type}" box at byte ${offset}` };
      if (type === 'moov') {
        if (boxSize > 64_000_000) return { ok: false, reason: 'unexpectedly large moov box' };
        moovAt = offset;
        moov = Buffer.alloc(boxSize - headerSize);
        await handle.read(moov, 0, moov.length, offset + headerSize);
      } else if (type === 'mdat' && mdatAt < 0) {
        mdatAt = offset;
      }
      offset += boxSize;
    }
    if (!moov) return { ok: false, reason: 'no moov box found' };

    const codecs = ['avc1', 'avc3', 'hvc1', 'hev1', 'av01', 'vp09', 'mp4v'].filter((c) => moov.includes(c, 0, 'latin1'));
    let width = 0;
    let height = 0;
    for (let i = moov.indexOf('tkhd', 0, 'latin1'); i >= 4; i = moov.indexOf('tkhd', i + 4, 'latin1')) {
      const end = i - 4 + moov.readUInt32BE(i - 4); // tkhd ends with width, height (16.16 fixed point)
      if (end > moov.length || end < i + 8) continue;
      const w = moov.readUInt32BE(end - 8) / 65536;
      const h = moov.readUInt32BE(end - 4) / 65536;
      if (w > 0 && h > 0) {
        width = Math.max(width, Math.round(w));
        height = Math.max(height, Math.round(h));
      }
    }
    return {
      ok: true,
      faststart: mdatAt < 0 || moovAt < mdatAt,
      codecs,
      h264: codecs.includes('avc1') || codecs.includes('avc3'),
      width,
      height,
    };
  } finally {
    await handle.close();
  }
}
