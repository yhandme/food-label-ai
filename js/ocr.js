/* ============================================================
 * 拍照识别：把包装照片上的配料表取成文字
 *
 * 这一层只做一件事，把像素变成可编辑的文字。
 * 识别出的文字进入的是原有的规则引擎，判断逻辑一行都没变。
 * 引擎和语言模型都放在仓库里，识别过程不发一个网络请求，
 * 照片不会离开这台电脑。
 * ============================================================ */
const LabelOCR = (() => {
  // 引擎跑在 blob worker 里，worker 内的相对路径没有基准可言，
  // 所以这几个路径必须先换成完整的 URL，否则 importScripts 直接报 URL 无效
  const ENGINE_DIR = new URL('js/vendor/tesseract', location.href).href;
  const LANG_DIR = new URL('assets/ocr', location.href).href;

  // 太小没有细节，太大只会拖慢识别，两者都压在 1800 到 2800 之间
  const MIN_EDGE = 1800;
  const MAX_EDGE = 2800;

  let enginePromise = null;
  let progressHook = null;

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

  function loadEngine() {
    if (enginePromise) return enginePromise;

    enginePromise = (async () => {
      if (!window.Tesseract) await loadScript(`${ENGINE_DIR}/tesseract.min.js`);
      if (!window.Tesseract) throw new Error('识别引擎未就绪');

      return window.Tesseract.createWorker('chi_sim', 1, {
        workerPath: `${ENGINE_DIR}/worker.min.js`,
        corePath: ENGINE_DIR,
        langPath: LANG_DIR,
        gzip: true,
        logger: m => { if (progressHook) progressHook(m); }
      });
    })().catch(err => {
      enginePromise = null;
      throw err;
    });

    return enginePromise;
  }

  /* ---------- 预处理 ---------- */

  // 手机直出的照片动辄四五千像素，直接丢给识别又慢又容易糊，所以统一缩放到合适尺寸。
  // 只做缩放，不动颜色和对比度：试过灰度化与 2%—98% 分位拉伸，
  // 背景占大面积的标签照会被压掉中间调，连「配料表」三个字都会认错，反而更差。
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

  // 中文模型会在字与字之间留空格，「猪 肉 、 鸡 肉」都是它干的。
  // 先把标点归一，再清掉紧贴汉字与中文标点的空格，数字之间的空格保留。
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
  const STOP = /(营养成分表|营养成份表|致敏|过敏原|净含量|保质期|贮存|储存|保存|生产日期|执行标准|产品标准|食用方法|产地|规格|温馨提示|服务热线|电话|地址|客服)/;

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

  async function recognize(file, onProgress) {
    progressHook = onProgress || null;
    const startedAt = performance.now();

    const canvas = await prepare(file);
    const worker = await loadEngine();

    let data;
    try {
      ({ data } = await worker.recognize(canvas));
    } catch (err) {
      // 个别浏览器不接受 canvas，退回 base64
      ({ data } = await worker.recognize(canvas.toDataURL('image/png')));
    }

    const lines = tidyLines(data.text);
    const block = extractBlock(lines);
    // 没认出「配料」两个字时退回整段文字，由用户自己删减，比悄悄丢掉内容好
    const items = block || lines.join('\n');

    return {
      text: items,
      block,
      raw: lines.join('\n'),
      confidence: Math.round(data.confidence || 0),
      count: countItems(items),
      ms: Math.round(performance.now() - startedAt)
    };
  }

  function dispose() {
    if (!enginePromise) return;
    enginePromise.then(w => w.terminate()).catch(() => {});
    enginePromise = null;
  }

  return { recognize, dispose };
})();
