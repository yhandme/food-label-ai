/* ============================================================
 * PP-OCR 识别核心：先找文字行，再逐行认字
 *
 * 模型是 PaddleOCR 的 PP-OCRv3（det + rec），转成 ONNX 后在浏览器里用
 * onnxruntime-web 跑。它比 Tesseract 强的地方在于检测：低对比度、
 * 轻微倾斜的包装照上，Tesseract 会整段崩掉，这套还能定位到每一行。
 *
 * 检测给的是倾斜的框，裁的时候要顺着行的方向转正再裁。
 * 直接按正矩形裁，倾斜两度就能把上下行的笔画带进来，一个字都认不准。
 *
 * 这里只做「像素进、文字出」，不碰页面。浏览器与 Node 都能加载。
 * ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PPOCRCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- 预处理参数，与 PaddleOCR 默认值一致 ---------- */

  const SHORT_SIDE = 736;      // 短边不足这个数就放大，小字才认得出
  const LONG_SIDE_MAX = 1280;  // 长边上限，再大只是烧时间
  const DET_MEAN = [0.485, 0.456, 0.406];
  const DET_STD = [0.229, 0.224, 0.225];

  const BIN_THRESH = 0.3;      // 概率图二值化门限
  const BOX_THRESH = 0.5;      // 整块平均分低于这个就扔掉
  const UNCLIP = 1.6;          // 模型输出的是收缩后的框，要按比例涨回去

  const REC_HEIGHT = 48;
  const REC_MAX_WIDTH = 1600;

  /* ---------- 画布 ---------- */

  function makeCanvas(w, h) {
    if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // RGBA → NCHW，顺手做归一化
  function toCHW(data, w, h, mean, std) {
    const plane = w * h;
    const out = new Float32Array(plane * 3);
    for (let i = 0, p = 0; i < plane; i++, p += 4) {
      out[i] = (data[p] / 255 - mean[0]) / std[0];
      out[i + plane] = (data[p + 1] / 255 - mean[1]) / std[1];
      out[i + 2 * plane] = (data[p + 2] / 255 - mean[2]) / std[2];
    }
    return out;
  }

  function detSize(w, h) {
    const shortSide = Math.min(w, h);
    const longSide = Math.max(w, h);
    let ratio = 1;
    if (shortSide < SHORT_SIDE) ratio = SHORT_SIDE / shortSide;
    if (longSide * ratio > LONG_SIDE_MAX) ratio = LONG_SIDE_MAX / longSide;

    const rw = Math.max(32, Math.round((w * ratio) / 32) * 32);
    const rh = Math.max(32, Math.round((h * ratio) / 32) * 32);
    return { rw, rh };
  }

  /* ---------- 找文字行 ---------- */

  // 一块像素的主方向，也就是这一行字的倾斜角。
  // 用协方差矩阵的主特征向量算，比 Hough 便宜得多，包装标签这点倾斜够用
  function orientedBox(px, py, n) {
    let mx = 0;
    let my = 0;
    for (let i = 0; i < n; i++) { mx += px[i]; my += py[i]; }
    mx /= n;
    my /= n;

    let sxx = 0;
    let syy = 0;
    let sxy = 0;
    for (let i = 0; i < n; i++) {
      const dx = px[i] - mx;
      const dy = py[i] - my;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    sxx /= n;
    syy /= n;
    sxy /= n;

    let angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle < -Math.PI / 2) angle += Math.PI;
    // 超过 20° 多半是竖排或图形，按水平处理，免得把框转歪
    if (Math.abs(angle) > 0.35) angle = 0;

    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;

    for (let i = 0; i < n; i++) {
      const dx = px[i] - mx;
      const dy = py[i] - my;
      const u = dx * cos + dy * sin;
      const v = -dx * sin + dy * cos;
      if (u < minU) minU = u;
      if (u > maxU) maxU = u;
      if (v < minV) minV = v;
      if (v > maxV) maxV = v;
    }

    const cu = (minU + maxU) / 2;
    const cv = (minV + maxV) / 2;

    return {
      cx: mx + cu * cos - cv * sin,
      cy: my + cu * sin + cv * cos,
      w: maxU - minU,
      h: maxV - minV,
      angle
    };
  }

  // 概率图上做一次连通域标记。
  // 邻域取 2 像素而不是 1：低对比度照片上一个字的笔画会断成好几截，
  // 半径小的话每截都太碎，会被当成噪点丢掉，整行字就这么消失了
  function findRegions(prob, w, h) {
    const seen = new Uint8Array(w * h);
    const stack = new Int32Array(w * h);
    const bufX = new Float32Array(w * h);
    const bufY = new Float32Array(w * h);
    const regions = [];

    for (let start = 0; start < prob.length; start++) {
      if (seen[start] || prob[start] <= BIN_THRESH) continue;

      let sp = 0;
      let count = 0;
      stack[sp++] = start;
      seen[start] = 1;

      let sum = 0;
      let minX = w;
      let maxX = -1;
      let minY = h;
      let maxY = -1;

      while (sp) {
        const idx = stack[--sp];
        const x = idx % w;
        const y = (idx - x) / w;

        sum += prob[idx];
        bufX[count] = x;
        bufY[count] = y;
        count++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;

        const R = 2;
        for (let dy = -R; dy <= R; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -R; dx <= R; dx++) {
            if (!dx && !dy) continue;
            const nx = x + dx;
            if (nx < 0 || nx >= w) continue;
            const ni = ny * w + nx;
            if (!seen[ni] && prob[ni] > BIN_THRESH) {
              seen[ni] = 1;
              stack[sp++] = ni;
            }
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      if (bw < 4 || bh < 4) continue;
      if (sum / count < BOX_THRESH) continue;

      const box = orientedBox(bufX, bufY, count);
      box.x0 = minX;
      box.y0 = minY;
      box.x1 = maxX;
      box.y1 = maxY;
      regions.push(box);
    }

    return regions;
  }

  // 模型输出的是收缩过的框，按面积与周长比涨回去
  function unclipBox(b) {
    const dist = (b.w * b.h * UNCLIP) / (2 * (b.w + b.h));
    return {
      cx: b.cx,
      cy: b.cy,
      w: b.w + dist * 2,
      h: b.h + dist * 1.2,
      angle: b.angle,
      x0: b.x0 - dist,
      y0: b.y0 - dist * 0.6,
      x1: b.x1 + dist,
      y1: b.y1 + dist * 0.6
    };
  }

  // 同一行被断成两三块时接回去：两段高度相当、上下几乎重合、左右缝隙不大。
  // 三个条件缺一不可——配料表那几行挨得紧，只按上下重叠判断会把相邻行并成一块，
  // 一块里塞两行字，识别出来就是空的
  function mergeLines(boxes) {
    const list = boxes.slice();
    let changed = true;

    while (changed) {
      changed = false;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i];
          const b = list[j];
          const ha = a.y1 - a.y0;
          const hb = b.y1 - b.y0;
          const small = Math.min(ha, hb);
          const big = Math.max(ha, hb);
          if (big > small * 1.7) continue;

          const overlap = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
          if (overlap < small * 0.7) continue;

          const gap = Math.max(a.x0, b.x0) - Math.min(a.x1, b.x1);
          if (gap > small * 2.5) continue;

          // 接回去时按并集重新算一个框，角度取两者平均
          const x0 = Math.min(a.x0, b.x0);
          const y0 = Math.min(a.y0, b.y0);
          const x1 = Math.max(a.x1, b.x1);
          const y1 = Math.max(a.y1, b.y1);
          const weightA = a.w * a.h;
          const weightB = b.w * b.h;
          const total = weightA + weightB || 1;

          list[i] = {
            cx: (a.cx * weightA + b.cx * weightB) / total,
            cy: (a.cy * weightA + b.cy * weightB) / total,
            w: x1 - x0,
            h: y1 - y0,
            angle: (a.angle * weightA + b.angle * weightB) / total,
            x0, y0, x1, y1
          };
          list.splice(j, 1);
          changed = true;
          j--;
        }
      }
    }

    list.sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
    return list;
  }

  // 同一行里可能有几个框（营养成分表那种一格一个），
  // 单纯按中心点排序会把「项目 / 每100g / NRV%」拆散，所以先按纵向重叠归行
  function groupRows(boxes) {
    const list = boxes.slice().sort((a, b) => (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2);
    const rows = [];

    list.forEach(box => {
      const h = box.y1 - box.y0;
      for (const row of rows) {
        const ref = row[0];
        const overlap = Math.min(box.y1, ref.y1) - Math.max(box.y0, ref.y0);
        if (overlap > Math.min(h, ref.y1 - ref.y0) * 0.5) {
          row.push(box);
          return;
        }
      }
      rows.push([box]);
    });

    rows.forEach(row => row.sort((a, b) => a.x0 - b.x0));
    rows.sort((a, b) => (a[0].y0 + a[0].y1) / 2 - (b[0].y0 + b[0].y1) / 2);
    return rows;
  }

  /* ---------- 裁剪 ---------- */

  // 顺着行的方向把这一行摆正再裁，倾斜的包装照全靠这一步
  function cropLine(source, box, pad) {
    const w = Math.max(8, Math.round(box.w) + pad * 2);
    const h = Math.max(8, Math.round(box.h) + pad * 2);
    const canvas = makeCanvas(w, h);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-box.angle);
    ctx.drawImage(source, -box.cx, -box.cy);

    return { canvas, w, h };
  }

  /* ---------- 单行解码 ---------- */

  // CTC：把连续重复折叠，再去掉 blank
  function decode(line, dims, keys) {
    const steps = dims[1];
    const classes = dims[2];
    const chars = [];
    let scoreSum = 0;
    let scoreCount = 0;
    let prev = -1;

    for (let t = 0; t < steps; t++) {
      const base = t * classes;
      let best = 0;
      let bestP = line[base];
      for (let c = 1; c < classes; c++) {
        const v = line[base + c];
        if (v > bestP) { bestP = v; best = c; }
      }

      if (best !== 0) {
        scoreSum += bestP;
        scoreCount++;
        if (best !== prev) {
          const ch = keys[best];
          if (ch && ch !== 'blank') chars.push(ch);
        }
      }
      prev = best;
    }

    return {
      text: chars.join(''),
      score: scoreCount ? scoreSum / scoreCount : 0
    };
  }

  /* ---------- 引擎 ---------- */

  function createEngine(opts) {
    const ort = opts.ort;
    const keys = opts.keys;

    let detSession = null;
    let recSession = null;
    let readyPromise = null;

    async function loadSession(url) {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`模型加载失败（${res.status}）`);
      const buf = await res.arrayBuffer();
      return ort.InferenceSession.create(buf, {
        executionProviders: ['wasm'],
        graphOptimizationLevel: 'all'
      });
    }

    function ready() {
      if (readyPromise) return readyPromise;
      readyPromise = (async () => {
        detSession = await loadSession(opts.detUrl);
        recSession = await loadSession(opts.recUrl);
        return true;
      })().catch(err => {
        readyPromise = null;
        throw err;
      });
      return readyPromise;
    }

    /* 检测：返回原图坐标系下的行框（带角度） */
    async function detect(source) {
      const W = source.width;
      const H = source.height;
      const { rw, rh } = detSize(W, H);

      const canvas = makeCanvas(rw, rh);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, rw, rh);

      const img = ctx.getImageData(0, 0, rw, rh);
      const tensor = new ort.Tensor('float32', toCHW(img.data, rw, rh, DET_MEAN, DET_STD), [1, 3, rh, rw]);
      const out = await detSession.run({ [detSession.inputNames[0]]: tensor });
      const map = out[detSession.outputNames[0]];

      const mw = map.dims[3];
      const mh = map.dims[2];
      const regions = findRegions(map.data, mw, mh);

      // 先在模型原始框上做同行合并，再放大：放大后相邻行会互相咬住
      const merged = mergeLines(regions);

      // 概率图坐标 → 原图坐标
      const sx = W / mw;
      const sy = H / mh;
      return merged.map(r => {
        const b = unclipBox(r);
        return {
          cx: b.cx * sx,
          cy: b.cy * sy,
          w: b.w * sx,
          h: b.h * sy,
          angle: b.angle,
          x0: Math.max(0, b.x0 * sx),
          y0: Math.max(0, b.y0 * sy),
          x1: Math.min(W, b.x1 * sx),
          y1: Math.min(H, b.y1 * sy)
        };
      }).filter(b => b.w > 8 && b.h > 8);
    }

    /* 单行识别 */
    async function readLine(source, box) {
      const cropped = cropLine(source, box, 2);
      const tw = Math.max(16, Math.min(REC_MAX_WIDTH, Math.round((REC_HEIGHT * cropped.w) / cropped.h)));

      const canvas = makeCanvas(tw, REC_HEIGHT);
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, tw, REC_HEIGHT);
      ctx.drawImage(cropped.canvas, 0, 0, cropped.w, cropped.h, 0, 0, tw, REC_HEIGHT);

      const img = ctx.getImageData(0, 0, tw, REC_HEIGHT);
      const tensor = new ort.Tensor(
        'float32',
        toCHW(img.data, tw, REC_HEIGHT, [0.5, 0.5, 0.5], [0.5, 0.5, 0.5]),
        [1, 3, REC_HEIGHT, tw]
      );
      const out = await recSession.run({ [recSession.inputNames[0]]: tensor });
      const logits = out[recSession.outputNames[0]];

      return decode(logits.data, logits.dims, keys);
    }

    async function read(source, hooks) {
      const startedAt = performance.now();
      await ready();

      const onPhase = (hooks && hooks.onPhase) || function () {};
      onPhase('det', 0.05);
      const boxes = await detect(source);
      onPhase('det', 1);

      // 一行里的几个框分别识别，再用空格接起来：
      // 表格靠空格才看得出列，而汉字之间的空格后面会被 tidyLines 清掉
      const rows = groupRows(boxes);
      const total = boxes.length;
      let done = 0;
      const lines = [];

      for (const row of rows) {
        const parts = [];
        let scoreSum = 0;
        let weight = 0;

        for (const box of row) {
          const res = await readLine(source, box);
          done++;
          onPhase('rec', done / Math.max(1, total));
          const text = res.text.trim();
          if (!text) continue;
          parts.push(text);
          const n = text.length;
          weight += n;
          scoreSum += res.score * n;
        }

        if (parts.length) {
          lines.push({ text: parts.join(' '), score: weight ? scoreSum / weight : 0 });
        }
      }
      onPhase('rec', 1);

      return {
        lines,
        boxCount: boxes.length,
        ms: Math.round(performance.now() - startedAt)
      };
    }

    function dispose() {
      if (detSession) detSession.release();
      if (recSession) recSession.release();
      detSession = null;
      recSession = null;
      readyPromise = null;
    }

    return { ready, read, dispose, _detect: detect };
  }

  return { createEngine };
});
