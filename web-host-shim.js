// 独立浏览器试玩适配层（仅用于 maitanweng-web 静态网页分发，不影响抖音小站原工程）
(function () {
  'use strict';

  var rawDy = window.dy || Object.create(null);
  var ARCHIVE_KEY = 'maitanweng_web_archive_v1';

  var currentScene = 'feed';
  var visible = !document.hidden;
  var lifecycleWatchers = new Set();
  var safeAreaWatchers = new Set();

  function notifyParentScene() {
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'mtw-scene', scene: currentScene }, '*');
      }
    } catch (_) {}
  }

  function makeSafeSnapshot() {
    var w = Math.max(1, window.innerWidth || 390);
    var h = Math.max(1, window.innerHeight || 844);
    var top = currentScene === 'detail' ? 56 : 18;
    var bottom = Math.max(top + 200, h - 16);
    var left = 10;
    var right = Math.max(left + 200, w - 10);
    return {
      safeArea: {
        left: left,
        top: top,
        right: right,
        bottom: bottom,
        width: right - left,
        height: bottom - top,
      },
      avoidAreas: [],
      windowWidth: w,
      windowHeight: h,
    };
  }

  function emitLifecycle(type) {
    var state = Object.freeze({ type: type, visible: visible, scene: currentScene });
    Array.from(lifecycleWatchers).forEach(function (fn) {
      if (!lifecycleWatchers.has(fn)) return;
      try {
        fn(state);
      } catch (err) {
        console.error('[web-shim] lifecycle callback error', err);
      }
    });
  }

  function emitSafeArea() {
    var snap = makeSafeSnapshot();
    Array.from(safeAreaWatchers).forEach(function (fn) {
      if (!safeAreaWatchers.has(fn)) return;
      try {
        fn(snap);
      } catch (err) {
        console.error('[web-shim] safeArea callback error', err);
      }
    });
  }

  function switchScene(next) {
    if (next !== 'feed' && next !== 'detail') return;
    if (currentScene === next) return;
    currentScene = next;
    visible = !document.hidden;
    emitSafeArea();
    emitLifecycle('scene');
    notifyParentScene();
  }

  document.addEventListener('visibilitychange', function () {
    var nextVis = !document.hidden;
    if (nextVis === visible) return;
    visible = nextVis;
    emitLifecycle(visible ? 'show' : 'hide');
  });

  window.addEventListener('resize', emitSafeArea);

  window.addEventListener('message', function (ev) {
    if (ev && ev.data && ev.data.type === 'mtw-goto-feed') {
      switchScene('feed');
    }
  });

  var baseCreateOffscreenVideo =
    typeof rawDy.createOffscreenVideo === 'function' ? rawDy.createOffscreenVideo.bind(rawDy) : null;

  var overrides = {
    onLifecycleChange: function (cb) {
      if (typeof cb !== 'function') return;
      lifecycleWatchers.add(cb);
      try {
        cb(Object.freeze({ type: 'init', visible: visible, scene: currentScene }));
      } catch (err) {
        console.error('[web-shim] init lifecycle callback error', err);
      }
      notifyParentScene();
    },
    offLifecycleChange: function (cb) {
      if (cb === undefined) lifecycleWatchers.clear();
      else lifecycleWatchers.delete(cb);
    },
    enterDetail: async function () {
      switchScene('detail');
    },
    setBtnVisibility: async function () {},
    deferFeedReady: function () {
      return function () {};
    },
    resolveAssetPath: function (p) {
      return p;
    },
    getSafeArea: function () {
      return makeSafeSnapshot();
    },
    refreshSafeArea: function () {
      var snap = makeSafeSnapshot();
      emitSafeArea();
      return snap;
    },
    onSafeAreaChange: function (cb) {
      if (typeof cb === 'function') safeAreaWatchers.add(cb);
    },
    offSafeAreaChange: function (cb) {
      if (cb === undefined) safeAreaWatchers.clear();
      else safeAreaWatchers.delete(cb);
    },
    watchSafeArea: function (cb) {
      if (typeof cb !== 'function') return { supportsChanges: false, unsubscribe: function () {} };
      safeAreaWatchers.add(cb);
      try {
        cb(makeSafeSnapshot());
      } catch (err) {
        console.error('[web-shim] watchSafeArea callback error', err);
      }
      return {
        supportsChanges: true,
        unsubscribe: function () {
          safeAreaWatchers.delete(cb);
        },
      };
    },
    createOffscreenVideo: function (opts) {
      var v = baseCreateOffscreenVideo ? baseCreateOffscreenVideo(opts) : document.createElement('video');
      if (v) {
        try {
          v.muted = true;
          v.defaultMuted = true;
          v.loop = !!(opts && opts.loop);
          v.playsInline = true;
          v.preload = 'auto';
          if (typeof v.setAttribute === 'function') {
            v.setAttribute('muted', '');
            v.setAttribute('playsinline', '');
            v.setAttribute('webkit-playsinline', '');
          }
        } catch (_) {}
      }
      return v;
    },
    loadArchive: async function () {
      try {
        var text = window.localStorage.getItem(ARCHIVE_KEY);
        if (typeof text === 'string' && text.length > 0) {
          return { ok: true, exist: true, archive: text };
        }
        return { ok: true, exist: false, archive: '' };
      } catch (_) {
        return { ok: true, exist: false, archive: '' };
      }
    },
    saveArchive: async function (text) {
      try {
        window.localStorage.setItem(ARCHIVE_KEY, String(text || ''));
      } catch (_) {}
      return { ok: true };
    },
    triggerGC: function () {},
    onMemoryWarning: function () {},
    offMemoryWarning: function () {},
    setPreferredFramesPerSecond: function () {},
  };

  // douyin-interact-bridge-sdk.js 会 Object.freeze(dy)，这里复制后重新挂载只读代理对象
  var nextDy = Object.create(null);
  Object.keys(rawDy).forEach(function (k) {
    nextDy[k] = rawDy[k];
  });
  Object.keys(overrides).forEach(function (k) {
    nextDy[k] = overrides[k];
  });
  window.dy = Object.freeze(nextDy);
})();
