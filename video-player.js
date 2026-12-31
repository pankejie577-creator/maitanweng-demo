// 离屏视频播放器封装（严格遵守抖音小站 api.timing.* 契约）
//   1. 仅在主画布领取后创建 dy.createOffscreenVideo()
//   2. 使用独立离屏中转画布 vidBuf，首次 paintTo 前强制先获取 getContext('2d')
//   3. 每次 load 递增 gen 世代号并重置 canDraw，先绑监听再设 src，主动 play() 启动解码
//   4. 仅在当前 gen 收到 onCandraw 后 paintTo(vidBuf)，再 ctx.drawImage(vidBuf) cover 满屏合成
//   5. 播完后自然定格在末帧（不调 seek()、不写只读 currentTime），切源或 destroy 彻底销毁

const VIDEO_W = 540;
const VIDEO_H = 960;

export function createVideoPlayer(options = {}) {
  const onFrame = typeof options.onFrame === 'function' ? options.onFrame : () => {};
  let video = null;
  let vidBuf = null;
  let bufCtx = null;
  let gen = 0;
  let canDraw = false;
  let hasDrawnFrame = false;
  let videoDestroyed = true;
  let currentPath = '';
  let lastPaintTime = -1;
  let failed = false;
  let ended = false;
  let vw = VIDEO_W;
  let vh = VIDEO_H;

  function ensureBuffer() {
    if (!vidBuf) {
      vidBuf = document.createElement('canvas');
      vidBuf.width = vw;
      vidBuf.height = vh;
      bufCtx = vidBuf.getContext('2d');
    }
    return !!bufCtx;
  }

  function releaseCurrentVideo() {
    gen += 1;
    canDraw = false;
    ended = false;
    if (video && !videoDestroyed) {
      const old = video;
      video = null;
      videoDestroyed = true;
      try {
        if (typeof old.pause === 'function') old.pause();
      } catch (_) {}
      try {
        if (typeof old.stop === 'function') old.stop();
      } catch (_) {}
      try {
        if (typeof old.destroy === 'function') old.destroy();
      } catch (_) {}
    } else {
      video = null;
      videoDestroyed = true;
    }
  }

  function load(path, opts = {}) {
    if (path === currentPath && video && !videoDestroyed && !failed) return;
    releaseCurrentVideo();
    currentPath = path || '';
    hasDrawnFrame = false;
    failed = false;
    ended = false;
    lastPaintTime = -1;
    if (!path) return;
    if (typeof dy === 'undefined' || typeof dy.createOffscreenVideo !== 'function') {
      failed = true;
      return;
    }
    if (!ensureBuffer()) {
      failed = true;
      return;
    }

    const myGen = gen;
    let instance = null;
    try {
      instance = dy.createOffscreenVideo({
        loop: !!opts.loop,
        muted: true,
        autoplay: false,
      });
    } catch (err) {
      failed = true;
      return;
    }
    if (!instance) {
      failed = true;
      return;
    }
    video = instance;
    videoDestroyed = false;

    const tryStart = () => {
      if (myGen !== gen || videoDestroyed || video !== instance) return;
      try {
        const p = instance.play();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    };

    const handleCanplay = () => {
      if (myGen !== gen || videoDestroyed || video !== instance) return;
      tryStart();
    };

    const handleCandraw = () => {
      if (myGen !== gen || videoDestroyed || video !== instance) return;
      canDraw = true;
      try {
        if (instance.videoWidth > 0 && instance.videoHeight > 0) {
          vw = instance.videoWidth;
          vh = instance.videoHeight;
          if (vidBuf && (vidBuf.width !== vw || vidBuf.height !== vh)) {
            vidBuf.width = vw;
            vidBuf.height = vh;
            bufCtx = vidBuf.getContext('2d');
          }
        }
      } catch (_) {}
      paintNow();
      onFrame();
    };

    const handleEnded = () => {
      if (myGen !== gen || videoDestroyed || video !== instance) return;
      ended = true;
      // 不调用 seek()，自然保留最后一帧在 vidBuf 供定格画面使用
    };

    const handleError = () => {
      if (myGen !== gen || videoDestroyed || video !== instance) return;
      failed = true;
      canDraw = false;
      onFrame();
    };

    // 先绑定事件，再设置 src，避免错过首帧回调
    if (typeof instance.onCanplay === 'function') instance.onCanplay(handleCanplay);
    if (typeof instance.onCandraw === 'function') instance.onCandraw(handleCandraw);
    if (typeof instance.onEnded === 'function') instance.onEnded(handleEnded);
    if (typeof instance.onError === 'function') instance.onError(handleError);

    try {
      const resolved = typeof dy.resolveAssetPath === 'function' ? dy.resolveAssetPath(path) : path;
      instance.src = resolved || path;
    } catch (_) {
      failed = true;
      return;
    }
    tryStart();
  }

  function paintNow() {
    if (!canDraw || !video || videoDestroyed || !vidBuf || !bufCtx) return false;
    try {
      video.paintTo(vidBuf, 0, 0, 0, 0, vw, vh);
      hasDrawnFrame = true;
      return true;
    } catch (_) {
      return false;
    }
  }

  function drawCover(ctx, targetW, targetH) {
    if (!vidBuf || !bufCtx) return false;
    if (canDraw && !videoDestroyed && video && !ended) {
      let cur = 0;
      try {
        cur = Number(video.currentTime) || 0;
      } catch (_) {}
      if (!hasDrawnFrame || Math.abs(cur - lastPaintTime) > 0.015) {
        if (paintNow()) lastPaintTime = cur;
      }
    }
    if (!hasDrawnFrame) return false;
    const sw = vidBuf.width;
    const sh = vidBuf.height;
    if (sw <= 0 || sh <= 0) return false;
    const scale = Math.max(targetW / sw, targetH / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = (targetW - dw) / 2;
    const dyPos = (targetH - dh) / 2;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(vidBuf, 0, 0, sw, sh, dx, dyPos, dw, dh);
    return true;
  }

  function pause() {
    if (!video || videoDestroyed) return;
    try {
      if (typeof video.pause === 'function') video.pause();
    } catch (_) {}
  }

  function resume() {
    if (!video || videoDestroyed || ended || failed) return;
    try {
      const p = video.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) {}
  }

  function destroy() {
    releaseCurrentVideo();
    currentPath = '';
    hasDrawnFrame = false;
    failed = false;
    if (vidBuf) {
      vidBuf.width = 0;
      vidBuf.height = 0;
      vidBuf = null;
      bufCtx = null;
    }
  }

  return {
    load,
    drawCover,
    pause,
    resume,
    destroy,
    get active() { return !videoDestroyed && canDraw && !ended && !failed; },
    get hasFrame() { return hasDrawnFrame; },
    get failed() { return failed; },
  };
}
