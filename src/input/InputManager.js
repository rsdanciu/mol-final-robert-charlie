import { Emitter } from '../core/emitter.js';

/**
 * INPUT MODULE: the single place where keyboard keys and on-screen buttons
 * become named actions. Game/interaction code never listens for raw keys.
 *
 *   const controls = input.createContext('sword-fight', {
 *     actionName: { keys: ['KeyJ'], label: 'Button text', hint: 'J' },
 *   });
 *   controls.onPress('actionName', (e) => ...);    // e = { action, source, code, time }
 *   controls.onRelease('actionName', (e) => ...);
 *   controls.mountButtons(panelElement);            // on-screen buttons for the same actions
 *   controls.activate();                            // starts receiving input
 *   controls.dispose();                             // removes listeners and buttons
 *
 * Behavior
 *  - Keys are matched by KeyboardEvent.code (physical key position), so a
 *    mapping works the same on every keyboard layout.
 *  - Contexts form a stack. Only the most recently activated context receives
 *    keys, so e.g. an open dialog can block a fight's keys underneath it.
 *  - A press fires once when an action goes from "up" to "down" (key
 *    auto-repeat is ignored); a release fires when every key/pointer holding
 *    it is let go. Losing window focus releases everything (no stuck keys).
 *  - On-screen buttons react on pointerdown (no click delay on touch screens)
 *    and also work from the keyboard (Tab to the button, then Enter/Space).
 *  - Every event has a high-resolution `time` (same clock as performance.now())
 *    so timing windows can be checked: consumePress('action', 300).
 *  - Ctrl/Alt/Meta shortcuts and typing in form fields are never intercepted.
 */
export class InputManager {
  #stack = [];
  #listening = false;

  createContext(name, actions = {}) {
    return new InputContext(this, name, actions);
  }

  get activeContext() {
    return this.#stack[this.#stack.length - 1] ?? null;
  }

  _activate(context) {
    this.#stack = this.#stack.filter((c) => c !== context);
    this.#stack.push(context);
    this.#listen(true);
  }

  _deactivate(context) {
    this.#stack = this.#stack.filter((c) => c !== context);
    context._releaseAll();
    if (this.#stack.length === 0) this.#listen(false);
  }

  #listen(on) {
    if (on === this.#listening) return;
    this.#listening = on;
    const method = on ? 'addEventListener' : 'removeEventListener';
    window[method]('keydown', this.#onKeyDown);
    window[method]('keyup', this.#onKeyUp);
    window[method]('blur', this.#onBlur);
    document[method]('visibilitychange', this.#onBlur);
  }

  #onKeyDown = (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || isTypingTarget(event.target)) return;
    const context = this.activeContext;
    const action = context?._actionForKey(event.code);
    if (!action) return;
    event.preventDefault(); // e.g. stop Space from scrolling or clicking a focused button
    context._keyDown(action, event);
  };

  #onKeyUp = (event) => {
    for (const context of this.#stack) context._keyUp(event);
  };

  #onBlur = () => {
    for (const context of this.#stack) context._releaseAll();
  };
}

export class InputContext extends Emitter {
  active = false;
  enabled = true;
  #manager;
  #keyToAction = new Map();
  #heldKeys = new Map(); // action → Set(code)
  #heldPointers = new Map(); // action → Set(pointerId)
  #lastPress = new Map(); // action → time
  #pressed = new Set(); // actions whose press was emitted and whose release is still owed
  #disabledActions = new Set();
  #buttons = new Map(); // action → Set(button)
  #cleanups = [];

  constructor(manager, name, actions) {
    super();
    this.#manager = manager;
    this.name = name;
    this.actions = {};
    for (const [action, def] of Object.entries(actions)) {
      const keys = [...(def.keys ?? [])];
      this.actions[action] = { keys, label: def.label ?? action, hint: def.hint ?? keyHint(keys[0]) };
      for (const code of keys) {
        if (this.#keyToAction.has(code)) {
          console.warn(`[input] "${name}": key ${code} is mapped to both "${this.#keyToAction.get(code)}" and "${action}".`);
        }
        this.#keyToAction.set(code, action);
      }
      this.#heldKeys.set(action, new Set());
      this.#heldPointers.set(action, new Set());
    }
  }

  // ---- lifecycle -------------------------------------------------------------

  activate() {
    this.#manager._activate(this);
    this.active = true;
    this.#syncButtons();
    return this;
  }

  deactivate() {
    this.#manager._deactivate(this);
    this.active = false;
    this.#syncButtons();
    return this;
  }

  /** Temporarily ignore all input without giving up the top of the stack. */
  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this._releaseAll();
    this.#syncButtons();
  }

  /** Allow or block one action (its on-screen button is disabled too). */
  setActionEnabled(action, enabled) {
    if (enabled) this.#disabledActions.delete(action);
    else {
      this.#disabledActions.add(action);
      this.#forceRelease(action, { source: 'system', time: performance.now() });
    }
    this.#syncButtons();
  }

  isActionEnabled(action) {
    return action in this.actions && !this.#disabledActions.has(action);
  }

  dispose() {
    this.deactivate();
    for (const fn of this.#cleanups) fn();
    this.#cleanups = [];
    this.#buttons.clear();
    this.clear();
  }

  // ---- subscribing / querying -------------------------------------------------

  onPress(action, fn) {
    return this.on(`press:${action}`, fn);
  }

  onRelease(action, fn) {
    return this.on(`release:${action}`, fn);
  }

  /** Any action pressed. */
  onAnyPress(fn) {
    return this.on('press', fn);
  }

  isDown(action) {
    return (this.#heldKeys.get(action)?.size ?? 0) + (this.#heldPointers.get(action)?.size ?? 0) > 0;
  }

  /** True if `action` was pressed within the last `ms` milliseconds. */
  pressedWithin(action, ms, now = performance.now()) {
    const t = this.#lastPress.get(action);
    return t !== undefined && now - t <= ms;
  }

  /** Like pressedWithin, but clears the press so it can only be used once. */
  consumePress(action, ms, now = performance.now()) {
    const hit = this.pressedWithin(action, ms, now);
    if (hit) this.#lastPress.delete(action);
    return hit;
  }

  /** Programmatic press + release (tests, dev tools, demos). */
  trigger(action) {
    const time = performance.now();
    this.#press(action, { source: 'code', time });
    this.#release(action, { source: 'code', time });
  }

  // ---- on-screen buttons -------------------------------------------------------

  /** Creates a button bar for `actions` (default: all) inside `container`. */
  mountButtons(container, { actions = Object.keys(this.actions), className = '' } = {}) {
    const bar = document.createElement('div');
    bar.className = `action-bar ${className}`.trim();
    for (const action of actions) {
      const def = this.actions[action];
      if (!def) {
        console.warn(`[input] "${this.name}": no action "${action}" to make a button for.`);
        continue;
      }
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'glass-btn action-btn';
      button.dataset.action = action;
      const label = document.createElement('span');
      label.className = 'action-btn__label';
      label.textContent = def.label;
      button.append(label);
      if (def.hint) {
        const kbd = document.createElement('kbd');
        kbd.className = 'action-btn__key';
        kbd.textContent = def.hint;
        button.append(kbd);
      }
      bar.append(button);
      this.bindButton(button, action);
    }
    container.append(bar);
    this.#cleanups.push(() => bar.remove());
    return bar;
  }

  /** Makes any existing element act as a button for `action`. */
  bindButton(element, action) {
    const pointers = this.#heldPointers.get(action);
    if (!pointers) throw new Error(`[input] "${this.name}" has no action "${action}".`);
    const down = (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      event.preventDefault();
      element.setPointerCapture?.(event.pointerId);
      const wasDown = this.isDown(action);
      pointers.add(event.pointerId);
      if (!wasDown) this.#press(action, { source: 'pointer', time: event.timeStamp });
    };
    const up = (event) => {
      if (!pointers.delete(event.pointerId)) return;
      if (!this.isDown(action)) this.#release(action, { source: 'pointer', time: event.timeStamp });
    };
    const click = (event) => {
      // detail === 0 means the click came from the keyboard (Enter/Space on a focused button).
      if (event.detail !== 0) return;
      this.#press(action, { source: 'keyboard-button', time: event.timeStamp });
      this.#release(action, { source: 'keyboard-button', time: event.timeStamp });
    };
    const noMenu = (event) => event.preventDefault(); // long-press menu on touch screens
    element.addEventListener('pointerdown', down);
    element.addEventListener('pointerup', up);
    element.addEventListener('pointercancel', up);
    element.addEventListener('lostpointercapture', up);
    element.addEventListener('click', click);
    element.addEventListener('contextmenu', noMenu);
    if (!this.#buttons.has(action)) this.#buttons.set(action, new Set());
    this.#buttons.get(action).add(element);
    this.#syncButtons();
    this.#cleanups.push(() => {
      element.removeEventListener('pointerdown', down);
      element.removeEventListener('pointerup', up);
      element.removeEventListener('pointercancel', up);
      element.removeEventListener('lostpointercapture', up);
      element.removeEventListener('click', click);
      element.removeEventListener('contextmenu', noMenu);
    });
    return element;
  }

  // ---- called by InputManager --------------------------------------------------

  _actionForKey(code) {
    return this.#keyToAction.get(code) ?? null;
  }

  _keyDown(action, event) {
    if (event.repeat) return;
    const keys = this.#heldKeys.get(action);
    const wasDown = this.isDown(action);
    keys.add(event.code);
    if (!wasDown) this.#press(action, { source: 'keyboard', code: event.code, time: event.timeStamp });
  }

  _keyUp(event) {
    const action = this.#keyToAction.get(event.code);
    if (!action) return;
    const keys = this.#heldKeys.get(action);
    if (!keys.delete(event.code)) return;
    if (!this.isDown(action)) this.#release(action, { source: 'keyboard', code: event.code, time: event.timeStamp });
  }

  _releaseAll() {
    const time = performance.now();
    for (const action of Object.keys(this.actions)) this.#forceRelease(action, { source: 'system', time });
  }

  // ---- internals -----------------------------------------------------------------

  #press(action, info) {
    if (!this.active || !this.enabled || !this.isActionEnabled(action)) return;
    this.#lastPress.set(action, info.time);
    this.#pressed.add(action);
    this.#setButtonsActive(action, true);
    const event = { action, context: this.name, ...info };
    this.emit(`press:${action}`, event);
    this.emit('press', event);
  }

  /** Emits a release only for an action whose press was emitted (presses and releases always pair up). */
  #release(action, info) {
    if (!this.#pressed.delete(action)) return;
    this.#setButtonsActive(action, false);
    const event = { action, context: this.name, ...info };
    this.emit(`release:${action}`, event);
    this.emit('release', event);
  }

  #forceRelease(action, info) {
    this.#heldKeys.get(action)?.clear();
    this.#heldPointers.get(action)?.clear();
    this.#release(action, info);
  }

  #setButtonsActive(action, on) {
    for (const button of this.#buttons.get(action) ?? []) button.classList.toggle('is-active', on);
  }

  #syncButtons() {
    for (const [action, buttons] of this.#buttons) {
      const usable = this.active && this.enabled && this.isActionEnabled(action);
      for (const button of buttons) button.disabled = !usable;
    }
  }
}

/** Shared instance: import { input } from './input/InputManager.js'. */
export const input = new InputManager();

const KEY_NAMES = {
  Space: 'Space',
  Enter: 'Enter',
  Escape: 'Esc',
  ShiftLeft: 'Shift',
  ShiftRight: 'Shift',
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
};

/** "KeyJ" → "J", "Digit2" → "2", "ArrowLeft" → "←" */
export function keyHint(code) {
  if (!code) return '';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `Num ${code.slice(6)}`;
  return code;
}

function isTypingTarget(target) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
