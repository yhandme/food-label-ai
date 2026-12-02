/* ============================================================
 * 场景代入
 *
 * 场景不是「适配度打分」，而是换一套参考线：
 *   - tighten: 把某个营养素的偏低/偏高线按倍数收紧（对饮料的同一条线同样生效）
 *   - bonus:   场景下更该鼓励的营养素，够了额外加分
 * 结论只陈述「这个场景下更该留意什么」，不做医学判断。
 * ============================================================ */

const PERSONAS = [
  {
    id: 'none',
    name: '不设定',
    icon: 'user',
    tagline: '按通用参考线看',
    note: ''
  },
  {
    id: 'sedentary',
    name: '久坐办公',
    icon: 'gauge',
    tagline: '一天坐八小时，能量用不掉、纤维吃不够',
    tighten: { energy: [0.8, 0.75], sodium: [1, 0.8], sugar: [0.9, 0.85] },
    bonus: { fiber: 0.3 },
    note: '久坐的人每天能量消耗偏低、膳食纤维普遍不足，所以这里把能量、钠、糖的偏高线收紧了，纤维够了会额外加分。参考线变了不等于产品变了。'
  },
  {
    id: 'sugar',
    name: '控糖',
    icon: 'candy',
    tagline: '在意血糖，糖和精制碳水都要算',
    tighten: { sugar: [0.5, 0.5], carb: [1, 0.9] },
    bonus: { protein: 0.2 },
    note: '糖的偏低线与偏高线都收到通用标准的一半（每 100 g 2.5 / 11.3 g），这是按「少糖」的目标定的，不是诊断标准。'
  },
  {
    id: 'cut',
    name: '减脂',
    icon: 'flame',
    tagline: '先看能量密度，再看能不能扛饿',
    tighten: { energy: [0.7, 0.7], fat: [0.8, 0.8] },
    bonus: { protein: 0.2, fiber: 0.2 },
    note: '能量与脂肪的线收紧了三成，蛋白质和膳食纤维够了会额外加分——减脂期掉肌肉和扛不住饿，比多吃一口更常见。'
  },
  {
    id: 'fitness',
    name: '健身增肌',
    icon: 'shield',
    tagline: '蛋白质够不够，以及为此吃进了什么',
    tighten: { sodium: [1, 0.85] },
    bonus: { protein: 0.4 },
    note: '蛋白质达到 12 g/100 g 额外加分；钠线同时收紧，因为高蛋白零食多半是加工肉，蛋白和盐往往一起进来。'
  }
];

function personaById(id) {
  return PERSONAS.find(p => p.id === id) || PERSONAS[0];
}

function round1(v) {
  return Math.round(v * 10) / 10;
}

// 某个营养素的参考线：先取通用（或饮料）的那套，再按场景收紧
function personaThresholds(persona, nutrient, isDrink) {
  const base = (isDrink && nutrient.lightDrink) ? nutrient.lightDrink : nutrient.light;
  if (!base) return null;

  const mul = persona && persona.tighten ? persona.tighten[nutrient.id] : null;
  if (!mul) return base;

  return { low: round1(base.low * mul[0]), high: round1(base.high * mul[1]) };
}

// 场景把哪几条线动了，用来在结果里交代清楚
function personaLineChanges(persona, isDrink) {
  if (!persona || !persona.tighten) return [];

  return NUTRIENTS.filter(n => persona.tighten[n.id] && n.light).map(n => {
    const base = isDrink && n.lightDrink ? n.lightDrink : n.light;
    const now = personaThresholds(persona, n, isDrink);
    return {
      id: n.id,
      name: n.name,
      unit: n.unit,
      from: base.high,
      to: now.high
    };
  }).filter(x => x.from !== x.to);
}

/* ---------- 结论 ---------- */

function fmtNum(v) {
  if (v == null) return '—';
  return Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10);
}

const PERSONA_TAGS = {
  warn: '该留意',
  watch: '看一眼',
  good: '反而是优点',
  tip: '提醒'
};

function personaFindings(r, persona) {
  const items = [];
  const add = (kind, title, detail) => items.push({ kind, title, detail });

  const mark = id => r.nut.marks.find(m => m.key === id);
  const val = id => {
    const m = mark(id);
    return m && m.value != null ? Number(m.value) : null;
  };
  const light = id => (mark(id) || {}).light || 'none';

  // 每份折算：填了净含量才有，没填就只讲每 100 g
  const per = id => {
    const v = val(id);
    return (v != null && r.netWeight) ? round1(v * r.netWeight / 100) : null;
  };
  const perText = (id, unit) => {
    const p = per(id);
    return p == null ? '' : `，一份 ${r.netWeight} g 就是 ${fmtNum(p)} ${unit}`;
  };
  const pctText = id => {
    const m = mark(id);
    if (!m || m.pct == null) return '';
    return `，占每日参考值 ${fmtNum(m.pct)}%`;
  };
  const saltText = id => {
    const v = val(id);
    return v == null ? '' : `，约合 ${fmtNum(round1(v / 400))} g 食盐`;
  };
  // 70 kg 成人快走约 4 kcal/分钟，用来说明「吃回来要走多久」
  const walkText = id => {
    const v = val(id);
    if (v == null) return '';
    const w = per(id) != null ? per(id) : v;
    const minutes = Math.round((w / 4.184) / 4);
    return `，按 70 kg 成人快走约 ${minutes} 分钟才能消耗掉`;
  };

  const hasAny = ['energy', 'fat', 'sugar', 'sodium'].some(id => val(id) != null);

  /* ---- 久坐办公 ---- */
  if (persona.id === 'sedentary') {
    if (light('energy') === 'bad') {
      add('warn', '能量密度偏高',
        `每 100 g ${fmtNum(val('energy'))} kJ${perText('energy', 'kJ')}${pctText('energy')}${walkText('energy')}。体积小、热量高，坐着吃最容易在没感觉的情况下吃多。`);
    }
    if (light('sodium') === 'bad') {
      add('warn', '钠偏高',
        `每 100 g ${fmtNum(val('sodium'))} mg${saltText('sodium')}${perText('sodium', 'mg')}${pctText('sodium')}。一天的额度只有 2000 mg，坐着办公的人盐敏感更明显。`);
    }
    if (light('sugar') === 'bad') {
      add('watch', '糖偏多',
        `每 100 g ${fmtNum(val('sugar'))} g${perText('sugar', 'g')}，而一天添加糖最好压在 25 g 以内。`);
    }
    const fiber = val('fiber');
    if (fiber != null && fiber >= 3) {
      add('good', '有膳食纤维',
        `每 100 g ${fmtNum(fiber)} g${perText('fiber', 'g')}。久坐最缺的就是这个，能占到每天 25 g 的一点份额。`);
    } else if (fiber == null) {
      add('tip', '这张表没标膳食纤维',
        '不是坏事，但久坐人群普遍吃不到 25 g/天，这类食品基本指望不上，得靠蔬菜和全谷物补。');
    } else if (fiber < 1) {
      add('tip', '膳食纤维几乎没有',
        `每 100 g 只有 ${fmtNum(fiber)} g，久坐人群的短板正好在这里。`);
    }
  }

  /* ---- 控糖 ---- */
  if (persona.id === 'sugar') {
    if (light('sugar') === 'bad') {
      add('warn', '糖偏高（按控糖线看）',
        `每 100 g ${fmtNum(val('sugar'))} g${perText('sugar', 'g')}，约合 ${fmtNum(round1(val('sugar') / 4.5))} 块方糖${pctText('sugar')}。控糖场景下这条线是通用标准的一半。`);
    } else if (val('sugar') != null) {
      add('good', '糖不算高',
        `每 100 g ${fmtNum(val('sugar'))} g${perText('sugar', 'g')}，在收紧后的线下仍算克制。`);
    }
    if (val('sugar') == null && val('carb') != null && val('carb') >= 15) {
      add('tip', '表里没单独标糖',
        `碳水 ${fmtNum(val('carb'))} g/100 g，多数是淀粉。淀粉同样会升血糖，只是比添加糖慢，别因为「没标糖」就放心。`);
    }
    if (val('carb') != null && val('carb') >= 30) {
      add('watch', '碳水密度不低',
        `每 100 g 碳水 ${fmtNum(val('carb'))} g，吃的时候要把它算进这一餐的主食量。`);
    }
  }

  /* ---- 减脂 ---- */
  if (persona.id === 'cut') {
    if (light('energy') === 'bad') {
      add('warn', '能量密度偏高',
        `每 100 g ${fmtNum(val('energy'))} kJ${perText('energy', 'kJ')}${pctText('energy')}${walkText('energy')}。减脂期最怕的就是这种「不占肚子但很占额度」的东西。`);
    }
    if (light('fat') === 'bad') {
      add('watch', '脂肪偏高',
        `每 100 g ${fmtNum(val('fat'))} g${perText('fat', 'g')}，脂肪的能量密度是碳水和蛋白的两倍多。`);
    }
    const protein = val('protein');
    if (protein != null && protein >= 12) {
      add('good', '蛋白质够',
        `每 100 g ${fmtNum(protein)} g${perText('protein', 'g')}。减脂期蛋白质吃够，掉的才主要是脂肪。`);
    } else if (protein != null && protein < 6) {
      add('tip', '蛋白质偏低',
        `每 100 g 只有 ${fmtNum(protein)} g，顶不住饿，容易在下一顿补回来。`);
    }
    const fiber = val('fiber');
    if (fiber != null && fiber >= 3) {
      add('good', '有膳食纤维',
        `每 100 g ${fmtNum(fiber)} g，饱腹感能撑久一点。`);
    }
  }

  /* ---- 健身增肌 ---- */
  if (persona.id === 'fitness') {
    const protein = val('protein');
    if (protein != null && protein >= 12) {
      add('good', '蛋白质达标',
        `每 100 g ${fmtNum(protein)} g${perText('protein', 'g')}，够得上「高蛋白」的说法。练后加餐可以算进当天的蛋白总量。`);
    } else if (protein != null && protein < 6) {
      add('warn', '蛋白质不够',
        `每 100 g 只有 ${fmtNum(protein)} g${perText('protein', 'g')}，指望它补蛋白不现实，只能当碳水或脂肪来源看。`);
    }
    if (light('sodium') === 'bad') {
      add('watch', '钠偏高',
        `每 100 g ${fmtNum(val('sodium'))} mg${saltText('sodium')}${perText('sodium', 'mg')}。高蛋白零食常是加工肉，蛋白和盐一起进来。`);
    }
    if (val('protein') != null && protein >= 12 && light('energy') !== 'bad') {
      add('tip', '可以当训练后的加餐',
        `蛋白 ${fmtNum(protein)} g/100 g、能量 ${fmtNum(val('energy'))} kJ/100 g，比例适合练后补一口，但别当正餐。`);
    }
  }

  if (!hasAny) {
    items.length = 0;
    add('tip', '这张表没填营养',
      `场景判断靠的是能量、钠、糖这些数字。现在只能看配方：${r.ingredients.length} 项配料、${r.additives.length} 种添加剂。把营养成分补上，这里就能算到「一份」是多少。`);
  }

  // 数值都落在参考线内时，上面几条规则可能一条都不命中。
  // 留一句「这次没有要额外提醒的」，比整块消失好——对比页的
  // 「对你来说」正是依赖 findings 非空，空了那一段就整个不见了。
  if (!items.length && hasAny) {
    const bits = ['energy', 'sodium', 'sugar', 'fat']
      .filter(id => val(id) != null)
      .map(id => {
        const m = mark(id);
        return `${m.nutrient.name} ${fmtNum(m.value)} ${m.nutrient.unit}`;
      });
    add('good', '这个场景下没有要额外提醒的',
      `每 100 g 的${bits.join('、')}都在「${persona.name}」收紧后的线内，这一份在这个场景没有明显短板。`);
  }

  // 提醒类垫底，前面优先给该留意的
  const order = { warn: 0, watch: 1, good: 2, tip: 3 };
  return items.sort((a, b) => order[a.kind] - order[b.kind]).slice(0, 3);
}

/* ---------- 结果区 ---------- */

// 「参考线动了哪几条」的 chips；extra 是右侧那句补充说明
function personaChangesHTML(changes, extra) {
  const chips = (changes || [])
    .map(c => `<span class="pl-chip">${c.name}线 ${c.from} → <b>${c.to}</b> ${c.unit}</span>`)
    .join('');
  const tail = extra ? `<span class="pl-chip is-plain">${extra}</span>` : '';
  return (chips || tail) ? `<div class="persona-lines">${chips}${tail}</div>` : '';
}

function personaListHTML(findings) {
  return `<div class="persona-list">${(findings || []).map(f => `
    <div class="persona-item is-${f.kind}">
      <span class="pi-tag">${PERSONA_TAGS[f.kind]}</span>
      <div class="pi-body">
        <strong>${f.title}</strong>
        <p>${f.detail}</p>
      </div>
    </div>`).join('')}</div>`;
}

function personaSectionHTML(r) {
  const persona = r.persona;
  if (!persona || persona.id === 'none') {
    return `
      <section class="rsec persona-sec">
        <div class="block-title"><span data-icon="user"></span>换个场景再看一遍<em class="block-note">同一张标签，重点不一样</em></div>
        <div class="persona-pick">${PERSONAS.filter(p => p.id !== 'none').map(p => `
          <button type="button" class="persona-mini" data-persona="${p.id}">
            <span data-icon="${p.icon}"></span>${p.name}
          </button>`).join('')}</div>
        <p class="persona-note">选一个场景，会用这个场景的参考线重新看红绿灯，并给出「对你来说」的三条结论。</p>
      </section>`;
  }

  const findings = personaFindings(r, persona);
  const changes = personaLineChanges(persona, r.nut.isDrink);

  return `
    <section class="rsec persona-sec is-on">
      <div class="block-title">
        <span data-icon="${persona.icon}"></span>对你（${persona.name}）来说
        <em class="block-note">参考线已按这个场景调整</em>
      </div>
      ${personaChangesHTML(changes, r.netWeight ? `按一份 ${r.netWeight} g 折算` : '')}
      ${personaListHTML(findings)}
      <div class="persona-foot">
        <div class="persona-pick">${PERSONAS.map(p => `
          <button type="button" class="persona-mini ${p.id === persona.id ? 'active' : ''}" data-persona="${p.id}">
            <span data-icon="${p.icon}"></span>${p.name}
          </button>`).join('')}</div>
        <p class="persona-note">${persona.note}场景只换参考线，不是医学建议；有高血压、糖尿病等情况请以医生意见为准。</p>
      </div>
    </section>`;
}
