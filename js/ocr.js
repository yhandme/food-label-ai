/* ============================================================
 * 配料识别：把包装照片上的字取成文字
 *
 * 引擎是 PP-OCR（PaddleOCR 的轻量版），用 onnxruntime-web 在本机跑，
 * 检测与识别两段模型都放在仓库里，识别过程不发一个网络请求，
 * 照片不会离开这台电脑。
 *
 * 这一层只做「图片 → 一段配料文字」，取到的文字照旧交给规则引擎，
 * 判断逻辑一行都没变。
 * ============================================================ */
const LabelOCR = (() => {
  // 引擎跑在 worker 与 wasm 里，相对路径没有基准，统一先换成完整 URL
  const BASE = new URL('js/vendor/ppocr', location.href).href;
  const CORE_URL = new URL('js/ppocr-core.js', location.href).href;

  // 只缩小不放大：放大再缩小会来回插值，低对比度照片上的弱边缘会被抹平，
  // 检测模型正是靠这些边缘找行的
  const MIN_EDGE = 0;
  const MAX_EDGE = 2400;

  let enginePromise = null;

  /* ---------- 加载引擎 ---------- */

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const el = document.createElement('script');
      el.src = src;
      el.onload = resolve;
      el.onerror = () => reject(new Error('识别引擎加载失败'));
      document.head.appendChild(el);
    });
  }

  function loadEngine(onProgress) {
    if (enginePromise) {
      if (onProgress) onProgress({ stage: 'engine', progress: 1 });
      return enginePromise;
    }

    enginePromise = (async () => {
      const step = p => { if (onProgress) onProgress({ stage: 'engine', progress: p }); };

      step(0.05);
      if (!window.ort) await loadScript(`${BASE}/ort.min.js`);
      if (!window.ort) throw new Error('识别引擎未就绪');

      // GitHub Pages 没有跨源隔离头，多线程反而会卡住，这里固定单线程
      window.ort.env.wasm.numThreads = 1;
      window.ort.env.wasm.simd = true;
      window.ort.env.wasm.wasmPaths = `${BASE}/`;

      step(0.2);
      if (!window.PPOCR_KEYS) await loadScript(`${BASE}/dict.js`);
      if (!window.PPOCRCore) await loadScript(CORE_URL);

      step(0.35);
      const engine = window.PPOCRCore.createEngine({
        ort: window.ort,
        keys: window.PPOCR_KEYS,
        detUrl: `${BASE}/det.onnx`,
        recUrl: `${BASE}/rec.onnx`
      });
      await engine.ready();
      step(1);
      return engine;
    })().catch(err => {
      enginePromise = null;
      throw err;
    });

    return enginePromise;
  }

  /* ---------- 预处理 ---------- */

  // 手机直出的照片动辄四五千像素，直接丢给识别又慢又容易糊，所以统一缩放到合适尺寸。
  // 只做缩放，不动颜色和对比度：检测模型自己会做归一化，外部再拉对比度只会帮倒忙。
  function prepare(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        URL.revokeObjectURL(url);
        try {
          const longEdge = Math.max(img.naturalWidth, img.naturalHeight);
          if (!longEdge) { reject(new Error('图片读不出尺寸')); return; }

          let scale = 1;
          if (longEdge < MIN_EDGE) scale = MIN_EDGE / longEdge;
          if (longEdge * scale > MAX_EDGE) scale = MAX_EDGE / longEdge;

          const w = Math.round(img.naturalWidth * scale);
          const h = Math.round(img.naturalHeight * scale);
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;

          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);

          resolve(canvas);
        } catch (err) {
          reject(err);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('这张图片打不开，换一张试试'));
      };
      img.src = url;
    });
  }

  /* ---------- 文本整理 ---------- */

  // 识别结果偶尔会在字间留空格、把顿号认成句点，这里统一一下。
  // 数字之间的空格保留，别的紧贴汉字的空格清掉
  function tidyLines(raw) {
    return String(raw)
      .split(/\r?\n/)
      .map(line => line
        .replace(/[：:]\s*/g, '：')
        .replace(/[，,；;]/g, '、')
        .replace(/([\u4e00-\u9fa5])\s*[.．\-–—]\s*(?=[\u4e00-\u9fa5])/g, '$1、')
        .replace(/[ \t]+(?=[\u4e00-\u9fa5、，。：；（）])/g, '')
        .replace(/([\u4e00-\u9fa5、，。：；（）])[ \t]+/g, '$1')
        .replace(/[ \t]{2,}/g, ' ')
        .trim())
      .filter(Boolean);
  }

  // 配料表在标签上通常以「配料」开头，到营养成分表、致敏提示为止
  const START = /配\s*料\s*(?:表|清单)?\s*[：:]?/;
  // 「致敏物质提示」偶尔会被认成「致数物质提示」，留一个字的余量，别让错字把截断整条废掉
  const STOP = /(营养成分表|营养成份表|致敏|致.物质|过敏原|净含量|保质期|贮存|储存|保存|生产日期|执行标准|产品标准|食用方法|产地|规格|温馨提示|服务热线|电话|地址|客服)/;

  function extractBlock(lines) {
    const joined = lines.join('\n');
    const startAt = joined.search(START);
    if (startAt === -1) return '';

    let body = joined.slice(startAt).replace(START, '');
    const stopAt = body.search(STOP);
    if (stopAt !== -1) body = body.slice(0, stopAt);

    const rows = body.split(/\n+/).map(s => s.trim()).filter(Boolean);
    if (!rows.length) return '';

    // 印刷时换行多落在顿号之后，所以断行一般能直接接上。
    // 万一某行没以分隔符收尾，补一个顿号，避免两项配料粘成一项
    return rows.reduce((acc, row, i) => {
      if (i === 0) return row;
      const prev = acc[acc.length - 1];
      return acc + (/[、，,；;：:（(]$/.test(prev) ? '' : '、') + row;
    }, '');
  }

  function countItems(text) {
    if (!text) return 0;
    return text.split(/[、，,；;]/).map(s => s.trim()).filter(s => s.length >= 1).length;
  }

  /* ---------- 对外接口 ---------- */

  async function recognize(file, onStage) {
    const startedAt = performance.now();

    const canvas = await prepare(file);
    const engine = await loadEngine(onStage);

    const { lines, ms, boxCount } = await engine.read(canvas, {
      onPhase: (stage, progress) => onStage && onStage({ stage, progress })
    });

    const rows = lines.map(l => l.text);
    const raw = rows.join('\n');
    const clean = tidyLines(raw);
    const block = extractBlock(clean);

    // 没认出「配料」两个字时退回整段文字，由用户自己删减，比悄悄丢掉内容好
    const items = block || clean.join('\n');

    // 置信度按每行认出的字数加权，长行的分量自然更重
    let weight = 0;
    let score = 0;
    lines.forEach(l => {
      const n = l.text.length || 1;
      weight += n;
      score += l.score * n;
    });

    return {
      text: items,
      block,
      raw,
      confidence: weight ? Math.round((score / weight) * 100) : 0,
      count: countItems(items),
      rows: rows.length,
      boxes: boxCount,
      ms: Math.round(performance.now() - startedAt),
      engineMs: ms
    };
  }

  function dispose() {
    if (!enginePromise) return;
    enginePromise.then(e => e.dispose()).catch(() => {});
    enginePromise = null;
  }

  return { recognize, dispose };
})();
