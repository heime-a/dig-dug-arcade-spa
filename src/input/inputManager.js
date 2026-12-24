import { DIR } from '../core/constants.js';

const KEY_TO_DIR = {
  ArrowUp: DIR.UP,
  KeyW: DIR.UP,
  ArrowDown: DIR.DOWN,
  KeyS: DIR.DOWN,
  ArrowLeft: DIR.LEFT,
  KeyA: DIR.LEFT,
  ArrowRight: DIR.RIGHT,
  KeyD: DIR.RIGHT,
};

const PUMP_KEYS = new Set(['Space', 'KeyZ', 'KeyJ', 'KeyX', 'ControlLeft', 'ControlRight']);

/**
 * 4-way arcade joystick input resolver with newest-direction priority
 * (so rapid cornering with keyboard/touch never snags or drops turns),
 * plus standard HTML5 Gamepad API polling and virtual touch buttons.
 */
export class InputManager {
  constructor(onUserGesture) {
    this.onUserGesture = onUserGesture;
    this.dirStack = [];
    this.touchDir = DIR.NONE;

    this.pumpHeldKeys = new Set();
    this.touchPumpHeld = false;
    this.prevPumpHeld = false;

    this.pendingStart1 = false;
    this.pendingStart2 = false;
    this.pendingCoin = false;
    this.pendingPause = false;
    this.pendingPumpTap = false;

    this._prevGpButtons = [];
    this._bindKeyboard();
  }

  _bindKeyboard() {
    window.addEventListener('keydown', (e) => {
      // Ignore keyboard shortcuts if user is focused inside a form control
      if (e.target && (e.target.tagName === 'SELECT' || e.target.tagName === 'INPUT')) {
        return;
      }

      if (this.onUserGesture) this.onUserGesture();

      const dir = KEY_TO_DIR[e.code];
      if (dir) {
        e.preventDefault();
        const idx = this.dirStack.indexOf(dir);
        if (idx !== -1) this.dirStack.splice(idx, 1);
        this.dirStack.push(dir);
        return;
      }

      if (PUMP_KEYS.has(e.code)) {
        e.preventDefault();
        if (!this.pumpHeldKeys.has(e.code)) {
          this.pendingPumpTap = true;
        }
        this.pumpHeldKeys.add(e.code);
        return;
      }

      if (e.code === 'Digit1' || e.code === 'Enter') {
        e.preventDefault();
        this.pendingStart1 = true;
      } else if (e.code === 'Digit2') {
        e.preventDefault();
        this.pendingStart2 = true;
      } else if (e.code === 'Digit5') {
        e.preventDefault();
        this.pendingCoin = true;
      } else if (e.code === 'KeyP' || e.code === 'Escape') {
        e.preventDefault();
        this.pendingPause = true;
      }
    });

    window.addEventListener('keyup', (e) => {
      const dir = KEY_TO_DIR[e.code];
      if (dir) {
        const idx = this.dirStack.indexOf(dir);
        if (idx !== -1) this.dirStack.splice(idx, 1);
      }
      if (PUMP_KEYS.has(e.code)) {
        this.pumpHeldKeys.delete(e.code);
      }
    });

    window.addEventListener('blur', () => {
      this.dirStack.length = 0;
      this.pumpHeldKeys.clear();
      this.touchDir = DIR.NONE;
      this.touchPumpHeld = false;
    });
  }

  setTouchDirection(dir) {
    if (this.onUserGesture) this.onUserGesture();
    this.touchDir = dir;
  }

  setTouchPump(held) {
    if (this.onUserGesture) this.onUserGesture();
    if (held && !this.touchPumpHeld) {
      this.pendingPumpTap = true;
    }
    this.touchPumpHeld = held;
  }

  triggerStart(players = 1) {
    if (this.onUserGesture) this.onUserGesture();
    if (players === 2) this.pendingStart2 = true;
    else this.pendingStart1 = true;
  }

  triggerCoin() {
    if (this.onUserGesture) this.onUserGesture();
    this.pendingCoin = true;
  }

  triggerPause() {
    if (this.onUserGesture) this.onUserGesture();
    this.pendingPause = true;
  }

  _pollGamepad() {
    const res = { dir: DIR.NONE, pumpHeld: false, pumpPressed: false, start1: false, coin: false };
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return res;
    const pads = navigator.getGamepads();
    const gp = pads && pads[0];
    if (!gp) return res;

    // 4-way D-pad or analog stick (dominant axis wins)
    const ax = gp.axes[0] || 0;
    const ay = gp.axes[1] || 0;
    if (gp.buttons[12]?.pressed) res.dir = DIR.UP;
    else if (gp.buttons[13]?.pressed) res.dir = DIR.DOWN;
    else if (gp.buttons[14]?.pressed) res.dir = DIR.LEFT;
    else if (gp.buttons[15]?.pressed) res.dir = DIR.RIGHT;
    else if (Math.abs(ax) > 0.45 || Math.abs(ay) > 0.45) {
      if (Math.abs(ax) > Math.abs(ay)) res.dir = ax > 0 ? DIR.RIGHT : DIR.LEFT;
      else res.dir = ay > 0 ? DIR.DOWN : DIR.UP;
    }

    const pumpNow = Boolean(gp.buttons[0]?.pressed || gp.buttons[1]?.pressed || gp.buttons[2]?.pressed);
    const startNow = Boolean(gp.buttons[9]?.pressed);
    const coinNow = Boolean(gp.buttons[8]?.pressed);

    res.pumpHeld = pumpNow;
    res.pumpPressed = pumpNow && !this._prevGpButtons[0];
    res.start1 = startNow && !this._prevGpButtons[9];
    res.coin = coinNow && !this._prevGpButtons[8];

    this._prevGpButtons[0] = pumpNow;
    this._prevGpButtons[9] = startNow;
    this._prevGpButtons[8] = coinNow;
    return res;
  }

  sample() {
    const gp = this._pollGamepad();

    let dir = DIR.NONE;
    if (this.dirStack.length > 0) {
      dir = this.dirStack[this.dirStack.length - 1];
    } else if (this.touchDir !== DIR.NONE) {
      dir = this.touchDir;
    } else if (gp.dir !== DIR.NONE) {
      dir = gp.dir;
    }

    const pumpHeld = this.pumpHeldKeys.size > 0 || this.touchPumpHeld || gp.pumpHeld;
    const pumpPressed = this.pendingPumpTap || gp.pumpPressed || (pumpHeld && !this.prevPumpHeld);
    this.prevPumpHeld = pumpHeld;
    this.pendingPumpTap = false;

    const out = {
      dir,
      pumpHeld,
      pumpPressed,
      start1Pressed: this.pendingStart1 || gp.start1,
      start2Pressed: this.pendingStart2,
      coinPressed: this.pendingCoin || gp.coin,
      pausePressed: this.pendingPause,
    };

    this.pendingStart1 = false;
    this.pendingStart2 = false;
    this.pendingCoin = false;
    this.pendingPause = false;
    return out;
  }
}
