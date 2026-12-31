// 离线 MP3 固定小池音频管理（零运行时 Web Audio 合成）
// 遵循切后台暂停、回前台恢复、不阻塞首屏、详情音频可按需释放

let bgm = null;
let bgmTried = false;
let bgmShouldPlay = false;
let paused = false;
let muted = false;

const feedSfx = {};
const detailSfx = {};

function createSafeAudio(src, loop = false, volume = 1) {
  try {
    const a = new Audio();
    a.loop = loop;
    try {
      a.volume = volume;
    } catch (_) {}
    const resolved = typeof dy !== 'undefined' && typeof dy.resolveAssetPath === 'function'
      ? dy.resolveAssetPath(src)
      : src;
    a.src = resolved || src;
    return a;
  } catch (err) {
    return null;
  }
}

function safePlay(a) {
  if (!a || muted || paused) return;
  try {
    if (a.currentTime && !a.loop) {
      try {
        a.currentTime = 0;
      } catch (_) {}
    }
    const p = a.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (_) {}
}

function safePause(a) {
  if (!a) return;
  try {
    a.pause();
  } catch (_) {}
}

function safeDestroy(a) {
  if (!a) return;
  try {
    a.pause();
    if (typeof a.destroy === 'function') a.destroy();
    else {
      a.src = '';
    }
  } catch (_) {}
}

export function tryStartBgm() {
  bgmShouldPlay = true;
  if (paused || muted) return;
  if (!bgm) {
    bgm = createSafeAudio('assets/audio/bgm.mp3', true, 0.36);
  }
  if (!bgm) return;
  if (!bgmTried || bgm.paused) {
    bgmTried = true;
    safePlay(bgm);
  }
}

export function setPaused(value) {
  paused = !!value;
  if (paused) {
    safePause(bgm);
  } else if (bgmShouldPlay && !muted && bgm) {
    safePlay(bgm);
  }
}

export function isMuted() {
  return muted;
}

export function toggleMute() {
  muted = !muted;
  if (muted) safePause(bgm);
  else if (bgmShouldPlay) tryStartBgm();
  return muted;
}

export function playFeedSfx(name) {
  if (muted || paused) return;
  const map = {
    tap: 'assets/audio/tap.mp3',
    choice: 'assets/audio/choice.mp3',
  };
  const path = map[name];
  if (!path) return;
  if (!feedSfx[name]) {
    feedSfx[name] = createSafeAudio(path, false, name === 'tap' ? 0.55 : 0.72);
  }
  safePlay(feedSfx[name]);
}

export function playDetailSfx(name) {
  if (muted || paused) return;
  const map = {
    snow: 'detail/assets/audio/snow.mp3',
    cart: 'detail/assets/audio/cart.mp3',
    hoof: 'detail/assets/audio/hoof.mp3',
    edict: 'detail/assets/audio/edict.mp3',
    chime: 'detail/assets/audio/chime.mp3',
  };
  const volumes = {
    snow: 0.65,
    cart: 0.74,
    hoof: 0.78,
    edict: 0.78,
    chime: 0.65,
  };
  const path = map[name];
  if (!path) return;
  if (!detailSfx[name]) {
    detailSfx[name] = createSafeAudio(path, false, volumes[name] || 0.65);
  }
  safePlay(detailSfx[name]);
}

export function disposeDetailAudio() {
  Object.keys(detailSfx).forEach((k) => {
    safeDestroy(detailSfx[k]);
    delete detailSfx[k];
  });
}

export function disposeAllAudio() {
  disposeDetailAudio();
  Object.keys(feedSfx).forEach((k) => {
    safeDestroy(feedSfx[k]);
    delete feedSfx[k];
  });
  safeDestroy(bgm);
  bgm = null;
  bgmTried = false;
  bgmShouldPlay = false;
}
