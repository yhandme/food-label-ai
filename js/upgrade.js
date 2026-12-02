/* ============================================================
 * 选购建议：从"这份标签有什么问题"推到"下次怎么挑"
 *
 * 这里不存商品库，也不假装知道某个牌子更好 —— 那需要实时价格、
 * 库存和批次信息，静态站点拿不到，编出来的推荐比没有更糟。
 * 所以做两件事：
 *   1. 按品类给出可当场核对的挑选标准，逐条判断当前这份是否踩中；
 *   2. 把踩中的问题变成一句搜索词，送到电商的搜索结果页。
 * 站点不接推广、不拿佣金，链接只是"帮你把筛选条件打进搜索框"。
 * ============================================================ */

const SHOP_PLATFORMS = [
  { id: 'jd', name: '京东', url: k => 'https://search.jd.com/Search?keyword=' + encodeURIComponent(k) },
  { id: 'taobao', name: '淘宝', url: k => 'https://s.taobao.com/search?q=' + encodeURIComponent(k) }
];

function shopLinksFor(keyword) {
  return SHOP_PLATFORMS.map(p => ({ id: p.id, name: p.name, url: p.url(keyword) }));
}

// 配料表前 n 位里是否出现某个词，返回下标（0 起），没出现为 -1
function headIndex(ingredients, words, n) {
  const limit = Math.min(n || ingredients.length, ingredients.length);
  for (let i = 0; i < limit; i++) {
    const ing = ingredients[i];
    if (words.some(w => ing.indexOf(w) !== -1)) return i;
  }
  return -1;
}

function hasAdditive(additives, ids) {
  return additives.filter(a => ids.indexOf(a.id) !== -1);
}

/* ------------------------------------------------------------
 * 品类画像：挑这类食品时，货架上真正能拉开差距的几条
 * ---------------------------------------------------------- */
const CATEGORY_PROFILE = {
  drink: {
    label: '饮料',
    standard: ['配料表越短越好，水之后不该紧跟糖或糖浆', '优先「无糖 / 零糖」，甜味来自代糖而不是果葡糖浆', '碳酸饮料留意磷酸，果汁饮料留意果汁含量'],
    keyword: '无糖 饮料'
  },
  dairy: {
    label: '乳制品',
    standard: ['第一位应是生牛乳，而不是水或乳粉复原', '避开植脂末、人造奶油这类「奶味」替代', '酸奶看蛋白质，每 100 g 低于 2.3 g 的多半是饮料'],
    keyword: '生牛乳 酸奶'
  },
  bakery: {
    label: '烘焙面点',
    standard: ['第一位是全麦粉 / 小麦粉，而不是糖或油', '避开起酥油、人造奶油、植脂末（反式脂肪来源）', '钠和糖常常同时偏高，两栏一起看'],
    keyword: '全麦 无反式脂肪 面包'
  },
  meat: {
    label: '肉制品',
    standard: ['第一位应是猪肉 / 牛肉 / 鸡肉，不是水或淀粉', '避开亚硝酸钠护色，或至少排在配料表末位', '淀粉、大豆蛋白排得越靠后，肉含量越高'],
    keyword: '无亚硝酸盐 高肉含量 火腿肠'
  },
  snack: {
    label: '零食糖果',
    standard: ['避开柠檬黄、日落黄、胭脂红这类合成色素', '避开二氧化钛（着色剂，欧盟已不再认可其安全性）', '「无糖」不等于无负担，糖醇一次吃多会腹泻'],
    keyword: '无人工色素 零食'
  },
  instant: {
    label: '方便速食',
    standard: ['先看钠：一份超过 800 mg 就占了全天四成', '油炸面饼的脂肪通常在 20 g 上下，非油炸能砍掉一半', '调味包是钠和味精的主要来源，可以只放一半'],
    keyword: '非油炸 低钠 方便面'
  },
  sauce: {
    label: '调味酱料',
    standard: ['单次用量小，但钠密度极高，按每 100 g 比较', '避开焦糖色、防腐剂堆叠的配方', '配料表第一位是水还是豆粕 / 辣椒，决定它是酱还是盐水'],
    keyword: '低钠 零添加 酱油'
  },
  other: {
    label: '其他',
    standard: ['配料表越短，需要核对的项目越少', '前三位决定它本质上是什么：糖、油、水还是主料', '同类之间按每 100 g 比钠、糖、脂肪三项'],
    keyword: '配料表简单 食品'
  }
};

/* ------------------------------------------------------------
 * 规则：每命中一条，就多一条"下次这么挑"的建议
 * 优先级从上到下，最多取四条，避免变成一份说教清单
 * ---------------------------------------------------------- */
const PICK_RULES = [
  {
    id: 'alert-additive',
    title: '换掉含严格限量成分的配方',
    hit: c => c.additives.filter(a => a.safety === 'alert'),
    detail: (c, hit) => `检出 ${hit.map(a => a.name).join('、')}，属于需要严格按限量使用的成分`,
    keyword: c => c.categoryName + ' 无' + c.additives.filter(a => a.safety === 'alert')[0].name
  },
  {
    id: 'nitrite',
    cats: ['meat'],
    title: '选不加亚硝酸盐护色的',
    hit: c => hasAdditive(c.additives, ['nitrite']),
    detail: () => '亚硝酸钠让肉保持粉红，也带来亚硝胺的争议；现在不少产品用红曲红或天然发色替代',
    keyword: () => '无亚硝酸盐 火腿肠'
  },
  {
    id: 'meat-head',
    cats: ['meat'],
    title: '选肉排在第一位、淀粉靠后的',
    hit: c => headIndex(c.ingredients, ['水', '淀粉', '大豆蛋白', '玉米淀粉', '马铃薯淀粉'], 2) !== -1,
    detail: c => `前两位出现了「${c.ingredients[headIndex(c.ingredients, ['水', '淀粉', '大豆蛋白', '玉米淀粉', '马铃薯淀粉'], 2)]}」，说明肉含量不是主角`,
    keyword: () => '高肉含量 火腿肠'
  },
  {
    id: 'added-sugar',
    cats: ['drink', 'dairy'],
    title: '选不加糖的版本',
    hit: c => headIndex(c.ingredients, ['白砂糖', '果葡糖浆', '果糖', '蔗糖', '冰糖', '葡萄糖浆', '麦芽糖浆'], 4) !== -1,
    detail: c => `糖排在第 ${headIndex(c.ingredients, ['白砂糖', '果葡糖浆', '果糖', '蔗糖', '冰糖', '葡萄糖浆', '麦芽糖浆'], 4) + 1} 位，喝的是糖水而不是奶或果汁`,
    keyword: c => (c.isDrink ? '无糖 零糖 饮料' : '无添加糖 酸奶')
  },
  {
    id: 'shortening',
    cats: ['bakery'],
    title: '避开起酥油与人造奶油',
    hit: c => headIndex(c.ingredients, ['起酥油', '人造奶油', '植脂末', '代可可脂', '氢化植物油'], 8) !== -1,
    detail: () => '这几样是反式脂肪酸的主要来源，标签上标「0 反式脂肪」也可能只是每份低于 0.3 g',
    keyword: () => '无反式脂肪 全麦面包'
  },
  {
    id: 'whole-grain',
    cats: ['bakery'],
    title: '确认第一位是全麦粉',
    hit: c => headIndex(c.ingredients, ['全麦粉', '全麦'], 1) === -1 && headIndex(c.ingredients, ['小麦粉', '面粉'], 1) !== -1,
    detail: () => '标「全麦」但第一位是普通小麦粉，全麦粉可能只占一点点',
    keyword: () => '100%全麦 面包'
  },
  {
    id: 'synthetic-color',
    cats: ['snack', 'drink'],
    title: '选不用合成色素的',
    hit: c => hasAdditive(c.additives, ['tartrazine', 'sunsetyellow', 'ponceau4r', 'brilliantblue', 'allurared']),
    detail: (c, hit) => `含 ${hit.map(a => a.name).join('、')}，颜色越鲜艳越要留意`,
    keyword: c => c.categoryName + ' 无人工色素'
  },
  {
    id: 'titanium',
    cats: ['snack'],
    title: '避开二氧化钛增白',
    hit: c => hasAdditive(c.additives, ['titanium']),
    detail: () => '二氧化钛只为了让颜色更白，欧盟已取消其作为食品添加剂的许可',
    keyword: () => '无二氧化钛 糖果'
  },
  {
    id: 'milk-first',
    cats: ['dairy'],
    title: '选生牛乳排第一位的',
    hit: c => headIndex(c.ingredients, ['生牛乳', '牛乳', '牛奶'], 1) === -1,
    detail: c => `第一位是「${c.ingredients[0] || '未知'}」，说明它是复原或调配出来的`,
    keyword: () => '生牛乳 酸奶'
  },
  {
    id: 'fried-noodle',
    cats: ['instant'],
    title: '选非油炸面饼',
    hit: c => (c.nutrition.fat != null && Number(c.nutrition.fat) >= 15) ||
      headIndex(c.ingredients, ['棕榈油', '精炼植物油', '起酥油'], 5) !== -1,
    detail: () => '油炸面饼的脂肪通常在 15—25 g / 100 g，非油炸可以降到 5 g 上下',
    keyword: () => '非油炸 方便面'
  },
  {
    id: 'sodium',
    title: '换一款钠更低的',
    hit: c => c.nutrition.sodium != null && Number(c.nutrition.sodium) > (c.isDrink ? 120 : 600),
    detail: c => `钠 ${Number(c.nutrition.sodium)} mg / 100 g，已超过「高钠」参考线`,
    keyword: c => '低钠 ' + c.categoryName
  },
  {
    id: 'sugar',
    title: '换一款糖更低的',
    hit: c => c.nutrition.sugar != null && Number(c.nutrition.sugar) > (c.isDrink ? 11.5 : 22.5),
    detail: c => `糖 ${Number(c.nutrition.sugar)} g / 100 g，一份下去就接近全天建议上限`,
    keyword: c => (c.isDrink ? '零糖 饮料' : '低糖 ' + c.categoryName)
  },
  {
    id: 'fat',
    title: '换一款脂肪更低的',
    hit: c => c.nutrition.fat != null && Number(c.nutrition.fat) > 17.5 && !c.isDrink,
    detail: c => `脂肪 ${Number(c.nutrition.fat)} g / 100 g，属于高脂`,
    keyword: c => '低脂 ' + c.categoryName
  },
  {
    id: 'protein-low',
    cats: ['meat', 'dairy', 'instant'],
    title: '选蛋白质更实在的',
    hit: c => c.nutrition.protein != null && Number(c.nutrition.protein) < 6,
    detail: c => `蛋白质只有 ${Number(c.nutrition.protein)} g / 100 g，这类食品本可以更高`,
    keyword: c => '高蛋白 ' + c.categoryName
  },
  {
    id: 'preservative-pile',
    title: '减少防腐剂种类',
    hit: c => c.additives.filter(a => a.category === 'preservative').length >= 2,
    detail: c => `用了 ${c.additives.filter(a => a.category === 'preservative').length} 种防腐剂复配，说明保质期是靠多种成分共同撑住的`,
    keyword: c => c.categoryName + ' 零添加防腐剂'
  },
  {
    id: 'long-list',
    title: '选配料表更短的',
    hit: c => c.ingredients.length >= 14,
    detail: c => `这份有 ${c.ingredients.length} 项配料，同类产品通常在 8—12 项`,
    keyword: c => c.categoryName + ' 配料简单'
  }
];

// 「做对了」用陈述句，不能沿用规则标题里的「选…的」，否则主语对不上
const PASS_LABEL = {
  nitrite: '未用亚硝酸盐护色',
  'meat-head': '肉排在配料表第一位',
  'added-sugar': '糖没有排在前列',
  shortening: '不含起酥油与人造奶油',
  'whole-grain': '全麦粉排在第一位',
  'synthetic-color': '不用合成色素',
  titanium: '不含二氧化钛',
  'milk-first': '生牛乳排在第一位',
  'fried-noodle': '面饼非油炸',
  'protein-low': '蛋白质含量达标'
};

/* ------------------------------------------------------------
 * 主函数：给一份解读结果，出「下次怎么挑」
 * ---------------------------------------------------------- */
function buildUpgradeAdvice(result) {
  const profile = CATEGORY_PROFILE[result.category.id] || CATEGORY_PROFILE.other;

  const ctx = {
    ingredients: result.ingredients,
    additives: result.additives,
    nutrition: result.nutrition || {},
    categoryId: result.category.id,
    categoryName: profile.label,
    isDrink: result.category.id === 'drink'
  };

  let hits = [];
  const passed = [];

  PICK_RULES.forEach(rule => {
    if (rule.cats && rule.cats.indexOf(ctx.categoryId) === -1) return;
    let hit;
    try {
      hit = rule.hit(ctx);
    } catch (e) {
      hit = false;
    }
    if (!hit || (Array.isArray(hit) && !hit.length)) {
      // 品类专属规则没命中，算"这条做对了"，只收品类内的，避免刷屏
      if (rule.cats) passed.push(PASS_LABEL[rule.id] || rule.title);
      return;
    }
    const matched = Array.isArray(hit) ? hit : null;
    hits.push({
      id: rule.id,
      title: rule.title,
      detail: rule.detail(ctx, matched),
      keyword: rule.keyword(ctx),
      links: shopLinksFor(rule.keyword(ctx))
    });
  });

  // 亚硝酸盐本身就是 alert 级：上面两条规则会对同一件事说两遍，留更具体的那条
  if (hits.some(h => h.id === 'nitrite')) {
    hits = hits.filter(h => h.id !== 'alert-additive');
  }

  return {
    profile,
    hits: hits.slice(0, 4),
    passed: passed.slice(0, 3),
    total: hits.length
  };
}

/* ------------------------------------------------------------
 * 渲染：解读结果页里的「想要更好的」
 * ---------------------------------------------------------- */
function upgradeSectionHTML(result) {
  const u = buildUpgradeAdvice(result);
  if (!u.hits.length && !u.passed.length) return '';

  const cards = u.hits.map((h, i) => `
    <li class="up-item">
      <span class="up-no">${String(i + 1).padStart(2, '0')}</span>
      <div class="up-body">
        <strong>${escapeHTML(h.title)}</strong>
        <p>${escapeHTML(h.detail)}</p>
        <div class="up-links">
          <span class="up-kw">搜「${escapeHTML(h.keyword)}」</span>
          ${h.links.map(l => `<a href="${escapeAttr(l.url)}" target="_blank" rel="noopener noreferrer nofollow">${l.name}</a>`).join('')}
        </div>
      </div>
    </li>`).join('');

  const passedHTML = u.passed.length
    ? `<div class="up-passed">${u.passed.map(t => `<span><i data-icon="check"></i>${escapeHTML(t)}</span>`).join('')}</div>`
    : '';

  return `
    <div class="rsec up-block">
      <div class="up-head">
        <h3><span data-icon="gauge"></span>下次怎么挑</h3>
        <span class="up-count">${u.hits.length ? `${u.hits.length} / ${u.total} 条值得改` : '这一份在同类里算讲究的'}</span>
      </div>

      <div class="up-standard">
        <span class="label">${escapeHTML(u.profile.label)}的挑选要点</span>
        <ul>${u.profile.standard.map(s => `<li>${escapeHTML(s)}</li>`).join('')}</ul>
      </div>

      ${u.hits.length ? `<ol class="up-list">${cards}</ol>` : `
        <p class="up-clear">没有踩中常见的减分项，按这个配方继续买就行。</p>`}

      ${passedHTML}

      <p class="up-note">
        本站不卖货、不接推广：上面的链接只是把筛选词送进电商搜索结果页，具体商品、价格与批次请自己核对。
        更稳的做法是拿着这几条去货架前比对，而不是只看排名。
      </p>
    </div>`;
}
