/// <reference path="./.dy/dy.d.ts" />
// 《卖炭翁：长安风雪行》主入口
// 双场景切换（Feed 仅单击 / 详情支持滑屏扫雪）、安全区监听、云存档、离线 MP3 BGM、内存告警清理与首屏就绪

import { disposeAllAudio, setPaused as setAudioPaused, tryStartBgm } from './audio.js';
import { createCloudProgress } from './cloud-progress.js';
import { createLayerCache, screen as canvas } from './layer-cache.js';
import { pointerToCanvasUV } from './pointer-coordinates.js';
import {
  centeredBand,
  drawFittedText,
  isPointInteractive,
  placeCenteredHitbox,
  resolveSafeRegions,
  safeBox,
} from './safe-layout.js';
import { createScene as createFeedScene } from './scenes/feed.js';
import {
  TITLE,
  bindCloudChanged,
  getArchiveSnapshot,
  restoreArchiveSnapshot,
} from './story-core.js';

const ready = dy.deferFeedReady();
const requestDetail = () => dy.enterDetail();

const W = 720;
const H = 1560;
const MIN_HIT = 88;
const MAX_CANVAS_PIXELS = 2400000;
const DESIGN_BOUNDS = { left: 0, top: 0, right: W, bottom: H };

const view = { dpr: 0, scale: 1, ox: 0, oy: 0 };

function applyCanvasSize() {
  const area = Math.max(1, window.innerWidth * window.innerHeight);
  const nextDpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_CANVAS_PIXELS / area));
  const nextW = Math.max(1, Math.round(window.innerWidth * nextDpr));
  const nextH = Math.max(1, Math.round(window.innerHeight * nextDpr));
  if (view.dpr === nextDpr && canvas.width === nextW && canvas.height === nextH) return false;
  view.dpr = nextDpr;
  if (canvas.width !== nextW) canvas.width = nextW;
  if (canvas.height !== nextH) canvas.height = nextH;
  view.scale = Math.min(canvas.width / W, canvas.height / H);
  view.ox = (canvas.width - W * view.scale) / 2;
  view.oy = (canvas.height - H * view.scale) / 2;
  return true;
}

applyCanvasSize();
const ctx = canvas.getContext('2d');
let snapshot = null;
let lastSnapshot = undefined;
let wanted = 'feed';
let regions = null;
let box = null;
let font = 'sans-serif';

function toDesign(x, y) {
  return { x: (x * view.dpr - view.ox) / view.scale, y: (y * view.dpr - view.oy) / view.scale };
}

function pointerToDesign(e) {
  const point = pointerToCanvasUV(e);
  if (!point) return null;
  return { x: (point.x * canvas.width - view.ox) / view.scale, y: (point.y * canvas.height - view.oy) / view.scale };
}

function designRect(rect) {
  const a = toDesign(rect.left, rect.top);
  const b = toDesign(rect.right, rect.bottom);
  return { left: a.x, top: a.y, right: b.x, bottom: b.y };
}

function viewportDesignRect() {
  return {
    left: -view.ox / view.scale,
    top: -view.oy / view.scale,
    right: (canvas.width - view.ox) / view.scale,
    bottom: (canvas.height - view.oy) / view.scale,
  };
}

function safeLayoutOptions() {
  return { transformRect: designRect, fallbackBounds: DESIGN_BOUNDS };
}

function computeRegions(scene = wanted) {
  return resolveSafeRegions(viewportDesignRect(), snapshot, scene, safeLayoutOptions());
}

function layoutBox(resolved = regions, scene = wanted) {
  return safeBox(resolved || computeRegions(scene), snapshot, scene, {
    ...safeLayoutOptions(),
    minWidth: MIN_HIT * 2,
    minHeight: MIN_HIT * 3,
  });
}

// 云存档
const cloud = createCloudProgress(getArchiveSnapshot, (data) => {
  restoreArchiveSnapshot(data);
  scheduleFrame();
});
bindCloudChanged(() => cloud.changed());

const vibrateShort = navigator.platform === 'web' ? null : dy.vibrateShort;
let lastVibrateAt = 0;

const app = {
  title: TITLE,
  W,
  H,
  canvas,
  ctx,
  selfDrawnDetail: requestDetail !== null,
  createLayerCache,
  get dpr() { return view.dpr || 1; },
  get font() { return font; },
  get box() { return box; },
  get safe() { return (regions || computeRegions(wanted)).safe; },
  centeredBand(yTop, yBottom) {
    return centeredBand(yTop, yBottom, regions || computeRegions(wanted));
  },
  placeCenteredHitbox(spec) {
    return placeCenteredHitbox(
      { minHeight: MIN_HIT, ...spec, hardMinWidth: spec.hardMinWidth ?? spec.minWidth ?? MIN_HIT },
      regions || computeRegions(wanted)
    );
  },
  drawFittedText(targetCtx, text, opts = {}) {
    if (!targetCtx) return null;
    if (opts.color) targetCtx.fillStyle = opts.color;
    return drawFittedText.call(
      { ctx: targetCtx },
      text,
      opts.x ?? 0,
      opts.y ?? 0,
      opts.maxWidth ?? 200,
      opts.maxHeight ?? 60,
      opts
    );
  },
  isPointInteractive(point, options) {
    return isPointInteractive(point, regions || computeRegions(wanted), snapshot, wanted, options);
  },
  invalidate: scheduleFrame,
  applyDesignTransform(target = ctx) {
    target.setTransform(view.scale, 0, 0, view.scale, view.ox, view.oy);
  },
  vibrate() {
    if (typeof vibrateShort !== 'function') return;
    const now = performance.now();
    if (now - lastVibrateAt < 70) return;
    lastVibrateAt = now;
    vibrateShort({});
  },
};

function loadDetailModule() {
  return import('./scenes/detail.js');
}

const loaded = { feed: createFeedScene };
let active = null;
let activeName = '';
let switching = null;
let loadFailed = false;
let readyCalled = false;
let detailPreloaded = false;
let paused = true;
let disposed = false;
let last = 0;
let frameId = null;

function prefetchDetailIfFeed() {
  if (detailPreloaded || paused || activeName !== 'feed' || wanted !== 'feed') return;
  detailPreloaded = true;
  loadDetailModule().catch((err) => {
    detailPreloaded = false;
    console.warn('[scene] 详情分包预加载失败', err);
  });
}

function render() {
  if (paused) return;
  if (active) {
    active.render();
  } else {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#c8d7e4';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (wanted !== 'detail' || activeName === wanted || !box) return;
  app.applyDesignTransform();
  ctx.fillStyle = 'rgba(20, 30, 42, 0.85)';
  ctx.fillRect(box.left, box.bottom - MIN_HIT, box.right - box.left, MIN_HIT);
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `28px ${font}`;
  ctx.fillText(
    loadFailed ? '详情加载失败，点此重试' : '正在加载长安风雪…',
    (box.left + box.right) / 2,
    box.bottom - MIN_HIT / 2
  );
}

function markReady() {
  if (readyCalled || paused || !active || activeName !== wanted || !box) return;
  readyCalled = true;
  ready();
  setTimeout(() => {
    if (disposed) return;
    void cloud.start();
    tryStartBgm();
    loadFont().catch((err) => console.warn('[font] 中文字体加载失败', err));
    (window.requestIdleCallback || setTimeout)(prefetchDetailIfFeed);
  }, 0);
}

function switchScene(name) {
  const sceneChanged = name !== wanted;
  if (sceneChanged) {
    active?.cancelPress?.();
    loadFailed = false;
    scheduleFrame();
  }
  wanted = name;
  if (sceneChanged || !regions) {
    regions = computeRegions(wanted);
    box = layoutBox(regions, wanted);
  }
  if (switching || name === activeName || loadFailed) return;
  if (loaded[name]) {
    const leavingDetail = activeName === 'detail' && name !== 'detail';
    if (active) active.unmount();
    if (leavingDetail && typeof dy.triggerGC === 'function') dy.triggerGC();
    active = loaded[name]();
    activeName = name;
    active.mount(app);
    render();
    markReady();
    scheduleFrame();
    return;
  }
  if (active && activeName !== name) {
    const leavingDetail = activeName === 'detail';
    active.unmount();
    if (leavingDetail && typeof dy.triggerGC === 'function') dy.triggerGC();
    active = null;
    activeName = '';
    render();
  }
  switching = loadDetailModule()
    .then(async (mod) => {
      if (disposed) return;
      if (mod.prepareScene) await mod.prepareScene();
      loaded[name] = mod.createScene;
    })
    .catch((err) => {
      console.warn('[scene] 加载失败', name, err);
      if (wanted === name) {
        loadFailed = true;
        scheduleFrame();
      }
    })
    .then(() => {
      switching = null;
      if (!disposed) switchScene(wanted);
    });
}

function relayout(sizeChanged) {
  const snapshotChanged = snapshot !== lastSnapshot;
  const nextRegions = computeRegions(wanted);
  const nextBox = layoutBox(nextRegions, wanted);
  const sameBox = nextBox === box || (nextBox && box &&
    nextBox.left === box.left && nextBox.top === box.top &&
    nextBox.right === box.right && nextBox.bottom === box.bottom);
  regions = nextRegions;
  lastSnapshot = snapshot;
  if (!sizeChanged && !snapshotChanged && sameBox) return;
  box = nextBox;
  if (active && typeof active.onLayout === 'function') active.onLayout(sizeChanged);
  if (active) {
    render();
    markReady();
  }
}

function resize() {
  const sizeChanged = applyCanvasSize();
  if (!safeAreaSub?.supportsChanges) snapshot = dy.refreshSafeArea();
  relayout(sizeChanged);
}

let enteringDetail = false;
['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((type) => {
  canvas.addEventListener(type, (e) => {
    const point = pointerToDesign(e);
    if (paused || !point) return;
    if (type === 'pointerdown') tryStartBgm();
    if (loadFailed && wanted === 'detail' && box && type === 'pointerup' &&
      point.x >= box.left && point.x <= box.right && point.y >= box.bottom - MIN_HIT && point.y <= box.bottom) {
      loadFailed = false;
      switchScene(wanted);
      scheduleFrame();
    } else if (active && activeName === wanted) {
      const action = active.onPointer(type, point, e);
      if (activeName === 'feed' && action === 'enter-detail' && requestDetail && !enteringDetail) {
        enteringDetail = true;
        requestDetail().catch((err) => {
          console.warn('[scene] 进入详情失败', err);
        }).finally(() => {
          enteringDetail = false;
        });
      }
      if (type !== 'pointermove') scheduleFrame();
    }
  });
});

window.addEventListener('resize', resize);
let safeAreaSub = null;

function onMemoryWarning() {
  if (typeof active?.onLayout === 'function') active.onLayout(false);
}
if (typeof dy.onMemoryWarning === 'function') dy.onMemoryWarning(onMemoryWarning);

function scheduleFrame() {
  if (paused || frameId !== null) return;
  last = performance.now();
  frameId = requestAnimationFrame(frame);
}

function frame(now) {
  frameId = null;
  if (paused) return;
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  const animating = active?.update && active.update(dt) !== false;
  render();
  markReady();
  if (animating && frameId === null) frameId = requestAnimationFrame(frame);
}

async function loadFont() {
  const path = 'fonts/NotoSansSC-Subset.ttf';
  let family = typeof dy.loadFont === 'function' ? dy.loadFont(path) : null;
  if (!family && typeof FontFace === 'function' && document.fonts) {
    const face = await new FontFace('GameFont', `url(${path})`).load();
    document.fonts.add(face);
    family = face.family;
  }
  if (family) {
    font = JSON.stringify(family) + ', sans-serif';
    scheduleFrame();
  }
}

if (typeof dy.setPreferredFramesPerSecond === 'function') dy.setPreferredFramesPerSecond(60);
safeAreaSub = dy.watchSafeArea((next) => {
  snapshot = next;
  relayout(applyCanvasSize());
});

window.addEventListener('pagehide', (event) => {
  if (disposed || event?.persisted) return;
  disposed = true;
  setPaused(true);
  dy.offLifecycleChange(handleLifecycle);
  if (typeof dy.offMemoryWarning === 'function') dy.offMemoryWarning(onMemoryWarning);
  window.removeEventListener('resize', resize);
  safeAreaSub?.unsubscribe();
  active?.unmount();
  active = null;
  disposeAllAudio();
});

function setPaused(value) {
  paused = value;
  setAudioPaused(value);
  if (paused) {
    active?.cancelPress?.();
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
  }
}

function handleLifecycle(next) {
  setPaused(!next.visible);
  if (paused) return;
  if (next.type === 'show') void cloud.start();
  switchScene(next.scene ?? 'feed');
  if (readyCalled && next.scene === 'feed') tryStartBgm();
  scheduleFrame();
}

dy.onLifecycleChange(handleLifecycle);
