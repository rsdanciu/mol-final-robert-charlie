import { PLACEHOLDER } from '../core/config.js';
import { jsonUrl, moduleUrl, quizUrl } from '../core/paths.js';

/**
 * Loads all JSON content from public/json (through BASE_URL).
 *
 * The files are small, so every module and quiz file is fetched up front, in
 * parallel. That lets startup validation check every quote's sourceId against
 * works-cited.json, and every quiz, before the user reaches them.
 *
 * `cache: 'no-cache'` makes the browser revalidate with the server (cheap 304
 * responses), so a new deploy's content is never mixed with stale JSON.
 */
export async function loadContent() {
  const [modulesIndex, worksCited, site] = await Promise.all([
    fetchJson(jsonUrl('modules.json')), // required: failing here stops the app
    fetchJson(jsonUrl('works-cited.json')).catch((err) => {
      console.error(`[content] ${err.message}`);
      return [];
    }),
    fetchJson(jsonUrl('site.json')).catch((err) => {
      console.error(`[content] ${err.message}`);
      return {};
    }),
  ]);

  if (!Array.isArray(modulesIndex)) {
    throw new Error('modules.json must contain an array of modules.');
  }

  const modules = modulesIndex
    .filter((m) => m && typeof m === 'object')
    .map((m) => ({ ...m }))
    .sort(byOrder);

  const quizzesById = new Map();
  await Promise.all(
    modules.map(async (mod) => {
      try {
        const steps = await fetchJson(moduleUrl(mod.file));
        if (Array.isArray(steps)) {
          mod.steps = steps.filter((s) => s && typeof s === 'object').sort(byOrder);
        } else {
          console.error(`[content] Module "${mod.id}": ${mod.file} must contain an array of steps.`);
          mod.steps = [];
        }
      } catch (err) {
        console.error(`[content] Module "${mod.id}": ${err.message}`);
        mod.steps = [];
      }
      await Promise.all(
        mod.steps
          .filter((s) => s.type === 'quiz')
          .map(async ({ quizId }) => {
            try {
              quizzesById.set(quizId, await fetchJson(quizUrl(`${quizId}.json`)));
            } catch (err) {
              console.error(`[content] Quiz "${quizId}": ${err.message}`);
            }
          }),
      );
    }),
  );

  const sources = Array.isArray(worksCited) ? worksCited : [];
  return {
    site: {
      title: PLACEHOLDER,
      subtitle: PLACEHOLDER,
      completionTitle: PLACEHOLDER,
      completionBody: PLACEHOLDER,
      ...(site && typeof site === 'object' ? site : {}),
    },
    modules,
    quizzesById,
    worksCited: sources,
    sourcesById: new Map(sources.map((s) => [s.id, s])),
  };
}

async function fetchJson(url) {
  let res;
  try {
    res = await fetch(url, { cache: 'no-cache' });
  } catch (err) {
    throw new Error(`Network error loading ${url}: ${err.message}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status} loading ${url}`);
  // The dev server answers unknown paths with index.html; report that as "not found".
  if ((res.headers.get('content-type') ?? '').includes('text/html')) {
    throw new Error(`Not found: ${url}`);
  }
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`Invalid JSON in ${url}: ${err.message}`);
  }
}

function byOrder(a, b) {
  return (a?.order ?? 0) - (b?.order ?? 0);
}
