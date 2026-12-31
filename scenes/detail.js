// 详情页场景（独立文件，detail 分包入口）
// 完整五幕零答题体感游学：南山劳作 -> 冬日活命账 -> 滑屏扫雪读史 -> 强权对峙 -> 荒唐天平 -> 《采风手札》

import { disposeDetailAudio, playDetailSfx, playFeedSfx } from '../audio.js';
import {
  ACTS,
  CONTRAST_GROUPS,
  POEM_COUPLETS,
  SEAL_BY_ID,
  WORD_SEALS,
  collectSeal,
  createSnow,
  drawButton,
  drawCoverImage,
  drawDarkCard,
  drawPaperCard,
  drawSealStamp,
  hitTest,
  markRunCompleted,
  markScrollViewed,
  resetJourneyRun,
  roundRectPath,
  state,
  wrapTextLines,
} from '../story-core.js';
import { createVideoPlayer } from '../video-player.js';

export async function prepareScene() {
  // 轻量按需准备：详情首帧不阻塞等待全部视频，当前幕媒体进入后再渐进切换
  return true;
}

export function createScene() {
  let app = null;
  let snow = null;
  let videoPlayer = null;
  let coverCache = {};
  let scrimCache = null;
  let disposed = false;
  let loadedActId = -1;

  // 滑动扫雪状态（仅详情页安全区内启用）
  let dragStart = null;
  let dragAccum = 0;

  // 本帧可点击矩形（渲染与命中共用）
  let hits = {};

  function buildScrimCache() {
    if (!app || !scrimCache) return;
    const w = app.canvas.width;
    const h = app.canvas.height;
    scrimCache.resize(w, h, 1);
    const sctx = scrimCache.ctx;
    sctx.setTransform(1, 0, 0, 1, 0, 0);
    sctx.clearRect(0, 0, w, h);
    const topG = sctx.createLinearGradient(0, 0, 0, h * 0.25);
    topG.addColorStop(0, 'rgba(20, 32, 46, 0.56)');
    topG.addColorStop(1, 'rgba(20, 32, 46, 0)');
    sctx.fillStyle = topG;
    sctx.fillRect(0, 0, w, h * 0.25);

    const botG = sctx.createLinearGradient(0, h * 0.44, 0, h);
    botG.addColorStop(0, 'rgba(18, 28, 40, 0)');
    botG.addColorStop(0.55, 'rgba(18, 28, 40, 0.46)');
    botG.addColorStop(1, 'rgba(16, 24, 34, 0.78)');
    sctx.fillStyle = botG;
    sctx.fillRect(0, h * 0.44, w, h * 0.56);
    scrimCache.invalidate();
  }

  function ensureActMedia(actId) {
    if (disposed || actId === loadedActId) return;
    const act = ACTS[actId];
    if (!act) return;
    loadedActId = actId;

    // 释放非当前幕封面缓存（只留当前幕 + 最多 1 张，防止详情内存堆高）
    Object.keys(coverCache).forEach((k) => {
      if (Number(k) !== actId) {
        const old = coverCache[k];
        if (old) {
          old.onload = null;
          old.src = '';
        }
        delete coverCache[k];
      }
    });

    const img = new Image();
    img.onload = () => {
      if (!disposed && app) app.invalidate();
    };
    img.src = typeof dy !== 'undefined' && typeof dy.resolveAssetPath === 'function'
      ? dy.resolveAssetPath(act.cover)
      : act.cover;
    coverCache[actId] = img;

    if (videoPlayer) {
      videoPlayer.load(act.video, { loop: false });
    }
    if (actId === 3) {
      playDetailSfx('hoof');
    }
  }

  function goToAct(idx) {
    const clamped = Math.max(0, Math.min(ACTS.length - 1, idx));
    state.actIndex = clamped;
    state.activeSealId = null;
    state.scrollOpen = false;
    ensureActMedia(clamped);
    if (app) app.invalidate();
  }

  function mount(hostApp) {
    app = hostApp;
    disposed = false;
    loadedActId = -1;
    snow = createSnow(26);
    scrimCache = app.createLayerCache(64, 64);
    buildScrimCache();
    videoPlayer = createVideoPlayer({
      onFrame: () => {
        if (!disposed && app) app.invalidate();
      },
    });
    ensureActMedia(state.actIndex);
  }

  function onLayout(sizeChanged) {
    if (sizeChanged && scrimCache) buildScrimCache();
  }

  function cancelPress() {
    dragStart = null;
    dragAccum = 0;
  }

  function update(dt) {
    if (disposed || !snow) return false;
    const isCold = state.actIndex === 1 && state.act2Weather === 'cold';
    snow.update(dt, isCold ? 1.7 : state.actIndex === 2 ? 1.35 : 0.75);
    return true;
  }

  function triggerSnowPush() {
    if (state.snowSteps < 2) {
      state.snowSteps += 1;
      playDetailSfx(state.snowSteps === 1 ? 'snow' : 'cart');
      app.vibrate();
      app.invalidate();
    }
  }

  function openScroll(tab = 0) {
    state.scrollOpen = true;
    state.scrollTab = tab;
    state.activeSealId = null;
    markScrollViewed();
    playFeedSfx('tap');
    app.invalidate();
  }

  function onPointer(type, p) {
    if (disposed || !p) return null;

    if (type === 'pointerdown') {
      dragStart = { x: p.x, y: p.y };
      dragAccum = 0;
      return null;
    }

    if (type === 'pointermove') {
      if (!dragStart) return null;
      // 第 3 幕允许在安全区内左右滑动扫雪推车（避开宿主拦截区）
      if (!state.scrollOpen && state.actIndex === 2 && state.snowSteps < 2 && app.isPointInteractive(p)) {
        const dx = p.x - dragStart.x;
        dragAccum += Math.abs(dx);
        dragStart = { x: p.x, y: p.y };
        if (dragAccum >= 95) {
          dragAccum = 0;
          triggerSnowPush();
        }
      }
      return null;
    }

    if (type === 'pointercancel') {
      dragStart = null;
      dragAccum = 0;
      return null;
    }

    if (type === 'pointerup') {
      dragStart = null;
      dragAccum = 0;

      // 1. 若正展开《采风手札》视图
      if (state.scrollOpen) {
        if (hitTest(hits.scrollClose, p)) {
          state.scrollOpen = false;
          state.activeSealId = null;
          playFeedSfx('tap');
          app.invalidate();
          return null;
        }
        if (hitTest(hits.tab0, p)) {
          state.scrollTab = 0;
          state.activeSealId = null;
          playFeedSfx('tap');
          app.invalidate();
          return null;
        }
        if (hitTest(hits.tab1, p)) {
          state.scrollTab = 1;
          state.activeSealId = null;
          playFeedSfx('tap');
          app.invalidate();
          return null;
        }
        if (hitTest(hits.tab2, p)) {
          state.scrollTab = 2;
          state.activeSealId = null;
          playFeedSfx('tap');
          app.invalidate();
          return null;
        }
        if (state.scrollTab === 1 && Array.isArray(hits.sealGrid)) {
          for (let i = 0; i < hits.sealGrid.length; i++) {
            const item = hits.sealGrid[i];
            if (hitTest(item.rect, p)) {
              const isNew = collectSeal(item.id);
              state.activeSealId = item.id;
              if (isNew) playDetailSfx('chime');
              else playFeedSfx('tap');
              app.vibrate();
              app.invalidate();
              return null;
            }
          }
        }
        if (state.scrollTab === 2 && hitTest(hits.poemToggle, p)) {
          state.poemPage = state.poemPage === 0 ? 1 : 0;
          playFeedSfx('tap');
          app.invalidate();
          return null;
        }
        if (hitTest(hits.restart, p)) {
          resetJourneyRun();
          ensureActMedia(0);
          playFeedSfx('choice');
          app.vibrate();
          app.invalidate();
          return null;
        }
        return null;
      }

      // 2. 顶部辅助按钮：「白话」与「手札」
      if (hitTest(hits.btnTrans, p)) {
        state.showTrans = !state.showTrans;
        playFeedSfx('tap');
        app.invalidate();
        return null;
      }
      if (hitTest(hits.btnScroll, p)) {
        openScroll(state.act5Step >= 2 ? 0 : 1);
        return null;
      }

      // 3. 诗句词印注签点击
      if (Array.isArray(hits.sealChips)) {
        for (let i = 0; i < hits.sealChips.length; i++) {
          const chip = hits.sealChips[i];
          if (hitTest(chip.rect, p)) {
            const isNew = collectSeal(chip.id);
            state.activeSealId = state.activeSealId === chip.id ? null : chip.id;
            if (isNew) playDetailSfx('chime');
            else playFeedSfx('tap');
            app.vibrate();
            app.invalidate();
            return null;
          }
        }
      }

      // 4. 关闭已展开的词印小注签
      if (state.activeSealId && hitTest(hits.sealNote, p)) {
        state.activeSealId = null;
        playFeedSfx('tap');
        app.invalidate();
        return null;
      }

      // 5. 五幕专属体感交互
      const actIdx = state.actIndex;
      if (actIdx === 0) {
        if (hitTest(hits.primary, p)) {
          if (state.charcoalJin < 500) {
            state.charcoalJin = 500;
            collectSeal('faxin');
            collectSeal('nanshan');
            playDetailSfx('snow');
          } else if (state.charcoalJin < 1000) {
            state.charcoalJin = 1000;
            collectSeal('cangcang');
            playDetailSfx('chime');
          } else {
            playFeedSfx('tap');
            goToAct(1);
            return null;
          }
          app.vibrate();
          app.invalidate();
          return null;
        }
      } else if (actIdx === 1) {
        if (hitTest(hits.act2Cold, p)) {
          state.act2Weather = 'cold';
          state.act2Checked = true;
          collectSeal('hesuoying');
          playFeedSfx('choice');
          app.vibrate();
          app.invalidate();
          return null;
        }
        if (hitTest(hits.act2Warm, p)) {
          state.act2Weather = 'warm';
          state.act2Checked = true;
          collectSeal('hesuoying');
          playFeedSfx('choice');
          app.vibrate();
          app.invalidate();
          return null;
        }
        if (hitTest(hits.primary, p)) {
          collectSeal('hesuoying');
          playFeedSfx('tap');
          goToAct(2);
          return null;
        }
      } else if (actIdx === 2) {
        if (hitTest(hits.primary, p)) {
          if (state.snowSteps < 2) {
            triggerSnowPush();
          } else {
            playFeedSfx('tap');
            goToAct(3);
          }
          return null;
        }
      } else if (actIdx === 3) {
        const act4 = ACTS[3];
        if (hitTest(hits.primary, p)) {
          if (state.act4Beat < act4.beats.length) {
            const beat = act4.beats[state.act4Beat];
            state.act4Feedback = beat.result;
            beat.seals.forEach((sid) => collectSeal(sid));
            state.act4Beat += 1;
            if (state.act4Beat === 1) {
              playDetailSfx('edict');
            } else {
              playFeedSfx('choice');
            }
            app.vibrate();
            app.invalidate();
          } else {
            playFeedSfx('tap');
            goToAct(4);
          }
          return null;
        }
      } else if (actIdx === 4) {
        if (hitTest(hits.primary, p)) {
          if (state.act5Step === 0) {
            state.act5Step = 1;
            collectSeal('jiang');
            collectSeal('xibude');
            collectSeal('zhi');
            collectSeal('hongsha');
            playFeedSfx('choice');
            app.vibrate();
            app.invalidate();
          } else if (state.act5Step === 1) {
            state.act5Step = 2;
            markRunCompleted();
            playDetailSfx('chime');
            app.vibrate();
            app.invalidate();
          } else {
            openScroll(0);
          }
          return null;
        }
      }
    }
    return null;
  }

  function renderScrollOverlay(ctx, font) {
    const safe = app.safe;
    const band = app.centeredBand(safe.top + 8, safe.bottom - 10);
    const panelW = Math.min(548, Math.max(320, band.width + 20));
    const panelX = band.cx - panelW / 2;
    const panelTop = safe.top + 8;
    const panelH = Math.max(600, safe.bottom - safe.top - 16);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = 'rgba(18, 24, 32, 0.72)';
    ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);

    app.applyDesignTransform(ctx);
    drawPaperCard(ctx, panelX, panelTop, panelW, panelH, 26, 'rgba(250, 245, 232, 0.97)', '#8f6338');

    // 标题行与返回按钮
    const closeW = 104;
    const closeH = 88;
    hits.scrollClose = {
      left: panelX + panelW - closeW - 14,
      top: panelTop + 12,
      right: panelX + panelW - 14,
      bottom: panelTop + 12 + closeH,
      width: closeW,
      height: closeH,
    };
    drawSealStamp(ctx, panelX + 40, panelTop + 54, 18, '札', font, '#b8422c');
    app.drawFittedText(ctx, '白居易 · 采风手札', {
      x: panelX + (panelW - closeW) / 2 + 12,
      y: panelTop + 54,
      maxWidth: panelW - closeW - 96,
      maxHeight: 54,
      fontSize: 34,
      minFontSize: 24,
      fontFamily: font,
      fontWeight: '700',
      color: '#2d2118',
      maxLines: 1,
    });
    drawButton(ctx, hits.scrollClose, '收起', {
      bg: '#efe5cf',
      border: '#a67b4d',
      text: '#4a3522',
      fontSize: 26,
      radius: 16,
    }, font, app.drawFittedText);

    // 3 个页签（高度均 >= 88）
    const tabY = panelTop + 110;
    const tabGap = 10;
    const tabW = (panelW - 32 - tabGap * 2) / 3;
    const tabs = ['三组对比', `词印 ${state.collectedSeals.length}/13`, '全诗卷轴'];
    for (let i = 0; i < 3; i++) {
      const r = {
        left: panelX + 16 + i * (tabW + tabGap),
        top: tabY,
        right: panelX + 16 + i * (tabW + tabGap) + tabW,
        bottom: tabY + 88,
        width: tabW,
        height: 88,
      };
      hits[`tab${i}`] = r;
      const act = state.scrollTab === i;
      drawButton(ctx, r, tabs[i], {
        bg: act ? '#b8422c' : '#ebe0c9',
        border: act ? '#f6d2b0' : '#bda282',
        text: act ? '#fff8ee' : '#4a3625',
        fontSize: 25,
        radius: 14,
      }, font, app.drawFittedText);
    }

    // 底部主按钮：再入长安风雪
    const restartRect = {
      left: panelX + 26,
      top: panelTop + panelH - 106,
      right: panelX + panelW - 26,
      bottom: panelTop + panelH - 14,
      width: panelW - 52,
      height: 92,
    };
    hits.restart = restartRect;
    drawButton(ctx, restartRect, '再入长安风雪', {
      bg: '#b8422c',
      border: '#f6d8ba',
      subLabel: `已收集词印 ${state.collectedSeals.length}/13 · 游历 ${state.completedRuns} 次`,
      fontSize: 32,
      radius: 20,
    }, font, app.drawFittedText);

    const bodyTop = tabY + 104;
    const bodyBot = restartRect.top - 14;
    const bodyH = bodyBot - bodyTop;
    const innerX = panelX + 20;
    const innerW = panelW - 40;

    if (state.scrollTab === 0) {
      // 页签 0：三组对比 + 主题与艺术手法
      let y = bodyTop;
      const boxH = Math.min(138, Math.floor((bodyH - 150) / 3));
      for (let i = 0; i < CONTRAST_GROUPS.length; i++) {
        const g = CONTRAST_GROUPS[i];
        drawPaperCard(ctx, innerX, y, innerW, boxH - 10, 16, '#fffaf0', '#cfba9b');
        app.drawFittedText(ctx, g.title, {
          x: innerX + innerW / 2,
          y: y + 26,
          maxWidth: innerW - 24,
          maxHeight: 32,
          fontSize: 24,
          minFontSize: 20,
          fontFamily: font,
          fontWeight: '700',
          color: '#9e3824',
          maxLines: 1,
        });
        app.drawFittedText(ctx, `${g.left}  VS  ${g.right}`, {
          x: innerX + innerW / 2,
          y: y + boxH * 0.56,
          maxWidth: innerW - 26,
          maxHeight: boxH - 54,
          fontSize: 23,
          minFontSize: 19,
          fontFamily: font,
          color: '#34271d',
          maxLines: 2,
        });
        y += boxH;
      }
      const sumH = Math.max(96, bodyBot - y);
      drawPaperCard(ctx, innerX, y, innerW, sumH, 16, '#f2e6cf', '#a87d4e');
      ctx.font = `22px ${font}`;
      ctx.fillStyle = '#332418';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const lines = wrapTextLines(
        ctx,
        '主题：借“苦宫市也”揭露封建掠夺、同情底层百姓，体现新乐府“为事而作”。手法：辞质而径、卒章显事。',
        innerW - 28
      );
      lines.slice(0, 4).forEach((ln, idx) => {
        ctx.fillText(ln, innerX + 14, y + 14 + idx * 29);
      });
    } else if (state.scrollTab === 1) {
      // 页签 1：13 枚水墨词印墙（点击即可点亮翻看注释）
      hits.sealGrid = [];
      const cols = 3;
      const gGap = 10;
      const cellW = (innerW - gGap * (cols - 1)) / cols;
      const cellH = 88;
      const rowsNeeded = Math.ceil(WORD_SEALS.length / cols);
      const maxNoteH = 110;
      const availH = bodyH - maxNoteH - 12;
      const stepY = Math.min(cellH + 8, Math.max(88, Math.floor(availH / rowsNeeded)));

      for (let i = 0; i < WORD_SEALS.length; i++) {
        const s = WORD_SEALS[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        const rx = innerX + col * (cellW + gGap);
        const ry = bodyTop + row * stepY;
        const rect = { left: rx, top: ry, right: rx + cellW, bottom: ry + cellH, width: cellW, height: cellH };
        hits.sealGrid.push({ id: s.id, rect });
        const owned = state.collectedSeals.indexOf(s.id) >= 0;
        const selected = state.activeSealId === s.id;
        const chipText = s.id === 'huangyi' ? '黄衣使者\n白衫儿' : s.id === 'hongsha' ? '半匹红纱\n一丈绫' : s.word;
        drawButton(ctx, rect, chipText, {
          bg: selected ? '#9e321e' : owned ? '#d99b66' : '#e5dac3',
          border: selected ? '#ffe6a3' : owned ? '#9e4728' : '#bcae96',
          text: selected ? '#fffaf0' : owned ? '#2b180e' : '#6c5d4d',
          fontSize: s.word.length >= 6 ? 19 : 24,
          radius: 14,
        }, font, app.drawFittedText);
      }

      const noteY = bodyBot - maxNoteH;
      drawPaperCard(ctx, innerX, noteY, innerW, maxNoteH, 16, '#fff8ea', '#b8422c');
      const curSeal = state.activeSealId ? SEAL_BY_ID[state.activeSealId] : null;
      const txt = curSeal
        ? `【${curSeal.word}】${curSeal.explain}`
        : '点上方任意一枚词印，翻看注释并点亮印章！集齐 13 枚即“词印全璧”。';
      app.drawFittedText(ctx, txt, {
        x: innerX + innerW / 2,
        y: noteY + maxNoteH / 2,
        maxWidth: innerW - 28,
        maxHeight: maxNoteH - 18,
        fontSize: 25,
        minFontSize: 20,
        fontFamily: font,
        color: '#2f2116',
        maxLines: 3,
      });
    } else {
      // 页签 2：全诗卷轴（每页 5 联原文/白话对照 + 《望岳》彩蛋）
      const startIdx = state.poemPage * 5;
      const slice = POEM_COUPLETS.slice(startIdx, startIdx + 5);
      let y = bodyTop;
      const rowH = Math.min(92, Math.floor((bodyH - 165) / 5));
      for (let i = 0; i < slice.length; i++) {
        const c = slice[i];
        app.drawFittedText(ctx, c.orig, {
          x: innerX + innerW / 2,
          y: y + rowH * 0.30,
          maxWidth: innerW - 14,
          maxHeight: 34,
          fontSize: 24,
          minFontSize: 19,
          fontFamily: font,
          fontWeight: '700',
          color: '#2a1f16',
          maxLines: 1,
        });
        app.drawFittedText(ctx, c.trans, {
          x: innerX + innerW / 2,
          y: y + rowH * 0.72,
          maxWidth: innerW - 14,
          maxHeight: 44,
          fontSize: 20,
          minFontSize: 15,
          fontFamily: font,
          color: '#6b533b',
          maxLines: 2,
        });
        y += rowH;
      }

      const eggY = bodyBot - 154;
      drawPaperCard(ctx, innerX, eggY, innerW, 56, 12, '#f2e6cf', '#b89468');
      app.drawFittedText(ctx, '彩蛋对比：《望岳》问答抒豪情，本诗问答寄同情。', {
        x: innerX + innerW / 2,
        y: eggY + 28,
        maxWidth: innerW - 20,
        maxHeight: 40,
        fontSize: 21,
        minFontSize: 17,
        fontFamily: font,
        color: '#69341d',
        maxLines: 1,
      });

      hits.poemToggle = {
        left: innerX,
        top: bodyBot - 88,
        right: innerX + innerW,
        bottom: bodyBot,
        width: innerW,
        height: 88,
      };
      drawButton(ctx, hits.poemToggle, state.poemPage === 0 ? '翻看下五联 →' : '← 回到前五联', {
        bg: '#eadcc0',
        border: '#9e774c',
        text: '#3b2919',
        fontSize: 26,
        radius: 16,
      }, font, app.drawFittedText);
    }
  }

  function render() {
    if (!app || disposed) return;
    const ctx = app.ctx;
    const cw = app.canvas.width;
    const ch = app.canvas.height;
    const font = app.font;
    const act = ACTS[state.actIndex];
    hits = { sealChips: [], sealGrid: [] };

    // 1. 全屏背景：Wan 3.0 视频 -> 当前幕高清封面 -> 明亮雪天兜底色
    let drewMedia = videoPlayer ? videoPlayer.drawCover(ctx, cw, ch) : false;
    if (!drewMedia) {
      drewMedia = drawCoverImage(ctx, coverCache[state.actIndex], cw, ch);
    }
    if (!drewMedia) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#cddce8';
      ctx.fillRect(0, 0, cw, ch);
    }

    // 2. 第 2 幕天气色调叠层
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (state.actIndex === 1) {
      if (state.act2Weather === 'cold') {
        ctx.fillStyle = 'rgba(64, 108, 148, 0.22)';
        ctx.fillRect(0, 0, cw, ch);
      } else {
        ctx.fillStyle = 'rgba(244, 198, 122, 0.18)';
        ctx.fillRect(0, 0, cw, ch);
      }
    }

    // 3. 离屏缓存柔暗衬底
    if (scrimCache && scrimCache.canvas.width > 0) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.drawImage(scrimCache.canvas, 0, 0, scrimCache.canvas.width, scrimCache.canvas.height, 0, 0, cw, ch);
    }

    // 4. 若打开了《采风手札》全画布视图
    if (state.scrollOpen) {
      renderScrollOverlay(ctx, font);
      return;
    }

    app.applyDesignTransform(ctx);
    snow.draw(ctx, state.actIndex === 1 && state.act2Weather === 'warm' ? 0.25 : 0.72);

    // 5. 顶栏：幕次进度 + 「白话」 + 「手札」按钮（均 >= 88 高）
    const safe = app.safe;
    const topBarY = safe.top + 8;
    const topBand = app.centeredBand(topBarY, topBarY + 90);
    const sideW = 104;
    const transRect = {
      left: topBand.right - sideW * 2 - 8,
      top: topBarY,
      right: topBand.right - sideW - 8,
      bottom: topBarY + 88,
      width: sideW,
      height: 88,
    };
    const scrollRect = {
      left: topBand.right - sideW,
      top: topBarY,
      right: topBand.right,
      bottom: topBarY + 88,
      width: sideW,
      height: 88,
    };
    hits.btnTrans = transRect;
    hits.btnScroll = scrollRect;

    // 左侧幕次标签卡
    const tagW = Math.max(180, transRect.left - topBand.left - 10);
    drawDarkCard(ctx, topBand.left, topBarY, tagW, 88, 18, 'rgba(22, 34, 48, 0.74)', 'rgba(255, 242, 214, 0.34)');
    app.drawFittedText(ctx, `${act.tag} · ${act.title}`, {
      x: topBand.left + tagW / 2,
      y: topBarY + 30,
      maxWidth: tagW - 20,
      maxHeight: 36,
      fontSize: 27,
      minFontSize: 21,
      fontFamily: font,
      fontWeight: '700',
      color: '#fff8ea',
      maxLines: 1,
    });
    // 五幕点状进度
    for (let i = 0; i < 5; i++) {
      const dx = topBand.left + tagW / 2 + (i - 2) * 26;
      const dyDot = topBarY + 66;
      ctx.beginPath();
      ctx.arc(dx, dyDot, i === state.actIndex ? 7 : 5, 0, Math.PI * 2);
      ctx.fillStyle = i < state.actIndex ? '#f2be68' : i === state.actIndex ? '#d95338' : 'rgba(255,255,255,0.35)';
      ctx.fill();
    }

    drawButton(ctx, transRect, state.showTrans ? '原文' : '白话', {
      bg: state.showTrans ? '#2e6188' : 'rgba(26, 38, 52, 0.78)',
      border: 'rgba(255, 240, 212, 0.45)',
      fontSize: 26,
      radius: 16,
    }, font, app.drawFittedText);
    drawButton(ctx, scrollRect, '手札', {
      bg: 'rgba(184, 66, 44, 0.90)',
      border: '#f6d6b6',
      subLabel: `${state.collectedSeals.length}/13`,
      fontSize: 26,
      radius: 16,
    }, font, app.drawFittedText);

    // 6. 底部主操作按钮（placeCenteredHitbox 严格居中避让）
    let primaryLabel = '下一步';
    let primarySub = '';
    if (state.actIndex === 0) {
      if (state.charcoalJin < 500) {
        primaryLabel = '挥斧伐薪 · 进窑烧炭';
        primarySub = '劳作攒炭 0 → 500 斤';
      } else if (state.charcoalJin < 1000) {
        primaryLabel = '出窑拾炭 · 装满千斤';
        primarySub = '劳作攒炭 500 → 1000 斤';
      } else {
        primaryLabel = '装车启程 → 第二幕';
        primarySub = '千斤炭已成 · 去算活命账';
      }
    } else if (state.actIndex === 1) {
      primaryLabel = '披雪赶车进城 → 第三幕';
      primarySub = state.act2Weather === 'cold' ? '盼冷求生，带炭入城' : '天暖炭贱，仍得碰运气';
    } else if (state.actIndex === 2) {
      if (state.snowSteps < 2) {
        primaryLabel = '用力推车前行（或滑屏扫雪）';
        primarySub = `距市南门还有 ${2 - state.snowSteps} 段冰辙`;
      } else {
        primaryLabel = '市南门歇脚 → 第四幕';
        primarySub = '牛困人饥 · 忽闻马蹄急';
      }
    } else if (state.actIndex === 3) {
      if (state.act4Beat < ACTS[3].beats.length) {
        primaryLabel = ACTS[3].beats[state.act4Beat].btnText;
        primarySub = `宫使第 ${state.act4Beat + 1}/2 步逼迫`;
      } else {
        primaryLabel = '望车兴叹 → 第五幕';
        primarySub = '强权掠走千斤炭';
      }
    } else if (state.actIndex === 4) {
      if (state.act5Step === 0) {
        primaryLabel = '放上宫使的“炭直”';
        primarySub = '半匹红纱一丈绫 vs 千斤炭';
      } else if (state.act5Step === 1) {
        primaryLabel = '系向牛头 · 望车向北';
        primarySub = '卒章显事，全诗戛然而止';
      } else {
        primaryLabel = '翻开白居易《采风手札》';
        primarySub = '三组对比 · 13枚词印 · 全诗卷轴';
      }
    }

    const primaryRect = app.placeCenteredHitbox({
      width: 500,
      height: 94,
      hardMinWidth: 260,
      minHeight: 88,
      preferredY: safe.bottom - 108,
      bottomGap: 14,
      avoidGap: 12,
    });
    hits.primary = primaryRect;

    // 7. 互动主区卡片（位于主按钮上方）
    const panelH = state.actIndex === 1 || state.actIndex === 4 ? 268 : state.actIndex === 3 ? 248 : 226;
    const panelTop = primaryRect.top - panelH - 14;
    const panelBand = app.centeredBand(panelTop, panelTop + panelH);
    const cardW = Math.min(520, Math.max(310, panelBand.width + 12));
    const cardX = panelBand.cx - cardW / 2;

    drawPaperCard(ctx, cardX, panelTop, cardW, panelH, 22, 'rgba(250, 245, 234, 0.93)', 'rgba(138, 98, 56, 0.45)');

    // 诗句 / 白话显示
    if (state.showTrans) {
      app.drawFittedText(ctx, act.trans, {
        x: panelBand.cx,
        y: panelTop + 42,
        maxWidth: cardW - 34,
        maxHeight: 68,
        fontSize: 25,
        minFontSize: 20,
        fontFamily: font,
        color: '#2e5170',
        maxLines: 2,
      });
    } else {
      app.drawFittedText(ctx, act.poem[0], {
        x: panelBand.cx,
        y: panelTop + 32,
        maxWidth: cardW - 30,
        maxHeight: 38,
        fontSize: 28,
        minFontSize: 21,
        fontFamily: font,
        fontWeight: '700',
        color: '#2b2017',
        maxLines: 1,
      });
      app.drawFittedText(ctx, act.poem[1], {
        x: panelBand.cx,
        y: panelTop + 68,
        maxWidth: cardW - 30,
        maxHeight: 38,
        fontSize: 28,
        minFontSize: 21,
        fontFamily: font,
        fontWeight: '700',
        color: '#2b2017',
        maxLines: 1,
      });
    }

    // 各幕核心体感可视化组件
    const midY = panelTop + 98;
    if (state.actIndex === 0) {
      // 炭重进度条 + 肖像描写三印记
      roundRectPath(ctx, cardX + 24, midY + 4, cardW - 48, 18, 9);
      ctx.fillStyle = 'rgba(70, 56, 42, 0.18)';
      ctx.fill();
      roundRectPath(ctx, cardX + 24, midY + 4, Math.max(16, (cardW - 48) * (state.charcoalJin / 1000)), 18, 9);
      ctx.fillStyle = '#332924';
      ctx.fill();
      app.drawFittedText(ctx, `木炭已成：${state.charcoalJin} / 1000 斤`, {
        x: panelBand.cx,
        y: midY + 46,
        maxWidth: cardW - 40,
        maxHeight: 32,
        fontSize: 24,
        minFontSize: 19,
        fontFamily: font,
        fontWeight: '600',
        color: '#4c3626',
        maxLines: 1,
      });
      const tags = [
        { t: '满面烟灰', on: state.charcoalJin >= 500 },
        { t: '两鬓苍苍', on: state.charcoalJin >= 500 },
        { t: '十指黑', on: state.charcoalJin >= 1000 },
      ];
      const tw = (cardW - 60) / 3;
      tags.forEach((tg, i) => {
        const tx = cardX + 22 + i * (tw + 8);
        roundRectPath(ctx, tx, midY + 72, tw, 38, 10);
        ctx.fillStyle = tg.on ? '#b8422c' : '#e4dac6';
        ctx.fill();
        app.drawFittedText(ctx, tg.t, {
          x: tx + tw / 2,
          y: midY + 91,
          maxWidth: tw - 8,
          maxHeight: 30,
          fontSize: 21,
          minFontSize: 17,
          fontFamily: font,
          color: tg.on ? '#fff8ee' : '#7a6c5d',
          maxLines: 1,
        });
      });
    } else if (state.actIndex === 1) {
      // 冬日活命账 + 两个天气拨动按钮（>=88 高）
      const income = state.act2Weather === 'cold' ? 1020 : 520;
      const enough = income >= 1000;
      app.drawFittedText(ctx, '冬日需 1000文：衣裳400 · 口粮500 · 牛草100', {
        x: panelBand.cx,
        y: midY + 12,
        maxWidth: cardW - 28,
        maxHeight: 32,
        fontSize: 22,
        minFontSize: 18,
        fontFamily: font,
        color: '#4a3829',
        maxLines: 1,
      });
      app.drawFittedText(ctx, enough ? `天寒炭价：${income}文（勉强活过冬天）` : `天暖炭价：${income}文（差 ${1000 - income}文 过冬！）`, {
        x: panelBand.cx,
        y: midY + 46,
        maxWidth: cardW - 28,
        maxHeight: 34,
        fontSize: 24,
        minFontSize: 19,
        fontFamily: font,
        fontWeight: '700',
        color: enough ? '#265c82' : '#b8422c',
        maxLines: 1,
      });
      const bw = (cardW - 56) / 2;
      hits.act2Cold = { left: cardX + 20, top: midY + 68, right: cardX + 20 + bw, bottom: midY + 156, width: bw, height: 88 };
      hits.act2Warm = { left: cardX + 36 + bw, top: midY + 68, right: cardX + 36 + bw + bw, bottom: midY + 156, width: bw, height: 88 };
      drawButton(ctx, hits.act2Cold, '降雪天寒', {
        bg: state.act2Weather === 'cold' ? '#2e6188' : '#718da3',
        border: '#cbe5fc',
        subLabel: '炭价 1020文',
        fontSize: 25,
        active: state.act2Weather === 'cold',
      }, font, app.drawFittedText);
      drawButton(ctx, hits.act2Warm, '放晴天暖', {
        bg: state.act2Weather === 'warm' ? '#b8762c' : '#a89070',
        border: '#fae2ba',
        subLabel: '炭价 520文',
        fontSize: 25,
        active: state.act2Weather === 'warm',
      }, font, app.drawFittedText);
    } else if (state.actIndex === 2) {
      // 扫雪进度条 + 街头耳语讲历史
      roundRectPath(ctx, cardX + 24, midY + 6, cardW - 48, 16, 8);
      ctx.fillStyle = 'rgba(60, 82, 108, 0.2)';
      ctx.fill();
      roundRectPath(ctx, cardX + 24, midY + 6, Math.max(18, (cardW - 48) * (state.snowSteps / 2)), 16, 8);
      ctx.fillStyle = '#3b6d96';
      ctx.fill();
      const whisper = state.snowSteps === 0
        ? '在画面上左右轻划扫雪，或点下面按钮帮老牛推过冰辙'
        : ACTS[2].whispers[state.snowSteps - 1];
      app.drawFittedText(ctx, whisper, {
        x: panelBand.cx,
        y: midY + 72,
        maxWidth: cardW - 34,
        maxHeight: 82,
        fontSize: 23,
        minFontSize: 19,
        fontFamily: font,
        color: '#34271d',
        maxLines: 3,
      });
    } else if (state.actIndex === 3) {
      // 宫使霸道动作节拍 + 反馈
      const text = state.act4Beat === 0
        ? '官马骤停！宫使骄横亮出【手把文书 · 口称敕】'
        : state.act4Feedback;
      app.drawFittedText(ctx, text, {
        x: panelBand.cx,
        y: midY + 36,
        maxWidth: cardW - 40,
        maxHeight: 68,
        fontSize: 24,
        minFontSize: 19,
        fontFamily: font,
        fontWeight: '600',
        color: '#7d2b1c',
        maxLines: 2,
      });
      app.drawFittedText(ctx, ACTS[3].insight, {
        x: panelBand.cx,
        y: midY + 104,
        maxWidth: cardW - 40,
        maxHeight: 54,
        fontSize: 20,
        minFontSize: 16,
        fontFamily: font,
        color: '#5a4532',
        maxLines: 2,
      });
    } else if (state.actIndex === 4) {
      // 荒唐的天平可视化
      const tilt = state.act5Step === 0 ? -0.18 : -0.17; // 左盘千斤炭永远沉沉压底
      const pivotX = panelBand.cx;
      const pivotY = midY + 44;
      ctx.save();
      ctx.strokeStyle = '#6e4e2e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(pivotX, pivotY + 48);
      ctx.lineTo(pivotX, pivotY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(pivotX - 140, pivotY - tilt * 140);
      ctx.lineTo(pivotX + 140, pivotY + tilt * 140);
      ctx.stroke();
      // 左盘：千斤炭
      const lx = pivotX - 140;
      const ly = pivotY - tilt * 140 + 18;
      roundRectPath(ctx, lx - 66, ly - 18, 132, 42, 10);
      ctx.fillStyle = '#2d2623';
      ctx.fill();
      app.drawFittedText(ctx, '千斤炭', {
        x: lx, y: ly + 3, maxWidth: 118, maxHeight: 30, fontSize: 22, minFontSize: 18, fontFamily: font, fontWeight: '700', color: '#fff8ee', maxLines: 1,
      });
      // 右盘：半匹红纱一丈绫
      const rx = pivotX + 140;
      const ry = pivotY + tilt * 140 + 18;
      roundRectPath(ctx, rx - 76, ry - 18, 152, 42, 10);
      ctx.fillStyle = state.act5Step >= 1 ? '#c43e31' : '#e0d6c2';
      ctx.fill();
      app.drawFittedText(ctx, state.act5Step >= 1 ? '红纱一丈绫' : '待放炭直', {
        x: rx, y: ry + 3, maxWidth: 138, maxHeight: 30, fontSize: 21, minFontSize: 17, fontFamily: font, fontWeight: '700', color: state.act5Step >= 1 ? '#fff8ee' : '#6c5d4d', maxLines: 1,
      });
      ctx.restore();

      const msg = state.act5Step === 0
        ? '左盘是你亲手攒出的千斤炭，放上宫使的“炭直”试试！'
        : state.act5Step === 1
          ? '天平纹丝不动！轻飘飘的红纱竟要强抵千斤炭。'
          : '元和四年 · 谏官白居易作《新乐府·卖炭翁》· 苦宫市也';
      app.drawFittedText(ctx, msg, {
        x: panelBand.cx,
        y: midY + 126,
        maxWidth: cardW - 32,
        maxHeight: 54,
        fontSize: 22,
        minFontSize: 18,
        fontFamily: font,
        fontWeight: state.act5Step >= 2 ? '700' : '400',
        color: state.act5Step >= 1 ? '#9c2d1f' : '#3d2d20',
        maxLines: 2,
      });
    }

    // 8. 诗句旁可点击的「点墨词印」条（支持最多 5 枚全部可见，不截断第四幕「牵向北」）
    const sealIds = act.sealIds || [];
    if (sealIds.length > 0) {
      const chipH = 58;
      const chipY = panelTop - chipH - 12;
      const count = Math.min(5, sealIds.length);
      const gap = 8;
      const maxTotalW = Math.min(536, topBand.width + 12);
      const chipW = Math.min(138, Math.floor((maxTotalW - gap * (count - 1)) / count));
      const startX = panelBand.cx - (chipW * count + gap * (count - 1)) / 2;
      for (let i = 0; i < count; i++) {
        const sid = sealIds[i];
        const s = SEAL_BY_ID[sid];
        if (!s) continue;
        const owned = state.collectedSeals.indexOf(sid) >= 0;
        const rect = {
          left: startX + i * (chipW + gap),
          top: chipY,
          right: startX + i * (chipW + gap) + chipW,
          bottom: chipY + chipH,
          width: chipW,
          height: chipH,
        };
        hits.sealChips.push({ id: sid, rect });
        const chipLabel = sid === 'huangyi' ? '黄衣使者\n白衫儿' : sid === 'hongsha' ? '半匹红纱\n一丈绫' : s.word;
        drawButton(ctx, rect, chipLabel, {
          bg: state.activeSealId === sid ? '#9e321e' : owned ? 'rgba(184, 66, 44, 0.88)' : 'rgba(28, 40, 56, 0.78)',
          border: owned ? '#ffe3a3' : 'rgba(255, 240, 212, 0.45)',
          fontSize: s.word.length >= 6 ? 16 : count >= 5 ? 20 : 22,
          radius: 14,
        }, font, app.drawFittedText);
      }

      // 展开当前点中的词印注签
      if (state.activeSealId && SEAL_BY_ID[state.activeSealId]) {
        const s = SEAL_BY_ID[state.activeSealId];
        const noteH = 74;
        const noteY = chipY - noteH - 10;
        const noteRect = {
          left: cardX,
          top: noteY,
          right: cardX + cardW,
          bottom: noteY + noteH,
          width: cardW,
          height: noteH,
        };
        hits.sealNote = noteRect;
        drawPaperCard(ctx, noteRect.left, noteRect.top, noteRect.width, noteRect.height, 14, 'rgba(255, 250, 238, 0.96)', '#b8422c');
        app.drawFittedText(ctx, `【${s.word}】${s.explain}`, {
          x: panelBand.cx,
          y: noteY + noteH / 2,
          maxWidth: cardW - 28,
          maxHeight: noteH - 14,
          fontSize: 23,
          minFontSize: 18,
          fontFamily: font,
          color: '#2c1e15',
          maxLines: 2,
        });
      }
    }

    // 9. 绘制主操作按钮
    drawButton(ctx, primaryRect, primaryLabel, {
      bg: '#b8422c',
      border: '#f6d6b4',
      subLabel: primarySub,
      fontSize: 33,
      radius: 20,
    }, font, app.drawFittedText);
  }

  function unmount() {
    disposed = true;
    dragStart = null;
    dragAccum = 0;
    hits = {};
    if (videoPlayer) {
      videoPlayer.destroy();
      videoPlayer = null;
    }
    Object.keys(coverCache).forEach((k) => {
      const img = coverCache[k];
      if (img) {
        img.onload = null;
        img.src = '';
      }
      delete coverCache[k];
    });
    if (scrimCache) {
      scrimCache.dispose();
      scrimCache = null;
    }
    disposeDetailAudio();
    snow = null;
    app = null;
  }

  return { mount, unmount, onLayout, update, onPointer, render, cancelPress };
}
