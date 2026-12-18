import { BACKDROP_IDS, NARRATED_TYPES, QUIZ_RULES, STEP_FIELDS, STEP_TYPES, SWORDFIGHT } from '../core/config.js';
import { monologueCut } from '../narration/script.js';

/**
 * Schema checks for the JSON content. Used in two places:
 *   - the browser at startup (problems go to the console), and
 *   - scripts/validate-content.mjs in Node/CI (problems fail the build).
 * Keep this file free of browser-only and Vite-only APIs.
 *
 * @param {{ modules: any[], worksCited: any[], quizzesById: Map<string, any> }} content  modules with `.steps` attached
 * @param {Console} logger
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function validateContent({ modules, worksCited, quizzesById }, logger = console) {
  const errors = [];
  const warnings = [];
  const error = (msg, tag = 'content') => {
    errors.push(msg);
    logger.error(`[${tag}] ${msg}`);
  };
  const warn = (msg) => {
    warnings.push(msg);
    logger.warn(`[content] ${msg}`);
  };

  // ---- works-cited.json -------------------------------------------------
  const sourceIds = new Set();
  if (!Array.isArray(worksCited)) {
    error('works-cited.json must be an array of { "id", "mla" } entries.');
  } else {
    worksCited.forEach((source, i) => {
      if (!source || typeof source.id !== 'string' || !source.id.trim()) {
        error(`works-cited.json entry #${i + 1} has no "id".`);
        return;
      }
      if (sourceIds.has(source.id)) error(`works-cited.json repeats the id "${source.id}".`);
      sourceIds.add(source.id);
      if (typeof source.mla !== 'string') error(`works-cited.json entry "${source.id}" needs an "mla" string.`);
    });
  }

  // ---- modules.json + modules/<id>.json ---------------------------------
  if (!Array.isArray(modules)) {
    error('modules.json must be an array of modules.');
    return { errors, warnings };
  }

  const moduleIds = new Set();
  const moduleOrders = new Set();
  for (const mod of modules) {
    const where = `Module "${mod?.id ?? '?'}"`;
    if (!mod || typeof mod.id !== 'string' || !mod.id.trim()) {
      error('modules.json has a module without an "id".');
      continue;
    }
    if (moduleIds.has(mod.id)) error(`modules.json repeats the module id "${mod.id}".`);
    moduleIds.add(mod.id);
    if (typeof mod.title !== 'string') error(`${where} needs a "title" string.`);
    if (!Number.isFinite(mod.order)) error(`${where} needs a numeric "order".`);
    else if (moduleOrders.has(mod.order)) error(`${where} repeats order ${mod.order}.`);
    moduleOrders.add(mod.order);
    if (typeof mod.file !== 'string' || !mod.file.endsWith('.json')) {
      error(`${where} needs a "file" ending in .json (its file in public/json/modules/).`);
    } else if (mod.file !== `${mod.id}.json`) {
      warn(`${where}: file "${mod.file}" does not follow the modules/<id>.json convention.`);
    }
    validateSteps(mod, error, warn);
    validateSegments(mod, error, warn);
    validateModuleQuiz(mod, quizzesById, error);
  }

  // ---- every quote must cite a works-cited entry -------------------------
  for (const mod of modules) {
    if (!Array.isArray(mod?.steps)) continue;
    for (const step of mod.steps) {
      if (step?.type !== 'quote' || sourceIds.has(step.sourceId)) continue;
      error(
        `Quote "${mod.id}/${step.id}" (module order ${mod.order}, step order ${step.order}) ` +
          `has sourceId "${step.sourceId}", which has no match in works-cited.json. ` +
          `Quote text: "${preview(step.text)}"`,
        'works-cited',
      );
    }
  }

  return { errors, warnings };
}

function validateSteps(mod, error, warn) {
  if (!Array.isArray(mod.steps)) {
    error(`Module "${mod.id}": ${mod.file} must contain an array of steps.`);
    return;
  }
  if (mod.steps.length === 0) warn(`Module "${mod.id}" has no steps.`);

  const ids = new Set();
  const orders = new Set();
  for (const step of mod.steps) {
    if (!step || typeof step !== 'object') {
      error(`Module "${mod.id}" has a step that is not an object.`);
      continue;
    }
    const where = `Step "${mod.id}/${step.id ?? '?'}"`;
    if (typeof step.id !== 'string' || !step.id.trim()) error(`${where} needs an "id".`);
    else if (ids.has(step.id)) error(`${where}: the id is used twice in module "${mod.id}".`);
    ids.add(step.id);
    if (!Number.isFinite(step.order)) error(`${where} needs a numeric "order".`);
    else if (orders.has(step.order)) error(`${where} repeats order ${step.order}.`);
    orders.add(step.order);

    if (!STEP_TYPES.includes(step.type)) {
      error(`${where} has unknown type "${step.type}". Allowed: ${STEP_TYPES.join(', ')}.`);
      continue;
    }
    for (const field of STEP_FIELDS[step.type]) {
      if (!(field in step)) {
        error(`${where} (${step.type}) is missing "${field}".`);
        continue;
      }
      const value = step[field];
      if (field === 'mustWatch') {
        if (typeof value !== 'boolean') error(`${where}: "mustWatch" must be true or false.`);
      } else if (field === 'location') {
        if (typeof value !== 'string' && typeof value !== 'number') {
          error(`${where}: "location" must be a page number or a timestamp string.`);
        }
      } else if (typeof value !== 'string') {
        error(`${where}: "${field}" must be a string.`);
      }
    }
    validateNarrationExtras(step, where, error);
  }
}

/** The optional "monologue" and "backdrop" fields (see NARRATED_TYPES in config.js). */
function validateNarrationExtras(step, where, error) {
  for (const field of ['monologue', 'backdrop']) {
    if (field in step && !NARRATED_TYPES.includes(step.type)) {
      error(`${where}: "${field}" only works on ${NARRATED_TYPES.join(', ')} steps.`);
    }
  }
  if ('monologue' in step && NARRATED_TYPES.includes(step.type)) {
    const m = step.monologue;
    const isText = (v) => typeof v === 'string' && v.trim() !== '';
    if (!m || typeof m !== 'object' || !isText(m.after) || !Array.isArray(m.lines) || m.lines.length === 0 || !m.lines.every(isText)) {
      error(`${where}: "monologue" must be { "after": "<a sentence of the text>", "lines": ["...", ...] }.`);
    } else if (monologueCut(step) < 0) {
      error(`${where}: "monologue.after" must appear exactly once in the step's text: "${preview(m.after)}"`);
    }
  }
  if ('backdrop' in step && NARRATED_TYPES.includes(step.type)) {
    const b = step.backdrop;
    if (!b || typeof b !== 'object' || !BACKDROP_IDS.includes(b.id)) {
      error(`${where}: "backdrop" needs an "id" from: ${BACKDROP_IDS.join(', ')}.`);
    } else if ('speech' in b && typeof b.speech !== 'string') {
      error(`${where}: "backdrop.speech" must be a string.`);
    }
  }
}

/**
 * Segments: an interview clip, then one or more quotes, then the analysis, as
 * consecutive steps (video, quote, [quote...], analysis). A module may have
 * any number of segments; they are found by their step types, so adding one
 * only means adding its steps. A video right after a text step (an intro
 * clip) stands on its own, and an analysis may follow an analysis (a
 * conclusion after the last segment). Since prompt 10 no clip has to be watched to the
 * end ("mustWatch" is the authors' choice per video).
 */
function validateSegments(mod, error, warn) {
  if (!Array.isArray(mod.steps)) return;
  const typeAt = (i) => mod.steps[i]?.type;
  mod.steps.forEach((step, i) => {
    const where = `Step "${mod.id}/${step?.id}"`;
    // An analysis may also follow another analysis (a conclusion after the last segment).
    if (step?.type === 'analysis' && typeAt(i - 1) !== 'analysis') {
      let j = i - 1;
      while (typeAt(j) === 'quote') j--;
      if (j === i - 1 || typeAt(j) !== 'video') {
        error(`${where}: an analysis must come right after a video and its quote(s) (segment order: video, quote(s), analysis).`);
      }
    }
    if (step?.type !== 'video') return;
    let j = i + 1;
    while (typeAt(j) === 'quote') j++;
    if ((j === i + 1 || typeAt(j) !== 'analysis') && typeAt(i - 1) !== 'text') {
      warn(`${where}: this video is not followed by quote(s) and an analysis, so it does not form a segment.`);
    }
  });
}

/**
 * A module has at most one quiz, stored in quizzes/<moduleId>.json, and it is
 * the module's last step. (Modules 1 and 2 end with one; since prompt 12
 * Module 3 ends with a conclusion instead.)
 */
function validateModuleQuiz(mod, quizzesById, error) {
  if (!Array.isArray(mod.steps)) return;
  const quizSteps = mod.steps.filter((s) => s?.type === 'quiz');
  if (quizSteps.length > 1 || (quizSteps.length === 1 && mod.steps.at(-1)?.type !== 'quiz')) {
    error(`Module "${mod.id}" may have only one quiz, and it must be its last step.`);
  }
  for (const step of quizSteps) {
    const where = `Step "${mod.id}/${step.id}"`;
    if (step.quizId !== mod.id) error(`${where}: "quizId" must be the module id "${mod.id}" (found "${step.quizId}").`);
    for (const problem of quizProblems(quizzesById?.get(step.quizId))) {
      error(`${where}: quizzes/${step.quizId}.json ${problem}`);
    }
  }
}

/** Everything wrong with one quiz file; empty when the quiz can be used. */
export function quizProblems(quiz) {
  if (!quiz || typeof quiz !== 'object' || !Array.isArray(quiz.questions)) {
    return ['is missing or is not an object with "passScore" and a "questions" array.'];
  }
  const problems = [];
  const { questions, passScore } = quiz;
  if (questions.length !== QUIZ_RULES.questions) {
    problems.push(`must have exactly ${QUIZ_RULES.questions} questions (found ${questions.length}).`);
  }
  if (!Number.isInteger(passScore) || passScore < 1 || passScore > QUIZ_RULES.questions) {
    problems.push(`needs a whole-number "passScore" from 1 to ${QUIZ_RULES.questions}.`);
  }
  const isText = (value) => typeof value === 'string' && value.trim() !== '';
  const ids = new Set();
  questions.forEach((q, i) => {
    const name = `question #${i + 1}`;
    if (!isText(q?.id)) problems.push(`${name} needs an "id".`);
    else if (ids.has(q.id)) problems.push(`${name} repeats the id "${q.id}".`);
    ids.add(q?.id);
    if (!isText(q?.question)) problems.push(`${name} needs a "question" string.`);
    const count = Array.isArray(q?.choices) ? q.choices.length : 0;
    if (count < QUIZ_RULES.minChoices || count > QUIZ_RULES.maxChoices || !q.choices.every(isText)) {
      problems.push(`${name} needs ${QUIZ_RULES.minChoices} to ${QUIZ_RULES.maxChoices} "choices" strings.`);
    }
    if (!Number.isInteger(q?.correctIndex) || q.correctIndex < 0 || q.correctIndex >= Math.max(count, 1)) {
      problems.push(`${name} needs a "correctIndex" from 0 to ${Math.max(count, 1) - 1} (0 = first choice).`);
    }
  });
  return problems;
}

/**
 * Everything wrong with public/json/interactions/swordfight.json; empty when it can be used.
 * Shape: { characters: { love|power: { name, colors: { top, bottom, accent }, scale } },
 *          beats: [{ id, buttonLabel, caption, loveClip, powerClip }] } in order.
 * A clip field is one clip name or a list of names played in order.
 */
export function swordfightProblems(data) {
  const problems = [];
  const isText = (v) => typeof v === 'string' && v.trim() !== '';
  if (!data || typeof data !== 'object') return ['must be an object with "characters" and "beats".'];
  for (const id of SWORDFIGHT.characters) {
    const c = data.characters?.[id];
    if (!c || typeof c !== 'object') {
      problems.push(`needs characters.${id}.`);
      continue;
    }
    if (!isText(c.name)) problems.push(`characters.${id} needs a "name".`);
    if (!c.colors || !['top', 'bottom', 'accent'].every((k) => isText(c.colors[k]))) {
      problems.push(`characters.${id} needs "colors" with "top", "bottom" and "accent".`);
    }
    if (typeof c.scale !== 'number' || !(c.scale > 0)) problems.push(`characters.${id} needs a positive number "scale".`);
  }
  if (!Array.isArray(data.beats) || data.beats.length === 0) return [...problems, 'needs a non-empty "beats" array.'];
  const ids = new Set();
  data.beats.forEach((beat, i) => {
    const name = `beat #${i + 1}`;
    if (!isText(beat?.id)) problems.push(`${name} needs an "id".`);
    else if (ids.has(beat.id)) problems.push(`${name} repeats the id "${beat.id}".`);
    ids.add(beat?.id);
    if (!isText(beat?.buttonLabel)) problems.push(`${name} needs a "buttonLabel".`);
    if (typeof beat?.caption !== 'string') problems.push(`${name} needs a "caption" string.`);
    for (const field of ['loveClip', 'powerClip']) {
      const clips = [].concat(beat?.[field] ?? []);
      if (clips.length === 0 || !clips.every((c) => SWORDFIGHT.clips.includes(c))) {
        problems.push(`${name}: "${field}" must be a clip name (or a list of them) from: ${SWORDFIGHT.clips.join(', ')}.`);
      }
    }
  });
  return problems;
}

/** Registered animation / interaction ids (browser only: the registries import Three.js). */
export function validateRegistrations(modules, { hasAnimation, hasInteraction }, logger = console) {
  const errors = [];
  for (const mod of modules) {
    for (const step of mod.steps ?? []) {
      let msg = null;
      if (step.type === 'animation' && !hasAnimation(step.animationId)) {
        msg = `Step "${mod.id}/${step.id}" uses animationId "${step.animationId}", which is not registered in src/scenes/index.js.`;
      } else if (step.type === 'interaction' && !hasInteraction(step.interactionId)) {
        msg = `Step "${mod.id}/${step.id}" uses interactionId "${step.interactionId}", which is not registered in src/scenes/index.js.`;
      }
      if (msg) {
        errors.push(msg);
        logger.error(`[content] ${msg}`);
      }
    }
  }
  return errors;
}

function preview(text) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  return s.length > 80 ? `${s.slice(0, 77)}...` : s;
}
