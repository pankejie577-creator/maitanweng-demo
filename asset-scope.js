// 场景资源域：一个场景的图片、离屏画布和引擎对象都从这里取，离开场景时调用一次 dispose() 全部释放。
//   - image() 只发起加载，不阻塞首帧；加载失败或超时返回 null，调用方先画底色或占位图形
//   - 图片晚到时触发 onChange，由场景重绘一次
//   - 占用按解码后的像素计算（宽 × 高 × 4 字节），超出 maxBytes 时先释放最久没画的图片，再次要画时自动重新加载

const DEFAULT_MAX_BYTES = 64 * 1024 * 1024;
const DEFAULT_TIMEOUT = 1500;
const KEEP_RECENT = 5000; // 这段时间（毫秒）内画过的图片不释放，避免画面缺图

export function createAssetScope({ maxBytes = DEFAULT_MAX_BYTES, onChange } = {}) {
  const images = new Map(); // src → { img, status, bytes, used, promise }
  const canvases = []; // 每个画布只创建和登记一次，卸载时一起释放。
  const tracked = new Set();
  let disposed = false;

  function releaseImage(entry) {
    const { img } = entry;
    entry.img = null;
    entry.bytes = 0;
    if (!img) return;
    // 先摘回调再清空 src，避免清空时触发 onerror；清空 src 后宿主才能回收解码后的位图。
    img.onload = null;
    img.onerror = null;
    img.src = '';
  }

  function imageBytes() {
    let total = 0;
    for (const entry of images.values()) total += entry.bytes;
    return total;
  }

  function trim() {
    let total = imageBytes();
    if (total <= maxBytes) return;
    const now = performance.now();
    const idle = [...images.entries()]
      .filter(([, entry]) => entry.status === 'ready' && now - entry.used > KEEP_RECENT)
      .sort((a, b) => a[1].used - b[1].used);
    for (const [src, entry] of idle) {
      if (total <= maxBytes) return;
      total -= entry.bytes;
      releaseImage(entry);
      images.delete(src);
    }
  }

  function load(src) {
    const img = new Image();
    const entry = { img, status: 'loading', bytes: 0, used: performance.now(), promise: null };
    entry.promise = new Promise((resolve) => {
      img.onload = () => {
        if (disposed || images.get(src) !== entry) {
          releaseImage(entry);
          resolve(null);
          return;
        }
        entry.status = 'ready';
        entry.bytes = (img.naturalWidth || img.width || 0) * (img.naturalHeight || img.height || 0) * 4;
        entry.used = performance.now();
        trim();
        resolve(img);
        onChange?.();
      };
      img.onerror = () => {
        entry.status = 'failed';
        releaseImage(entry);
        console.warn('[asset] 图片加载失败', src);
        resolve(null);
      };
    });
    images.set(src, entry);
    img.src = src;
    return entry;
  }

  return {
    // 取当前能画的图片，每帧可直接调用：没加载过就发起加载，还没加载好或加载失败返回 null。
    get(src) {
      if (disposed) return null;
      const entry = images.get(src) || load(src);
      if (entry.status !== 'ready') return null;
      entry.used = performance.now();
      return entry.img;
    },

    // 等一张图片，同一地址只加载一次。永不 reject：失败、超时、场景已离开都返回 null。
    image(src, { timeout = DEFAULT_TIMEOUT } = {}) {
      if (disposed) return Promise.resolve(null);
      const { promise } = images.get(src) || load(src);
      return new Promise((resolve) => {
        const timer = setTimeout(() => resolve(null), timeout);
        promise.then((img) => {
          clearTimeout(timer);
          resolve(img);
        });
      });
    },

    // 离开当前关卡、皮肤时提前释放单张图片
    release(src) {
      const entry = images.get(src);
      if (!entry) return;
      images.delete(src);
      releaseImage(entry);
    },

    // 创建并登记离屏画布
    canvas(width, height) {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width));
      canvas.height = Math.max(1, Math.round(height));
      canvases[canvases.length] = canvas;
      return canvas;
    },

    // 登记其他需要释放的对象（音频、贴图、几何体、监听器），返回原对象
    track(target, release = (value) => value.dispose()) {
      tracked.add({ target, release });
      return target;
    },

    get bytes() {
      let total = imageBytes();
      for (const canvas of canvases) total += canvas.width * canvas.height * 4;
      return total;
    },

    // 在场景的 unmount / dispose 里调用一次；再次进入场景时新建资源域
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const entry of images.values()) releaseImage(entry);
      images.clear();
      for (const canvas of canvases) {
        canvas.width = 0;
        canvas.height = 0;
      }
      canvases.length = 0;
      for (const { target, release } of tracked) {
        try {
          release(target);
        } catch (error) {
          console.warn('[asset] 资源释放失败', error);
        }
      }
      tracked.clear();
    },
  };
}
