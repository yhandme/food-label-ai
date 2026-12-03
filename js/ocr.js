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
  // 兜底：「料」这个字很小，常被认丢，只剩「配：」；「原料：」也是常见写法。
  // 只认「配」或「原料」紧跟冒号，不至于把「配方」「搭配」当成开头
  const START_LOOSE = /(?:原\s*料|配)\s*[：:]/;
  // 「致敏物质提示」偶尔会被认成「致数物质提示」，留一个字的余量，别让错字把截断整条废掉。
  // 配料段后面常跟着一整块厂家与服务信息（生产商、委托、电话、网址、条码……），
  // 这些词一个都不放行，否则「生产商：XX食品有限公司」会整段混进配料正文
  const STOP = /(营养成分表|营养成份表|致敏|致.物质|过敏原|净含量|保质期|贮存|储存|保存|生产日期|生产商|制造商|生产厂家|委托|经销|分装|生产许可|执行标准|产品标准|食用方法|产地|规格|温馨提示|服务热线|热线|电话|地址|客服|公司|网址|官网|二维码|扫码|关注|加盟|招商|www|http|SC\s*\d{3,}|\d{3,4}[-－]\d{6,})/;
  // 截断点若落在某一行，且那一行本身就是标签字段（以「生产商：」这类开头），整行丢掉更干净；
  // 反过来若只是词嵌在句中（「…卡拉胶 委托XX公司」），只截到词为止，保住前面的配料
  const FIELD_START = /^(生产商|制造商|生产厂家|委托|被委托|受委托|经销|总经销|分装|生产许可|执行标准|产品标准|生产日期|净含量|保质期|贮存|储存|保存|食用方法|产地|规格|温馨提示|服务热线|热线|电话|地址|客服|网址|官网|扫码)/;

  // 识别原文偶尔会把行序排乱：标签贴在瓶身上有弧度，同一行两端的检测框
  // 高低差很大，「配料」整行会被排到「地址」后面，而它真正的续行
  // （「赤藓糖醇、香辛料…」）反而排在前面——锚点截取只拿到半截配料。
  // 这类续行的特征很明确：没有冒号、用顿号分项、不带厂家与致敏原的措辞，
  // 把它们捡回来拼到配料正文后面；丢了它们，整包添加剂就少判一半
  const CONT_STOP = /及其制品|麸质|致敏|过敏|含有|本产品|本品|营养成分|提示|仅供参考|实物|见瓶|见盖|见包装|图示/;
  const CONT_MAX = 3;

  // 「图片仅供参考」这类免责语有时印在配料和厂家信息之间，不属于配料
  const DISCLAIMER = /仅供参考|请以|实物|图片|图示|见瓶|见盖|见包装|包装为准|图案/;
  // 续行候选只从锚点之前的行里找：锚点与截断点之间的行已经在正文里，
  // 再捡一遍会重复；锚点之后是营养成分表等后文，捡回来只会添乱
  function pickContinuations(lines, anchorLineIdx) {
    const picked = [];
    lines.forEach((line, i) => {
      if (picked.length >= CONT_MAX) return;
      if (i >= anchorLineIdx) return;
      const t = line.trim();
      if (t.length < 2 || t.length > 40) return;
      if (!/[、，]/.test(t)) return;      // 配料续行一定用顿号分项
      if (/[:：]/.test(t)) return;        // 有冒号的是字段行，不是续行
      if (STOP.test(t) || FIELD_START.test(t) || CONT_STOP.test(t) || DISCLAIMER.test(t)) return;
      picked.push(t);
    });
    return picked;
  }

  function extractBlock(lines) {
    const joined = lines.join('\n');

    let m = START.exec(joined);
    let re = START;
    if (!m) { m = START_LOOSE.exec(joined); re = START_LOOSE; }
    if (!m) return '';

    // 记下锚点所在行号，续行只在锚点之前的行里找
    const anchorLineIdx = joined.slice(0, m.index).split('\n').length - 1;

    let body = joined.slice(m.index).replace(re, '');
    const stopAt = body.search(STOP);
    if (stopAt !== -1) {
      const lineStart = body.lastIndexOf('\n', stopAt) + 1;
      const lineEnd = body.indexOf('\n', stopAt);
      const line = body.slice(lineStart, lineEnd === -1 ? undefined : lineEnd);
      // 该行截断点之前没有「、」，说明它不是配料行（配料行一定以顿号分项），整行丢掉
      const before = line.slice(0, stopAt - lineStart);
      const dropLine = FIELD_START.test(line.trim()) || !before.includes('、');
      body = dropLine ? body.slice(0, lineStart) : body.slice(0, stopAt);
    }

    const rows = body.split(/\n+/).map(s => s.trim()).filter(Boolean).filter(s => !DISCLAIMER.test(s));
    if (!rows.length) return '';

    // 中文标签是两端对齐排版，换行经常断在词中间（「乙酰化二淀 / 粉磷酸酯」），
    // 所以断行处不加分隔符，直接接回去；真要分隔的地方，标签本身已经印了顿号。
    // 早先的写法会给所有没以顿号收尾的断行补一个「、」，把「乙酰化二淀粉磷酸酯」
    // 拆成了两项不存在的配料，字典型添加剂也就认不出来了
    let out = rows.join('');

    // 排乱后被甩到锚点前面的配料续行，按特征捡回来
    for (const c of pickContinuations(lines, anchorLineIdx)) {
      // 前段收在括号/百分号/数字这类明确边界上，续行是新一顶项，补一个顿号；
      // 前段收在汉字上，多半是断行断在词中间，直接接回不拆词
      const prev = out.slice(-1);
      const sep = /[）)%％\d]/.test(prev) && !/^[、，]/.test(c) ? '、' : '';
      out += sep + c;
    }
    return out;
  }

  function countItems(text) {
    if (!text) return 0;
    return text.split(/[、，,；;]/).map(s => s.trim()).filter(s => s.length >= 1).length;
  }

  /* ---------- 产品名 ---------- */

  // 「名称：XX牛肉酱」这类行常和配料表印在同一面，顺手认出来填进产品名框。
  // 值里若带「净含量 / 规格 / 保质期」（有的标签印成一行），截到为止
  const NAME_START = /^(?:商品名称|产品名称|品名|名称)\s*[：:]\s*(.+)$/;
  const NAME_STOP = /净含量|净重|规格|保质期|配料|生产日期/;

  function extractName(lines) {
    for (const line of lines) {
      const m = line.trim().match(NAME_START);
      if (!m || !m[1]) continue;
      const stopAt = m[1].search(NAME_STOP);
      const name = (stopAt === -1 ? m[1] : m[1].slice(0, stopAt)).trim();
      if (name) return name;
    }
    return '';
  }

  /* ---------- 多张合并 ---------- */

  // 配料和营养表常印在包装两面，一张照片拍不全。第二张识别出的配料
  // 接着已有的合并：按顿号拆项，已存在的项不重复加（重拍同一面不会翻倍），
  // 新出现的项追加在后面。名字与净含量这类前缀在比较时剔掉，不参与判重
  function mergeIngredients(prev, next) {
    const norm = s => s.replace(/\s+/g, '').replace(/^配\s*料(?:表|清单)?[：:]/, '');
    const a = (prev || '').split(/[、，,;；\n]+/).map(s => s.trim()).filter(Boolean);
    const b = (next || '').split(/[、，,;；\n]+/).map(s => s.trim()).filter(Boolean);
    if (!a.length) return next || '';
    if (!b.length) return a.join('、');
    const seen = new Set(a.map(norm));
    const added = b.filter(s => !seen.has(norm(s)));
    if (!added.length) return a.join('、');
    return a.concat(added).join('、');
  }

  /* ---------- 营养成分表 ---------- */

  // 只认这七项的常见写法。范围是兜底：把「1100mg」读成「11000」这类离谱值挡掉，
  // 宁可留空让用户自己填，也不往表单里塞一个错数字
  const NUTRI_FIELDS = [
    { id: 'energy', re: /能量|热量/, unit: 'kJ', min: 0, max: 4000 },
    { id: 'protein', re: /蛋[白臼]/, unit: 'g', min: 0, max: 100 },
    { id: 'fat', re: /脂肪/, unit: 'g', min: 0, max: 100 },
    { id: 'carb', re: /碳水/, unit: 'g', min: 0, max: 100 },
    // 前面不能是「葡萄 / 果 / 蔗 / 白 / 红 / 砂」（葡萄糖、白砂糖），后面不能接「醇」（糖醇不是糖）
    { id: 'sugar', re: /(?<![葡萄糖果蔗红砂])糖(?!醇)/, unit: 'g', min: 0, max: 100 },
    { id: 'sodium', re: /[钠纳]/, unit: 'mg', min: 0, max: 20000 },
    { id: 'fiber', re: /膳食纤维|纤维/, unit: 'g', min: 0, max: 100 }
  ];

  // 从一行里取「数值 + 单位」。mg 必须排在 g 前面，
  // 否则 1100mg 会被切成 1100m 再被当成 g
  function readAmount(text) {
    // 先去掉 NRV 百分比，避免把 10% 里的 10 当成含量
    const cleaned = text.replace(/\d+(?:[.,]\d+)?\s*%/g, ' ');

    const withUnit = /(\d+(?:[.,]\d+)?)\s*(kj|千焦|kcal|千卡|mg|毫克|g|克)/i.exec(cleaned);
    if (withUnit) {
      return {
        value: parseFloat(withUnit[1].replace(',', '.')),
        unit: withUnit[2].toLowerCase()
      };
    }

    // 单位被认丢（「850 kJ」的 kJ 糊了）时退回第一个独立数字
    const bare = /(\d+(?:[.,]\d+)?)/.exec(cleaned);
    if (!bare) return null;
    return { value: parseFloat(bare[1].replace(',', '.')), unit: '' };
  }

  function toFieldUnit(value, gotUnit, fieldUnit) {
    if (gotUnit === 'kcal' || gotUnit === '千卡') return value * 4.184;   // 千卡换算成千焦
    if (gotUnit === 'mg' || gotUnit === '毫克') {
      return fieldUnit === 'g' ? value / 1000 : value;
    }
    if ((gotUnit === 'g' || gotUnit === '克') && fieldUnit === 'mg') return value * 1000;
    return value;
  }

  // 各种营养素名，用来把一行切成若干「标签 → 数值」段
  const LABEL_ANY = /能量|热量|蛋白质|蛋白|脂肪|碳水化合物|碳水|糖|钠|纳|膳食纤维|纤维/g;

  // 营养成分表常把几项并排排在一行（「能量 1000kJ 蛋白质 12g 脂肪 18g」），
  // 识别出来也是一整行。这时必须取「标签之后、下一个标签之前」那个数，
  // 否则「钠 900mg」会被左边的「糖 3g」抢走，按 g→mg 换算后变成 6000。
  function readAfter(text, re) {
    const m = re.exec(text);
    if (!m) return null;

    const rest = text.slice(m.index + m[0].length);
    LABEL_ANY.lastIndex = 0;
    const next = LABEL_ANY.exec(rest);
    const zone = next ? rest.slice(0, next.index) : rest;

    return readAmount(zone);
  }

  // 营养成分表下面往往紧跟配料表，两者只隔一个换行。
  // 不在这里截断的话，「葡萄糖酸-δ-内酯」会被当成糖 3g、「亚硝酸钠」会被当成钠。
  const ZONE_STOP = /配\s*料|原\s*料|致敏|过敏原|净含量|保质期|产品标准|执行标准|贮存|储存|生产日期|食用方法|温馨提示/;

  // 只在「营养成分表」标题之后找，否则配料里的「亚硝酸钠」「白砂糖」会被当成钠和糖。
  // 标题常是红底白字小字号，OCR 容易认丢或认错一个字（营券成分表、成分衰），
  // 所以骨架「营养…成分」在就行，别让一个小字把整张营养表废掉
  const NUTRI_TITLE = /营养成分|营养成份|营.{0,2}养.{0,2}成.{0,2}分/;

  function collectFields(zone) {
    const values = {};
    zone.forEach(line => {
      NUTRI_FIELDS.forEach(f => {
        if (values[f.id] != null) return;
        if (!f.re.test(line)) return;

        const got = readAfter(line, f.re);
        if (!got) return;

        const v = toFieldUnit(got.value, got.unit, f.unit);
        if (!(v >= f.min && v <= f.max)) return;

        values[f.id] = Math.round(v * 10) / 10;
      });
    });
    return values;
  }

  // 营养表上的高频误识字，在营养解析前定点修正。只作用于 parseNutrition
  // 的输入，不碰配料正文：
  //   乘白质/亘白/蛋臼/蛋自 → 蛋白质；千售 → 千焦；炭水 → 碳水；脂昉 → 脂肪
  //   「销 4223毫克」→「钠 4223毫克」——销后面紧跟数字才替换，「销售商：」
  //   「销售热线」后面跟的是汉字，不会被误伤
  const NUTRI_FIX = [
    [/[乘亘旦]白/g, '蛋白'],
    [/蛋[臼自]/g, '蛋白'],
    [/千售/g, '千焦'],
    [/炭水/g, '碳水'],
    [/脂昉/g, '脂肪'],
    [/销(?=\s*\d)/g, '钠']
  ];

  function fixNutriRows(rows) {
    return rows.map(line => {
      NUTRI_FIX.forEach(([re, to]) => { line = line.replace(re, to); });
      return line;
    });
  }

  // 标题认丢时的兜底：只收「长得像营养表行」的行，两种都放行：
  //   ① 带 NRV 百分号的行（NRV 列还在时最常见）
  //   ② 顶格是字段名且行里有数字的行——营养表行一定顶格写字段名，
  //     NRV 那格被读丢或读成别的字（「美」）也照样能收
  // 有顿号、含厂家与配料措辞的一律不要：「亚硝酸钠」「白砂糖」和
  // 「生产商：XX公司」「电话：」都进不来
  function parseNutritionLoose(rows) {
    const candidates = rows.filter(line => {
      if (/[、，]/.test(line)) return false;
      if (STOP.test(line) || FIELD_START.test(line) || DISCLAIMER.test(line)) return false;
      if (/%/.test(line)) return NUTRI_FIELDS.some(f => f.re.test(line));
      return /\d/.test(line) &&
        NUTRI_FIELDS.some(f => new RegExp('^(?:' + f.re.source + ')').test(line));
    });
    return collectFields(candidates);
  }

  function parseNutrition(rowsIn) {
    const rows = fixNutriRows(rowsIn);
    const titleAt = rows.findIndex(r => NUTRI_TITLE.test(r));
    let values = {};

    if (titleAt !== -1) {
      const zone = [];
      for (let i = titleAt; i < Math.min(rows.length, titleAt + 18); i++) {
        if (i > titleAt && ZONE_STOP.test(rows[i])) break;
        zone.push(rows[i]);
      }
      values = collectFields(zone);
    }

    // 无论标题认没认出来都按行特征兜底补漏：这张实测标签的标题被读成
    // 「营养素梦考值剂」（成分表三个字全没了），行里还有乘白质、销、千售
    // 这类误字——zone 解析只能拿到一部分，缺的在这里补上，已填的不覆盖
    const loose = parseNutritionLoose(rows);
    Object.keys(loose).forEach(k => { if (values[k] == null) values[k] = loose[k]; });

    return { values, count: Object.keys(values).length };
  }

  /* ---------- 对外接口 ---------- */

  // 把识别出的整段文字切成「配料正文 + 项数 + 营养」。单独抽出来，方便脱离引擎自测
  function parseText(raw) {
    const clean = tidyLines(raw);
    const block = extractBlock(clean);
    // 没认出「配料」两个字时退回整段文字，由用户自己删减，比悄悄丢掉内容好；
    // 但厂家与服务信息这类行先剔掉，别让用户一打开就是满屏的电话和地址
    const items = block || clean.filter(l => !STOP.test(l)).join('\n');
    return {
      clean,
      block,
      items,
      name: extractName(clean),
      count: countItems(items),
      nutrition: parseNutrition(clean)
    };
  }

  async function recognize(file, onStage) {
    const startedAt = performance.now();

    const canvas = await prepare(file);
    const engine = await loadEngine(onStage);

    const { lines, ms, boxCount } = await engine.read(canvas, {
      onPhase: (stage, progress) => onStage && onStage({ stage, progress })
    });

    const rows = lines.map(l => l.text);
    const raw = rows.join('\n');
    const { clean, block, items, count, nutrition, name } = parseText(raw);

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
      name,
      raw,
      nutrition: nutrition.values,
      nutritionCount: nutrition.count,
      confidence: weight ? Math.round((score / weight) * 100) : 0,
      count,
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

  return { recognize, dispose, parseText, mergeIngredients };
})();
