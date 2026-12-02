/* ============================================================
 * 同类食品对比：同时比 2 – 5 款，比配方、比营养、比过敏原
 *
 * 复用标签解读那一套纯函数（parseIngredients / matchAdditives /
 * calculateRisk / analyzeNutrition / detectAllergens），
 * 保证同一份配料在两个页面得到完全一样的结论。
 *
 * 两栏的老写法是写死的 A / B，这里改成 items 数组，
 * 卡片、结论、指标条、配料差异、营养表都按数组长度铺开。
 * ============================================================ */

const CMP_MIN = 2;   // 少于两款没有「对比」可言
const CMP_MAX = 5;   // 再多就看不下了，指标条会挤成一团
const CMP_LETTERS = ['A', 'B', 'C', 'D', 'E'];

// 对比只取这几项：全填太累，但这几项足够分出高下
const CMP_NUTRIENTS = ['energy', 'protein', 'fat', 'carb', 'sugar', 'sodium'];
const CMP_WEIGHT = { energy: 0.6, protein: 1.0, fat: 1.2, carb: 0.45, sugar: 1.3, sodium: 1.6 };

function cmpNutrientDef(id) {
  return NUTRIENTS.find(n => n.id === id);
}

function cmpNewItem(index, patch) {
  return Object.assign({
    label: CMP_LETTERS[index] || '?',
    name: '',
    categoryId: 'meat',
    text: '',
    nutrition: {}
  }, patch || {});
}

const CompareState = {
  items: [cmpNewItem(0), cmpNewItem(1)]
};

/* ------------------------------------------------------------
 * 卡片：类别、营养输入、历史带入
 * ---------------------------------------------------------- */
function renderCompareCard(index) {
  const card = $('#cmpCard' + index);
  if (!card) return;
  const item = CompareState.items[index];
  if (!item) return;
  const total = CompareState.items.length;

  const cats = FOOD_CATEGORIES
    .filter(c => c.id !== 'other')
    .map(c => `<button type="button" class="cmp-cat-chip ${c.id === item.categoryId ? 'is-on' : ''}" data-cat="${c.id}" data-idx="${index}">
      <span data-icon="${c.icon}"></span>${escapeHTML(c.name)}
    </button>`)
    .join('');

  const nuts = CMP_NUTRIENTS.map(id => {
    const n = cmpNutrientDef(id);
    const v = item.nutrition[id];
    return `<label class="cmp-nut-cell">
      <span>${escapeHTML(n.name)}<em>${escapeHTML(n.unit)}</em></span>
      <input type="number" min="0" step="0.1" inputmode="decimal"
             data-idx="${index}" data-nut="${id}"
             value="${v == null ? '' : escapeAttr(v)}" placeholder="—"
             aria-label="${escapeAttr(item.label + ' ' + n.name)}">
    </label>`;
  }).join('');

  const hist = (state.history || []).slice(0, 8);
  const histOpts = `<option value="">从历史记录带入…</option>` + hist.map(h => {
    const t = new Date(h.ts);
    const stamp = `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    return `<option value="${escapeAttr(h.id)}">${escapeHTML(h.title)} · ${stamp}</option>`;
  }).join('');

  const ph = index === 0
    ? '例如：配料：猪肉、鸡肉、水、淀粉、亚硝酸钠……'
    : index === 1
      ? '例如：配料：猪肉、水、淀粉、大豆蛋白、食用盐……'
      : '例如：配料：猪肉、水、淀粉、食用盐、香辛料……';

  card.innerHTML = `
    <div class="cmp-card-top">
      <span class="cmp-badge">${item.label}</span>
      <input class="cmp-name" data-idx="${index}" value="${escapeAttr(item.name)}"
             placeholder="产品名称（可留空）" maxlength="40" aria-label="${item.label} 产品名称">
      ${total > CMP_MIN ? `<button type="button" class="cmp-del" data-del="${index}" title="移除这一款" aria-label="移除 ${item.label}">×</button>` : ''}
    </div>
    <div class="cmp-cat">${cats}</div>
    <div class="cmp-field">
      <div class="cmp-field-head"><span>配料表</span><span class="cmp-mini">粘贴或手打</span></div>
      <textarea data-idx="${index}" placeholder="${escapeAttr(ph)}" spellcheck="false">${escapeHTML(item.text)}</textarea>
    </div>
    <div class="cmp-field">
      <div class="cmp-field-head"><span>营养成分</span><span class="cmp-mini">每 100 g，可留空</span></div>
      <div class="cmp-nut">${nuts}</div>
    </div>
    <select class="cmp-hist" data-hist="${index}" aria-label="从历史记录带入 ${item.label}" ${hist.length ? '' : 'disabled'}>${histOpts}</select>`;
}

function renderCompareGrid() {
  const grid = $('#cmpGrid');
  if (!grid) return;
  const total = CompareState.items.length;
  const full = total >= CMP_MAX;

  grid.innerHTML = CompareState.items.map((_, i) => `<div class="cmp-card" id="cmpCard${i}"></div>`).join('') + `
    <button type="button" class="cmp-add${full ? ' is-full' : ''}" id="cmpAdd" ${full ? 'disabled' : ''}
            aria-label="${full ? '已经加到上限' : '再加一款产品'}">
      <span class="cmp-add-plus" aria-hidden="true">${full ? '✓' : '+'}</span>
      <strong>${full ? `已经 ${CMP_MAX} 款` : '再加一款'}</strong>
      <em>${full ? '再多就看不清了' : `还能加 ${CMP_MAX - total} 款`}</em>
    </button>`;

  CompareState.items.forEach((_, i) => renderCompareCard(i));
  renderIcons(grid);

  const hint = $('#cmpCountHint');
  if (hint) {
    hint.textContent = full
      ? `已加满 ${CMP_MAX} 款；几款的类别要一致，比较才有意义`
      : `当前 ${total} 款，最多 ${CMP_MAX} 款；几款的类别要一致，比较才有意义`;
  }
}

// 兼容旧调用点
function renderCompareCards() {
  renderCompareGrid();
}

function addCompareCard() {
  if (CompareState.items.length >= CMP_MAX) {
    toast(`最多同时比 ${CMP_MAX} 款`);
    return;
  }
  const last = CompareState.items[CompareState.items.length - 1];
  CompareState.items.push(cmpNewItem(CompareState.items.length, {
    categoryId: last ? last.categoryId : 'meat'
  }));
  // 结果对应的是旧的几款，加了新的一款就先撤掉，免得看了个过期的结论
  const box = $('#cmpResult');
  if (box) box.innerHTML = '';
  renderCompareGrid();
  const ni = CompareState.items.length - 1;
  const card = $('#cmpCard' + ni);
  const inp = card && card.querySelector('.cmp-name');
  if (inp) inp.focus({ preventScroll: true });
  toast(`已加第 ${ni + 1} 款，把配料表贴进去`);
}

function removeCompareCard(index) {
  if (CompareState.items.length <= CMP_MIN) {
    toast(`至少要留 ${CMP_MIN} 款才能对比`);
    return;
  }
  CompareState.items.splice(index, 1);
  // 字母按位置重排，始终是 A、B、C… 连续的
  CompareState.items.forEach((it, i) => { it.label = CMP_LETTERS[i]; });
  const box = $('#cmpResult');
  if (box) box.innerHTML = '';
  renderCompareGrid();
  toast('已移除一款');
}

/* ------------------------------------------------------------
 * 解析一款
 * ---------------------------------------------------------- */
function analyzeCompareSide(side, index) {
  const ingredients = parseIngredients(side.text);
  const additives = matchAdditives(ingredients);
  const risk = calculateRisk(additives, ingredients.length);
  const grade = gradeOf(risk);
  const nut = analyzeNutrition(side.nutrition, side.categoryId === 'drink');
  const allergens = detectAllergens(ingredients, additives);
  const mine = allergens.filter(a => state.allergens.includes(a.id));
  const category = FOOD_CATEGORIES.find(c => c.id === side.categoryId) || FOOD_CATEGORIES[FOOD_CATEGORIES.length - 1];
  const penalty = Math.min(40, mine.length * 18);

  return {
    idx: index,
    key: side.label,
    name: (side.name || '').trim() || `产品 ${side.label}`,
    category,
    side,
    ingredients,
    additives,
    risk,
    grade,
    nut,
    allergens,
    mine,
    // 只比配方时的分
    formulaScore: Math.max(0, Math.round(risk.score - penalty)),
    // 综合分：配方 55% + 营养 45%，命中用户过敏原直接扣分
    overall: nut.hasLeds
      ? Math.max(0, Math.round(risk.score * 0.55 + nut.score * 20 * 0.45 - penalty))
      : Math.max(0, Math.round(risk.score - penalty))
  };
}

/* ------------------------------------------------------------
 * 对比计算（2 – 5 款通用）
 * ---------------------------------------------------------- */
function compareMany(items) {
  // 有一款没填营养，营养分就不在同一个尺度上，全部退回只比配方
  const allNut = items.every(it => it.nut.hasLeds);
  const rows = items.map(it => ({
    item: it,
    label: it.key,
    score: allNut ? it.overall : it.formulaScore
  }));

  const ranked = rows.slice().sort((a, b) => b.score - a.score);
  const top = ranked[0];
  const second = ranked[1];
  const gap = top.score - second.score;

  const verdict = gap < 3
    ? { winner: null, gap, title: items.length > 2 ? '前两款咬得很近，看你在意什么' : '各有取舍，看你在意什么' }
    : { winner: top.item, gap, title: `${top.item.name}整体更合适` };

  // 名次（同分并列）
  const ranks = rows.map(r => 1 + rows.filter(o => o.score > r.score).length);

  // 添加剂：全都有 / 每款独有 / 只有部分有
  const sets = items.map(it => it.additives.map(a => a.id));
  const pool = {};
  items.forEach(it => it.additives.forEach(a => { if (!pool[a.id]) pool[a.id] = a; }));
  const allIds = [];
  sets.forEach(ids => ids.forEach(id => { if (allIds.indexOf(id) === -1) allIds.push(id); }));
  const countOf = id => sets.filter(ids => ids.indexOf(id) !== -1).length;

  const sharedAll = allIds.filter(id => countOf(id) === items.length).map(id => pool[id]);
  const uniques = items.map((it, i) => it.additives.filter(a => countOf(a.id) === 1));
  const partial = allIds
    .filter(id => countOf(id) > 1 && countOf(id) < items.length)
    .map(id => ({
      add: pool[id],
      who: items.filter((it, i) => sets[i].indexOf(id) !== -1).map(it => it.key)
    }));

  // 营养逐项：给出每一款的数值，并标出最好的一款（可并列）
  const nutRows = CMP_NUTRIENTS.map(id => {
    const n = cmpNutrientDef(id);
    const vals = items.map(it => {
      const raw = it.side.nutrition[id];
      if (raw == null || raw === '') return null;
      const num = Number(raw);
      return isFinite(num) ? num : null;
    });
    if (vals.every(v => v == null)) return null;

    const present = vals.filter(v => v != null);
    const lowerBetter = !n.positive;
    const better = present.length >= 2
      ? (lowerBetter ? Math.min.apply(null, present) : Math.max.apply(null, present))
      : null;
    const bestIdx = better == null ? [] : vals.map((v, i) => (v === better ? i : -1)).filter(i => i >= 0);
    return { nutrient: n, vals, present, lowerBetter, better, bestIdx };
  }).filter(Boolean);

  const cmp = {
    items, rows, ranked, ranks, verdict, nutComparable: allNut,
    sharedAll, uniques, partial, nutRows, gap
  };
  cmp.reasons = compareReasons(cmp);
  return cmp;
}

/* ------------------------------------------------------------
 * 结论理由：拿第一名跟第二名比，说得具体一点
 * ---------------------------------------------------------- */
function compareReasons(cmp) {
  const { items, nutRows } = cmp;
  const reasons = [];

  // 1. 添加剂数量
  const counts = items.map(it => it.additives.length);
  const minC = Math.min.apply(null, counts);
  const maxC = Math.max.apply(null, counts);
  if (maxC - minC >= 1) {
    const fewest = items.filter((it, i) => counts[i] === minC);
    const most = items.filter((it, i) => counts[i] === maxC);
    if (fewest.length === 1) {
      reasons.push({
        favor: fewest[0].key,
        text: `${fewest[0].name}的添加剂最少：${minC} 种，比${most.length === 1 ? most[0].name : '最多的一款'}少 ${maxC - minC} 种`
      });
    } else {
      reasons.push({
        favor: 'both',
        text: `${fewest.map(x => x.name).join('、')}的添加剂最少，都是 ${minC} 种（最多的一款 ${maxC} 种）`
      });
    }
  } else if (counts[0]) {
    reasons.push({
      favor: 'both',
      text: `每款都是 ${counts[0]} 种添加剂，差别在具体成分上`
    });
  }

  // 2. 严格限量成分
  const alertCounts = items.map(it => it.additives.filter(a => a.safety === 'alert').length);
  const aMin = Math.min.apply(null, alertCounts);
  const aMax = Math.max.apply(null, alertCounts);
  if (aMin !== aMax) {
    const clean = items.filter((it, i) => alertCounts[i] === aMin);
    if (aMin === 0) {
      const worstItem = items[alertCounts.indexOf(aMax)];
      const worst = worstItem.additives.filter(a => a.safety === 'alert')[0];
      reasons.push({
        favor: clean.length === 1 ? clean[0].key : 'both',
        text: `${clean.map(x => x.name).join('、')}不含「${worst.name}」这类严格限量成分`
      });
    } else {
      reasons.push({
        favor: clean.length === 1 ? clean[0].key : 'both',
        text: `${clean.map(x => x.name).join('、')}的严格限量成分最少（${aMin} 种，最多 ${aMax} 种）`
      });
    }
  }

  // 3. 营养里差距最值得说的一项
  const graded = nutRows
    .filter(r => r.present.length >= 2 && Math.max.apply(null, r.present) !== Math.min.apply(null, r.present))
    .map(r => {
      const hi = Math.max.apply(null, r.present);
      const lo = Math.min.apply(null, r.present);
      return { row: r, rank: ((hi - lo) / Math.max(hi, 1)) * (CMP_WEIGHT[r.nutrient.id] || 1), hi, lo };
    })
    .sort((x, y) => y.rank - x.rank);

  if (graded.length) {
    const { row, hi, lo } = graded[0];
    const pct = Math.round((1 - lo / Math.max(hi, 1)) * 100);
    const bestNames = row.bestIdx.map(i => items[i].name).join('、');
    reasons.push({
      favor: row.bestIdx.length === 1 ? items[row.bestIdx[0]].key : 'both',
      text: `${bestNames}的${row.nutrient.name}${row.lowerBetter ? '低' : '高'} ${pct}%（${lo} vs ${hi} ${row.nutrient.unit}）`
    });
  }

  // 4. 过敏原
  const mineCounts = items.map(it => it.mine.length);
  const mMin = Math.min.apply(null, mineCounts);
  const mMax = Math.max.apply(null, mineCounts);
  if (mMin !== mMax) {
    const safe = items.filter((it, i) => mineCounts[i] === mMin);
    const risky = items.filter((it, i) => mineCounts[i] === mMax);
    reasons.push({
      favor: safe.length === 1 ? safe[0].key : 'both',
      text: mMin === 0
        ? `${safe.map(x => x.name).join('、')}不含你的过敏原，${risky[0].name}命中了${risky[0].mine.map(x => x.short).join('、')}`
        : `${safe.map(x => x.name).join('、')}命中的过敏原最少（${mMin} 类）`
    });
  }

  return reasons.slice(0, 3);
}

/* ------------------------------------------------------------
 * 渲染：指标条（N 条并列）
 * ---------------------------------------------------------- */
function cmpMetricBars(label, rows, unit, lowerBetter) {
  const nums = rows.map(r => (r.value == null ? 0 : Number(r.value)));
  const max = Math.max.apply(null, nums.concat([1]));
  const target = lowerBetter ? Math.min.apply(null, nums) : Math.max.apply(null, nums);
  const winCount = nums.filter(v => v === target).length;
  const hasWin = rows.length > 1 && winCount < rows.length;

  return `<div class="cmp-metric">
    <span class="cm-label">${label}</span>
    <div class="cm-bars">
      ${rows.map((r, i) => {
        const v = nums[i];
        const win = hasWin && v === target;
        const text = r.text != null ? r.text : v + (unit || '');
        return `<div class="cm-bar">
          <span class="cm-who">${r.label}</span>
          <span class="cm-track"><i class="${win ? 'is-win' : ''}" style="width:${Math.max(3, (v / max) * 100)}%"></i></span>
          <b>${text}</b>
        </div>`;
      }).join('')}
    </div>
  </div>`;
}

function renderCompareResult(cmp) {
  const box = $('#cmpResult');
  if (!box) return;

  const { items, rows, ranks, verdict, nutComparable, sharedAll, uniques, partial, nutRows, reasons } = cmp;
  const n = items.length;
  const idxOf = {};
  items.forEach((it, i) => { idxOf[it.key] = i; });

  /* ---- 结论 ---- */
  const scoreLine = rows.map(r => `${r.label} ${r.score}`).join(' · ');
  const winnerHTML = verdict.winner
    ? `<div class="cmp-verdict is-decided">
        <span class="cv-tag">结论</span>
        <div class="cv-main">
          <strong>${escapeHTML(verdict.title)}</strong>
          <p>${nutComparable
            ? `共 ${n} 款，综合分 ${scoreLine}（配方 55% + 营养 45%，命中过敏原额外扣分）`
            : `共 ${n} 款，只比了配方：${scoreLine}。有产品没填营养，这次不敢替你比营养`}</p>
        </div>
        <div class="cv-score"><b>${Math.abs(verdict.gap)}</b><span>领先第 2 名</span></div>
      </div>`
    : `<div class="cmp-verdict">
        <span class="cv-tag">结论</span>
        <div class="cv-main">
          <strong>${escapeHTML(verdict.title)}</strong>
          <p>${nutComparable ? '综合分' : '配方分'} ${scoreLine}，前两名只差 ${Math.abs(verdict.gap)} 分，落在噪声范围内</p>
        </div>
        <div class="cv-score"><b>≈</b><span>打平</span></div>
      </div>`;

  const reasonsHTML = reasons.length
    ? `<ul class="cv-reasons">${reasons.map(r => `<li>${
        r.favor === 'both'
          ? '<span class="cv-favor is-both">=</span>'
          : `<span class="cv-favor is-${idxOf[r.favor]}">${r.favor}</span>`
      }<span>${escapeHTML(r.text)}</span></li>`).join('')}</ul>`
    : '';

  /* ---- 每款抬头（带名次） ---- */
  const headHTML = `
    <div class="cmp-heads" style="--cols:${n}">
      ${items.map((it, i) => `
        <div class="cmp-head-cell ${ranks[i] === 1 ? 'is-top' : ''}">
          <div class="cmp-head-row">
            <span class="cmp-badge sm">${it.key}</span>
            <strong>${escapeHTML(it.name)}</strong>
            <em class="cmp-rank">第 ${ranks[i]} 名</em>
          </div>
          <span>${it.category.name} · ${it.ingredients.length} 项配料 · ${it.additives.length} 种添加剂</span>
        </div>`).join('')}
    </div>`;

  /* ---- 指标条 ---- */
  const nutLeaves = items.map(it => ({
    label: it.key,
    value: it.nut.hasLeds ? Number(it.nut.score.toFixed(1)) : 0,
    text: it.nut.hasLeds ? it.nut.score.toFixed(1) : '—'
  }));

  const metricsHTML = `
    <div class="cmp-metrics">
      ${cmpMetricBars('综合分', items.map(it => ({ label: it.key, value: (nutComparable ? it.overall : it.formulaScore) })), '', false)}
      ${cmpMetricBars('配方安全', items.map(it => ({ label: it.key, value: it.risk.score })), '', false)}
      ${items.some(it => it.nut.hasLeds) ? cmpMetricBars('营养叶子', nutLeaves, '', false) : ''}
      ${cmpMetricBars('添加剂', items.map(it => ({ label: it.key, value: it.additives.length })), ' 种', true)}
      ${cmpMetricBars('过敏原命中', items.map(it => ({ label: it.key, value: it.mine.length })), ' 类', true)}
    </div>`;

  /* ---- 添加剂差异 ---- */
  const chip = a => `<span class="cmp-chip tone-${a.safety}">${escapeHTML(a.name)}</span>`;
  const chipMaybe = list => list.length ? list.map(chip).join('') : '<span class="cmp-none">无</span>';

  const diffCols = [
    `<div class="cd-col">
      <h4>都有 <em>${sharedAll.length}</em></h4>
      <div class="cd-chips">${chipMaybe(sharedAll)}</div>
    </div>`,
    ...items.map((it, i) => `<div class="cd-col">
      <h4><span class="cmp-badge sm">${it.key}</span>独有 <em>${uniques[i].length}</em></h4>
      <div class="cd-chips">${chipMaybe(uniques[i])}</div>
    </div>`),
    ...(partial.length ? [`<div class="cd-col">
      <h4>部分有 <em>${partial.length}</em></h4>
      <div class="cd-chips">${partial.map(p => `<span class="cmp-chip tone-${p.add.safety}">${escapeHTML(p.add.name)}<em>${p.who.join(' ')}</em></span>`).join('')}</div>
    </div>`] : [])
  ];

  const diffHTML = `
    <div class="cmp-diff" style="--cols:${diffCols.length}">
      ${diffCols.join('')}
    </div>`;

  /* ---- 营养表 ---- */
  const nutHTML = nutRows.length ? `
    <div class="cmp-nut-wrap">
      <div class="cmp-nut-table" style="--n:${n};min-width:${n > 3 ? 160 + n * 72 : 0}px">
        <div class="cnt-head"><span>每 100 g</span>${items.map(it => `<span>${it.key}</span>`).join('')}<span>更优</span></div>
        ${nutRows.map(r => `
          <div class="cnt-row">
            <span class="cnt-name">${r.nutrient.name}<em>${r.nutrient.unit}</em></span>
            ${r.vals.map((v, i) => `<span class="${r.bestIdx.indexOf(i) !== -1 ? 'is-better' : ''}">${v == null ? '—' : v}</span>`).join('')}
            <span class="cnt-flag">${r.bestIdx.length ? r.bestIdx.map(i => items[i].key).join(' / ') : '—'}</span>
          </div>`).join('')}
      </div>
    </div>` : '<p class="cmp-none-tip">几款都没填营养成分，这一项跳过了。</p>';

  /* ---- 改进方向 ---- */
  const adviceCols = items.map(it => {
    const adv = buildUpgradeAdvice({ ...it, category: it.category, nutrition: it.side.nutrition });
    if (!adv.hits.length) return '';
    return `<div class="cmp-advice-col">
      <h4><span class="cmp-badge sm">${it.key}</span>还可以更好</h4>
      <ul>${adv.hits.slice(0, 2).map(h => `<li>${escapeHTML(h.title)}</li>`).join('')}</ul>
    </div>`;
  }).filter(Boolean);

  const adviceHTML = adviceCols.length ? `
    <div class="cmp-block">
      <div class="cb-head"><h3>各自的改进方向</h3><span>换一款时照这两条挑</span></div>
      <div class="cmp-advice" style="--cols:${adviceCols.length}">${adviceCols.join('')}</div>
    </div>` : '';

  const nutHint = n > 3
    ? '蛋白质与膳食纤维越高越好，其余越低越好；窄屏可以左右滑动'
    : '蛋白质与膳食纤维越高越好，其余越低越好';

  box.innerHTML = `
    ${winnerHTML}
    ${reasonsHTML}
    ${headHTML}
    ${metricsHTML}
    <div class="cmp-block">
      <div class="cb-head"><h3>添加剂差异</h3><span>红为严格限量，黄为需留意，绿为较安全；「部分有」后面标的是含它的款</span></div>
      ${diffHTML}
    </div>
    <div class="cmp-block">
      <div class="cb-head"><h3>营养成分对照</h3><span>${nutHint}</span></div>
      ${nutHTML}
    </div>
    ${adviceHTML}
    <p class="cmp-note">对比结果来自这几份标签上的配料与营养数字，不能代替抽检结果；同一款产品的不同批次也可能有差异。</p>`;

  renderIcons(box);
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------
 * 交互
 * ---------------------------------------------------------- */
function runCompare() {
  const all = CompareState.items.map((side, i) => analyzeCompareSide(side, i));
  const usable = all.filter(a => a.ingredients.length >= 3);

  if (usable.length < CMP_MIN) {
    const short = all.filter(a => a.ingredients.length > 0 && a.ingredients.length < 3);
    if (short.length) {
      toast(`${short.map(a => a.key).join('、')} 的配料表太短，至少要有几项`);
    } else {
      toast(`至少填两款完整的配料表才能比`);
    }
    return;
  }

  const blanks = all.filter(a => a.ingredients.length < 3 && !String(a.side.text || '').trim());
  const lost = all.filter(a => a.ingredients.length === 0 && String(a.side.text || '').trim());
  if (blanks.length) toast(`${blanks.map(a => a.key).join('、')} 还没填，这次先不比这一款`);
  else if (lost.length) toast(`${lost.map(a => a.key).join('、')} 没认到配料，这次先不比`);

  const cats = {};
  usable.forEach(a => { cats[a.category.id] = 1; });
  if (Object.keys(cats).length > 1) toast('几款的类别不一致，对比意义不大，已按各自的类别算');

  renderCompareResult(compareMany(usable));
}

function fillCompareSample() {
  const meat = SAMPLE_LABELS.find(s => s.categoryId === 'meat');
  if (!meat) return;

  CompareState.items = [
    cmpNewItem(0, {
      name: '某品牌火腿肠', categoryId: 'meat',
      text: meat.text, nutrition: { ...meat.nutrition }
    }),
    cmpNewItem(1, {
      name: '另一款火腿肠（示例）', categoryId: 'meat',
      text: '配料：猪肉、水、淀粉、大豆蛋白、食用盐、白砂糖、卡拉胶、三聚磷酸钠、脱氢乙酸钠、红曲红、香辛料。',
      nutrition: { energy: 940, protein: 11, fat: 16, carb: 9, sugar: 2.5, sodium: 760, fiber: 0 }
    }),
    cmpNewItem(2, {
      name: '第三款（示例，配方干净些）', categoryId: 'meat',
      text: '配料：猪肉、鸡肉、水、淀粉、食用盐、白砂糖、香辛料、卡拉胶、D-异抗坏血酸钠、红曲红。',
      nutrition: { energy: 880, protein: 13, fat: 12, carb: 6, sugar: 1.2, sodium: 620, fiber: 0 }
    })
  ];

  const box = $('#cmpResult');
  if (box) box.innerHTML = '';
  renderCompareGrid();
  toast('已填入三款示例，直接点「开始对比」');
}

// 把 state 写回界面（填示例、从历史带入时用）
function syncCompareInputs() {
  renderCompareGrid();
}

function initCompare() {
  renderCompareGrid();

  const grid = $('#cmpGrid');
  if (!grid) return;

  /* ---- 点击：加一款 / 删一款 / 换类别 ---- */
  grid.addEventListener('click', e => {
    const add = e.target.closest ? e.target.closest('.cmp-add') : null;
    if (add && !add.disabled) { addCompareCard(); return; }

    const del = e.target.closest ? e.target.closest('[data-del]') : null;
    if (del) { removeCompareCard(Number(del.dataset.del)); return; }

    const chip = e.target.closest ? e.target.closest('.cmp-cat-chip') : null;
    if (chip) {
      const i = Number(chip.dataset.idx);
      if (CompareState.items[i]) {
        CompareState.items[i].categoryId = chip.dataset.cat;
        renderCompareCard(i);
      }
    }
  });

  /* ---- 输入：名称 / 配料 / 营养 ---- */
  const handleInput = el => {
    if (!el || el.dataset == null || el.dataset.idx == null) return;
    const item = CompareState.items[Number(el.dataset.idx)];
    if (!item) return;

    if (el.dataset.nut) {
      const v = el.value.trim();
      if (v === '') delete item.nutrition[el.dataset.nut];
      else item.nutrition[el.dataset.nut] = Number(v);
    } else if (el.tagName === 'TEXTAREA') {
      item.text = el.value;
    } else if (el.classList.contains('cmp-name')) {
      item.name = el.value;
    }
  };

  grid.addEventListener('input', e => handleInput(e.target));
  // 有些浏览器粘贴后 input 事件早于内容写入，补一手
  grid.addEventListener('paste', e => {
    if (e.target.tagName === 'TEXTAREA') setTimeout(() => handleInput(e.target), 0);
  });

  /* ---- 历史记录带入 ---- */
  grid.addEventListener('change', e => {
    const sel = e.target.closest ? e.target.closest('[data-hist]') : null;
    if (!sel) return;
    const i = Number(sel.dataset.hist);
    const h = (state.history || []).find(x => x.id === sel.value);
    sel.value = '';
    if (!h) return;
    CompareState.items[i] = cmpNewItem(i, {
      name: h.title,
      categoryId: h.categoryId || 'other',
      text: h.text || '',
      nutrition: { ...(h.nutrition || {}) }
    });
    renderCompareCard(i);
    toast('已带入「' + h.title + '」');
  });

  const runBtn = $('#cmpRunBtn');
  if (runBtn) runBtn.addEventListener('click', runCompare);

  const fillBtn = $('#cmpFillBtn');
  if (fillBtn) fillBtn.addEventListener('click', fillCompareSample);

  const clearBtn = $('#cmpClearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      CompareState.items = [cmpNewItem(0), cmpNewItem(1)];
      const box = $('#cmpResult');
      if (box) box.innerHTML = '';
      renderCompareGrid();
      toast('已清空');
    });
  }

  // 从历史记录页跳过来时，顺手把最近一条填进 A
  const jump = $('#cmpFromHistory');
  if (jump) {
    jump.addEventListener('click', () => {
      const h = (state.history || [])[0];
      if (!h) { toast('还没有历史记录'); return; }
      CompareState.items[0] = cmpNewItem(0, {
        name: h.title,
        categoryId: h.categoryId || 'other',
        text: h.text || '',
        nutrition: { ...(h.nutrition || {}) }
      });
      renderCompareGrid();
      toast('已把最近一次解读填进 A，再加一款就能比了');
      if (typeof navigateTo === 'function') navigateTo('compare');
    });
  }
}
