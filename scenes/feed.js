// Feed 场景（独立文件）：仅独立单击，无拖动/长按/双击/弹窗
// 首帧即用明亮冬雪底色 + 完整诗句与控件秒出并上报 Ready，随后无缝叠入封面与 Wan 3.0 视频

import { playFeedSfx } from '../audio.js';
import {
  createSnow,
  drawButton,
  drawCoverImage,
  drawDarkCard,
  drawPaperCard,
  drawSealStamp,
  hitTest,
  markWeather,
  roundRectPath,
  state,
} from '../story-core.js';
import { createVideoPlayer } from '../video-player.js';

export function createScene() {
  let app = null;
  let snow = null;
  let coverImg = null;
  let videoPlayer = null;
  let scrimCache = null;
  let disposed = false;
  let downPoint = null;
  let downTime = 0;

  let btnCold = null;
  let btnWarm = null;
  let btnEnter = null;

  function computeLayout() {
    if (!app) return;
    // 底部主按钮与并排天气开关（严格居中于安全区内，不贴右侧互动图标列）
    btnEnter = app.placeCenteredHitbox({
      width: 420,
      height: 92,
      hardMinWidth: 260,
      minHeight: 88,
      preferredY: 1120,
      bottomGap: 14,
      avoidGap: 20,
    });
    const rowTop = Math.max(app.safe.top + 480, btnEnter.top - 104);
    const rowBand = app.centeredBand(rowTop, rowTop + 90);
    const gap = 12;
    const totalW = Math.min(420, Math.max(264, rowBand.width - 8));
    const halfW = Math.floor((totalW - gap) / 2);
    const startX = rowBand.cx - (halfW * 2 + gap) / 2;
    btnCold = {
      left: startX,
      top: rowTop,
      right: startX + halfW,
      bottom: rowTop + 90,
      width: halfW,
      height: 90,
    };
    btnWarm = {
      left: startX + halfW + gap,
      top: rowTop,
      right: startX + halfW * 2 + gap,
      bottom: rowTop + 90,
      width: halfW,
      height: 90,
    };
  }

  function buildScrimCache() {
    if (!app || !scrimCache) return;
    const w = app.canvas.width;
    const h = app.canvas.height;
    scrimCache.resize(w, h, 1);
    const sctx = scrimCache.ctx;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, w, h);
    // 静态上下柔暗衬底（离线缓存一次，避免每帧创建渐变）
    const topG = sctx.createLinearGradient(0, 0, 0, h * 0.32);
    topG.addColorStop(0, 'rgba(24, 38, 54, 0.56)');
    topG.addColorStop(1, 'rgba(24, 38, 54, 0)');
    sctx.fillStyle = topG;
    sctx.fillRect(0, 0, w, h * 0.32);

    const botG = sctx.createLinearGradient(0, h * 0.52, 0, h);
    botG.addColorStop(0, 'rgba(20, 30, 42, 0)');
    botG.addColorStop(0.55, 'rgba(20, 30, 42, 0.42)');
    botG.addColorStop(1, 'rgba(18, 26, 36, 0.72)');
    sctx.fillStyle = botG;
    sctx.fillRect(0, h * 0.52, w, h * 0.48);
    scrimCache.invalidate();
  }

  function mount(hostApp) {
    app = hostApp;
    disposed = false;
    snow = createSnow(30);
    scrimCache = app.createLayerCache(64, 64);
    buildScrimCache();
    computeLayout();

    // 异步加载 Feed 封面与 Wan 3.0 视频，绝不阻塞首屏 Ready
    coverImg = new Image();
    coverImg.onload = () => {
      if (!disposed && app) app.invalidate();
    };
    coverImg.src = typeof dy !== 'undefined' && typeof dy.resolveAssetPath === 'function'
      ? dy.resolveAssetPath('assets/feed-cover.jpg')
      : 'assets/feed-cover.jpg';

    videoPlayer = createVideoPlayer({
      onFrame: () => {
        if (!disposed && app) app.invalidate();
      },
    });
    videoPlayer.load('assets/v-feed.mp4', { loop: true });
  }

  function onLayout(sizeChanged) {
    computeLayout();
    if (sizeChanged && scrimCache) buildScrimCache();
  }

  function cancelPress() {
    downPoint = null;
  }

  function update(dt) {
    if (disposed || !snow) return false;
    const intensity = state.weather === 'cold' ? 1.85 : state.weather === 'warm' ? 0.35 : 0.9;
    snow.update(dt, intensity);
    return true;
  }

  function onPointer(type, p) {
    if (disposed || !p) return null;
    if (type === 'pointerdown') {
      downPoint = { x: p.x, y: p.y };
      downTime = performance.now();
      return null;
    }
    if (type === 'pointercancel') {
      downPoint = null;
      return null;
    }
    if (type === 'pointerup') {
      if (!downPoint) return null;
      const dx = p.x - downPoint.x;
      const dyP = p.y - downPoint.y;
      const dt = performance.now() - downTime;
      downPoint = null;
      // Feed 只认独立单击（小位移、短按）
      if (dx * dx + dyP * dyP > 24 * 24 || dt > 800) return null;

      if (hitTest(btnEnter, p)) {
        playFeedSfx('tap');
        app.vibrate();
        return 'enter-detail';
      }
      if (hitTest(btnCold, p)) {
        markWeather('cold');
        playFeedSfx('choice');
        app.vibrate();
        app.invalidate();
        return 'weather-cold';
      }
      if (hitTest(btnWarm, p)) {
        markWeather('warm');
        playFeedSfx('choice');
        app.vibrate();
        app.invalidate();
        return 'weather-warm';
      }
    }
    return null;
  }

  function render() {
    if (!app || disposed) return;
    const ctx = app.ctx;
    const cw = app.canvas.width;
    const ch = app.canvas.height;

    // 1. 全屏背景：优先 Wan 3.0 视频 -> 次选静态高清封面 -> 首帧兜底雪景亮蓝灰底色
    let drewMedia = videoPlayer ? videoPlayer.drawCover(ctx, cw, ch) : false;
    if (!drewMedia) {
      drewMedia = drawCoverImage(ctx, coverImg, cw, ch);
    }
    if (!drewMedia) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#c8d7e4';
      ctx.fillRect(0, 0, cw, ch);
    }

    // 2. 天象情绪叠色（零渐变：纯半透明色膜）
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (state.weather === 'cold') {
      ctx.fillStyle = 'rgba(72, 114, 152, 0.22)';
      ctx.fillRect(0, 0, cw, ch);
    } else if (state.weather === 'warm') {
      ctx.fillStyle = 'rgba(244, 198, 126, 0.18)';
      ctx.fillRect(0, 0, cw, ch);
    }

    // 3. 离屏缓存的静态上下柔暗衬底
    if (scrimCache && scrimCache.canvas.width > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(scrimCache.canvas, 0, 0, scrimCache.canvas.width, scrimCache.canvas.height, 0, 0, cw, ch);
    }

    // 4. 设计坐标 720×1560 UI 层
    app.applyDesignTransform(ctx);
    const snowAlpha = state.weather === 'cold' ? 0.95 : state.weather === 'warm' ? 0.25 : 0.65;
    snow.draw(ctx, snowAlpha);

    const font = app.font;
    const topBand = app.centeredBand(app.safe.top + 8, app.safe.top + 190);
    const cx = topBand.cx;

    // 顶部标题与印章（贴近顶部安全区，绝不遮挡老翁眼睛与面部）
    const subTxt = '白居易 · 新乐府 · 苦宫市也';
    ctx.font = `600 24px ${font}`;
    const subW = Math.min(Math.max(180, topBand.width - 70), ctx.measureText(subTxt).width || 270);
    drawSealStamp(ctx, cx - subW / 2 - 14, topBand.top + 20, 15, '唐', font, '#b8422c');
    app.drawFittedText(ctx, subTxt, {
      x: cx + 20,
      y: topBand.top + 20,
      maxWidth: Math.max(180, topBand.width - 70),
      maxHeight: 34,
      fontSize: 24,
      minFontSize: 20,
      fontFamily: font,
      color: '#fff6e6',
      maxLines: 1,
    });
    app.drawFittedText(ctx, '卖炭翁：长安风雪行', {
      x: cx,
      y: topBand.top + 68,
      maxWidth: Math.max(240, topBand.width - 10),
      maxHeight: 58,
      fontSize: 44,
      minFontSize: 30,
      fontFamily: font,
      fontWeight: '700',
      color: '#fffdf8',
      maxLines: 1,
    });

    // 下方诗句与体感悟语卡片（紧凑精炼，紧贴并排天气按钮上方）
    const cardH = 112;
    const cardTop = btnCold.top - cardH - 12;
    const cardBand = app.centeredBand(cardTop, cardTop + cardH);
    const cwCard = Math.min(436, Math.max(290, cardBand.width - 8));
    const cxCard = cardBand.cx - cwCard / 2;

    // 实时双状态条（移至诗句卡正上方，彻底把上半屏完整留给老翁面部与晴朗雪山！）
    const statH = 66;
    const statY = cardTop - statH - 10;
    const statW = cwCard;
    const statX = cxCard;
    drawDarkCard(ctx, statX, statY, statW, statH, 16, 'rgba(20, 32, 46, 0.78)', 'rgba(255, 240, 212, 0.36)');

    const isCold = state.weather === 'cold';
    const isWarm = state.weather === 'warm';
    const tempVal = isCold ? 0.25 : isWarm ? 0.85 : 0.45;
    const priceVal = isCold ? 0.96 : isWarm ? 0.38 : 0.6;
    const halfW = (statW - 42) / 2;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 22px ${font}`;
    ctx.fillStyle = isCold ? '#a6d8ff' : '#ffe3ad';
    ctx.fillText(isCold ? '体温：冻得发抖' : isWarm ? '体温：稍觉暖和' : '体温：衣单怕冷', statX + 14, statY + 23);
    roundRectPath(ctx, statX + 14, statY + 43, halfW, 11, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    roundRectPath(ctx, statX + 14, statY + 43, Math.max(10, halfW * tempVal), 11, 5);
    ctx.fillStyle = isCold ? '#66b8ff' : '#f2a24d';
    ctx.fill();

    const rx = statX + 28 + halfW;
    ctx.fillStyle = isCold ? '#ffe08a' : isWarm ? '#ff9d8f' : '#f5e8cf';
    ctx.fillText(isCold ? '炭价：能换衣食' : isWarm ? '炭价：暴跌难活' : '炭价：尚未定价', rx, statY + 23);
    roundRectPath(ctx, rx, statY + 43, halfW, 11, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fill();
    roundRectPath(ctx, rx, statY + 43, Math.max(10, halfW * priceVal), 11, 5);
    ctx.fillStyle = isCold ? '#f0be59' : '#d65e4c';
    ctx.fill();

    drawPaperCard(ctx, cxCard, cardTop, cwCard, cardH, 18, 'rgba(250, 245, 234, 0.93)', 'rgba(138, 98, 56, 0.45)');
    const poemLine = '可怜身上衣正单，心忧炭贱愿天寒';
    const noteLine = isCold
      ? '寒风刺骨，炭价够换衣粮——这就是矛盾心理'
      : isWarm
        ? '天暖了，可炭卖贱了，拿什么换衣裳粮食？'
        : '点下方天气开关，试“怕冷”还是“盼冷”';

    app.drawFittedText(ctx, poemLine, {
      x: cardBand.cx,
      y: cardTop + 37,
      maxWidth: cwCard - 24,
      maxHeight: 40,
      fontSize: 25,
      minFontSize: 20,
      fontFamily: font,
      fontWeight: '700',
      color: '#2c221b',
      maxLines: 1,
    });
    app.drawFittedText(ctx, noteLine, {
      x: cardBand.cx,
      y: cardTop + 80,
      maxWidth: cwCard - 24,
      maxHeight: 38,
      fontSize: 22,
      minFontSize: 18,
      fontFamily: font,
      color: isCold ? '#8d3624' : isWarm ? '#734a20' : '#4d4136',
      maxLines: 1,
    });

    // 并排两个天象开关按钮
    drawButton(
      ctx,
      btnCold,
      '吹起寒风',
      {
        bg: isCold ? '#2e6188' : 'rgba(42, 74, 102, 0.92)',
        border: '#c8e4fb',
        subLabel: '更冷 · 炭价涨',
        fontSize: 28,
        active: isCold,
      },
      font,
      app.drawFittedText
    );
    drawButton(
      ctx,
      btnWarm,
      '唤来暖阳',
      {
        bg: isWarm ? '#b8762c' : 'rgba(122, 84, 42, 0.92)',
        border: '#fae2b8',
        subLabel: '暖和 · 炭价跌',
        fontSize: 28,
        active: isWarm,
      },
      font,
      app.drawFittedText
    );

    // 底部常驻主题自绘入口按钮
    const engaged = state.triedCold || state.triedWarm;
    drawButton(
      ctx,
      btnEnter,
      engaged ? '帮老翁赶车进城 →' : '帮老翁赶车进城',
      {
        bg: '#b8422c',
        border: engaged ? '#ffe7a6' : '#f4d1b4',
        subLabel: '亲历五幕 · 零答题体感游学',
        fontSize: 36,
        active: engaged,
      },
      font,
      app.drawFittedText
    );
  }

  function unmount() {
    disposed = true;
    downPoint = null;
    if (videoPlayer) {
      videoPlayer.destroy();
      videoPlayer = null;
    }
    if (coverImg) {
      coverImg.onload = null;
      coverImg.src = '';
      coverImg = null;
    }
    if (scrimCache) {
      scrimCache.dispose();
      scrimCache = null;
    }
    snow = null;
    app = null;
  }

  return { mount, unmount, onLayout, update, onPointer, render, cancelPress };
}
