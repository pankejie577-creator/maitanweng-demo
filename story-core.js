// 《卖炭翁：长安风雪行》共享核心：剧情数据、13枚词印、采风手札、云存档状态、风雪粒子与国风无渐变绘制工具

export const TITLE = '卖炭翁：长安风雪行';

// 13 枚重点词印（完整覆盖资料第 3 页全部 13 条注释）
export const WORD_SEALS = [
  { id: 'faxin', word: '伐薪', explain: '砍柴。薪，指木柴。', act: 0 },
  { id: 'nanshan', word: '南山', explain: '终南山，位于陕西西安南面。', act: 0 },
  { id: 'cangcang', word: '苍苍', explain: '灰白色，写老翁两鬓斑白。', act: 0 },
  { id: 'hesuoying', word: '何所营', explain: '做什么用。营，谋求。', act: 1 },
  { id: 'pianpian', word: '翩翩', explain: '轻快的样子，这里含讽刺意味。', act: 3 },
  { id: 'huangyi', word: '黄衣使者白衫儿', explain: '指皇宫内的太监和他们手下的爪牙。', act: 3 },
  { id: 'chi1', word: '敕', explain: '读 chì，指皇帝的命令。', act: 3 },
  { id: 'chi2', word: '叱', explain: '读 chì，吆喝、怒喝。', act: 3 },
  { id: 'qianxiangbei', word: '牵向北', explain: '唐代皇宫在长安城北，把炭车赶往皇宫。', act: 3 },
  { id: 'jiang', word: '将', explain: '助词，无实义。', act: 4 },
  { id: 'xibude', word: '惜不得', explain: '舍不得，却无可奈何没有办法。', act: 4 },
  { id: 'zhi', word: '直', explain: '同“值”，指价钱。', act: 4 },
  { id: 'hongsha', word: '半匹红纱一丈绫', explain: '价值极低的丝织品，强行用来抵一车炭钱。', act: 4 },
];

export const SEAL_BY_ID = {};
WORD_SEALS.forEach((s) => {
  SEAL_BY_ID[s.id] = s;
});

// 全诗 10 联原文 + 逐句白话译文
export const POEM_COUPLETS = [
  { orig: '卖炭翁，伐薪烧炭南山中。', trans: '有个卖炭老翁，在终南山砍柴烧炭。' },
  { orig: '满面尘灰烟火色，两鬓苍苍十指黑。', trans: '满脸灰尘被烟火熏得发黑，两鬓斑白，十指乌黑。' },
  { orig: '卖炭得钱何所营？身上衣裳口中食。', trans: '卖炭换钱用来做什么？只为换取身上衣物与口中粮食。' },
  { orig: '可怜身上衣正单，心忧炭贱愿天寒。', trans: '可怜他身上衣衫单薄，却担心炭价太低，盼望天气更冷。' },
  { orig: '夜来城外一尺雪，晓驾炭车碾冰辙。', trans: '夜里城外下了一尺厚的大雪，清晨他赶车碾过结冰的车辙。' },
  { orig: '牛困人饥日已高，市南门外泥中歇。', trans: '牛累了，人饿了，太阳已升得很高，就在市南门外泥泞中歇息。' },
  { orig: '翩翩两骑来是谁？黄衣使者白衫儿。', trans: '两个轻快骑马而来的是谁？是皇宫里的太监和他的随从。' },
  { orig: '手把文书口称敕，回车叱牛牵向北。', trans: '手里拿着公文，嘴称皇帝命令，调转车头吆喝着牛往皇宫赶。' },
  { orig: '一车炭，千余斤，宫使驱将惜不得。', trans: '整整一车一千多斤木炭，宫使强行拉走，老翁舍不得却没办法。' },
  { orig: '半匹红纱一丈绫，系向牛头充炭直。', trans: '他们把半匹红纱、一丈绫挂在牛头上，充当这一车炭的价钱。' },
];

// 五幕互动设计（零答题·体感游学）
export const ACTS = [
  {
    id: 0,
    tag: '第一幕',
    title: '南山烧炭',
    cover: 'detail/assets/act1.jpg',
    video: 'detail/assets/v1.mp4',
    poem: ['卖炭翁，伐薪烧炭南山中。', '满面尘灰烟火色，两鬓苍苍十指黑。'],
    trans: '在终南山砍柴烧炭的老翁，满脸烟灰尘土，两鬓斑白，十指乌黑。',
    sealIds: ['faxin', 'nanshan', 'cangcang'],
    insight: '肖像描写：亲手劳作，才懂那张烟灰脸与乌黑十指背后的辛苦。',
  },
  {
    id: 1,
    tag: '第二幕',
    title: '冬日活命账',
    cover: 'detail/assets/act2.jpg',
    video: 'detail/assets/v2.mp4',
    poem: ['卖炭得钱何所营？身上衣裳口中食。', '可怜身上衣正单，心忧炭贱愿天寒。'],
    trans: '卖炭换钱只为换取衣食。衣衫单薄，却担心炭价太低而盼望天更冷。',
    sealIds: ['hesuoying'],
    insight: '心理描写·矛盾对比：“衣正单”怕冷，“愿天寒”求生，写尽底层无奈。',
  },
  {
    id: 2,
    tag: '第三幕',
    title: '雪路碾辙',
    cover: 'detail/assets/act3.jpg',
    video: 'detail/assets/v3.mp4',
    poem: ['夜来城外一尺雪，晓驾炭车碾冰辙。', '牛困人饥日已高，市南门外泥中歇。'],
    trans: '城外夜落尺雪，清晨赶车碾过冰辙。日高牛困人饥，在市南门外泥中歇息。',
    sealIds: [],
    whispers: [
      '街头耳语①：安史之乱后，唐宪宗元和年间长安有桩“宫市”弊政，派太监强买强卖。',
      '街头耳语②：爪牙“白望”四处打探。史书记载曾有农夫用驴驮柴进城，竟被强换并逼送入宫，悲愤难当。',
    ],
    insight: '环境烘托：冰辙泥泞衬托出进城之路艰辛，也为下文的横遭掠夺埋下伏笔。',
  },
  {
    id: 3,
    tag: '第四幕',
    title: '翩翩宫使',
    cover: 'detail/assets/act4.jpg',
    video: 'detail/assets/v4.mp4',
    poem: ['翩翩两骑来是谁？黄衣使者白衫儿。', '手把文书口称敕，回车叱牛牵向北。'],
    trans: '轻快骑马而来的是太监与随从，手持公文口称圣旨，调转车头吆喝着赶向皇宫。',
    sealIds: ['pianpian', 'huangyi', 'chi1', 'chi2', 'qianxiangbei'],
    beats: [
      {
        actionLabel: '手把文书 · 口称敕',
        btnText: '查验敕书 · 讲理申辩',
        result: '宫使冷笑抖开文书：“此乃皇宫采买敕令，岂容你多言！”你被一把推开。',
        seals: ['pianpian', 'huangyi', 'chi1'],
      },
      {
        actionLabel: '回车 · 叱牛牵向北',
        btnText: '拉住车辕 · 护住老牛',
        result: '白衫儿挥鞭呵斥，强行调转车头，千斤炭车被径直牵往城北皇宫方向。',
        seals: ['chi2', 'qianxiangbei'],
      },
    ],
    insight: '动作描写：“手把、口称、回车、叱牛”四个动词，把宫使的骄横蛮横刻画入骨。',
  },
  {
    id: 4,
    tag: '第五幕',
    title: '荒唐的天平',
    cover: 'detail/assets/act5.jpg',
    video: 'detail/assets/v5.mp4',
    poem: ['一车炭，千余斤，宫使驱将惜不得。', '半匹红纱一丈绫，系向牛头充炭直。'],
    trans: '整整一千多斤木炭被强行拉走，老翁舍不得却没办法。半匹红纱一丈绫挂牛头充作炭钱。',
    sealIds: ['jiang', 'xibude', 'zhi', 'hongsha'],
    insight: '卒章显事，含蓄冷峻：不发一句议论，只摆出“千斤炭 vs 半匹红纱”，讽刺直击宫市掠夺本质。',
  },
];

// 三组核心对比（《采风手札》第 1 页）
export const CONTRAST_GROUPS = [
  {
    title: '对比一 · 人物境遇',
    left: '卖炭翁：满面烟灰、衣单困苦',
    right: '宫使：骑马翩翩、骄横轻狂',
  },
  {
    title: '对比二 · 货物价值',
    left: '一车炭：千余斤心血（活命钱）',
    right: '半匹红纱一丈绫：轻薄廉价强抵',
  },
  {
    title: '对比三 · 内心矛盾',
    left: '身上衣正单（怕冷）',
    right: '心忧炭贱愿天寒（盼冷求生）',
  },
];

// 共享运行状态（Feed 与详情同一 ES 模块实例共享，切页不断进度）
export const state = {
  // Feed 体验状态
  weather: 'neutral', // 'neutral' | 'cold' | 'warm'
  triedCold: false,
  triedWarm: false,
  // 详情 5 幕体感进度
  actIndex: 0,
  charcoalJin: 0,       // Act 1: 0 -> 500 -> 1000
  act2Checked: false,   // Act 2: 是否拨动过天寒/天暖算账
  act2Weather: 'cold',  // 'cold' | 'warm'
  snowSteps: 0,         // Act 3: 0 -> 1 -> 2 (抵达市南门)
  act4Beat: 0,          // Act 4: 0 -> 1 -> 2 (强权对峙 2 拍)
  act4Feedback: '',
  act5Step: 0,          // Act 5: 0(未放纱) -> 1(已放纱倾斜) -> 2(系向牛头落款)
  // 辅助学习视图
  showTrans: false,
  activeSealId: null,   // 当前展开水墨注签的词印 ID
  scrollOpen: false,    // 《采风手札》全画布开关
  scrollTab: 0,         // 0=三组对比 1=13枚词印 2=全诗卷轴
  poemPage: 0,          // 全诗卷轴分页 0 或 1（每页 5 联）
  // 累计收集（云存档同步）
  collectedSeals: [],
  completedRuns: 0,
  viewedScroll: false,
};

let onCloudChangeCb = null;

export function bindCloudChanged(fn) {
  onCloudChangeCb = typeof fn === 'function' ? fn : null;
}

function notifyCloudChanged() {
  if (onCloudChangeCb) onCloudChangeCb();
}

export function collectSeal(id) {
  if (!id || !SEAL_BY_ID[id]) return false;
  if (state.collectedSeals.indexOf(id) >= 0) return false;
  state.collectedSeals.push(id);
  notifyCloudChanged();
  return true;
}

export function markWeather(mode) {
  state.weather = mode;
  state.act2Weather = mode === 'warm' ? 'warm' : 'cold';
  if (mode === 'cold') state.triedCold = true;
  if (mode === 'warm') state.triedWarm = true;
  notifyCloudChanged();
}

export function markRunCompleted() {
  state.completedRuns += 1;
  notifyCloudChanged();
}

export function markScrollViewed() {
  if (!state.viewedScroll) {
    state.viewedScroll = true;
    notifyCloudChanged();
  }
}

export function resetJourneyRun() {
  state.actIndex = 0;
  state.charcoalJin = 0;
  state.act2Checked = false;
  state.snowSteps = 0;
  state.act4Beat = 0;
  state.act4Feedback = '';
  state.act5Step = 0;
  state.activeSealId = null;
  state.scrollOpen = false;
  state.scrollTab = 0;
  state.poemPage = 0;
}

export function getArchiveSnapshot() {
  return {
    v: 1,
    seals: state.collectedSeals.slice(0, 13),
    runs: state.completedRuns,
    tc: state.triedCold ? 1 : 0,
    tw: state.triedWarm ? 1 : 0,
    vs: state.viewedScroll ? 1 : 0,
  };
}

export function restoreArchiveSnapshot(data) {
  if (!data || typeof data !== 'object') return;
  if (Array.isArray(data.seals)) {
    data.seals.forEach((id) => {
      if (typeof id === 'string' && SEAL_BY_ID[id] && state.collectedSeals.indexOf(id) < 0) {
        state.collectedSeals.push(id);
      }
    });
  }
  if (Number.isSafeInteger(data.runs) && data.runs > state.completedRuns) {
    state.completedRuns = data.runs;
  }
  if (data.tc) state.triedCold = true;
  if (data.tw) state.triedWarm = true;
  if (data.vs) state.viewedScroll = true;
}

// 轻量飘雪粒子系统（无任何渐变对象分配）
export function createSnow(count = 26) {
  const flakes = [];
  for (let i = 0; i < count; i++) {
    flakes.push({
      x: Math.random() * 720,
      y: Math.random() * 1560,
      r: 2 + Math.random() * 3.8,
      vy: 42 + Math.random() * 72,
      vx: -14 - Math.random() * 26,
      alpha: 0.32 + Math.random() * 0.5,
      wobble: Math.random() * Math.PI * 2,
    });
  }
  return {
    update(dt, intensity = 1) {
      const mul = Math.max(0.25, intensity);
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.wobble += dt * 1.4;
        f.x += (f.vx * mul + Math.sin(f.wobble) * 14) * dt;
        f.y += f.vy * mul * dt;
        if (f.y > 1580) {
          f.y = -18;
          f.x = Math.random() * 760;
        }
        if (f.x < -24) f.x = 744;
        if (f.x > 750) f.x = -12;
      }
    },
    draw(ctx, alphaMul = 1) {
      if (alphaMul <= 0.02) return;
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        ctx.globalAlpha = Math.min(1, f.alpha * alphaMul);
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    },
  };
}

// 通用圆角矩形工具（兼容低版本宿主无 ctx.roundRect）
export function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export function drawCoverImage(ctx, img, targetW, targetH) {
  if (!img || !img.complete || img.naturalWidth <= 0 || img.naturalHeight <= 0) return false;
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  const scale = Math.max(targetW / sw, targetH / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(img, 0, 0, sw, sh, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
  return true;
}

// 宣纸风卡片（纯半透明色块 + 描边，绝不每帧创建 Gradient）
export function drawPaperCard(ctx, x, y, w, h, radius = 22, bg = 'rgba(248, 244, 234, 0.90)', border = 'rgba(138, 98, 56, 0.38)') {
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = border;
  ctx.stroke();
}

export function drawDarkCard(ctx, x, y, w, h, radius = 22, bg = 'rgba(22, 30, 42, 0.78)', border = 'rgba(255, 242, 214, 0.28)') {
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = border;
  ctx.stroke();
}

// 朱砂主题按钮
export function drawButton(ctx, rect, label, opts = {}, font = 'sans-serif', drawFittedTextFn = null) {
  const {
    bg = '#b8422c',
    border = '#f3d2b3',
    text = '#fff9f0',
    radius = 20,
    fontSize = 32,
    subLabel = '',
    active = false,
    alpha = 1,
  } = opts;
  ctx.save();
  ctx.globalAlpha = alpha;
  roundRectPath(ctx, rect.left, rect.top, rect.width, rect.height, radius);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = active ? 3.5 : 2;
  ctx.strokeStyle = active ? '#ffe29c' : border;
  ctx.stroke();

  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const padX = 18;
  const innerW = Math.max(40, rect.width - padX * 2);

  if (drawFittedTextFn) {
    if (subLabel) {
      drawFittedTextFn(ctx, label, {
        x: cx,
        y: cy - 12,
        maxWidth: innerW,
        maxHeight: Math.max(24, rect.height * 0.48),
        fontSize,
        minFontSize: 22,
        fontFamily: font,
        fontWeight: '600',
        color: text,
        maxLines: 1,
      });
      drawFittedTextFn(ctx, subLabel, {
        x: cx,
        y: cy + 20,
        maxWidth: innerW,
        maxHeight: Math.max(18, rect.height * 0.34),
        fontSize: Math.max(20, fontSize - 10),
        minFontSize: 18,
        fontFamily: font,
        color: active ? '#fff1c9' : 'rgba(255, 245, 232, 0.88)',
        maxLines: 1,
      });
    } else if (typeof label === 'string' && label.indexOf('\n') >= 0) {
      const parts = label.split('\n');
      const lSize = Math.min(fontSize, Math.max(16, Math.floor(rect.height * 0.34)));
      ctx.font = `600 ${lSize}px ${font}`;
      ctx.fillStyle = text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const step = lSize * 1.18;
      const startY = cy - ((parts.length - 1) * step) / 2;
      for (let i = 0; i < parts.length; i++) {
        ctx.fillText(parts[i], cx, startY + i * step);
      }
    } else {
      drawFittedTextFn(ctx, label, {
        x: cx,
        y: cy,
        maxWidth: innerW,
        maxHeight: Math.max(28, rect.height - 14),
        fontSize,
        minFontSize: 22,
        fontFamily: font,
        fontWeight: '600',
        color: text,
        maxLines: 2,
      });
    }
  } else {
    ctx.fillStyle = text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${fontSize}px ${font}`;
    ctx.fillText(label, cx, cy);
  }
  ctx.restore();
}

export function hitTest(rect, p) {
  return !!rect && !!p && p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom;
}

export function drawSealStamp(ctx, cx, cy, r, char, font, color = '#b8422c') {
  ctx.save();
  roundRectPath(ctx, cx - r, cy - r, r * 2, r * 2, 6);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#fbe8d4';
  ctx.stroke();
  ctx.fillStyle = '#fff8ee';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${Math.round(r * 1.15)}px ${font}`;
  ctx.fillText(char, cx, cy + 1);
  ctx.restore();
}

export function wrapTextLines(ctx, text, maxWidth) {
  const chars = Array.from(String(text || ''));
  const lines = [];
  let line = '';
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === '\n') {
      lines.push(line);
      line = '';
      continue;
    }
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}
