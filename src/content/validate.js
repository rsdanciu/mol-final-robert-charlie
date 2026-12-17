import { STEP_FIELDS, STEP_TYPES } from '../core/config.js';

/**
 * Schema checks for the JSON content. Used in two places:
 *   - the browser at startup (problems go to the console), and
 *   - scripts/validate-content.mjs in Node/CI (problems fail the build).
 * Keep this file free of browser-only and Vite-only APIs.
 *
 * @param {{ modules: any[], worksCited: any[] }} content  modules with `.steps` attached
 * @param {Console} logger
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function validateContent({ modules, worksCited }, logger = console) {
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
  }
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
