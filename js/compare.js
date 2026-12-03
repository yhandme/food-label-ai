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

// 对比只取这几项：全填太累，但这几项足够分出高下。
// 膳食纤维必须在列：它参与叶子评分（≥3 g 加分），也是「减脂 / 久坐」场景的加分项，
// 照片识别出来的纤维如果不进表，用户会以为那一栏没认到，分数也对不上。
const CMP_NUTRIENTS = ['energy', 'protein', 'fat', 'carb', 'sugar', 'sodium', 'fiber'];
const CMP_WEIGHT = { energy: 0.6, protein: 1.0, fat: 1.2, carb: 0.45, sugar: 1.3, sodium: 1.6, fiber: 0.8 };

function cmpNutrientDef(id) {
  return NUTRIENTS.find(n => n.id === id);
}

// 手机上给「拍照识别」，电脑上给「导入照片」——与标签解读页保持一致
function cmpIsTouch() {
  return document.body.classList.contains('is-touch');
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

// 标签解读页存历史时，没起名的记录标题是「类别 · 我的解读」。
// 原样搬进对比页会读成「我的解读整体更合适」，像是这份解读更合适，
// 所以这种默认标题一律当作没起名，回退成「产品A」。
function cmpCleanName(raw) {
  const s = String(raw == null ? '' : raw).trim();
  return /我的解读$/.test(s) ? '' : s;
}

const CompareState = {
  items: [cmpNewItem(0), cmpNewItem(1)],
  lastSides: null   // 上一次真正比过的那几份，换场景时拿来重算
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

  // 「其他」默认不列出，省一排按钮；但历史记录里以「其他」存下的条目带进来时
  // 必须有对应的 chip，否则八个类别里一个都不亮，看不出这一款被归到了哪
  const cats = FOOD_CATEGORIES
    .filter(c => c.id !== 'other' || item.categoryId === 'other')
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
      <div class="cmp-field-head">
        <span>配料表</span>
        <button type="button" class="cmp-ocr" data-ocr="${index}" title="从包装照片识别这一款的配料与营养，也可以把照片直接拖到卡片上">
          <span data-icon="camera"></span>${cmpIsTouch() ? '拍照 / 相册' : '导入照片'}
        </button>
      </div>
      <textarea data-idx="${index}" placeholder="${escapeAttr(ph)}" spellcheck="false"
                aria-label="${escapeAttr(item.label + ' 配料表')}">${escapeHTML(item.text)}</textarea>
      <div class="cmp-ocr-state" data-ocr-state="${index}" hidden></div>
    </div>
    <div class="cmp-field">
      <div class="cmp-field-head"><span>营养成分</span><span class="cmp-mini">每 100 g，可留空</span></div>
      <div class="cmp-nut">${nuts}</div>
    </div>
    <button type="button" class="cmp-hist-btn" data-hist="${index}" ${hist.length ? '' : 'disabled'}
            title="从解读页存下的记录里选一条，填进 ${item.label} 卡">${hist.length ? `从历史带入（${hist.length} 条）` : '暂无历史记录'}</button>`;

  // 单独重画一张卡片（换类别、识别完、从历史带入）时，也得把图标补上：
  // 整页重画有 renderCompareGrid 兜底，单张没有，之前换一次类别整张卡的
  // 类别图标和相机图标就全空了
  renderIcons(card);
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

// 输入一变，上一次的结论连同「记住的那几份」一起作废
function cmpDropResult() {
  CompareState.lastSides = null;
  const box = $('#cmpResult');
  if (box) box.innerHTML = '';
  const stale = $('#cmpStale');
  if (stale) stale.classList.add('hidden');
}

// 改了输入却没点「开始对比」，结论还是上一次的。不提示的话，
// 用户会拿一份跟当前输入对不上的排名当依据
function cmpMarkStale() {
  const hint = $('#cmpStale');
  if (!hint) return;
  const box = $('#cmpResult');
  hint.classList.toggle('hidden', !(box && box.innerHTML.trim()));
}

/* 历史带入按钮：历史一变就得重刷计数与禁用态。之前它只在 initCompare 里
 * 渲染一次，而那一刻 state.history 还没从 localStorage 读出来，
 * 于是按钮永远是「暂无历史记录」——照片识别完也带不进来。 */
function refreshCompareHistory() {
  const hist = (state.history || []).slice(0, 8);
  CompareState.items.forEach((_, i) => {
    const btn = document.querySelector('[data-hist="' + i + '"]');
    if (!btn) return;
    btn.disabled = !hist.length;
    btn.textContent = hist.length ? `从历史带入（${hist.length} 条）` : '暂无历史记录';
  });
}

/* 历史带入改用应用内弹窗：手机上原生 <select> 在微信 XWeb 等内核里
 * 有点击无响应、聚焦缩放等怪癖，弹窗行为完全可控 */
function openHistoryPicker(i) {
  const hist = (state.history || []).slice(0, 8);
  if (!hist.length) { toast('还没有历史记录：先去「标签解读」生成一次'); return; }
  cmpHistTarget = i;

  const rows = hist.map(h => {
    const t = new Date(h.ts);
    const stamp = `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
    const nut = Object.keys(h.nutrition || {}).length ? ` · ${Object.keys(h.nutrition).length} 项营养` : '';
    return `<button type="button" class="hist-pick" data-pick="${escapeAttr(h.id)}">
      <span class="hi-grade" style="color:${h.gradeText || '#2C5F33'};background:${h.gradeBg || '#E8F3EC'}">${h.grade || '·'}</span>
      <span class="hi-body"><strong>${escapeHTML(h.title)}</strong>
      <span>${stamp} · ${escapeHTML(h.categoryName || '')}${nut}</span></span>
    </button>`;
  }).join('');

  openModal(`
    <div class="modal-head">
      <div class="modal-icon" data-icon="history"></div>
      <div class="modal-title">
        <h2>从历史记录带入</h2>
        <p>选一条填进 ${CompareState.items[i] ? CompareState.items[i].label : ''} 卡，已有的内容会被替换</p>
      </div>
    </div>
    <div class="hist-pick-list">${rows}</div>`, '从历史记录带入');

  $$('.hist-pick').forEach(btn => {
    btn.addEventListener('click', () => applyHistory(cmpHistTarget, btn.dataset.pick));
  });
}

function applyHistory(i, id) {
  closeModal();
  const h = (state.history || []).find(x => x.id === id);
  if (i < 0 || !CompareState.items[i]) return;
  if (!h) { toast('这条记录已不在历史里，重新生成一次即可'); return; }
  CompareState.items[i] = cmpNewItem(i, {
    name: cmpCleanName(h.title),
    categoryId: h.categoryId || 'other',
    text: h.text || '',
    nutrition: { ...(h.nutrition || {}) }
  });
  renderCompareCard(i);
  toast('已带入「' + h.title + '」');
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
  cmpDropResult();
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
  cmpDropResult();
  renderCompareGrid();
  toast('已移除一款');
}

/* ------------------------------------------------------------
 * 解析一款
 * ---------------------------------------------------------- */
function analyzeCompareSide(side, index, persona) {
  const ingredients = parseIngredients(side.text);
  const additives = matchAdditives(ingredients);
  const risk = calculateRisk(additives, ingredients.length);
  const grade = gradeOf(risk);
  // 场景只改营养这一半的参考线；配方部分跟人无关，换谁来都是同一套风险分
  const nut = analyzeNutrition(side.nutrition, side.categoryId === 'drink', persona);
  const allergens = detectAllergens(ingredients, additives);
  const mine = allergens.filter(a => state.allergens.includes(a.id));
  const category = FOOD_CATEGORIES.find(c => c.id === side.categoryId) || FOOD_CATEGORIES[FOOD_CATEGORIES.length - 1];
  const penalty = Math.min(40, mine.length * 18);

  return {
    idx: index,
    key: side.label,
    name: cmpCleanName(side.name) || `产品${side.label}`,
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
function compareMany(items, persona) {
  persona = persona || personaById(state.persona);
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
    ? { winner: null, gap, topScore: top.score, title: items.length > 2 ? '前两款咬得很近，看你在意什么' : '各有取舍，看你在意什么' }
    : { winner: top.item, gap, topScore: top.score, title: `更合适的是 ${top.item.name}` };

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
    const hi = Math.max.apply(null, present);
    const lo = Math.min.apply(null, present);
    // 几款数值一样时没有「更优」可言：膳食纤维常常都是 0，
    // 把 0 也标成绿色「更优」会让人以为它含纤维
    const better = (present.length >= 2 && hi !== lo)
      ? (lowerBetter ? lo : hi)
      : null;
    const bestIdx = better == null ? [] : vals.map((v, i) => (v === better ? i : -1)).filter(i => i >= 0);
    return { nutrient: n, vals, present, lowerBetter, better, bestIdx };
  }).filter(Boolean);

  const cmp = {
    items, rows, ranked, ranks, verdict, nutComparable: allNut,
    sharedAll, uniques, partial, nutRows, gap, persona
  };
  cmp.reasons = compareReasons(cmp);
  return cmp;
}

/* ------------------------------------------------------------
 * 结论理由：拿第一名跟第二名比，说得具体一点
 * ---------------------------------------------------------- */
function compareReasons(cmp) {
  const { items, nutRows, persona } = cmp;
  const reasons = [];
  // 场景里被收紧的那一项，才是这个人真正在意的，讲差距时优先讲它
  const weightOf = id => (CMP_WEIGHT[id] || 1) * (persona && persona.tighten && persona.tighten[id] ? 1.4 : 1);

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
      return { row: r, rank: ((hi - lo) / Math.max(hi, 1)) * weightOf(r.nutrient.id), hi, lo };
    })
    .sort((x, y) => y.rank - x.rank);

  if (graded.length) {
    const { row, hi, lo } = graded[0];
    const pct = Math.round((1 - lo / Math.max(hi, 1)) * 100);
    const bestNames = row.bestIdx.map(i => items[i].name).join('、');
    const tuned = persona && persona.id !== 'none' && persona.tighten && persona.tighten[row.nutrient.id];
    reasons.push({
      favor: row.bestIdx.length === 1 ? items[row.bestIdx[0]].key : 'both',
      text: `${bestNames}的${row.nutrient.name}${row.lowerBetter ? '低' : '高'} ${pct}%（${lo} vs ${hi} ${row.nutrient.unit}）`
        + (tuned ? `，这一项在「${persona.name}」里更要紧` : '')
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

function renderCompareResult(cmp, opts) {
  const box = $('#cmpResult');
  if (!box) return;

  const { items, rows, ranks, verdict, nutComparable, sharedAll, uniques, partial, nutRows, reasons } = cmp;
  const n = items.length;
  const idxOf = {};
  items.forEach((it, i) => { idxOf[it.key] = i; });

  const persona = cmp.persona;
  const personaOn = !!(persona && persona.id !== 'none');
  // 几款都是饮料时才用饮料线，混着就不替它们挑线了
  const allDrink = items.every(it => it.nut.isDrink);
  const changes = personaOn ? personaLineChanges(persona, allDrink) : [];

  /* ---- 结论 ---- */
  const scoreLine = rows.map(r => `${r.label} ${r.score}`).join(' · ');
  const basisNote = nutComparable
    ? (personaOn
      ? `配方 55% + 营养 45%，营养按「${persona.name}」的参考线算，命中过敏原额外扣分`
      : '配方 55% + 营养 45%，命中过敏原额外扣分')
    : '';
  const winnerHTML = verdict.winner
    ? `<div class="cmp-verdict is-decided">
        <span class="cv-tag">结论</span>
        <div class="cv-main">
          <strong>${escapeHTML(verdict.title)}</strong>
          <p>${nutComparable
            ? `共 ${n} 款，综合分 ${scoreLine}（${basisNote}）`
            : `共 ${n} 款，只比了配方：${scoreLine}。有产品没填营养，这次不敢替你比营养`}</p>
        </div>
        <div class="cv-score">
          <b>${verdict.topScore}</b>
          <span>${nutComparable ? '综合分' : '配方分'}</span>
          <span>领先第 2 名 ${Math.abs(verdict.gap)} 分</span>
        </div>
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

  /* ---- 场景：只对排在这款解释，不逐款铺开 ---- */
  const focus = verdict.winner || (cmp.ranked[0] && cmp.ranked[0].item);
  const pFindings = (personaOn && focus)
    ? personaFindings({
      nut: focus.nut,
      ingredients: focus.ingredients,
      additives: focus.additives,
      netWeight: focus.side.netWeight
    }, persona)
    : [];

  const personaHTML = (personaOn && pFindings.length) ? `
    <section class="cmp-persona-sec">
      <div class="cpp-head">
        <span data-icon="${persona.icon}"></span>
        <strong>对你（${persona.name}）来说</strong>
        <em>${verdict.winner ? `排第一的是 ${escapeHTML(focus.name)}` : `目前排在前面的是 ${escapeHTML(focus.name)}`}，单独看它的数字</em>
      </div>
      ${personaChangesHTML(changes)}
      ${personaListHTML(pFindings)}
    </section>` : '';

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
      ${cmpMetricBars(nutComparable ? '综合分' : '配方分', items.map(it => ({ label: it.key, value: (nutComparable ? it.overall : it.formulaScore) })), '', false)}
      ${cmpMetricBars('配方安全', items.map(it => ({ label: it.key, value: it.risk.score })), '', false)}
      ${items.some(it => it.nut.hasLeds) ? cmpMetricBars('营养叶子', nutLeaves, '', false) : ''}
      ${cmpMetricBars('添加剂', items.map(it => ({ label: it.key, value: it.additives.length })), ' 种', true)}
      ${cmpMetricBars('过敏原命中', items.map(it => ({ label: it.key, value: it.mine.length })), ' 类', true)}
    </div>`;

  /* ---- 添加剂差异 ---- */
  // 每颗添加剂做成可点的按钮：点开就是科普库里那份详情（编码、限量、注意事项），
  // 和「添加剂科普库」用的是同一个弹窗。没有 id 的兜底成纯文本
  const chip = a => a.id
    ? `<button type="button" class="cmp-chip tone-${a.safety}" data-add-id="${escapeAttr(a.id)}" title="查看 ${escapeAttr(a.name)} 详情">${escapeHTML(a.name)}</button>`
    : `<span class="cmp-chip tone-${a.safety}">${escapeHTML(a.name)}</span>`;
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
      <div class="cd-chips">${partial.map(p => `<button type="button" class="cmp-chip tone-${p.add.safety}" data-add-id="${escapeAttr(p.add.id)}" title="查看 ${escapeAttr(p.add.name)} 详情">${escapeHTML(p.add.name)}<em>${p.who.join(' ')}</em></button>`).join('')}</div>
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
    ${personaHTML}
    ${headHTML}
    ${metricsHTML}
    <div class="cmp-block">
      <div class="cb-head"><h3>添加剂差异</h3><span>红为严格限量，黄为需留意，绿为较安全；点任意添加剂可看它的详情</span></div>
      ${diffHTML}
    </div>
    <div class="cmp-block">
      <div class="cb-head"><h3>营养成分对照</h3><span>${nutHint}</span></div>
      ${nutHTML}
    </div>
    ${adviceHTML}
    <p class="cmp-note">对比结果来自这几份标签上的配料与营养数字，不能代替抽检结果；同一款产品的不同批次也可能有差异。${personaOn ? '场景只换参考线，不是医学建议。' : ''}</p>`;

  renderIcons(box);
  const stale = $('#cmpStale');
  if (stale) stale.classList.add('hidden');
  // 换场景时结果已经显示在眼前，再滚动一次反而把人甩回顶部
  if (!opts || !opts.quiet) box.scrollIntoView({ behavior: typeof scrollBehavior === 'function' ? scrollBehavior() : 'smooth', block: 'start' });
}

/* ------------------------------------------------------------
 * 交互
 * ---------------------------------------------------------- */
function runCompare() {
  const persona = personaById(state.persona);
  const all = CompareState.items.map((side, i) => analyzeCompareSide(side, i, persona));
  const usable = all.filter(a => a.ingredients.length >= 3);
  CompareState.lastSides = null;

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

  // 记住这次比的是哪几份，换场景时原样重算一遍
  CompareState.lastSides = usable.map(a => ({ side: a.side, idx: a.idx }));
  renderCompareResult(compareMany(usable, persona));
}

// 换场景：配方不动，营养那一半按新线重算，排名可能因此换人
function cmpRecompute() {
  const sides = CompareState.lastSides;
  if (!sides || !sides.length) return false;
  const persona = personaById(state.persona);
  const items = sides.map(s => analyzeCompareSide(s.side, s.idx, persona));
  renderCompareResult(compareMany(items, persona), { quiet: true });
  return true;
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

  cmpDropResult();
  renderCompareGrid();
  toast('已填入三款示例，直接点「开始对比」');
}

// 把 state 写回界面（填示例、从历史带入时用）
function syncCompareInputs() {
  renderCompareGrid();
}

/* ------------------------------------------------------------
 * 卡片内的照片识别
 *
 * 复用标签解读那一套 PP-OCR（js/ocr.js），识别结果直接落到这一张卡片上，
 * 不用来回跳页面。照片同样只在本机过一遍，不上传。
 * ---------------------------------------------------------- */
const CMP_OCR_PHASE = {
  engine: '加载识别引擎…',
  det: '定位文字行…',
  rec: '正在认字…'
};

let cmpOcrBusy = -1;    // 正在识别第几张，-1 表示空闲
let cmpOcrTarget = -1;  // 文件框这次是替哪张卡选的图
let cmpHistTarget = -1; // 历史弹窗这次是替哪张卡带入

function setCardOcrState(index, text, tone) {
  const el = document.querySelector('[data-ocr-state="' + index + '"]');
  if (!el) return;
  el.textContent = text || '';
  el.hidden = !text;
  el.className = 'cmp-ocr-state' + (tone ? ' is-' + tone : '');
}

async function recognizeIntoCard(index, file) {
  const item = CompareState.items[index];
  if (!item || !file) return;

  if (cmpOcrBusy !== -1) { toast('上一张还在识别，稍等一下'); return; }
  if (location.protocol === 'file:') {
    toast('识别要在本地服务下运行：双击「启动网站.bat」');
    setCardOcrState(index, '当前是双击打开的文件，读不到识别模型', 'bad');
    return;
  }
  if (typeof LabelOCR === 'undefined') {
    toast('识别引擎没加载起来，刷新一次页面试试');
    return;
  }
  if (file.type && !/^image\//.test(file.type)) { toast('请选一张图片'); return; }
  if (file.size > 24 * 1024 * 1024) { toast('这张图太大了，换一张小一点的'); return; }

  cmpOcrBusy = index;
  const card = document.getElementById('cmpCard' + index);
  if (card) card.classList.add('is-ocr-busy');
  setCardOcrState(index, '正在读取图片…', 'busy');

  try {
    const r = await LabelOCR.recognize(file, m => {
      setCardOcrState(index, CMP_OCR_PHASE[m.stage] || '识别中…', 'busy');
    });

    const located = !!r.block;
    // 和标签解读页同一条线：认不清就不往表单里塞，免得把乱码当成配料
    const weak = r.confidence < 70 || (located && r.count < 3);

    if (weak) {
      setCardOcrState(index, `这张没读清（置信度 ${r.confidence}%），换个角度、避开反光再拍`, 'bad');
      toast('这张没读清，换一张试试');
      return;
    }
    if (!located && !r.nutritionCount) {
      setCardOcrState(index, '这张没认出配料或营养表；配料和营养表可以分两张拍，识别会自动合并', 'warn');
      return;
    }

    // 营养只填空着的，手填过的数不覆盖
    const nut = item.nutrition || (item.nutrition = {});
    let nutFilled = 0;
    Object.keys(r.nutrition || {}).forEach(id => {
      if (nut[id] == null) { nut[id] = r.nutrition[id]; nutFilled++; }
    });

    // 配料：这一栏已有内容的按顿号拆项合并——配料和营养表分两张拍时，
    // 第二张认出的新项接在后面，重复的不会翻倍；完全为空才整段写入
    let appended = false;
    if (located) {
      const prev = String(item.text || '').trim();
      if (prev && typeof LabelOCR.mergeIngredients === 'function') {
        const next = LabelOCR.mergeIngredients(prev, r.text);
        if (next !== prev) { item.text = next; appended = true; }
      } else {
        item.text = r.text;
        appended = true;
      }
    }

    renderCompareCard(index);
    if (card) card.classList.remove('is-ocr-busy');

    const parts = [];
    if (located && appended) parts.push(`配料 ${r.count} 项`);
    if (nutFilled) parts.push(`营养 ${nutFilled} 项`);
    let line = `识别完成 · 置信度 ${r.confidence}%`;
    if (parts.length) line += ' · ' + parts.join(' · ');
    if (located && !appended) line = '这张没有认出新的配料项，原有内容保留';
    if (!located) line = `只认出营养成分表，已填 ${nutFilled} 项营养；配料那面再拍一张会接着合并`;
    setCardOcrState(index, line, located && appended ? 'ok' : 'warn');

    // 内容变了，上一次的结论作废
    cmpDropResult();
  } catch (err) {
    setCardOcrState(index, (err && err.message ? err.message : '识别没有成功') + '，可以手打或粘贴', 'bad');
    if (card) card.classList.remove('is-ocr-busy');
  } finally {
    cmpOcrBusy = -1;
  }
}

/* ------------------------------------------------------------
 * 场景：对比页同样的一套 chips
 * 场景不重算配方（配方跟人无关），只把营养那 45% 的参考线换个标准，
 * 所以换场景有可能换掉第一名——这正是要看的东西。
 * ---------------------------------------------------------- */
function syncComparePersona() {
  const p = personaById(state.persona);
  const note = $('#cmpPersonaNote');
  if (note) {
    note.textContent = p.id === 'none'
      ? '不设定场景时按通用参考线比：每 100 g 钠 600 mg、糖 22.5 g；饮料另有一套更严的线'
      : `${p.tagline}——营养按这个场景的线重算，配方分不变`;
    note.classList.toggle('is-on', p.id !== 'none');
  }
  $$('#cmpPersonaChips [data-persona]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.persona === p.id);
  });
}

function initComparePersona() {
  const box = $('#cmpPersonaChips');
  if (!box) return;

  box.innerHTML = PERSONAS.map(p => `
    <button type="button" class="persona-mini ${p.id === state.persona ? 'active' : ''}"
            data-persona="${p.id}" title="${escapeAttr(p.tagline)}">
      <span data-icon="${p.icon}"></span>${p.name}
    </button>`).join('');
  renderIcons(box);

  box.addEventListener('click', e => {
    const btn = e.target.closest ? e.target.closest('[data-persona]') : null;
    if (!btn) return;
    const id = btn.dataset.persona;
    if (personaById(id).id === state.persona) return;
    setPersona(id);          // 写 state、存 localStorage、同步解读页，并重算这份对比
    syncComparePersona();
    if (CompareState.lastSides && CompareState.lastSides.length) {
      toast(`已按「${personaById(id).name}」重算，看排名有没有变`);
    }
  });

  syncComparePersona();
}

function initCompare() {
  renderCompareGrid();
  initComparePersona();

  const grid = $('#cmpGrid');
  if (!grid) return;

  /* ---- 共用一个文件框：不加 capture，手机上由系统弹出「拍照 / 相册」
   * 让用户自己选——加 capture 会直跳相机，相册里的旧照片就选不到了。
   * 允许多选：配料和营养表分两张拍时，一次选中两张，逐张合并到同一款 ---- */
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'image/*';
  picker.multiple = true;
  picker.hidden = true;
  picker.className = 'cmp-ocr-file';
  document.body.appendChild(picker);

  // 逐张排队识别：前一张合并完才轮到下一张，避免并发打乱合并顺序
  let cmpChain = Promise.resolve();
  picker.addEventListener('change', () => {
    const files = Array.from(picker.files || [])
      .filter(f => !f.type || /^image\//.test(f.type));
    picker.value = '';
    const target = cmpOcrTarget;
    if (!files.length || target < 0) return;
    if (files.length > 1) toast(`已选 ${files.length} 张，识别会逐张合并到这一款`);
    files.forEach(f => {
      cmpChain = cmpChain.then(() => recognizeIntoCard(target, f)).catch(() => {});
    });
  });

  /* ---- 点击：识别 / 加一款 / 删一款 / 换类别 ---- */
  grid.addEventListener('click', e => {
    const add = e.target.closest ? e.target.closest('.cmp-add') : null;
    if (add && !add.disabled) { addCompareCard(); return; }

    const del = e.target.closest ? e.target.closest('[data-del]') : null;
    if (del) { removeCompareCard(Number(del.dataset.del)); return; }

    const ocr = e.target.closest ? e.target.closest('[data-ocr]') : null;
    if (ocr) {
      cmpOcrTarget = Number(ocr.dataset.ocr);
      picker.click();
      return;
    }

    const histBtn = e.target.closest ? e.target.closest('[data-hist]') : null;
    if (histBtn && !histBtn.disabled) {
      openHistoryPicker(Number(histBtn.dataset.hist));
      return;
    }

    const chip = e.target.closest ? e.target.closest('.cmp-cat-chip') : null;
    if (chip) {
      const i = Number(chip.dataset.idx);
      if (CompareState.items[i]) {
        CompareState.items[i].categoryId = chip.dataset.cat;
        renderCompareCard(i);
      }
    }
  });

  /* ---- 对比结果里的添加剂可点开详情：与科普库共用同一个弹窗 ---- */
  const resultBox = $('#cmpResult');
  if (resultBox) {
    resultBox.addEventListener('click', e => {
      const chipEl = e.target.closest ? e.target.closest('[data-add-id]') : null;
      if (!chipEl) return;
      if (typeof openAdditiveModal !== 'function') { toast('详情弹窗没加载出来，刷新一次页面试试'); return; }
      openAdditiveModal(chipEl.dataset.addId);
    });
  }

  /* ---- 拖图进来：拖到哪一款就识别哪一款 ---- */
  let dragIdx = -1;
  const clearDragMarks = () => {
    $$('#cmpGrid .cmp-card.is-drop').forEach(el => el.classList.remove('is-drop'));
    dragIdx = -1;
  };
  const cardIndexAt = e => {
    const card = e.target && e.target.closest ? e.target.closest('.cmp-card') : null;
    if (!card) return -1;
    const m = /^cmpCard(\d+)$/.exec(card.id || '');
    return m ? Number(m[1]) : -1;
  };

  ['dragenter', 'dragover'].forEach(ev => {
    grid.addEventListener(ev, e => {
      const dt = e.dataTransfer;
      if (!dt || Array.from(dt.types || []).indexOf('Files') === -1) return;
      e.preventDefault();
      dt.dropEffect = 'copy';
      const i = cardIndexAt(e);
      if (i === dragIdx) return;
      clearDragMarks();
      dragIdx = i;
      if (i >= 0) {
        const card = document.getElementById('cmpCard' + i);
        if (card) card.classList.add('is-drop');
      }
    });
  });

  grid.addEventListener('dragleave', e => {
    // 在卡片内部的子元素之间移动也会触发 dragleave，别把高亮闪掉
    if (e.relatedTarget && grid.contains(e.relatedTarget)) return;
    clearDragMarks();
  });

  grid.addEventListener('drop', e => {
    const dt = e.dataTransfer;
    if (!dt) return;
    e.preventDefault();
    const i = cardIndexAt(e);
    clearDragMarks();

    const file = dt.files && dt.files[0];
    if (!file) return;
    if (i >= 0) { recognizeIntoCard(i, file); return; }

    // 落在两张卡片之间的缝里：还有空卡片就顺手填进去，省得再拖一次
    const blank = CompareState.items.findIndex(it =>
      !String(it.text || '').trim() && !Object.keys(it.nutrition || {}).length);
    if (blank >= 0) { recognizeIntoCard(blank, file); return; }
    toast('把照片拖到某一款卡片上，才知道这张图是给谁的');
  });

  // 切到对比页时把历史下拉刷一遍（初始化时 state.history 还没读出来）
  refreshCompareHistory();
  document.addEventListener('page:change', e => {
    if (e.detail && e.detail.pageId === 'compare') refreshCompareHistory();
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
    cmpMarkStale();
  };

  grid.addEventListener('input', e => handleInput(e.target));
  // 有些浏览器粘贴后 input 事件早于内容写入，补一手
  grid.addEventListener('paste', e => {
    if (e.target.tagName === 'TEXTAREA') setTimeout(() => handleInput(e.target), 0);
  });

  /* ---- 历史记录带入：按钮 → 应用内弹窗 ---- */

  const runBtn = $('#cmpRunBtn');
  if (runBtn) runBtn.addEventListener('click', runCompare);

  const fillBtn = $('#cmpFillBtn');
  if (fillBtn) fillBtn.addEventListener('click', fillCompareSample);

  const clearBtn = $('#cmpClearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      CompareState.items = [cmpNewItem(0), cmpNewItem(1)];
      cmpDropResult();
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
        name: cmpCleanName(h.title),
        categoryId: h.categoryId || 'other',
        text: h.text || '',
        nutrition: { ...(h.nutrition || {}) }
      });
      // A 换了内容，之前那份对比结论就不再对应当前输入了
      cmpDropResult();
      renderCompareGrid();
      toast('已把最近一次解读填进 A，再加一款就能比了');
      if (typeof navigateTo === 'function') navigateTo('compare');
    });
  }
}
