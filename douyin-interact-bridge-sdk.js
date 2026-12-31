// dy 的运行时只暴露公共声明中的方法。原生对象、回调和返回值沿用互动内容的调用约定。
(function (root, native, createCanvas, deferFeedReady) {
  'use strict';

  /*DY-API-START*/
  var names = [
    "createCanvas createImage createBuffer inflate loadFont setPreferredFramesPerSecond onWindowResize offWindowResize",
    "createInnerAudioContext getAudioContext addAudioTrack mergeVideo chooseVideo saveVideoToPhotosAlbum onAudioInterruptionBegin offAudioInterruptionBegin onAudioInterruptionEnd offAudioInterruptionEnd createVideo createOffscreenVideo",
    "createInteractiveButton showModal showActionSheet showToast hideToast showLoading hideLoading onTouchStart offTouchStart onTouchMove offTouchMove onTouchEnd offTouchEnd onTouchCancel offTouchCancel onKeyDown offKeyDown onKeyUp offKeyUp onMouseDown offMouseDown onMouseMove offMouseMove onMouseUp offMouseUp onWheel offWheel requestPointerLock vibrateShort vibrateLong",
    "onLifecycleChange offLifecycleChange",
    "getSafeArea onSafeAreaChange offSafeAreaChange onMemoryWarning offMemoryWarning triggerGC deferFeedReady",
    "request"
  ].join(' ').split(' ');
  /*DY-API-END*/

  function mediaPlay(element) {
    var play = element.play.bind(element);
    return function () {
      var pending = play();
      if (pending && typeof pending.catch === 'function') pending.catch(function (cause) {
        // Resource errors already emit error; pause/stop can cancel a pending play without failing.
        if (element.error || (cause && cause.name === 'AbortError')) return;
        var event = new root.Event('error');
        event.errMsg = cause && cause.message || (typeof cause === 'string' && cause) || 'Playback failed';
        element.dispatchEvent(event);
      });
    };
  }

  function browserMedia(tag, onScreen) {
    var element = root.document.createElement(tag);
    var isVideo = tag === 'video';
    var player = element;
    if (isVideo) {
      element.playsInline = true;
      if (onScreen) {
        element.style.cssText = 'position:absolute;top:0;left:0;pointer-events:none';
        root.document.body.appendChild(element);
      }
      element.paintTo = function (canvas, dx, dy, sx, sy, sw, sh) {
        var ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        if (!ctx || element.readyState < 2 || element.videoWidth <= 0 || element.videoHeight <= 0) return;
        if (!(sw > 0) || !(sh > 0)) return;
        ctx.drawImage(element, sx, sy, sw, sh, dx, dy, sw, sh);
      };
    } else {
      player = {
        pause: function () { element.pause(); },
        get buffered() {
          var ranges = element.buffered;
          for (var i = 0; i < ranges.length; i++) {
            if (ranges.start(i) <= element.currentTime && element.currentTime <= ranges.end(i)) return ranges.end(i);
          }
          return 0;
        },
      };
      ['src', 'autoplay', 'volume', 'loop', 'currentTime', 'duration', 'paused'].forEach(function (property) {
        Object.defineProperty(player, property, {
          configurable: true,
          get: function () { return element[property]; },
          set: function (value) { element[property] = value; },
        });
      });
    }
    function aspect() { return element.videoWidth / element.videoHeight; }
    function progress() { return { position: element.currentTime, duration: element.duration }; }
    function error(event) {
      var message = element.error && element.error.message || event && event.errMsg || 'Playback failed';
      return isVideo ? message : { errMsg: message };
    }
    var eventNames = ['Play', 'Pause', 'Ended', 'Canplay', 'Error', 'TimeUpdate', 'Stop', 'Waiting'];
    eventNames = eventNames.concat(isVideo ? ['Candraw'] : ['Seeking', 'Seeked']);
    eventNames.forEach(function (name) {
      var dom = name === 'Candraw' ? 'loadeddata' : name === 'Stop' ? 'dystop' : name.toLowerCase();
      var convert = name === 'Error' ? error : isVideo && name === 'TimeUpdate' ? progress
        : isVideo && (name === 'Canplay' || name === 'Candraw') ? aspect : null;
      events(player, element, name, dom, convert);
    });
    player.play = mediaPlay(element);
    player.seek = function (seconds) { element.currentTime = seconds; };
    player.stop = function () {
      element.pause();
      element.currentTime = 0;
      element.dispatchEvent(new root.Event('dystop'));
    };
    player.destroy = function () {
      eventNames.forEach(function (name) { player['off' + name](); });
      element.pause();
      element.removeAttribute('src');
      element.load();
      element.remove();
    };
    return player;
  }

  function browserPlatform() {
    var api = Object.create(null);
    var document = root.document;
    if (!document || !document.createElement) return api;
    var screen;
    api.createCanvas = function () {
      if (screen) return document.createElement('canvas');
      screen = document.querySelector('canvas');
      if (!screen) {
        screen = document.createElement('canvas');
        screen.width = root.innerWidth;
        screen.height = root.innerHeight;
        document.body.appendChild(screen);
      }
      return screen;
    };
    api.createImage = function () { return document.createElement('img'); };
    api.createVideo = function () { return browserMedia('video', true); };
    api.createOffscreenVideo = function () { return browserMedia('video', false); };
    api.createInnerAudioContext = function () { return browserMedia('audio', false); };
    var Context = root.AudioContext || root.webkitAudioContext;
    if (Context) {
      api.getAudioContext = function () {
        var context = new Context();
        context.createAudio = function () {
          var audio = document.createElement('audio');
          audio.play = mediaPlay(audio);
          audio.startTime = 0;
          audio.addEventListener('loadedmetadata', function () { audio.currentTime = audio.startTime; });
          audio.stop = function () {
            audio.pause();
            audio.currentTime = 0;
            if (audio.onstop) audio.onstop();
          };
          return audio;
        };
        return context;
      };
    }

    if (root.addEventListener) {
      installBrowserPCInput(api, root, document.documentElement, function (event) {
        return { clientX: event.clientX, clientY: event.clientY };
      });
      events(api, root, 'WindowResize', 'resize', function () {
        return { windowWidth: root.innerWidth, windowHeight: root.innerHeight };
      });
      function touchInfo(touch) {
        // 互动内容 screenX/Y 是互动内容窗口内的逻辑坐标。浏览器的 screenX/Y 还包含窗口在桌面上的偏移。
        return { identifier: touch.identifier, screenX: touch.clientX, screenY: touch.clientY,
          clientX: touch.clientX, clientY: touch.clientY, pageX: touch.pageX, pageY: touch.pageY };
      }
      ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel'].forEach(function (name) {
        events(api, root, name, name.toLowerCase(), function (event) {
          return { timeStamp: event.timeStamp, touches: Array.from(event.touches, touchInfo), changedTouches: Array.from(event.changedTouches, touchInfo) };
        });
      });
    }
    if (typeof document.addEventListener === 'function') {
      // 浏览器直开时，用页面可见性代替互动内容的前后台。
      api.onShow = function (callback) {
        document.addEventListener('visibilitychange', function () { if (!document.hidden) callback(); });
      };
      api.onHide = function (callback) {
        document.addEventListener('visibilitychange', function () { if (document.hidden) callback(); });
      };
    }
    if (root.navigator && typeof root.navigator.vibrate === 'function') {
      function vibrate(name, duration) {
        return function (options) {
          options = options || {};
          var ok = root.navigator.vibrate(duration);
          var result = { errMsg: name + (ok ? ':ok' : ':fail') };
          var callback = ok ? options.success : options.fail;
          if (callback) callback(result);
          if (options.complete) options.complete(result);
        };
      }
      api.vibrateShort = vibrate('vibrateShort', 15);
      api.vibrateLong = vibrate('vibrateLong', 400);
    }
    return api;
  }

  var host = native || root.tt || browserPlatform();
  var area = safeArea(host);

  // 生命周期：前后台来自宿主的 onShow / onHide，Feed 与详情来自容器的 sceneChange，SDK 加载时各注册一次。
  var visible = !(root.document && root.document.hidden === true);
  var scene = null;
  var watchers = new Map();
  var revision = 0;

  function notify(watcher, state) {
    try { watcher(state); } catch (error) { console.error('[dy] 生命周期回调执行失败', error); }
  }

  function syncAssetVisibility() {
    if (assets && assets.signer) assets.signer.setActive(visible);
    if (videoWaiting && videoWaiting.setVisible) videoWaiting.setVisible(visible);
  }

  function publish(type, showOptions) {
    if (type !== 'scene') syncAssetVisibility();
    var state = { type: type, visible: visible, scene: scene };
    if (type === 'show' && showOptions && typeof showOptions === 'object') state.showOptions = showOptions;
    Object.freeze(state);
    // A callback may trigger another change; the remaining callbacks then skip this stale state.
    var current = ++revision;
    for (var entry of Array.from(watchers)) {
      if (current !== revision) break;
      if (watchers.get(entry[0]) === entry[1]) notify(entry[1], state);
    }
  }

  function updateScene(payload) {
    var next = payload && payload.scene;
    if ((next !== 'feed' && next !== 'detail') || scene === next) return;
    scene = next;
    publish('scene');
  }

  try {
    if (typeof host.onGameContainerEvent === 'function') host.onGameContainerEvent('sceneChange', updateScene);
  } catch (error) {
    console.warn('[dy] 场景监听注册失败', error);
  }
  function listenHost(name, handler) {
    try {
      if (typeof host[name] === 'function') host[name](handler);
    } catch (error) {
      console.warn('[dy] ' + name + ' 监听注册失败', error);
    }
  }
  // 追踪经由 dy 创建的音视频实例：采用弱引用 + Ephemeron WeakMap + FinalizationRegistry 避免强根泄漏，
  // 切后台或 Feed 划走保活时自动暂停活跃实例，回到前台时仅恢复由 SDK 自动暂停的实例。
  var hasWeakRef = typeof WeakRef === 'function';
  var liveMedia = new Set();
  var mediaRawMethods = typeof WeakMap === 'function' ? new WeakMap() : null;
  var mediaFinalizer = typeof FinalizationRegistry === 'function'
    ? new FinalizationRegistry(function (rec) { liveMedia.delete(rec); })
    : null;

  function trackMediaInstance(media) {
    if (!media || typeof media !== 'object') return media;
    var rawPlay = typeof media.play === 'function' ? media.play : null;
    var rawPause = typeof media.pause === 'function' ? media.pause : null;
    var rawStop = typeof media.stop === 'function' ? media.stop : null;
    var rawDestroy = typeof media.destroy === 'function' ? media.destroy : null;
    if (!rawPause) return media;
    if (mediaRawMethods) {
      mediaRawMethods.set(media, { rawPlay: rawPlay, rawPause: rawPause });
    }
    var rec = {
      ref: hasWeakRef ? new WeakRef(media) : media,
      rawPlay: mediaRawMethods ? null : rawPlay,
      rawPause: mediaRawMethods ? null : rawPause,
      playing: false,
      pausedByHide: false,
      explicitlyStopped: false,
      destroyed: false,
      tracked: false,
      pendingHidePauseAcks: 0,
    };
    liveMedia.add(rec);
    if (mediaFinalizer) {
      try { mediaFinalizer.register(media, rec, rec); } catch (_) {}
    }
    function wrapMethod(key, orig, before) {
      if (typeof orig !== 'function') return false;
      var own = Object.prototype.hasOwnProperty.call(media, key);
      if (!own && !Object.isExtensible(media)) return false;
      var wrapped = function () {
        before();
        return orig.apply(this, arguments);
      };
      try {
        if (own) {
          var desc = Object.getOwnPropertyDescriptor(media, key);
          if (desc && desc.writable) {
            Object.defineProperty(media, key, { value: wrapped });
            return media[key] === wrapped;
          }
          if (desc && desc.configurable) {
            Object.defineProperty(media, key, {
              configurable: true,
              writable: true,
              enumerable: !!desc.enumerable,
              value: wrapped,
            });
            return media[key] === wrapped;
          }
          return false;
        }
        Object.defineProperty(media, key, {
          configurable: true,
          writable: true,
          value: wrapped,
        });
        return media[key] === wrapped;
      } catch (_) {
        return false;
      }
    }
    var wrappedPlay = wrapMethod('play', rawPlay, function () {
      rec.playing = true;
      rec.pausedByHide = false;
      rec.explicitlyStopped = false;
    });
    var wrappedPause = wrapMethod('pause', rawPause, function () {
      rec.playing = false;
      rec.pausedByHide = false;
      rec.explicitlyStopped = true;
    });
    wrapMethod('stop', rawStop, function () {
      rec.playing = false;
      rec.pausedByHide = false;
      rec.explicitlyStopped = true;
    });
    wrapMethod('destroy', rawDestroy, function () {
      rec.destroyed = true;
      rec.playing = false;
      rec.pausedByHide = false;
      liveMedia.delete(rec);
      if (mediaFinalizer) {
        try { mediaFinalizer.unregister(rec); } catch (_) {}
      }
    });
    rec.tracked = wrappedPlay && wrappedPause;
    try {
      if (!rec.tracked && typeof media.onPause === 'function') {
        media.onPause(function () {
          if (rec.pendingHidePauseAcks > 0) {
            rec.pendingHidePauseAcks--;
            return;
          }
          rec.playing = false;
          rec.pausedByHide = false;
          rec.explicitlyStopped = true;
        });
      }
      if (typeof media.onStop === 'function') {
        media.onStop(function () { rec.pendingHidePauseAcks = 0; rec.playing = false; rec.pausedByHide = false; rec.explicitlyStopped = true; });
      }
      if (typeof media.onEnded === 'function') {
        media.onEnded(function () { rec.pendingHidePauseAcks = 0; rec.playing = false; rec.pausedByHide = false; });
      }
      if (typeof media.onPlay === 'function') {
        media.onPlay(function () {
          // play() 后立刻切后台，宿主异步队列中迟到的旧 onPlay 不得清除 pausedByHide，否则 onShow 无法恢复播放。
          if (rec.pausedByHide && (!visible || media.paused === true)) return;
          rec.playing = true;
          rec.pausedByHide = false;
          rec.explicitlyStopped = false;
        });
      }
    } catch (_) {}
    return media;
  }

  function pauseLiveMediaOnHide() {
    if (!liveMedia.size) return;
    liveMedia.forEach(function (rec) {
      try {
        var media = hasWeakRef ? rec.ref.deref() : rec.ref;
        if (!media || rec.destroyed) {
          liveMedia.delete(rec);
          return;
        }
        if (media.paused === true) {
          rec.playing = false;
          return;
        }
        var finishedNonLoop = !media.loop && typeof media.duration === 'number' && media.duration > 0 &&
          typeof media.currentTime === 'number' && media.currentTime >= media.duration - 0.05;
        if (finishedNonLoop) {
          rec.playing = false;
          return;
        }
        var wasNotPaused = media.paused === false;
        // 对不可包装且缺少 paused 属性的媒体绝不猜测为播放中，避免未启动视频在 onShow 被误播。
        var active = rec.tracked
          ? (rec.playing || wasNotPaused || (media.autoplay === true && !rec.explicitlyStopped))
          : (rec.playing || wasNotPaused);
        if (!active) return;
        var methods = mediaRawMethods ? mediaRawMethods.get(media) : null;
        var pauseFn = (methods && methods.rawPause) || rec.rawPause;
        if (typeof pauseFn !== 'function') return;
        if (!rec.tracked) rec.pendingHidePauseAcks++;
        try {
          pauseFn.call(media);
        } catch (err) {
          if (!rec.tracked) rec.pendingHidePauseAcks = Math.max(0, rec.pendingHidePauseAcks - 1);
          throw err;
        }
        rec.playing = false;
        rec.pausedByHide = true;
      } catch (_) {}
    });
  }

  function resumeLiveMediaOnShow() {
    if (!liveMedia.size) return;
    liveMedia.forEach(function (rec) {
      try {
        var media = hasWeakRef ? rec.ref.deref() : rec.ref;
        if (!media || rec.destroyed) {
          liveMedia.delete(rec);
          return;
        }
        if (!rec.pausedByHide) return;
        rec.pausedByHide = false;
        if (rec.explicitlyStopped || media.__dyCanResume === false) return;
        var methods = mediaRawMethods ? mediaRawMethods.get(media) : null;
        var playFn = (methods && methods.rawPlay) || rec.rawPlay;
        if (typeof playFn !== 'function') return;
        rec.playing = true;
        var res = playFn.call(media);
        if (res && typeof res.catch === 'function') res.catch(function () {});
      } catch (_) {
        rec.playing = false;
      }
    });
  }

  listenHost('onShow', function (options) { visible = true; publish('show', options); resumeLiveMediaOnShow(); });
  listenHost('onHide', function () { visible = false; publish('hide'); pauseLiveMediaOnHide(); });

  // 和 tt.onFeedStatusChange 一样按函数注册、用同一个函数取消；注册时先同步交付一次当前状态。
  function onLifecycleChange(callback) {
    if (typeof callback !== 'function') throw new TypeError('Expected a lifecycle callback');
    if (watchers.has(callback)) return;
    var lastScene = scene;
    function watcher(state) {
      // Skipping a superseded change can leave this callback on the scene it already has.
      if (state.type === 'scene' && state.scene === lastScene) return;
      lastScene = state.scene;
      callback(state);
    }
    watchers.set(callback, watcher);
    notify(watcher, Object.freeze({ type: 'init', visible: visible, scene: scene }));
  }

  function offLifecycleChange(callback) {
    if (callback === undefined) watchers.clear();
    else watchers.delete(callback);
  }

  // 独立工厂持有内存告警多播状态：仅捕获 targetHost，不捕获页面对象，适配单槽宿主并按同一函数解绑。
  function createMemoryWarningController(targetHost) {
    var listeners = new Set();
    var state = 'idle'; // 'idle' | 'attaching' | 'attached'
    var generation = 0;
    var activeGen = 0;
    var activeDispatch = null;
    var activeUnsub = null;

    function readHostMethod(name) {
      if (!targetHost || (typeof targetHost !== 'object' && typeof targetHost !== 'function')) return null;
      try {
        var fn = targetHost[name];
        return typeof fn === 'function' ? fn : null;
      } catch (_) {
        return null;
      }
    }

    function normalizePayload(event) {
      if (event && typeof event === 'object') {
        try {
          var level = event.level;
          if (typeof level === 'number' && isFinite(level)) return Object.freeze({ level: level });
        } catch (_) {}
      }
      return Object.freeze({});
    }

    function dispatchToListeners(event) {
      var payload = normalizePayload(event);
      var snapshot = Array.from(listeners);
      for (var i = 0; i < snapshot.length; i++) {
        var fn = snapshot[i];
        if (!listeners.has(fn)) continue;
        try {
          fn(payload);
        } catch (error) {
          if (typeof console === 'object' && console && typeof console.error === 'function') {
            console.error('[dy] 内存告警回调执行失败', error);
          }
        }
      }
    }

    function detachIfPossible() {
      if (state !== 'attached' || listeners.size > 0) return;
      var oldUnsub = activeUnsub;
      var oldDispatch = activeDispatch;
      var rawOff = oldUnsub ? null : readHostMethod('offMemoryWarning');
      if (!oldUnsub && !rawOff) {
        // 宿主无 offMemoryWarning 且未返回取消函数：保留空分发器供重绑，不保留任何用户回调。
        return;
      }
      activeGen = 0;
      activeDispatch = null;
      activeUnsub = null;
      state = 'idle';
      try {
        if (oldUnsub) oldUnsub();
        else if (rawOff && oldDispatch) rawOff.call(targetHost, oldDispatch);
      } catch (_) {}
    }

    function onMemoryWarning(callback) {
      if (typeof callback !== 'function') return;
      if (listeners.has(callback)) return;
      if (state === 'attached' || state === 'attaching') {
        listeners.add(callback);
        return;
      }
      var rawOn = readHostMethod('onMemoryWarning');
      if (!rawOn) return;
      var myGen = ++generation;
      var dispatch = function (event) {
        if (myGen !== activeGen) return;
        dispatchToListeners(event);
      };
      activeGen = myGen;
      activeDispatch = dispatch;
      activeUnsub = null;
      state = 'attaching';
      listeners.add(callback);
      var ret;
      try {
        ret = rawOn.call(targetHost, dispatch);
      } catch (_) {
        if (activeGen === myGen) {
          activeGen = 0;
          activeDispatch = null;
          activeUnsub = null;
          state = 'idle';
          listeners.clear();
        }
        return;
      }
      if (activeGen === myGen) {
        if (typeof ret === 'function') activeUnsub = ret;
        state = 'attached';
        if (listeners.size === 0) detachIfPossible();
      }
    }

    function offMemoryWarning(callback) {
      if (typeof callback !== 'function') return;
      if (!listeners.delete(callback)) return;
      if (state === 'attached' && listeners.size === 0) {
        detachIfPossible();
      }
    }

    return {
      onMemoryWarning: onMemoryWarning,
      offMemoryWarning: offMemoryWarning,
    };
  }

  var memoryWarning = createMemoryWarningController(host);

  function triggerGC() {
    try {
      if (host && typeof host.triggerGC === 'function') host.triggerGC();
    } catch (_) {}
  }

  var container = {
    onLifecycleChange: onLifecycleChange,
    offLifecycleChange: offLifecycleChange,
    getSafeArea: area.getSafeArea,
    onSafeAreaChange: area.onSafeAreaChange,
    offSafeAreaChange: area.offSafeAreaChange,
    onMemoryWarning: memoryWarning.onMemoryWarning,
    offMemoryWarning: memoryWarning.offMemoryWarning,
    triggerGC: triggerGC,
    deferFeedReady: typeof deferFeedReady === 'function' ? deferFeedReady : function () { return function () {}; }
  };
  var trackedMediaCreators = {
    createVideo: true,
    createOffscreenVideo: true,
    createInnerAudioContext: true,
  };
  var dy = Object.create(null);
  names.forEach(function (name) {
    if (Object.prototype.hasOwnProperty.call(container, name)) dy[name] = container[name];
    else if (name === 'request') {
      if ('request' in host && typeof host.request === 'function') dy.request = function request(options) { return host.request(options); };
    } else if (name in host && typeof host[name] === 'function') {
      if (trackedMediaCreators[name]) {
        var createMedia = host[name].bind(host);
        dy[name] = function () { return trackMediaInstance(createMedia.apply(null, arguments)); };
      } else {
        dy[name] = host[name].bind(host);
      }
    }
  });
  // H5 转换器已经取过上屏画布；它与 document.createElement('canvas') 共享同一套画布领取逻辑。
  if (typeof createCanvas === 'function') dy.createCanvas = createCanvas;
  /*DY-FEATURES-START*/
  // 浏览器事件的参数与互动内容有差异。保留原函数与 DOM 监听器的对应关系，供 offXxx 取消。
  function events(api, target, name, event, convert) {
    var listeners = new Map();
    api['on' + name] = function (callback) {
      if (listeners.has(callback)) return;
      function handle(value) { callback(convert ? convert(value) : undefined); }
      listeners.set(callback, handle);
      target.addEventListener(event, handle);
    };
    api['off' + name] = function (callback) {
      if (callback === undefined) {
        listeners.forEach(function (handle) { target.removeEventListener(event, handle); });
        listeners.clear();
      } else if (listeners.has(callback)) {
        target.removeEventListener(event, listeners.get(callback));
        listeners.delete(callback);
      }
    };
  }

  // PC 输入使用互动内容窗口的逻辑坐标。模拟器按画布实际布局换算坐标。
  function installBrowserPCInput(api, target, lockElement, location) {
    ['KeyDown', 'KeyUp'].forEach(function (name) {
      events(api, target, name, name.toLowerCase(), function (event) {
        return { key: event.key, code: event.code, timeStamp: event.timeStamp };
      });
    });
    ['MouseDown', 'MouseUp', 'MouseMove', 'Wheel'].forEach(function (name) {
      events(api, target, name, name.toLowerCase(), function (event) {
        var point = location(event);
        var result = { x: point.clientX, y: point.clientY, timeStamp: event.timeStamp };
        if (name === 'MouseMove') {
          result.movementX = event.movementX;
          result.movementY = event.movementY;
        } else if (name === 'Wheel') {
          result.deltaX = event.deltaX;
          result.deltaY = event.deltaY;
          result.deltaZ = event.deltaZ;
        } else {
          result.button = event.button;
        }
        return result;
      });
    });
    if (lockElement && typeof lockElement.requestPointerLock === 'function') {
      api.requestPointerLock = function () {
        var request = lockElement.requestPointerLock();
        if (request && typeof request.catch === 'function') {
          request.catch(function (error) { console.warn('[dy] 指针锁定请求失败', error); });
        }
      };
    }
  }
  // SDK transport shared by the two CLIs and the standalone exporter.
  function sendFirstSceneReady(host, costTime, callbacks) {
    return host.reportScene({ sceneId: 7001, costTime, dimension: {}, metric: {}, ...callbacks });
  }
  function openGameEndpoints() {
    const base = 'https://webcast.amemv.com/webcast/game/ai_game_common/open/';
    return { assetSign: base + 'asset/sign', archive: base + 'archive/' };
  }
  async function requestOpenGame(transport, options) {
    let watchdog;
    try {
      return await new Promise((resolve, reject) => {
        // 宿主未回调时也要结束有超时限制的请求。
        if (options.timeout && typeof setTimeout === 'function') {
          watchdog = setTimeout(reject, options.timeout);
          if (watchdog && watchdog.unref) watchdog.unref();
        }
        transport.request({
          ...options,
          dataType: 'json',
          success: resolve,
          fail(reason) {
            let detail = reason && (reason.errMsg || reason.message) || 'unknown';
            if (reason && reason.errNo != null) detail += ' (errNo ' + reason.errNo + ')';
            reject(new Error('dy.request failed: ' + detail));
          },
        });
      });
    } finally {
      if (watchdog != null) clearTimeout(watchdog);
    }
  }
  function assetKey(path) {
    if (typeof path !== 'string') throw new TypeError('资源路径必须是字符串');
    var key = path.replace(/^\.\//, '');
    if (!key || key.trim() !== key || /[\\:?#%\x00\r\n\t]/.test(key) || key.split('/').some(function (s) { return !s || s === '.' || s === '..'; })) {
      throw new TypeError('资源路径必须相对包根目录：' + path);
    }
    return key;
  }
  function assetIndex(manifest) {
    var types = { png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', mp3: 'audio', ogg: 'audio', wav: 'audio', m4a: 'audio', mp4: 'video' };
    if (!manifest || manifest.protocol !== 2 || typeof manifest.assets !== 'object' || !manifest.assets || Array.isArray(manifest.assets) || !Object.keys(manifest.assets).length) {
      throw new Error('无效的 dy-asset-manifest.json');
    }
    Object.keys(manifest.assets).forEach(function (key) {
      var entry = manifest.assets[key];
      var ext = key.slice(key.lastIndexOf('.') + 1).toLowerCase();
      if (assetKey(key) !== key || !entry || !Object.prototype.hasOwnProperty.call(types, ext) ||
          types[ext] !== entry.type || ext !== entry.ext || !Number.isSafeInteger(entry.bytes) || entry.bytes <= 0 ||
          !/^[a-f0-9]{64}$/.test(entry.sha256)) {
        throw new Error('无效的远程资源：' + key);
      }
    });
    return manifest.assets;
  }
  function assetSigner(host, config, names) {
    const endpoint = openGameEndpoints().assetSign;
    const cooldownMs = 30000;
    const failures = new Map(), avoidedUntil = new Map();
    let current, pending, timer;
    let blockedUntil = 0, renewAfter = 0, failoverAfter = 0, active = false;
    let waiting, resume;

    function validSignature(sig) {
      return typeof sig === 'string' && /^(?:[a-z0-9+/_=.~-]|%[a-f0-9]{2})+$/i.test(sig);
    }

    function validQuery(query) {
      return typeof query === 'string' && query.startsWith('?') &&
        query.slice(1).split('&').every(pair => /^[^=?#\s\\]+=[^#\s\\]+$/.test(pair));
    }

    function validPath(pathname) {
      return typeof pathname === 'string' && /^\/(?!\/)[a-z0-9_~.%:@!$&'()*+,;=/-]+$/i.test(pathname) &&
        !/\/\.{1,2}(\/|$)/.test(pathname);
    }

    function seconds(value) {
      return typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
    }

    function parse(reply, started) {
      if (!reply || reply.statusCode !== 200) return;
      let data = reply.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch { return; }
      }
      if (!data || (data.BaseResp && data.BaseResp.StatusCode !== 0) || data.status_code ||
          data.manifest_hash !== config.manifest_hash) return;
      if (data.groups == null) return parseGroup(data, names, data, reply, started);

      // 全部文件必须恰好出现一次。按组内列取签名，整批校验通过后才替换旧凭证。
      if (!Array.isArray(data.groups) || !data.groups.length) return;
      const remaining = new Set(names), routes = new Map(), hosts = new Set();
      let first;
      for (const group of data.groups) {
        if (!Array.isArray(group?.files) || !group.files.length) return;
        for (const file of group.files) if (!remaining.delete(file)) return;
        const parsed = parseGroup(group, group.files, data, reply, started);
        if (!parsed) return;
        first ??= parsed;
        for (const origin of parsed.hosts.keys()) hosts.add(origin);
        group.files.forEach((file, column) => routes.set(file, { group: parsed, column }));
      }
      if (remaining.size) return;
      return { routes, hosts, expires: first.expires, refreshAt: first.refreshAt };
    }

    function parseGroup(data, names, timing, reply, started) {
      if (!Array.isArray(data.hosts)) return;
      const { tpl_suffix: suffix = '', common_queries: common, sigs, paths } = data;
      const server = seconds(timing.server_time_sec), expiry = seconds(timing.expire_at_sec);
      const refresh = seconds(timing.refresh_after_sec);
      // Detect each response independently. Never fall back if a compact grant is incomplete.
      const compact = common != null || sigs != null;
      const explicitPaths = Array.isArray(paths) && paths.length > 0;
      if (compact && explicitPaths) return;
      const queries = compact ? undefined : data.queries;
      const overrides = compact ? data.overrides : undefined;
      let base = data.base_path;
      let ttlMs;
      const timed = Number.isSafeInteger(server) && Number.isSafeInteger(expiry);
      if (compact) {
        if (!Array.isArray(common) || common.length !== data.hosts.length ||
            !Array.isArray(sigs) || (sigs.length && sigs.length !== data.hosts.length)) return;
        const ttl = timed ? expiry - server : data.ttl_sec;
        if (!Number.isSafeInteger(ttl)) return;
        ttlMs = ttl * 1000;
      } else if (explicitPaths) {
        const exp = expiry === undefined ? seconds(data.exp) : expiry;
        if (!Array.isArray(paths) || paths.length !== data.hosts.length ||
            (queries !== undefined && (!Array.isArray(queries) || queries.length !== data.hosts.length)) ||
            !Number.isSafeInteger(exp)) return;
        const date = timed ? server * 1000 : Date.parse(reply.header?.Date ?? reply.header?.date);
        ttlMs = exp * 1000 - (Number.isFinite(date) ? date : started);
      } else {
        const exp = expiry === undefined ? seconds(data.exp) : expiry;
        if (!Array.isArray(queries) || queries.length !== data.hosts.length || !Number.isSafeInteger(exp)) return;
        if (typeof base === 'string') base = base.replace(/\/$/, '');
        const date = timed ? server * 1000 : Date.parse(reply.header?.Date ?? reply.header?.date);
        ttlMs = exp * 1000 - (Number.isFinite(date) ? date : started);
      }
      // Check the replacement table before retiring a still-valid grant.
      if (overrides != null) {
        if (typeof overrides !== 'object' || Array.isArray(overrides)) return;
        for (const [original, name] of Object.entries(overrides)) {
          if (typeof name !== 'string' || !/^[a-f0-9]{64}\.[a-z0-9]+$/.test(name) ||
              name.slice(65) !== original.slice(65)) return;
        }
      }
      if (!explicitPaths && (typeof base !== 'string' || !/^(\/[a-z0-9_~.-]+)+$/i.test(base) || /\/\.{1,2}(\/|$)/.test(base) ||
          typeof suffix !== 'string' || !/^[a-z0-9_~.-]*$/i.test(suffix))) return;
      if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0) return;
      // Convert server timestamps to local deadlines, allowing for time spent in transit.
      const expires = started + ttlMs;
      if (expires <= Date.now()) return;
      const refreshAt = started + (timed && Number.isSafeInteger(refresh) && refresh > server && refresh < expiry
        ? (refresh - server) * 1000 : ttlMs * 0.75);
      const hosts = new Map();
      const covered = explicitPaths ? new Set() : undefined;
      data.hosts.forEach((origin, i) => {
        if (typeof origin !== 'string') return;
        if (!compact && !/^https:\/\//i.test(origin)) origin = 'https://' + origin;
        if (!/^https:\/\/(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}\/?$/i.test(origin)) return;
        if (explicitPaths) {
          const pathRow = paths[i];
          if (!pathRow || typeof pathRow !== 'object' || Array.isArray(pathRow)) return;
          const queryRow = queries?.[i];
          if (queries !== undefined && queryRow != null && (typeof queryRow !== 'object' || Array.isArray(queryRow))) return;
          const matched = [];
          for (const name of names) {
            const p = pathRow[name];
            if (p === undefined || p === '') continue;
            if (!validPath(p)) return;
            const q = queryRow?.[name];
            if (q !== undefined && q !== '' && !validQuery(q)) return;
            matched.push(name);
          }
          if (!matched.length) return;
          for (const name of matched) covered.add(name);
        } else if (queries) {
          const row = queries[i];
          if (!row || !names.every(name => validQuery(row[name]))) return;
        } else if (sigs.length) {
          const row = sigs[i];
          if (typeof common[i] !== 'string' || !/^\?[^\s#\\]+=$/.test(common[i]) || !Array.isArray(row) ||
              row.length !== names.length || !row.every(validSignature)) return;
        } else {
          // An explicit empty matrix authorizes a directory only with a complete query.
          if (!validQuery(common[i])) return;
        }
        const url = origin.toLowerCase().replace(/\/$/, '');
        if (!hosts.has(url)) hosts.set(url, i);
      });
      if (!hosts.size || (explicitPaths && covered.size !== names.length)) return;
      const strategy = timing.cdn_strategy || {};
      const max = strategy.max_host_retries, limit = strategy.circuit_break_failures;
      return { base, suffix, hosts, paths: explicitPaths ? paths : undefined, queries, common, sigs, overrides, expires, refreshAt,
        retries: Math.min(Number.isSafeInteger(max) && max >= 0 ? max : 1, hosts.size - 1),
        threshold: Number.isSafeInteger(limit) && limit > 0 ? limit : 2 };
    }

    function schedule() {
      if (timer != null) clearTimeout(timer);
      if (!active || !current || typeof setTimeout !== 'function') return;
      const delay = Math.max(blockedUntil, current.refreshAt) - Date.now();
      timer = setTimeout(refresh, Math.max(1, Math.min(delay, 2147483647)));
      if (timer && timer.unref) timer.unref();
    }

    function warnSignFailure(detail) {
      if (typeof console === 'object' && console && typeof console.warn === 'function') {
        console.warn('[dy] 远端资源换签失败', detail);
      }
    }

    function request(failover = false) {
      if (pending) return pending;
      const started = Date.now();
      if (started < blockedUntil) return Promise.resolve();
      let url = endpoint + '?app_id=' + encodeURIComponent(config.app_id) +
        '&manifest_hash=' + encodeURIComponent(config.manifest_hash);
      for (const [origin, until] of avoidedUntil) {
        if (until <= started) avoidedUntil.delete(origin);
      }
      if (avoidedUntil.size) url += '&failed_hosts=' + encodeURIComponent(Array.from(avoidedUntil.keys(), s => s.slice(8)).slice(0, 4).join(','));
      const response = requestOpenGame(host, { url, method: 'GET', timeout: 10000 });
      pending = response.then(reply => {
        const grant = parse(reply, started);
        if (!grant) {
          const code = reply && reply.statusCode;
          const data = reply && typeof reply.data === 'object' && reply.data;
          const bizCode = data && ((data.BaseResp && data.BaseResp.StatusCode) || data.status_code);
          warnSignFailure(bizCode ? { statusCode: code, code: bizCode } : { statusCode: code || 0 });
        }
        return grant;
      }, err => {
        warnSignFailure({ reason: err && err.message ? 'request_failed' : 'timeout' });
        return undefined;
      }).then(grant => {
        pending = undefined;
        if (grant) {
          current = grant;
          blockedUntil = 0;
          failures.clear();
          // A failover response can still include the failed hosts. Keep those in cooldown.
          for (const origin of avoidedUntil.keys()) {
            if (!failover || !grant.hosts.has(origin)) avoidedUntil.delete(origin);
          }
        } else {
          // Add jitter (22.5s–37.5s) to prevent synchronized retry storms after brief sign API outages.
          blockedUntil = Date.now() + Math.round(cooldownMs * (0.75 + Math.random() * 0.5));
          if (current && current.expires <= Date.now()) current = undefined;
        }
        schedule();
        return grant;
      });
      return pending;
    }

    function refresh() {
      if (!active || pending) return;
      if (!current || Date.now() >= current.refreshAt) request();
      else schedule();
    }

    function obtain() {
      if (!active) {
        if (!waiting) waiting = new Promise(resolve => { resume = resolve; });
        return waiting;
      }
      if (!current || Date.now() >= current.expires) return request();
      if (Date.now() >= current.refreshAt) refresh();
      return Promise.resolve(current);
    }

    function renew(rejected) {
      // Concurrent and late 403s from the old URL share the same replacement.
      if (current !== rejected) return obtain();
      if (!active) return obtain().then(grant => grant === rejected ? renew(rejected) : grant);
      if (pending) return pending;
      const now = Date.now();
      // A single file's 403 must not invalidate other files or block scheduled refreshes.
      if (now < renewAfter) return Promise.resolve();
      renewAfter = now + cooldownMs;
      return request();
    }

    function buildRoute(batch, grant, file, column, name, origin, i) {
      let url;
      if (grant.paths) {
        url = origin + grant.paths[i][file.name] + (grant.queries?.[i]?.[file.name] || '');
      } else {
        const query = grant.queries ? grant.queries[i][file.name]
          : grant.common[i] + (grant.sigs.length ? grant.sigs[i][column] : '');
        url = origin + grant.base + '/' + name.slice(0, 2) + '/' + name + grant.suffix + query;
      }
      // The Web preview permits only this specific, immediately following src assignment.
      if (typeof host.__dyAllowMediaSource === 'function') host.__dyAllowMediaSource(url, file);
      return { origin, grant: batch, url, retries: grant.retries, threshold: grant.threshold };
    }

    function select(batch, file, tried) {
      const now = Date.now();
      // A probe may finish after its replacement credentials have already arrived.
      if (batch && current) batch = current;
      const route = batch?.routes?.get(file.name);
      const grant = batch?.routes ? route?.group : batch;
      const column = route?.column ?? file.column;
      if (!grant || now >= grant.expires) return;
      // Transcoding can replace the object name but never its original signature column.
      const name = grant.overrides?.[file.name] ?? file.name;
      let earliestOrigin, earliestIdx, earliestUntil = Infinity;
      for (const [origin, i] of grant.hosts) {
        if (tried.has(origin)) continue;
        if (grant.paths && !grant.paths[i]?.[file.name]) continue;
        const until = avoidedUntil.get(origin) || 0;
        if (until > now) {
          if (until < earliestUntil) {
            earliestUntil = until;
            earliestOrigin = origin;
            earliestIdx = i;
          }
          continue;
        }
        return buildRoute(batch, grant, file, column, name, origin, i);
      }
      // Only one request triggers a failover refresh during cooldown; subsequent loads still probe earliestOrigin
      // so brief offline recovery does not hard-reject for 22.5s–30s.
      if (earliestOrigin !== undefined) {
        if (pending) return { waitFor: pending };
        if (!active) return;
        if (now >= blockedUntil && now >= failoverAfter) {
          failoverAfter = now + Math.round(cooldownMs * (0.75 + Math.random() * 0.5));
          request(true);
        }
        return { ...buildRoute(batch, grant, file, column, name, earliestOrigin, earliestIdx), probe: true };
      }
    }

    function failed(route) {
      if (route.grant !== current) return;
      const count = (failures.get(route.origin) || 0) + 1;
      if (count >= route.threshold) {
        failures.delete(route.origin);
        avoidedUntil.set(route.origin, Date.now() + cooldownMs);
      } else {
        failures.set(route.origin, count);
      }
    }

    return {
      obtain, renew, select, failed,
      get active() { return active; },
      succeeded(route) {
        if (route.grant !== current && !route.probe) return;
        failures.delete(route.origin);
        avoidedUntil.delete(route.origin);
      },
      setActive(value) {
        active = value;
        if (!active) return schedule();
        if (current) refresh();
        if (waiting) {
          resume(obtain());
          waiting = resume = undefined;
        }
      },
    };
  }
  function assetResolver(host) {
    const marker = 'dy-asset-config.json';
    let fs, raw, present = false;
    try {
      fs = host.getFileSystemManager && host.getFileSystemManager();
      if (fs && fs.accessSync) present = fs.accessSync(marker) !== false;
      if (fs && fs.readFileSync) raw = fs.readFileSync(marker, 'utf8');
    } catch (_) { /* Local builds and complete packages have no split marker. */ }
    const paths = new Map();
    const ids = new Map();
    let signer;
    if (present || raw) {
      let config;
      try { config = JSON.parse(raw); } catch (_) { throw new Error('无效的 ' + marker); }
      if (config?.split === true) {
        if (config.protocol !== 2 || typeof config.app_id !== 'string' || !config.app_id.trim() ||
            typeof config.manifest_hash !== 'string' || !config.manifest_hash.trim()) {
          throw new Error('无效的 ' + marker);
        }
        // Split files are absent locally. A broken manifest cannot fall back to local paths.
        let manifest;
        try { manifest = JSON.parse(fs.readFileSync('dy-asset-manifest.json', 'utf8')); }
        catch (_) { throw new Error('轻包缺少有效的 dy-asset-manifest.json'); }
        const index = assetIndex(manifest);
        // Match the server's sorted, deduplicated object index, independent of ZIP and JSON order.
        const names = [...new Set(Object.values(index).map(file => file.sha256 + '.' + file.ext))].sort();
        const columns = new Map(names.map((name, i) => [name, i]));
        for (const key of Object.keys(index)) {
          const id = 'dy-asset://' + encodeURIComponent(key);
          ids.set(key, id);
          const { type, ext, sha256 } = index[key];
          const name = sha256 + '.' + ext;
          paths.set(id, { key, type, name, column: columns.get(name) });
        }
        signer = assetSigner(host, config, names);
      }
    }

    function resolveAssetPath(path) {
      return ids.get(assetKey(path)) || path;
    }
    return { resolveAssetPath, paths, signer };
  }
  function installMediaRetry(dy, { paths, signer }) {
    if (!signer) return;

    function descriptor(obj, key) {
      for (let p = obj; p; p = Object.getPrototypeOf(p)) {
        const d = Object.getOwnPropertyDescriptor(p, key);
        if (d) return d;
      }
    }

    function failureReason(error, text) {
      if (!error) return;
      if (error.name === 'NotAllowedError' || /NotAllowedError|autoplay|user gesture|user interaction|not allowed/i.test(text)) {
        return 'NotAllowedError';
      }
      if (error.type === 'abort' || error.name === 'AbortError' ||
          /\b(abort(error|ed)?|cancel(l?ed)?|destroy(ed)?)\b|取消|已销毁/i.test(text)) return 'AbortError';
      if (error.errCode === 10004 ||
          /unsupported (media |file |audio |video )?format|format (error|(is )?not supported)|格式错误|不支持的格式|格式不支持/i.test(text)) {
        return 'FormatError';
      }
    }

    function attach(media, type, offscreen) {
      const image = type === 'image';
      if (!Object.isExtensible(media) || (!image && typeof media.onError !== 'function')) return;
      const src = descriptor(media, 'src');
      if (src && !src.set && !src.writable) return;
      const onerror = image && descriptor(media, 'onerror');
      const onload = image && !media.addEventListener && descriptor(media, 'onload');
      const listeners = new Set();
      const hasCanplay = !image && typeof media.onCanplay === 'function';
      const hasCandraw = !image && typeof media.onCandraw === 'function';
      // OffscreenVideo with onCandraw only emits onCandraw after play() begins decoding.
      const deferPlay = job => !(offscreen && hasCandraw) && job.position > 0 && hasCanplay;
      let current = src && src.value, active, handler = null, loadHandler, destroyed = false, playNative, pauseNative, seekNative;
      let retryStateListener = null;

      function notifyRetryState(retrying) {
        if (typeof retryStateListener === 'function') {
          try { retryStateListener(retrying); } catch (_) {}
        }
      }

      let playAttempt = 0;
      function playMedia(job) {
        if (!playNative) return;
        const route = job.route, attempt = ++playAttempt;
        const early = offscreen && hasCandraw && hasCanplay && !job.ready;
        function rejected(error) {
          if (attempt !== playAttempt || job !== active || job.route !== route || job.done || job.waiting || !job.playing) return;
          const reason = failureReason(error, error && (error.errMsg || error.message || String(error)));
          // Some offscreen players need play() to decode, others reject it until canplay.
          if (early && !reason) {
            if (job.ready) return playMedia(job);
            job.resume = true;
            return;
          }
          finish(job, error, reason);
        }
        try {
          const result = playNative.call(media);
          if (result && typeof result.catch === 'function') result.catch(offscreen ? rejected : () => {});
        } catch (error) {
          rejected(error);
        }
      }

      function write(url) {
        current = url;
        if (src && src.set) src.set.call(media, url);
      }

      function notify(error) {
        if (typeof handler === 'function') handler.call(media, error);
        for (const fn of Array.from(listeners)) fn.call(media, error);
      }

      function loaded(event) {
        if (!event || !event.src || event.src === current) ready();
        if (typeof loadHandler === 'function') return loadHandler.apply(media, arguments);
      }

      function finish(job, error, reason) {
        job.done = true;
        notifyRetryState('error');
        // The native error can contain the entire signed URL, even in errMsg.
        const message = (reason || '资源加载失败') + '：' + job.file.key;
        if (type === 'video') return notify(message);
        const event = { type: 'error', errMsg: message };
        if (error && Number.isInteger(error.errCode)) event.errCode = error.errCode;
        notify(event);
      }

      function load(job, credentials) {
        job.waiting = true;
        credentials.then(grant => {
          if (job !== active || job.done || destroyed) return;
          // The app may have gone into the background while a signature or retry was pending.
          if (!signer.active) return load(job, signer.obtain());
          const route = signer.select(grant, job.file, job.tried);
          if (!route) return finish(job, job.lastError);
          if (route.waitFor) return load(job, route.waitFor);
          job.tried.add(route.origin);
          job.route = route;
          job.waiting = false;
          job.ready = false;
          // 签名期间业务若已调用 pause/stop，写 src 前关闭底层 autoplay，避免 Web/端内自动起播。
          if (!image && !job.playing && media.autoplay) media.autoplay = false;
          try {
            write(route.url);
          } catch (error) {
            return failed(error);
          }
          if (job !== active || job.done || job.waiting || destroyed) return;
          if (!job.ready && !job.retries && !job.renewed) job.stale = media.currentTime || 0;
          if (!job.ready && job.resume && job.playing && !deferPlay(job)) {
            if (!(offscreen && hasCandraw && job.position > 0)) job.resume = false;
            playMedia(job);
          }
        }, () => {
          if (job === active && !job.done && !destroyed) finish(job);
        });
      }

      function resetRecovery(job) {
        job.recovering = false;
        job.stallPos = undefined;
        job.stallRetries = 0;
        job.retries = 0;
        if (job.route) {
          job.tried = new Set([job.route.origin]);
          signer.succeeded(job.route);
        }
        job.renewed = false;
        job.forcedRenew = false;
      }

      function ready() {
        const job = active;
        if (!job || job.done || job.waiting || job.ready) return;
        const shouldResume = job.resume;
        const targetPos = job.position;
        job.ready = true;
        job.explicitZero = false;
        job.resume = false;
        notifyRetryState(false);
        // 首次就绪立即清零；长视频失败恢复时须等进度真实前进后再清零，避免首段 canplay 后后续 Range 失败无限交替。
        if (image || !job.recovering) resetRecovery(job);
        if (targetPos > 0 && seekNative) {
          job.pendingSeek = targetPos;
          seekNative.call(media, targetPos);
        }
        if (job === active && !job.done && !job.waiting && !destroyed && (shouldResume || (targetPos > 0 && offscreen && hasCandraw)) && job.playing) {
          playMedia(job);
        }
      }

      function failed(error) {
        if (destroyed || (error && error.src && error.src !== current)) return;
        const job = active;
        if (!job) return notify(error);
        if (job.done || job.waiting) return;
        job.lastError = error;
        const route = job.route;
        const message = error && (error.errMsg || error.message || String(error));
        const reason = failureReason(error, message);
        if (reason) return finish(job, error, reason);
        if (!image) {
          if (job.pendingSeek === undefined) {
            const time = media.currentTime;
            if (Number.isFinite(time) && time >= 0 && (job.ready || time !== job.stale)) {
              if (time > 0 || job.explicitZero) job.position = time;
            }
          }
          job.resume = job.playing;
          job.recovering = true;
          if (job.stallPos === undefined || Math.abs(job.position - job.stallPos) > 1.5) {
            job.stallPos = job.position;
            job.stallRetries = 0;
          }
          const maxStallRetries = (route ? route.retries : 1) + 3;
          if (job.stallRetries >= maxStallRetries) return finish(job, error);
          job.stallRetries++;
        }
        const status = error && (error.statusCode || error.status || error.errCode || error.code);
        const forbidden = Number(status) === 403 || /\b403\b/.test(String(message).replace(/https?:\/\/\S+/gi, ''));
        const nearExpiry = Date.now() >= route.grant.expires - 30000;
        if (forbidden || nearExpiry) {
          if (job.forcedRenew) return finish(job, error);
          const nextCred = signer.renew(route.grant);
          // If renew returned a previously cached silent-refresh grant, allow one forced server renew if that also fails.
          job.forcedRenew = job.renewed;
          job.renewed = true;
          job.tried.clear();
          notifyRetryState(true);
          return load(job, nextCred);
        }
        signer.failed(route);
        if (job.retries >= route.retries) {
          // Fallback: if all hosts failed and grant is approaching expiry (e.g. native player hides HTTP 403), renew once.
          if (!job.forcedRenew && Date.now() >= route.grant.expires - 120000) {
            job.forcedRenew = true;
            job.renewed = true;
            job.tried.clear();
            notifyRetryState(true);
            return load(job, signer.renew(route.grant));
          }
          return finish(job, error);
        }
        job.retries++;
        notifyRetryState(true);
        load(job, Promise.resolve(route.grant));
      }

      // Keep the logical source on the public object and pass only signed URLs to the native setter.
      const props = {
        src: {
          configurable: true,
          get() { return active ? active.id : src && src.get ? src.get.call(media) : current; },
          set(id) {
            if (destroyed) return;
            const file = paths.get(id);
            if (!file) {
              active = undefined;
              return write(id);
            }
            if (active && active.playing && !active.done && !active.waiting && pauseNative) pauseNative.call(media);
            active = { id, file, tried: new Set(), retries: 0, playing: !!media.autoplay, position: 0, explicitZero: false, stale: media.currentTime || 0 };
            notifyRetryState(false);
            if (file.type !== type) return finish(active);
            load(active, signer.obtain());
          },
        },
      };
      function method(name, value) { props[name] = { configurable: true, writable: true, value }; }
      if (image) {
        if (!media.addEventListener && Object.getOwnPropertyDescriptor(media, 'onload')?.configurable !== false) {
          loadHandler = media.onload;
          props.onload = {
            configurable: true,
            get() { return onload && onload.set ? loadHandler : loaded; },
            set(fn) { loadHandler = fn; },
          };
        }
        props.onerror = {
          configurable: true,
          get() { return onerror && onerror.set ? handler : failed; },
          set(fn) { handler = fn; },
        };
        for (const name of ['addEventListener', 'removeEventListener']) {
          const original = media[name];
          if (!original) continue;
          method(name, function (event, fn) {
            if (event !== 'error') return original.apply(media, arguments);
            if (name === 'addEventListener') listeners.add(fn);
            else listeners.delete(fn);
          });
        }
      } else {
        method('onError', fn => { listeners.add(fn); });
        method('offError', fn => { if (fn) listeners.delete(fn); else listeners.clear(); });
        // 换源等签时原生 src 仍可能指向旧资源，回前台不能直接恢复播放。
        props.__dyCanResume = { configurable: true, get: () => !active || (active.playing && !active.waiting && !active.done) };
        props.__dyOnRetryState = { configurable: true, enumerable: false, value: fn => { retryStateListener = fn; } };
        if (typeof media.seek === 'function') {
          seekNative = media.seek;
          method('seek', function (seconds) {
            if (destroyed) return;
            const target = Number(seconds);
            if (active && Number.isFinite(target) && target >= 0) {
              active.position = target;
              active.pendingSeek = target;
              active.explicitZero = target === 0;
              if (active.waiting || !active.ready) return;
            }
            return seekNative.apply(media, arguments);
          });
        }
        for (const name of ['play', 'pause', 'stop', 'destroy']) {
          const original = media[name];
          if (!original) continue;
          if (name === 'play') playNative = original;
          if (name === 'pause') pauseNative = original;
          method(name, function () {
            if (destroyed) return;
            playAttempt++;
            if (active) {
              // Reuse a ready source, but replace a stopped or failed job so late callbacks stay canceled and play() never plays a stale native src.
              if (name === 'play' && (active.stopped || (active.done && !active.ready))) {
                if (active.stopped && active.ready && Date.now() < active.route.grant.expires) {
                  active.stopped = active.done = false;
                  active.retries = 0;
                  active.tried = new Set([active.route.origin]);
                } else {
                  props.src.set(active.id);
                  if (active.done) return;
                }
              }
              active.playing = name === 'play';
              if (name !== 'play') {
                active.resume = false;
                if (media.autoplay) media.autoplay = false;
              }
              if (name === 'stop' && !active.stopped) {
                active.stopped = true;
                active.position = 0;
                if (active.waiting || active.done) active.ready = false;
                active.done = true;
              }
              if (active.playing && !active.done && (active.waiting || (!active.ready && deferPlay(active)))) {
                active.resume = true;
                return;
              }
              if (active.playing) active.resume = false;
            }
            if (name === 'destroy') {
              destroyed = true;
              if (active) active.done = true;
              listeners.clear();
            }
            return original.apply(media, arguments);
          });
        }
      }

      // Some hosts expose read-only prototype methods. Shadow them on this instance only.
      for (const key of Object.keys(props)) {
        const d = Object.getOwnPropertyDescriptor(media, key);
        if (d && !d.configurable) return;
      }
      if (image) {
        if (onerror && onerror.set) onerror.set.call(media, failed);
        if (media.addEventListener) media.addEventListener('load', ready);
        else if (props.onload && onload && onload.set) onload.set.call(media, loaded);
      } else {
        media.onError(failed);
        if (hasCanplay) media.onCanplay(ready);
        if (typeof media.onCandraw === 'function') media.onCandraw(ready);
        if (typeof media.onEnded === 'function') media.onEnded(() => {
          if (active && !media.loop) active.playing = false;
        });
        if (media.onTimeUpdate) media.onTimeUpdate(event => {
          if (active && active.ready && !active.done && !active.waiting) {
            const position = typeof event === 'number' ? event : event && event.position;
            const nextPos = Number.isFinite(position) ? position : media.currentTime || 0;
            if (active.pendingSeek !== undefined) {
              if (Math.abs(nextPos - active.pendingSeek) > 1.5) return;
              active.pendingSeek = undefined;
            }
            active.position = nextPos;
            if (nextPos > 0) active.explicitZero = false;
            if (active.recovering && (active.stallPos === undefined || nextPos >= active.stallPos + 1)) {
              resetRecovery(active);
            }
          }
        });
      }
      Object.defineProperties(media, props);
    }

    for (const name of ['createImage', 'createInnerAudioContext', 'createVideo', 'createOffscreenVideo']) {
      const create = dy[name];
      if (!create) continue;
      const type = name === 'createImage' ? 'image' : name === 'createInnerAudioContext' ? 'audio' : 'video';
      const offscreen = name === 'createOffscreenVideo';
      dy[name] = function () {
        const media = create(...arguments);
        attach(media, type, offscreen);
        return media;
      };
    }
  }
  function installVideoWaiting(dy, options) {
    const checkMs = options && options.checkMs > 0 ? options.checkMs : 500;
    const stallMs = options && options.stallMs > 0 ? options.stallMs : 1200;
    const nowFn = options && typeof options.now === 'function' ? options.now : Date.now;
    let visible = true;
    const activeVideos = new Set();

    function descriptor(obj, key) {
      for (let p = obj; p; p = Object.getPrototypeOf(p)) {
        const d = Object.getOwnPropertyDescriptor(p, key);
        if (d) return d;
      }
    }

    function attach(media) {
      if (!media || !Object.isExtensible(media)) return;
      const hasNativeWaiting = typeof media.onWaiting === 'function';
      const nativeOnWaiting = hasNativeWaiting ? media.onWaiting.bind(media) : null;
      const nativeOffWaiting = hasNativeWaiting && typeof media.offWaiting === 'function' ? media.offWaiting.bind(media) : null;
      const listeners = new Set();
      let destroyed = false, playing = false, started = false, retrying = false, isWaiting = false;
      let lastTime = 0, lastProgressAt = 0, timer = null, nativeBound = false;

      function emitWaiting() {
        if (destroyed) return;
        for (const fn of Array.from(listeners)) {
          try { fn(); } catch (_) {}
        }
      }

      function stopTimer() {
        if (timer != null) {
          clearInterval(timer);
          timer = null;
        }
      }

      function syncTimer() {
        if (hasNativeWaiting) return;
        if (!destroyed && visible && playing && !retrying && listeners.size > 0) {
          if (timer == null && typeof setInterval === 'function') {
            timer = setInterval(checkStall, checkMs);
            if (timer && timer.unref) timer.unref();
          }
        } else {
          stopTimer();
        }
      }

      function markProgress(t) {
        if (!Number.isFinite(t) || t < 0) return;
        const now = nowFn();
        if (!started && t > 0) started = true;
        if (Math.abs(t - lastTime) >= 0.05) {
          lastTime = t;
          lastProgressAt = now;
          isWaiting = false;
        }
      }

      function checkStall() {
        if (destroyed || !visible || !playing || retrying || listeners.size === 0) return stopTimer();
        const now = nowFn();
        const t = Number(media.currentTime) || 0;
        const dur = Number(media.duration) || 0;
        if (!started) {
          if (t > 0) {
            started = true;
            lastTime = t;
            lastProgressAt = now;
          }
          return;
        }
        if (Math.abs(t - lastTime) >= 0.05) {
          lastTime = t;
          lastProgressAt = now;
          isWaiting = false;
          return;
        }
        if (dur > 0 && t >= dur - 0.15) return;
        if (!isWaiting && now - lastProgressAt >= stallMs) {
          isWaiting = true;
          emitWaiting();
        }
      }

      function nativeWaitingHandler() {
        if (destroyed || retrying || !visible) return;
        if (!isWaiting) {
          isWaiting = true;
          emitWaiting();
        }
      }

      function ensureNativeBound() {
        if (!hasNativeWaiting || nativeBound) return;
        nativeBound = true;
        nativeOnWaiting(nativeWaitingHandler);
      }

      // Coordinate with mediaRetry: suppress false heartbeat ticks during domain switch/403 renew,
      // emit a single waiting signal when mid-playback failover begins, and stop cleanly on final error
      // even if user code called zero-arg video.offError().
      const hasRetryHook = typeof media.__dyOnRetryState === 'function';
      const setRetryState = next => {
        if (next === 'error') {
          retrying = false;
          playing = false;
          isWaiting = false;
          stopTimer();
          return;
        }
        retrying = !!next;
        if (retrying) {
          stopTimer();
          if (started && playing && visible && !isWaiting && listeners.size > 0) {
            isWaiting = true;
            emitWaiting();
          }
        } else {
          lastProgressAt = nowFn();
          syncTimer();
        }
      };
      if (hasRetryHook) media.__dyOnRetryState(setRetryState);

      const handle = {
        setVisible(next) {
          if (!next) {
            stopTimer();
            isWaiting = false;
          } else {
            lastProgressAt = nowFn();
            syncTimer();
          }
        },
      };

      const props = {};
      function defineMethod(name, value) {
        const own = Object.getOwnPropertyDescriptor(media, name);
        if (own && !own.configurable) return false;
        props[name] = { configurable: true, writable: true, value };
        return true;
      }

      let stateBound = false;
      let replacingSrc = false;

      const ensureStateBound = () => {
        if (stateBound) return;
        stateBound = true;
        if (typeof media.onCanplay === 'function') {
          media.onCanplay(() => {
            if (destroyed) return;
            started = true;
            isWaiting = false;
            lastTime = Number(media.currentTime) || 0;
            lastProgressAt = nowFn();
            syncTimer();
          });
        }
        if (typeof media.onCandraw === 'function') {
          media.onCandraw(() => {
            if (destroyed) return;
            started = true;
            isWaiting = false;
            lastTime = Number(media.currentTime) || 0;
            lastProgressAt = nowFn();
            syncTimer();
          });
        }
        if (typeof media.onPlay === 'function') {
          media.onPlay(() => {
            if (destroyed) return;
            playing = true;
            isWaiting = false;
            lastProgressAt = nowFn();
            syncTimer();
          });
        }
        if (typeof media.onPause === 'function') {
          media.onPause(() => {
            if (replacingSrc) return;
            playing = false;
            isWaiting = false;
            stopTimer();
          });
        }
        if (typeof media.onStop === 'function') {
          media.onStop(() => {
            playing = false;
            started = false;
            isWaiting = false;
            lastTime = 0;
            stopTimer();
          });
        }
        if (typeof media.onEnded === 'function') {
          media.onEnded(() => {
            isWaiting = false;
            if (!media.loop) {
              playing = false;
              stopTimer();
            } else {
              lastTime = 0;
              lastProgressAt = nowFn();
            }
          });
        }
        if (!hasRetryHook && typeof media.onError === 'function') {
          media.onError(() => {
            playing = false;
            isWaiting = false;
            stopTimer();
          });
        }
        if (typeof media.onTimeUpdate === 'function') {
          media.onTimeUpdate(event => {
            if (destroyed) return;
            const pos = typeof event === 'number' ? event : event && event.position;
            if (Number.isFinite(pos)) markProgress(pos);
            else markProgress(Number(media.currentTime) || 0);
          });
        }
      };

      defineMethod('onWaiting', function (cb) {
        if (destroyed || typeof cb !== 'function') return;
        listeners.add(cb);
        activeVideos.add(handle);
        ensureStateBound();
        ensureNativeBound();
        syncTimer();
      });
      defineMethod('offWaiting', function (cb) {
        if (cb === undefined) listeners.clear();
        else listeners.delete(cb);
        if (listeners.size === 0) {
          activeVideos.delete(handle);
          stopTimer();
          if (nativeBound && nativeOffWaiting) {
            nativeOffWaiting(nativeWaitingHandler);
            nativeBound = false;
          }
        }
      });

      // Reset state on source replacement when src is configurable.
      const srcDesc = descriptor(media, 'src');
      if (srcDesc && srcDesc.set && (!Object.getOwnPropertyDescriptor(media, 'src') || Object.getOwnPropertyDescriptor(media, 'src').configurable)) {
        props.src = {
          configurable: true,
          get() { return srcDesc.get ? srcDesc.get.call(media) : undefined; },
          set(v) {
            started = false;
            isWaiting = false;
            lastTime = 0;
            lastProgressAt = nowFn();
            playing = !!media.autoplay;
            syncTimer();
            replacingSrc = true;
            try {
              return srcDesc.set.call(media, v);
            } finally {
              replacingSrc = false;
            }
          },
        };
      }

      const wrapMethod = (name, before) => {
        const orig = media[name];
        if (typeof orig !== 'function') return;
        defineMethod(name, function () {
          if (!destroyed) before(arguments);
          return orig.apply(media, arguments);
        });
      };

      wrapMethod('play', () => {
        playing = true;
        lastTime = Number(media.currentTime) || 0;
        lastProgressAt = nowFn();
        syncTimer();
      });
      wrapMethod('pause', () => {
        playing = false;
        isWaiting = false;
        stopTimer();
      });
      wrapMethod('stop', () => {
        playing = false;
        started = false;
        isWaiting = false;
        lastTime = 0;
        stopTimer();
      });
      wrapMethod('seek', args => {
        const target = Number(args[0]);
        if (Number.isFinite(target) && target >= 0) lastTime = target;
        lastProgressAt = nowFn();
        isWaiting = false;
      });
      wrapMethod('destroy', () => {
        destroyed = true;
        playing = false;
        started = false;
        isWaiting = false;
        stopTimer();
        listeners.clear();
        activeVideos.delete(handle);
        if (nativeBound && nativeOffWaiting) {
          nativeOffWaiting(nativeWaitingHandler);
          nativeBound = false;
        }
      });

      Object.defineProperties(media, props);
    }

    for (const name of ['createVideo', 'createOffscreenVideo']) {
      const create = dy[name];
      if (typeof create !== 'function') continue;
      dy[name] = function () {
        const media = create(...arguments);
        attach(media);
        return media;
      };
    }

    return {
      setVisible(next) {
        visible = !!next;
        for (const v of activeVideos) v.setVisible(visible);
      },
    };
  }
  function safeArea(host) {
    const BOUNDS_EPSILON = 2;
    const RESIZE_THRESHOLD = 16;
    const STALE_POLL_DELAYS = [32, 80, 160, 160];
    const listeners = new Map();
    let current = null;
    let receive = null;
    let listening = false;
    let revision = 0;
    let dispatch = null;
    let verifyNotifications = false;
    let confirmation;
    let settled = null;
    let stalePoll = null;

    // Web 预览会把受限宿主（如全局 tt）做成访问即抛的代理；探测失败时降级为无订阅，保留初始快照路径。
    function hostMethod(name) {
      try {
        const method = host[name];
        return typeof method === 'function' ? method : null;
      } catch (_) {
        return null;
      }
    }

    function rectangle(raw) {
      if (!raw || ![raw.left, raw.top, raw.right, raw.bottom].every(Number.isFinite) ||
          raw.right < raw.left || raw.bottom < raw.top) return null;
      const { left, top, right, bottom } = raw;
      return Object.freeze({ left, top, right, bottom, width: right - left, height: bottom - top });
    }

    function readSystemInfo() {
      const getSystemInfo = hostMethod('getSystemInfoSync');
      if (!getSystemInfo) return null;
      try { return getSystemInfo.call(host); } catch (_) { return null; }
    }

    function windowSize(info) {
      const width = Number.isFinite(info?.windowWidth) && info.windowWidth > 0 ? info.windowWidth : null;
      const height = Number.isFinite(info?.windowHeight) && info.windowHeight > 0 ? info.windowHeight : null;
      return width !== null && height !== null ? { width, height } : null;
    }

    function applyFallback(rect, raw, sysInfo) {
      const info = sysInfo !== undefined ? sysInfo : (readSystemInfo() || raw);
      if (!info || !/^(android|ios)$/i.test(info.platform)) return rect;
      const width = Number.isFinite(info?.windowWidth) && info.windowWidth > 0 ? info.windowWidth : null;
      const height = Number.isFinite(info?.windowHeight) && info.windowHeight > 0 ? info.windowHeight : null;
      // Android 横屏详情下宿主 deviceOrientation 字段可能仍报 "portrait"，优先以实际视口宽高判横竖屏。
      const landscape = (width !== null && height !== null && width !== height)
        ? width > height
        : info.deviceOrientation === 'landscape';
      const insetX = landscape ? 30 : 20;
      const insetY = landscape ? 20 : 30;
      let { left, top, right, bottom } = rect;
      if (left === 0) left = insetX;
      if (top === 0) top = insetY;
      if (width !== null && right === width) right = width - insetX;
      if (height !== null && bottom === height) bottom = height - insetY;
      if (right < left) { left = rect.left; right = rect.right; }
      if (bottom < top) { top = rect.top; bottom = rect.bottom; }
      return Object.freeze({ left, top, right, bottom, width: right - left, height: bottom - top });
    }

    function isOutOfBounds(rawRect, win) {
      if (!rawRect || !win) return false;
      return rawRect.left < -BOUNDS_EPSILON || rawRect.top < -BOUNDS_EPSILON ||
        rawRect.right > win.width + BOUNDS_EPSILON || rawRect.bottom > win.height + BOUNDS_EPSILON;
    }

    function isStaleAfterResize(rawRect, rawKey, win) {
      if (!rawRect || !rawKey || !win || !settled || !settled.win) return false;
      const prev = settled.win;
      const dw = Math.abs(win.width - prev.width);
      const dh = Math.abs(win.height - prev.height);
      if (dw <= RESIZE_THRESHOLD && dh <= RESIZE_THRESHOLD) return false;
      if (rawKey !== settled.rawKey) return false;
      // 窗口显著扩大后，safeArea 仍与旧快照逐字段相同且右/底边滞留在旧窗口内，判定为切页过渡残留。
      const grewW = win.width > prev.width + RESIZE_THRESHOLD;
      const grewH = win.height > prev.height + RESIZE_THRESHOLD;
      return (grewW && rawRect.right <= prev.width + BOUNDS_EPSILON) ||
        (grewH && rawRect.bottom <= prev.height + BOUNDS_EPSILON);
    }

    function evaluate(raw, sysInfo, allowStale = false) {
      const rawRect = rectangle(raw && raw.safeArea);
      if (!rawRect) return { status: 'invalid', value: null, win: null, rawKey: null };
      const avoidAreas = Array.isArray(raw.avoidAreas) ? raw.avoidAreas.map(rectangle).filter(Boolean) : [];
      const info = sysInfo !== undefined ? sysInfo : (readSystemInfo() || raw);
      const win = windowSize(info);
      const rawKey = JSON.stringify({ safeArea: rawRect, avoidAreas });
      if (isOutOfBounds(rawRect, win)) {
        return { status: 'out_of_bounds', value: null, win, rawKey };
      }
      const value = Object.freeze({
        safeArea: applyFallback(rawRect, raw, info),
        avoidAreas: Object.freeze(avoidAreas),
        hasAvoidAreas: avoidAreas.length > 0,
      });
      if (!allowStale && isStaleAfterResize(rawRect, rawKey, win)) {
        return { status: 'stale', value, win, rawKey };
      }
      return { status: 'ok', value, win, rawKey };
    }

    function recordSettled(res) {
      if (res && res.win && res.rawKey) settled = { win: res.win, rawKey: res.rawKey };
    }

    function cancelStalePoll() {
      if (!stalePoll) return;
      clearTimeout(stalePoll.timer);
      stalePoll = null;
    }

    function startStalePoll(allowFallbackRelease) {
      if (typeof setTimeout !== 'function' || !hostMethod('getSystemInfoSync')) return;
      cancelStalePoll();
      const poll = { timer: undefined, attempt: 0, allowFallbackRelease };
      stalePoll = poll;
      function step() {
        if (stalePoll !== poll) return;
        poll.timer = undefined;
        const isFinal = poll.attempt >= STALE_POLL_DELAYS.length;
        const before = revision;
        let info;
        try { info = host.getSystemInfoSync(); } catch (_) {}
        if (stalePoll !== poll || before !== revision) return;
        const res = evaluate(info, info, isFinal && poll.allowFallbackRelease);
        if (res.status === 'ok') {
          cancelStalePoll();
          recordSettled(res);
          if (JSON.stringify(current) !== JSON.stringify(res.value)) publish(res.value);
          return;
        }
        if (isFinal) {
          stalePoll = null;
          return;
        }
        poll.timer = setTimeout(step, STALE_POLL_DELAYS[poll.attempt++]);
      }
      poll.timer = setTimeout(step, STALE_POLL_DELAYS[poll.attempt++]);
    }

    function publish(value, excluded) {
      if (value !== null) cancelStalePoll();
      if (confirmation) {
        confirmation.candidates.delete(JSON.stringify(value));
        if (!confirmation.candidates.size) cancelConfirmation();
      }
      current = value;
      const version = ++revision;
      const previousDispatch = dispatch;
      dispatch = { delivered: new Set(excluded) };
      try {
        for (const [callback, acceptsNull] of [...listeners]) {
          if (version !== revision) break;
          if (!dispatch.delivered.has(callback) && listeners.has(callback) && (value || acceptsNull)) {
            dispatch.delivered.add(callback);
            try { callback(value); } catch (error) { console.error('[GameExtra.SafeArea]', error); }
          }
        }
      } finally {
        dispatch = previousDispatch;
      }
    }

    function query() {
      const before = revision;
      try {
        const info = host.getSystemInfoSync();
        const res = evaluate(info, info);
        if (before !== revision) return;
        if (res.status === 'ok') {
          cancelStalePoll();
          recordSettled(res);
          current = res.value;
        } else if (res.status === 'out_of_bounds' || res.status === 'stale') {
          current = null;
          startStalePoll(res.status === 'stale');
        } else {
          current = null;
        }
      } catch (_) { /* An event-only host can still supply the cached snapshot. */ }
    }

    function cancelConfirmation() {
      if (!confirmation) return;
      clearTimeout(confirmation.timer);
      confirmation = undefined;
    }

    function confirmLater(value, source) {
      if (typeof setTimeout !== 'function') return;
      const key = JSON.stringify(value);
      if (confirmation?.candidates.get(key) === source) return;
      const pending = confirmation ??= { candidates: new Map(), timer: undefined, attempt: 0 };
      pending.candidates.set(key, source);
      // A newly received snapshot gets a full confirmation window even if older ones are pending.
      clearTimeout(pending.timer);
      pending.attempt = 0;
      scheduleConfirmation(pending);
    }

    function scheduleConfirmation(pending) {
      const delays = [0, 32, 80, 160];
      if (!pending.candidates.size || pending.attempt === delays.length) {
        confirmation = undefined;
        return;
      }
      pending.timer = setTimeout(() => {
        if (confirmation !== pending) return;
        pending.timer = undefined;
        const before = revision;
        let res;
        try {
          const info = host.getSystemInfoSync();
          res = evaluate(info, info);
        } catch (_) {}
        if (confirmation !== pending) return;
        const latest = res && res.status === 'ok' ? res.value : null;
        const key = JSON.stringify(latest);
        if (before === revision && latest && pending.candidates.delete(key)) {
          recordSettled(res);
          if (key !== JSON.stringify(current)) publish(latest);
        }
        if (confirmation === pending && pending.timer === undefined) scheduleConfirmation(pending);
      }, delays[pending.attempt++]);
    }

    function connect(collectReplay = false) {
      if (receive) return;
      const before = revision;
      let subscribing = collectReplay;
      let replayed = false;
      function changed(raw) {
        if (receive !== changed) return;
        if (!rectangle(raw && raw.safeArea)) return;
        let res;
        if (verifyNotifications) {
          const before = revision;
          const getSystemInfo = hostMethod('getSystemInfoSync');
          if (!getSystemInfo || before !== revision || receive !== changed) return;
          let info;
          try { info = getSystemInfo.call(host); } catch (_) {}
          if (before !== revision || receive !== changed) return;
          res = evaluate(raw, info);
          const confirmedRes = evaluate(info, info);
          if (res.status === 'invalid') return;
          if (res.status === 'out_of_bounds' || res.status === 'stale') {
            if (subscribing) {
              current = null;
              replayed = true;
              startStalePoll(res.status === 'stale');
            } else if (confirmedRes.status === 'out_of_bounds' || confirmedRes.status === 'stale') {
              startStalePoll(confirmedRes.status === 'stale');
              if (current !== null) publish(null);
            }
            return;
          }
          const confirmed = confirmedRes.status === 'ok' ? confirmedRes.value : null;
          if (JSON.stringify(confirmed) !== JSON.stringify(res.value)) {
            confirmLater(res.value, changed);
            return;
          }
          if (JSON.stringify(current) === JSON.stringify(res.value)) return;
        } else {
          res = evaluate(raw);
          if (res.status === 'invalid') return;
          if (res.status === 'out_of_bounds' || res.status === 'stale') {
            startStalePoll(res.status === 'stale');
            if (subscribing) {
              current = null;
              replayed = true;
            } else if (current !== null) {
              publish(null);
            }
            return;
          }
        }
        cancelStalePoll();
        recordSettled(res);
        if (subscribing) {
          // A synchronous replay is part of the refresh, not a new dispatch to the same listeners.
          current = res.value;
          replayed = true;
        } else {
          publish(res.value);
        }
      }
      receive = changed;
      const subscribe = hostMethod('onSafeAreaChange');
      if (subscribe) {
        listening = true;
        try {
          subscribe.call(host, changed);
        } catch (_) {
          if (receive === changed) {
            listening = false;
            try { hostMethod('offSafeAreaChange')?.call(host, changed); } catch {}
          }
        }
      }
      subscribing = false;
      if (!replayed && revision === before && hostMethod('getSystemInfoSync')) query();
    }

    function getSafeArea() {
      if (!receive) connect();
      else if (!listening && hostMethod('getSystemInfoSync')) query();
      return current;
    }

    function refreshSafeArea() {
      // Pending snapshots can still be confirmed by the current getter after resubscribing.
      const previous = current;
      const previousDispatch = dispatch;
      const version = ++revision;
      cancelStalePoll();
      verifyNotifications = true;
      current = null;
      const unsubscribe = hostMethod('offSafeAreaChange');
      if (version !== revision) return current;
      if (receive && listening && unsubscribe) {
        const oldReceive = receive;
        receive = null;
        listening = false;
        try {
          unsubscribe.call(host, oldReceive);
        } catch (_) {
          if (version === revision) {
            receive = oldReceive;
            listening = true;
          }
        }
        if (version !== revision) return current;
        if (!receive) connect(true);
        else if (hostMethod('getSystemInfoSync')) query();
      } else if (!receive) connect(true);
      else if (hostMethod('getSystemInfoSync')) query();
      if (version === revision) {
        if (JSON.stringify(previous) !== JSON.stringify(current)) publish(current);
        else if (previousDispatch) publish(current, previousDispatch.delivered);
      }
      return current;
    }

    const listenerLastKeys = new WeakMap();
    const wrappedListeners = new WeakMap();
    function roundedSafeAreaKey(value) {
      if (!value || !value.safeArea) return '';
      const s = value.safeArea;
      const r = (n) => Math.round(+n || 0);
      const av = Array.isArray(value.avoidAreas)
        ? value.avoidAreas.map((a) => `${r(a.left)},${r(a.top)},${r(a.width)},${r(a.height)}`).join(';')
        : '';
      return `${r(s.left)},${r(s.top)},${r(s.width)},${r(s.height)}|${av}`;
    }

    function onSafeAreaChange(callback) {
      if (typeof callback !== 'function') return;
      connect();
      let wrapped = wrappedListeners.get(callback);
      if (!wrapped) {
        wrapped = function (value) {
          const key = roundedSafeAreaKey(value);
          if (key && listenerLastKeys.get(callback) === key) return;
          if (key) listenerLastKeys.set(callback, key);
          callback(value);
        };
        wrappedListeners.set(callback, wrapped);
      }
      listeners.set(wrapped, false);
    }

    function offSafeAreaChange(callback) {
      listenerLastKeys.delete(callback);
      const wrapped = wrappedListeners.get(callback);
      if (wrapped) {
        listeners.delete(wrapped);
        wrappedListeners.delete(callback);
      }
      listeners.delete(callback);
    }

    function watchSafeArea(callback) {
      if (typeof callback !== 'function') throw new TypeError('Expected a safe area callback');
      let last;
      function deliver(value) {
        const key = roundedSafeAreaKey(value) || JSON.stringify(value);
        if (key === last) return;
        last = key;
        try { callback(value); } catch (error) { console.error('[GameExtra.SafeArea]', error); }
      }
      connect();
      listeners.set(deliver, true);
      deliver(getSafeArea());
      return {
        get supportsChanges() { return listeners.has(deliver) && listening; },
        unsubscribe() {
          if (!listeners.delete(deliver)) return;
          if (listeners.size || !listening) return;
          const unsubscribeHost = hostMethod('offSafeAreaChange');
          if (!unsubscribeHost) return;
          cancelConfirmation();
          cancelStalePoll();
          const previous = receive;
          receive = null;
          listening = false;
          try { unsubscribeHost.call(host, previous); } catch (error) { console.warn('[GameExtra.SafeArea]', error); }
        }
      };
    }

    connect();
    return { getSafeArea, refreshSafeArea, onSafeAreaChange, offSafeAreaChange, watchSafeArea };
  }
  function longArticle(host, deferFeedReady, sendFirstSceneReady) {
    function unavailable(method) {
      return new Error("dy." + method + " is unavailable in the current host");
    }

    function request(send, operation) {
      return new Promise((resolve, reject) => {
        send({
          success: resolve,
          fail(reason) {
            if (reason instanceof Error) return reject(reason);
            const error = new Error(reason && reason.errMsg || String(reason || operation + " failed"));
            error.cause = reason;
            reject(error);
          },
        });
      });
    }

    function call(method, params = {}) {
      if (typeof host.callGameContainerMethod !== "function") throw unavailable(method);
      return request(callbacks => host.callGameContainerMethod({ method, params, ...callbacks }), method);
    }

    async function reportFirstSceneReady(costTimeMs) {
      if (!Number.isSafeInteger(costTimeMs) || costTimeMs < 0) {
        throw new RangeError("costTimeMs must be a non-negative integer in milliseconds");
      }
      if (typeof host.reportScene !== "function") throw unavailable("reportFirstSceneReady");
      if (typeof deferFeedReady === "function") {
        // The CLI owns the launch clock and the single 7001 notification.
        const ready = deferFeedReady();
        ready();
        return;
      }
      await request(callbacks => sendFirstSceneReady(host, costTimeMs, callbacks), "reportFirstSceneReady");
    }

    async function queryArticle() {
      const reply = await call("getLongArticleInfo");
      if (!reply || !reply.data || typeof reply.data.aid !== "string") {
        throw new Error("getLongArticleInfo returned an invalid aid");
      }
      return reply.data;
    }

    async function getLongArticleInfo() {
      const { aid } = await queryArticle();
      return { aid };
    }

    async function enterDetail() {
      await call("enterDetail");
    }

    async function setBtnVisibility(show) {
      if (typeof show !== "boolean") throw new TypeError("show must be a boolean");
      await call("setBtnVisibility", { show });
    }

    return { api: { getLongArticleInfo, enterDetail, setBtnVisibility, reportFirstSceneReady }, queryArticle };
  }
  function cloudArchive(transport, getLongArticleInfo) {
    var endpoint = openGameEndpoints().archive;
    var limit = 25 * 1024;
    var tooLarge = 4001039;

    function error(code, message) { return { ok: false, code: code, message: message }; }

    function byteLength(value) {
      var size = 0;
      for (var i = 0; i < value.length; i++) {
        var character = value.charCodeAt(i);
        if (character < 128) size++;
        else if (character < 2048) size += 2;
        else if (character >= 0xd800 && character <= 0xdbff &&
                 value.charCodeAt(i + 1) >= 0xdc00 && value.charCodeAt(i + 1) <= 0xdfff) {
          size += 4;
          i++;
        } else size += 3;
        if (size > limit) break;
      }
      return size;
    }

    // i64 milliseconds; a gateway may render it as a decimal string.
    function timestamp(value) {
      if (value == null) return null;
      if (typeof value === "string" && /^\d+$/.test(value)) value = Number(value);
      return Number.isSafeInteger(value) && value >= 0 ? value : undefined;
    }

    // The gateway's log id, for tracing a call on the server side.
    function logidOf(header) {
      if (!header || typeof header !== "object") return undefined;
      for (var key in header) if (key.toLowerCase() === "x-tt-logid" && header[key]) return String(header[key]);
    }

    function parseReply(reply, op) {
      var http = reply && reply.statusCode;
      if (!Number.isInteger(http) || http <= 0) return error(-1, "dy.request returned no statusCode");
      var body = reply.data;
      if (typeof body === "string") {
        try { body = JSON.parse(body); } catch (_) { /* keep the text for the HTTP error */ }
      }
      var obj = body !== null && typeof body === "object" && !Array.isArray(body);
      if (obj && body.BaseResp != null) {
        var base = body.BaseResp;
        if (!Number.isInteger(base.StatusCode)) return error(-2, "Invalid BaseResp");
        if (base.StatusCode !== 0) return error(base.StatusCode, base.StatusMessage || "Archive service error");
      }
      if (http < 200 || http >= 300) {
        return error(-1, "HTTP " + http + (typeof body === "string" && body ? ": " + body.slice(0, 200) : ""));
      }
      if (!obj) return error(-2, "Expected a JSON object");
      var time = timestamp(body.update_time);
      if (time === undefined) return error(-2, "Invalid update_time");
      if (op === "save") return time == null ? error(-2, "Missing update_time") : { ok: true, code: 0, updateTime: time };
      if (typeof body.exist !== "boolean" || (body.exist && typeof body.archive !== "string"))
        return error(-2, "Invalid archive response");
      return { ok: true, code: 0, exist: body.exist, archive: body.exist ? body.archive : null, updateTime: body.exist ? time : null };
    }

    // No client to create: every call resolves the current item, then calls the archive service with it.
    async function run(op, archive) {
      if (op === "save") {
        if (typeof archive !== "string") return error(-3, "Expected a string");
        if (byteLength(archive) > limit) return error(tooLarge, "Archive exceeds 25 KB");
      }
      if (!transport || typeof transport.request !== "function") return error(-1, "Cloud archive transport unavailable: no dy.request");
      var itemId;
      try {
        itemId = (await getLongArticleInfo()).aid;
      } catch (e) {
        return error(-1, "getLongArticleInfo failed: " + (e && e.message || e));
      }
      if (!itemId.trim()) return error(-1, "getLongArticleInfo returned an empty item id");
      var data = { item_id: itemId };
      if (op === "save") data.archive = archive;
      var reply;
      try {
        reply = await requestOpenGame(transport, {
          url: endpoint + op,
          method: "POST",
          header: { "content-type": "application/json" },
          data: data,
        });
      } catch (e) {
        return error(-1, e && e.message || "Transport failed");
      }
      var result = parseReply(reply, op);
      var logid = logidOf(reply.header);
      if (logid) result.logid = logid;
      return result;
    }

    // Calls run one at a time in call order: the server keeps the last save it receives,
    // so a later save must not overtake an earlier one, and a load after a save reads it back.
    var queue = Promise.resolve();
    function serial(op, archive) {
      var result = queue.then(function () { return run(op, archive); });
      queue = result.catch(function () {});
      return result;
    }

    return {
      loadArchive: function () { return serial("get"); },
      saveArchive: function (archive) { return serial("save", archive); },
    };
  }
  var assets = assetResolver(host);
  dy.resolveAssetPath = assets.resolveAssetPath;
  installMediaRetry(dy, assets);
  var videoWaiting = installVideoWaiting(dy);
  syncAssetVisibility();
  var article = longArticle(host, deferFeedReady, sendFirstSceneReady);
  Object.assign(dy, area, article.api, cloudArchive(dy, article.queryArticle));
  /*DY-FEATURES-END*/

  root.dy = Object.freeze(dy);
  if (typeof module !== 'undefined' && module.exports) module.exports = dy;
})(typeof GameGlobal !== 'undefined' && GameGlobal ? GameGlobal : typeof window !== 'undefined' && window ? window : globalThis,
   typeof tt !== 'undefined' ? tt : undefined,
   typeof __dyCreateCanvas === 'function' ? __dyCreateCanvas : undefined,
   typeof __dyDeferFeedReady === 'function' ? __dyDeferFeedReady : undefined);
