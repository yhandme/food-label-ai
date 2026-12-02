/* ============================================================
 * 同类食品对比：A / B 两栏，比配方、比营养、比过敏原
 *
 * 复用标签解读那一套纯函数（parseIngredients / matchAdditives /
 * calculateRisk / analyzeNutrition / detectAllergens），
 * 保证同一份配料在两个页面得到完全一样的结论。
 * ============================================================ */

const CompareState = {
  a: { label: 'A', name: '', categoryId: 'meat', text: '', nutrition: {} },
  b: { label: 'B', name: '', categoryId: 'meat', text: '', nutrition: {} }
};

// 对比只取这几项：全填太累，但这几项足够分出高下
const CMP_NUTRIENTS = ['energy', 'protein', 'fat', 'carb', 'sugar', 'sodium'];

function cmpNutrientDef(id) {
  return NUTRIENTS.find(n => n.id === id);
}

/* ------------------------------------------------------------
 * 卡片：类别、营养输入、历史带入
 * ---------------------------------------------------------- */
function renderCompareCard(sideKey) {
  const side = CompareState[sideKey];
  const catBox = $('#cmpCat' + sideKey.toUpperCase());
  const nutBox = $('#cmpNut' + sideKey.toUpperCase());
  const histBox = $('#cmpHist' + sideKey.toUpperCase());

  if (catBox) {
    catBox.innerHTML = FOOD_CATEGORIES
      .filter(c => c.id !== 'other')
      .map(c => `<button type="button" class="cmp-cat-chip ${c.id === side.categoryId ? 'is-on' : ''}" data-cat="${c.id}" data-side="${sideKey}">
        <span data-icon="${c.icon}"></span>${c.name}
      </button>`)
      .join('');
    renderIcons(catBox);
  }

  if (nutBox) {
    nutBox.innerHTML = CMP_NUTRIENTS.map(id => {
      const n = cmpNutrientDef(id);
      const v = side.nutrition[id];
      return `<label class="cmp-nut-cell">
        <span>${n.name}<em>${n.unit}</em></span>
        <input type="number" min="0" step="0.1" inputmode="decimal"
               data-side="${sideKey}" data-nut="${id}"
               value="${v == null ? '' : escapeAttr(v)}" placeholder="—">
      </label>`;
    }).join('');
  }

  if (histBox) {
    const list = (state.history || []).slice(0, 8);
    histBox.innerHTML = `<option value="">从历史记录带入…</option>` + list.map(h => {
      const t = new Date(h.ts);
      const stamp = `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`;
      return `<option value="${h.id}">${escapeHTML(h.title)} · ${stamp}</option>`;
    }).join('');
    histBox.disabled = !list.length;
  }
}

function renderCompareCards() {
  renderCompareCard('a');
  renderCompareCard('b');
}

/* ------------------------------------------------------------
 * 解析一侧
 * ---------------------------------------------------------- */
function analyzeCompareSide(side) {
  const ingredients = parseIngredients(side.text);
  const additives = matchAdditives(ingredients);
  const risk = calculateRisk(additives, ingredients.length);
  const grade = gradeOf(risk);
  const nut = analyzeNutrition(side.nutrition, side.categoryId === 'drink');
  const allergens = detectAllergens(ingredients, additives);
  const mine = allergens.filter(a => state.allergens.includes(a.id));
  const category = FOOD_CATEGORIES.find(c => c.id === side.categoryId) || FOOD_CATEGORIES[FOOD_CATEGORIES.length - 1];

  return {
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
    // 综合分：配方 55% + 营养 45%，命中用户过敏原直接扣分
    overall: (() => {
      const penalty = Math.min(40, mine.length * 18);
      if (!nut.hasLeds) return Math.max(0, Math.round(risk.score - penalty));
      return Math.max(0, Math.round(risk.score * 0.55 + nut.score * 20 * 0.45 - penalty));
    })()
  };
}

/* ------------------------------------------------------------
 * 对比计算
 * ---------------------------------------------------------- */
function compareSides(A, B) {
  // 一边填了营养、另一边没填时，营养分不可比，只用配方分定胜负
  const nutComparable = A.nut.hasLeds && B.nut.hasLeds;
  const scoreA = nutComparable ? A.overall : Math.max(0, Math.round(A.risk.score - Math.min(40, A.mine.length * 18)));
  const scoreB = nutComparable ? B.overall : Math.max(0, Math.round(B.risk.score - Math.min(40, B.mine.length * 18)));

  const diff = scoreA - scoreB;
  let verdict;
  if (Math.abs(diff) < 3) verdict = { winner: null, title: '各有取舍，看你在意什么' };
  else if (diff > 0) verdict = { winner: A, title: `${A.name}整体更合适` };
  else verdict = { winner: B, title: `${B.name}整体更合适` };

  // 添加剂差异
  const idsA = A.additives.map(a => a.id);
  const idsB = B.additives.map(a => a.id);
  const shared = A.additives.filter(a => idsB.indexOf(a.id) !== -1);
  const onlyA = A.additives.filter(a => idsB.indexOf(a.id) === -1);
  const onlyB = B.additives.filter(a => idsA.indexOf(a.id) === -1);

  // 营养逐项
  const nutRows = CMP_NUTRIENTS.map(id => {
    const n = cmpNutrientDef(id);
    const va = A.side.nutrition[id] == null ? null : Number(A.side.nutrition[id]);
    const vb = B.side.nutrition[id] == null ? null : Number(B.side.nutrition[id]);
    if (va == null && vb == null) return null;

    const lowerBetter = !n.positive;
    let better = null;
    if (va != null && vb != null && va !== vb) {
      better = (lowerBetter ? (va < vb) : (va > vb)) ? 'a' : 'b';
    }
    return { nutrient: n, va, vb, better, lowerBetter };
  }).filter(Boolean);

  return { A, B, scoreA, scoreB, diff, verdict, shared, onlyA, onlyB, nutRows, nutComparable };
}

/* ------------------------------------------------------------
 * 结论理由
 * ---------------------------------------------------------- */
function compareReasons(cmp) {
  const { A, B, nutRows } = cmp;
  const reasons = [];
  const favorOf = who => (who === A ? 'a' : 'b');

  // 1. 添加剂数量
  const addGap = A.additives.length - B.additives.length;
  if (Math.abs(addGap) >= 1) {
    const less = addGap > 0 ? B : A;
    const more = addGap > 0 ? A : B;
    reasons.push({
      favor: favorOf(less),
      text: `${less.name}的添加剂少 ${Math.abs(addGap)} 种（${less.additives.length} vs ${more.additives.length}）`
    });
  } else if (A.additives.length) {
    reasons.push({ favor: 'both', text: `两边都是 ${A.additives.length} 种添加剂，差别在具体成分上` });
  }

  // 2. 严格限量成分
  const alertA = A.additives.filter(a => a.safety === 'alert');
  const alertB = B.additives.filter(a => a.safety === 'alert');
  if (alertA.length !== alertB.length) {
    const less = alertA.length < alertB.length ? A : B;
    const worse = (less === A ? alertB : alertA)[0];
    reasons.push({
      favor: favorOf(less),
      text: `${less.name}没有「${worse.name}」这类严格限量成分`
    });
  }

  // 3. 营养里差距最值得说的一项
  const WEIGHT = { energy: 0.6, protein: 1.0, fat: 1.2, carb: 0.45, sugar: 1.3, sodium: 1.6 };
  const scored = nutRows
    .filter(r => r.va != null && r.vb != null && r.va !== r.vb)
    .map(r => {
      const gap = Math.abs(r.va - r.vb);
      const rel = gap / Math.max(r.va, r.vb, 1);
      return { row: r, rank: rel * (WEIGHT[r.nutrient.id] || 1) };
    })
    .sort((x, y) => y.rank - x.rank);

  if (scored.length) {
    const r = scored[0].row;
    const winner = r.better === 'a' ? A : B;
    const low = Math.min(r.va, r.vb);
    const high = Math.max(r.va, r.vb);
    const pct = Math.round((1 - low / high) * 100);
    reasons.push({
      favor: r.better,
      text: `${winner.name}的${r.nutrient.name}${r.lowerBetter ? '低' : '高'} ${pct}%（${low} vs ${high} ${r.nutrient.unit}）`
    });
  }

  // 4. 过敏原
  if (A.mine.length !== B.mine.length) {
    const safe = A.mine.length < B.mine.length ? A : B;
    const risky = safe === A ? B : A;
    reasons.push({
      favor: favorOf(safe),
      text: `${safe.name}不含你的过敏原，${risky.name}命中了${risky.mine.map(x => x.short).join('、')}`
    });
  }

  return reasons.slice(0, 3);
}

/* ------------------------------------------------------------
 * 渲染
 * ---------------------------------------------------------- */
function cmpScoreBar(label, a, b, unit, lowerBetter) {
  const max = Math.max(a, b, 1);
  const aWin = lowerBetter ? a < b : a > b;
  const bWin = lowerBetter ? b < a : b > a;
  return `<div class="cmp-metric">
    <span class="cm-label">${label}</span>
    <div class="cm-bars">
      <div class="cm-bar"><span class="cm-who">A</span><span class="cm-track"><i class="${aWin ? 'is-win' : ''}" style="width:${Math.max(3, (a / max) * 100)}%"></i></span><b>${a}${unit || ''}</b></div>
      <div class="cm-bar"><span class="cm-who">B</span><span class="cm-track"><i class="${bWin ? 'is-win' : ''}" style="width:${Math.max(3, (b / max) * 100)}%"></i></span><b>${b}${unit || ''}</b></div>
    </div>
  </div>`;
}

function renderCompareResult(cmp) {
  const box = $('#cmpResult');
  if (!box) return;
  const { A, B, scoreA, scoreB, verdict, shared, onlyA, onlyB, nutRows, nutComparable } = cmp;
  const reasons = compareReasons(cmp);

  const winnerHTML = verdict.winner
    ? `<div class="cmp-verdict is-decided">
        <span class="cv-tag">结论</span>
        <div class="cv-main">
          <strong>${escapeHTML(verdict.title)}</strong>
          <p>${nutComparable
            ? `综合分 ${scoreA} : ${scoreB}（配方 55% + 营养 45%，命中过敏原额外扣分）`
            : `只比了配方：${scoreA} : ${scoreB}。营养数据没填全时不敢替你比营养`}</p>
        </div>
        <div class="cv-score"><b>${Math.abs(scoreA - scoreB)}</b><span>分差</span></div>
      </div>`
    : `<div class="cmp-verdict">
        <span class="cv-tag">结论</span>
        <div class="cv-main">
          <strong>${escapeHTML(verdict.title)}</strong>
          <p>综合分 ${scoreA} : ${scoreB}，差 ${Math.abs(scoreA - scoreB)} 分，落在噪声范围内</p>
        </div>
        <div class="cv-score"><b>≈</b><span>打平</span></div>
      </div>`;

  const reasonsHTML = reasons.length
    ? `<ul class="cv-reasons">${reasons.map(r => `<li>${
        r.favor === 'both'
          ? '<span class="cv-favor is-both">=</span>'
          : `<span class="cv-favor is-${r.favor}">${r.favor.toUpperCase()}</span>`
      }<span>${escapeHTML(r.text)}</span></li>`).join('')}</ul>`
    : '';

  const headHTML = `
    <div class="cmp-heads">
      <div class="cmp-head-cell">
        <span class="cmp-badge">A</span>
        <strong>${escapeHTML(A.name)}</strong>
        <span>${A.category.name} · ${A.ingredients.length} 项配料 · ${A.additives.length} 种添加剂</span>
      </div>
      <div class="cmp-head-cell">
        <span class="cmp-badge">B</span>
        <strong>${escapeHTML(B.name)}</strong>
        <span>${B.category.name} · ${B.ingredients.length} 项配料 · ${B.additives.length} 种添加剂</span>
      </div>
    </div>`;

  const metricsHTML = `
    <div class="cmp-metrics">
      ${cmpScoreBar('综合分', scoreA, scoreB, '', false)}
      ${cmpScoreBar('配方安全', A.risk.score, B.risk.score, '', false)}
      ${A.nut.hasLeds || B.nut.hasLeds
        ? cmpScoreBar('营养叶子', A.nut.hasLeds ? A.nut.score.toFixed(1) : 0, B.nut.hasLeds ? B.nut.score.toFixed(1) : 0, '', false)
        : ''}
      ${cmpScoreBar('添加剂', A.additives.length, B.additives.length, ' 种', true)}
      ${cmpScoreBar('过敏原命中', A.mine.length, B.mine.length, ' 类', true)}
    </div>`;

  const chipList = (list, tone) => list.length
    ? list.map(a => `<span class="cmp-chip tone-${a.safety}${tone ? ' ' + tone : ''}">${escapeHTML(a.name)}</span>`).join('')
    : '<span class="cmp-none">无</span>';

  const diffHTML = `
    <div class="cmp-diff">
      <div class="cd-col">
        <h4><span class="cmp-badge sm">A</span>独有 <em>${onlyA.length}</em></h4>
        <div class="cd-chips">${chipList(onlyA)}</div>
      </div>
      <div class="cd-col">
        <h4>共有 <em>${shared.length}</em></h4>
        <div class="cd-chips">${chipList(shared)}</div>
      </div>
      <div class="cd-col">
        <h4><span class="cmp-badge sm">B</span>独有 <em>${onlyB.length}</em></h4>
        <div class="cd-chips">${chipList(onlyB)}</div>
      </div>
    </div>`;

  const nutHTML = nutRows.length ? `
    <div class="cmp-nut-table">
      <div class="cnt-head"><span>每 100 g</span><span>A</span><span>B</span><span>更优</span></div>
      ${nutRows.map(r => {
        const better = r.better === 'a' ? 'A' : r.better === 'b' ? 'B' : '—';
        return `<div class="cnt-row">
          <span class="cnt-name">${r.nutrient.name}<em>${r.nutrient.unit}</em></span>
          <span class="${r.better === 'a' ? 'is-better' : ''}">${r.va == null ? '—' : r.va}</span>
          <span class="${r.better === 'b' ? 'is-better' : ''}">${r.vb == null ? '—' : r.vb}</span>
          <span class="cnt-flag">${better}</span>
        </div>`;
      }).join('')}
    </div>` : '<p class="cmp-none-tip">两边都没填营养成分，这一项跳过了。</p>';

  const advA = buildUpgradeAdvice({ ...A, category: A.category, nutrition: A.side.nutrition });
  const advB = buildUpgradeAdvice({ ...B, category: B.category, nutrition: B.side.nutrition });
  const sideAdvice = (label, adv) => adv.hits.length
    ? `<div class="cmp-advice-col">
        <h4><span class="cmp-badge sm">${label}</span>还可以更好</h4>
        <ul>${adv.hits.slice(0, 2).map(h => `<li>${escapeHTML(h.title)}</li>`).join('')}</ul>
      </div>`
    : '';

  box.innerHTML = `
    ${winnerHTML}
    ${reasonsHTML}
    ${headHTML}
    ${metricsHTML}
    <div class="cmp-block">
      <div class="cb-head"><h3>添加剂差异</h3><span>红为严格限量，黄为需留意，绿为较安全</span></div>
      ${diffHTML}
    </div>
    <div class="cmp-block">
      <div class="cb-head"><h3>营养成分对照</h3><span>蛋白质与膳食纤维越高越好，其余越低越好</span></div>
      ${nutHTML}
    </div>
    <div class="cmp-block">
      <div class="cb-head"><h3>各自的改进方向</h3><span>换一款时照这两条挑</span></div>
      <div class="cmp-advice">${sideAdvice('A', advA)}${sideAdvice('B', advB)}</div>
    </div>
    <p class="cmp-note">对比结果来自两份标签的配料与营养数字，不能代替抽检结果；同一款产品的不同批次也可能有差异。</p>`;

  renderIcons(box);
  box.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------
 * 交互
 * ---------------------------------------------------------- */
function runCompare() {
  const A = analyzeCompareSide(CompareState.a);
  const B = analyzeCompareSide(CompareState.b);

  if (A.ingredients.length < 3 && B.ingredients.length < 3) {
    toast('两边的配料表都还没填，先各贴一段');
    return;
  }
  if (A.ingredients.length < 3) {
    toast('A 的配料表太短，至少要有几项');
    return;
  }
  if (B.ingredients.length < 3) {
    toast('B 的配料表太短，至少要有几项');
    return;
  }
  if (A.category.id !== B.category.id) {
    toast('两款不是同一类别，对比意义不大，已按各自的类别算');
  }

  renderCompareResult(compareSides(A, B));
}

function fillCompareSample() {
  const meat = SAMPLE_LABELS.find(s => s.categoryId === 'meat');
  const drink = SAMPLE_LABELS.find(s => s.categoryId === 'drink');

  if (!meat || !drink) return;

  CompareState.a = {
    label: 'A', name: '某品牌火腿肠', categoryId: 'meat',
    text: meat.text, nutrition: { ...meat.nutrition }
  };
  CompareState.b = {
    label: 'B', name: '另一款火腿肠（示例）', categoryId: 'meat',
    text: '配料：猪肉、水、淀粉、大豆蛋白、食用盐、白砂糖、卡拉胶、三聚磷酸钠、脱氢乙酸钠、红曲红、香辛料。',
    nutrition: { energy: 940, protein: 11, fat: 16, carb: 9, sugar: 2.5, sodium: 760, fiber: 0 }
  };

  syncCompareInputs();
  toast('已填入一组示例，可以直接对比');
}

// 把 state 写回输入框（填示例、从历史带入时用）
function syncCompareInputs() {
  ['a', 'b'].forEach(k => {
    const s = CompareState[k];
    const up = k.toUpperCase();
    const nameEl = $('#cmpName' + up);
    const textEl = $('#cmpText' + up);
    if (nameEl) nameEl.value = s.name;
    if (textEl) textEl.value = s.text;
  });
  renderCompareCards();
}

function initCompare() {
  renderCompareCards();

  // 类别切换
  document.addEventListener('click', e => {
    const chip = e.target.closest && e.target.closest('.cmp-cat-chip');
    if (!chip) return;
    const side = chip.dataset.side;
    CompareState[side].categoryId = chip.dataset.cat;
    renderCompareCard(side);
  });

  // 名称与配料
  ['a', 'b'].forEach(k => {
    const up = k.toUpperCase();
    const nameEl = $('#cmpName' + up);
    const textEl = $('#cmpText' + up);
    if (nameEl) nameEl.addEventListener('input', () => { CompareState[k].name = nameEl.value; });
    if (textEl) {
      textEl.addEventListener('input', () => { CompareState[k].text = textEl.value; });
      textEl.addEventListener('paste', () => setTimeout(() => { CompareState[k].text = textEl.value; }, 0));
    }
  });

  // 营养输入（事件委托，卡片重渲染后仍然有效）
  document.addEventListener('input', e => {
    const inp = e.target;
    if (!inp.dataset || !inp.dataset.nut || !inp.dataset.side) return;
    const v = inp.value.trim();
    const side = CompareState[inp.dataset.side];
    if (v === '') delete side.nutrition[inp.dataset.nut];
    else side.nutrition[inp.dataset.nut] = Number(v);
  });

  // 历史带入
  ['a', 'b'].forEach(k => {
    const up = k.toUpperCase();
    const sel = $('#cmpHist' + up);
    if (!sel) return;
    sel.addEventListener('change', () => {
      const h = (state.history || []).find(x => x.id === sel.value);
      if (!h) return;
      CompareState[k] = {
        label: up,
        name: h.title,
        categoryId: h.categoryId || 'other',
        text: h.text || '',
        nutrition: { ...(h.nutrition || {}) }
      };
      syncCompareInputs();
      sel.value = '';
      toast('已带入「' + h.title + '」');
    });
  });

  const runBtn = $('#cmpRunBtn');
  if (runBtn) runBtn.addEventListener('click', runCompare);

  const fillBtn = $('#cmpFillBtn');
  if (fillBtn) fillBtn.addEventListener('click', fillCompareSample);

  const clearBtn = $('#cmpClearBtn');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      CompareState.a = { label: 'A', name: '', categoryId: 'meat', text: '', nutrition: {} };
      CompareState.b = { label: 'B', name: '', categoryId: 'meat', text: '', nutrition: {} };
      const box = $('#cmpResult');
      if (box) box.innerHTML = '';
      syncCompareInputs();
      toast('已清空');
    });
  }

  // 从历史记录页跳过来时，顺手把最近一条填进 A
  const jump = $('#cmpFromHistory');
  if (jump) {
    jump.addEventListener('click', () => {
      const h = (state.history || [])[0];
      if (!h) { toast('还没有历史记录'); return; }
      CompareState.a = {
        label: 'A', name: h.title, categoryId: h.categoryId || 'other',
        text: h.text || '', nutrition: { ...(h.nutrition || {}) }
      };
      syncCompareInputs();
      toast('已把最近一次解读填进 A，再贴另一款就能比');
      if (typeof navigateTo === 'function') navigateTo('compare');
    });
  }
}
