import { TICK_DT, DIR } from './core/constants.js';
import { GameMachine } from './core/gameMachine.js';
import { ArcadeRenderer } from './render/renderer.js';
import { SoundEngine } from './audio/soundEngine.js';
import { InputManager } from './input/inputManager.js';
import { loadDips, saveDips } from './ui/dipStorage.js';

const canvas = document.getElementById('game-canvas');
const screenFrame = document.getElementById('crt-frame');

const dips = loadDips();
const machine = new GameMachine(dips);
const renderer = new ArcadeRenderer(canvas);
const sound = new SoundEngine();

const input = new InputManager(() => {
  sound.unlock();
});

// Expose clean debug / review handle on window for automated QA & inspection
window.__DIGDUG__ = {
  machine,
  renderer,
  sound,
  input,
  jumpToRound(roundNum) {
    if (!machine.players[0]) machine.startGame(1);
    machine.players[machine.activePlayerIdx].loadRound(roundNum, false);
    machine.state = 'PLAYING';
  },
};

// Apply CRT filter class
function applyCrtMode(mode) {
  screenFrame.dataset.crt = mode || 'subtle';
}
applyCrtMode(dips.crtMode);

// Wire cabinet top/side controls
const btn1P = document.getElementById('btn-1p');
const btn2P = document.getElementById('btn-2p');
const btnCoin = document.getElementById('btn-coin');
const btnPause = document.getElementById('btn-pause');
const btnMute = document.getElementById('btn-mute');
const btnDips = document.getElementById('btn-dips');
const btnCloseDips = document.getElementById('btn-close-dips');
const dipDrawer = document.getElementById('dip-drawer');
const dipBackdrop = document.getElementById('dip-backdrop');
const volumeSlider = document.getElementById('vol-slider');

let muted = false;

btn1P.addEventListener('click', () => input.triggerStart(1));
btn2P.addEventListener('click', () => input.triggerStart(2));
btnCoin.addEventListener('click', () => input.triggerCoin());
btnPause.addEventListener('click', () => input.triggerPause());

btnMute.addEventListener('click', () => {
  sound.unlock();
  muted = !muted;
  sound.setMuted(muted);
  btnMute.textContent = muted ? 'SOUND: OFF' : 'SOUND: ON';
  btnMute.setAttribute('aria-pressed', String(muted));
});

volumeSlider.addEventListener('input', () => {
  sound.unlock();
  sound.setVolume(Number(volumeSlider.value) / 100);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyM') {
    btnMute.click();
  }
});

// DIP Switch Drawer controls
function openDips() {
  dipDrawer.classList.add('open');
  dipBackdrop.classList.add('open');
  dipDrawer.setAttribute('aria-hidden', 'false');
}
function closeDips() {
  dipDrawer.classList.remove('open');
  dipBackdrop.classList.remove('open');
  dipDrawer.setAttribute('aria-hidden', 'true');
}
btnDips.addEventListener('click', openDips);
btnCloseDips.addEventListener('click', closeDips);
dipBackdrop.addEventListener('click', closeDips);

const dipLives = document.getElementById('dip-lives');
const dipDifficulty = document.getElementById('dip-difficulty');
const dipBonus = document.getElementById('dip-bonus');
const dipCoinMode = document.getElementById('dip-coin-mode');
const dipCrt = document.getElementById('dip-crt');
const dipR256 = document.getElementById('dip-r256');

// Hydrate DIP UI
dipLives.value = String(dips.startingLives);
dipDifficulty.value = dips.difficulty;
dipBonus.value = dips.bonusLifePreset;
dipCoinMode.value = dips.freePlay ? 'free' : 'coin';
dipCrt.value = dips.crtMode;
dipR256.checked = Boolean(dips.round256Bug);

function syncDipChange() {
  const next = {
    startingLives: Number(dipLives.value),
    difficulty: dipDifficulty.value,
    bonusLifePreset: dipBonus.value,
    freePlay: dipCoinMode.value === 'free',
    crtMode: dipCrt.value,
    round256Bug: dipR256.checked,
  };
  machine.setDips(next);
  saveDips(next);
  applyCrtMode(next.crtMode);
  btnCoin.hidden = next.freePlay;
}
btnCoin.hidden = dips.freePlay;

[dipLives, dipDifficulty, dipBonus, dipCoinMode, dipCrt, dipR256].forEach((el) => {
  el.addEventListener('change', syncDipChange);
});

// Service / Test Mode controls inside DIP drawer
function jumpServiceRound(roundNum) {
  sound.unlock();
  window.__DIGDUG__.jumpToRound(roundNum);
  const w = machine.getActiveWorld();
  if (w && w.lives < 3) w.lives = 3;
  closeDips();
}
document.getElementById('svc-r1')?.addEventListener('click', () => jumpServiceRound(1));
document.getElementById('svc-r5')?.addEventListener('click', () => jumpServiceRound(5));
document.getElementById('svc-r9')?.addEventListener('click', () => jumpServiceRound(9));
document.getElementById('svc-r16')?.addEventListener('click', () => jumpServiceRound(16));
document.getElementById('svc-veg')?.addEventListener('click', () => {
  sound.unlock();
  const w = machine.getActiveWorld();
  if (w) {
    w.spawnBonusVegetable();
    sound.triggerTestCue('veggie_spawn');
  }
  closeDips();
});
document.getElementById('svc-sfx')?.addEventListener('click', () => {
  sound.triggerTestCue('game_start');
});

// Touch / mobile D-pad + Pump button
function bindHoldButton(el, onDown, onUp) {
  const start = (e) => {
    e.preventDefault();
    el.classList.add('active');
    onDown();
  };
  const end = (e) => {
    e.preventDefault();
    el.classList.remove('active');
    onUp();
  };
  el.addEventListener('pointerdown', start);
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('pointerleave', end);
}

const touchDirMap = [
  ['touch-up', DIR.UP],
  ['touch-down', DIR.DOWN],
  ['touch-left', DIR.LEFT],
  ['touch-right', DIR.RIGHT],
];
for (const [id, dir] of touchDirMap) {
  const el = document.getElementById(id);
  if (el) {
    bindHoldButton(
      el,
      () => input.setTouchDirection(dir),
      () => input.setTouchDirection(DIR.NONE)
    );
  }
}
const touchPump = document.getElementById('touch-pump');
if (touchPump) {
  bindHoldButton(
    touchPump,
    () => input.setTouchPump(true),
    () => input.setTouchPump(false)
  );
}

// Fixed-timestep 60.606 Hz accumulator loop (prevents physics drift on 120Hz/144Hz monitors)
let lastTime = performance.now();
let accumulator = 0;

function frame(now) {
  const elapsed = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  accumulator += elapsed;

  let steps = 0;
  while (accumulator >= TICK_DT && steps < 4) {
    const sampled = input.sample();
    machine.tick(sampled);
    const events = machine.consumeEvents();
    sound.update(machine, events);
    accumulator -= TICK_DT;
    steps++;
  }

  renderer.render(machine);
  requestAnimationFrame(frame);
}

renderer.render(machine);
requestAnimationFrame(frame);
