/* ============================================================
 * 食安标签通 - 知识库数据
 * 数据来源：GB 2760-2014《食品安全国家标准 食品添加剂使用标准》
 *          GB 28050-2011《预包装食品营养标签通则》
 *          及国家食品安全风险评估中心公开科普资料整理
 * 仅用于课程展示与科普学习，不构成医疗或消费建议
 * ============================================================ */

// 添加剂功能分类
const CATEGORIES = [
  { id: 'all', name: '全部', icon: 'grid', desc: '浏览所有食品添加剂' },
  { id: 'preservative', name: '防腐剂', icon: 'shield', desc: '延长食品保质期，抑制微生物生长' },
  { id: 'antioxidant', name: '抗氧化剂', icon: 'sparkle', desc: '防止食品氧化变质，保持品质' },
  { id: 'sweetener', name: '甜味剂', icon: 'crystal', desc: '提供甜味，低热量替代蔗糖' },
  { id: 'colorant', name: '着色剂', icon: 'palette', desc: '赋予或改善食品色泽' },
  { id: 'thickener', name: '增稠剂', icon: 'beaker', desc: '改善食品质地和稠度' },
  { id: 'emulsifier', name: '乳化剂', icon: 'drops', desc: '帮助油水混合，稳定食品结构' },
  { id: 'leavening', name: '膨松剂', icon: 'bubbles', desc: '使面制品蓬松柔软' },
  { id: 'acidity', name: '酸度调节剂', icon: 'citrus', desc: '调节食品酸碱度，改善风味' },
  { id: 'colorfix', name: '护色剂', icon: 'disc', desc: '保持肉制品鲜艳色泽' },
  { id: 'humectant', name: '水分保持剂', icon: 'water', desc: '保持水分，改善口感与出品率' },
  { id: 'flavor', name: '增味剂', icon: 'steam', desc: '增强或改善食品原有风味' }
];

// 食品类别（解读工作台的第一步）
const FOOD_CATEGORIES = [
  { id: 'drink', name: '饮料', icon: 'cup', note: '含糖饮料建议控制在每日 1 份以内' },
  { id: 'dairy', name: '乳制品', icon: 'milk', note: '留意添加糖与乳糖不耐受' },
  { id: 'bakery', name: '烘焙面点', icon: 'bread', note: '重点看脂肪与钠' },
  { id: 'meat', name: '肉制品', icon: 'drumstick', note: '加工肉制品建议控制食用频率' },
  { id: 'snack', name: '零食糖果', icon: 'candy', note: '糖与油往往同时偏高' },
  { id: 'instant', name: '方便速食', icon: 'noodle', note: '钠含量是主要问题' },
  { id: 'sauce', name: '调味酱料', icon: 'sauce', note: '单次用量小，但钠密度高' },
  { id: 'other', name: '其他', icon: 'grid', note: '' }
];

// 营养素定义：nrv 为每日参考值（GB 28050），light 为每 100 g 红绿灯阈值
const NUTRIENTS = [
  {
    id: 'energy', name: '能量', unit: 'kJ', nrv: 8400, icon: 'flame',
    light: { low: 400, high: 1200 },
    lightDrink: { low: 200, high: 600 },
    hint: '本站以每 100 g 的 400 / 1200 kJ 作为偏低与偏高的参考线'
  },
  { id: 'protein', name: '蛋白质', unit: 'g', nrv: 60, icon: 'wheat', positive: true, hint: '每 100 g 达到 6 g 以上可视为较好的蛋白质来源' },
  {
    id: 'fat', name: '脂肪', unit: 'g', nrv: 60, icon: 'drop',
    light: { low: 3, high: 17.5 }, lightDrink: { low: 1.5, high: 8.75 },
    hint: '参考英国 FSA 前端标识的每 100 g 阈值，饮料另有一套更严格的标准'
  },
  { id: 'carb', name: '碳水化合物', unit: 'g', nrv: 300, icon: 'cube' },
  {
    id: 'sugar', name: '糖', unit: 'g', nrv: 50, icon: 'candy',
    light: { low: 5, high: 22.5 },
    lightDrink: { low: 2.5, high: 11.5 },
    hint: 'WHO 建议每日添加糖摄入不超过 50 g，最好低于 25 g'
  },
  {
    id: 'sodium', name: '钠', unit: 'mg', nrv: 2000, icon: 'salt',
    light: { low: 120, high: 600 }, lightDrink: { low: 120, high: 300 },
    hint: '1 g 食盐约含 400 mg 钠'
  },
  { id: 'fiber', name: '膳食纤维', unit: 'g', nrv: 25, icon: 'leaf', positive: true, hint: '每 100 g 达到 3 g 以上可视为含膳食纤维' }
];

// 营养红绿灯四档
const LIGHT_LEVELS = {
  good: { word: '低', label: '偏低', dot: '#3A7D44', text: '#2C5F33', bg: '#E8F3EC' },
  mid: { word: '中', label: '适中', dot: '#C08A2E', text: '#8A6220', bg: '#FBF6EC' },
  bad: { word: '高', label: '偏高', dot: '#B4483F', text: '#9A3B33', bg: '#FAF0EE' },
  none: { word: '—', label: '未填', dot: '#CBD8CE', text: '#5F6F65', bg: '#F2F6F8' }
};

// 过敏原词典（参照 GB 7718 推荐的八类致敏物质，另加亚硫酸盐）
const ALLERGENS = [
  { id: 'gluten', name: '含麸质谷物', short: '麸质', icon: 'wheat', keywords: ['小麦', '面粉', '大麦', '黑麦', '燕麦', '麸皮', '面筋', '谷蛋白'] },
  { id: 'crustacean', name: '甲壳类', short: '甲壳类', icon: 'shrimp', keywords: ['虾', '蟹', '龙虾', '甲壳'] },
  { id: 'fish', name: '鱼类', short: '鱼类', icon: 'fish', keywords: ['鱼肉', '鱼糜', '鱼露', '鳕', '鲑', '三文鱼', '金枪鱼'] },
  { id: 'egg', name: '蛋类', short: '蛋', icon: 'egg', keywords: ['鸡蛋', '蛋清', '蛋黄', '全蛋', '蛋液', '蛋粉'] },
  { id: 'peanut', name: '花生', short: '花生', icon: 'peanut', keywords: ['花生'] },
  { id: 'soy', name: '大豆', short: '大豆', icon: 'soy', keywords: ['大豆', '黄豆', '豆粉', '酱油', '卵磷脂', '豆浆'] },
  { id: 'milk', name: '乳及乳制品', short: '乳', icon: 'milk', keywords: ['牛乳', '牛奶', '乳粉', '奶粉', '乳清', '奶油', '黄油', '奶酪', '干酪', '炼乳', '全脂奶粉', '生牛乳'] },
  { id: 'nut', name: '坚果', short: '坚果', icon: 'nut', keywords: ['核桃', '杏仁', '腰果', '榛子', '开心果', '松子', '巴旦木', '夏威夷果'] },
  { id: 'sulfite', name: '亚硫酸盐', short: '亚硫酸盐', icon: 'flask', keywords: ['二氧化硫', '亚硫酸', '焦亚硫酸'] }
];

// 添加剂知识库
const ADDITIVES = [
  {
    id: 'sorbate',
    name: '山梨酸钾',
    en: 'Potassium Sorbate',
    ins: '202',
    category: 'preservative',
    safety: 'safe',
    safetyText: '较安全',
    usage: '抑制霉菌与酵母',
    foods: ['饮料', '糕点', '肉制品', '酱菜', '乳制品'],
    intro: '山梨酸钾是国际公认的低毒高效防腐剂，进入人体后可参与正常代谢，分解为二氧化碳和水，不会在体内蓄积。',
    adiability: 'ADI 0–25 mg/kg 体重（FAO/WHO）',
    note: '正常使用范围内的安全性有保障，但并非“零食可以随便吃”的理由——高糖高盐食品本身仍需注意摄入量。'
  },
  {
    id: 'benzoate',
    name: '苯甲酸钠',
    en: 'Sodium Benzoate',
    ins: '211',
    category: 'preservative',
    safety: 'caution',
    safetyText: '需留意',
    caution: '碳酸饮料少喝',
    usage: '抑制细菌与酵母',
    foods: ['碳酸饮料', '果汁', '酱油', '醋'],
    intro: '苯甲酸钠是传统防腐剂，防腐效果好、成本低。在酸性食品中效果最佳，进入人体后大部分可随尿液排出。',
    adiability: 'ADI 0–5 mg/kg 体重',
    note: '与维生素C同时存在时，特定条件下可能生成微量苯。正规产品均严格控制，但建议儿童少喝含苯甲酸钠的碳酸饮料。'
  },
  {
    id: 'nitrite',
    name: '亚硝酸钠',
    en: 'Sodium Nitrite',
    ins: '250',
    category: 'colorfix',
    safety: 'alert',
    safetyText: '严格限量',
    caution: '加工肉控制频率',
    usage: '保持肉色 / 抑制肉毒杆菌',
    foods: ['火腿', '香肠', '培根', '午餐肉'],
    intro: '亚硝酸钠使加工肉制品呈现诱人的粉红色，同时抑制肉毒杆菌。它是食品添加剂中管理最严格的一类之一。',
    adiability: 'ADI 0–0.07 mg/kg 体重',
    note: '过量摄入可能引起急性中毒，长期过量摄入与某些癌症风险相关。正规产品残留量极低，建议控制加工肉制品的食用频率。'
  },
  {
    id: 'propionate',
    name: '丙酸钙',
    en: 'Calcium Propionate',
    ins: '282',
    category: 'preservative',
    safety: 'safe',
    safetyText: '较安全',
    usage: '抑制霉菌（面包防霉）',
    foods: ['面包', '糕点', '面饼'],
    intro: '丙酸钙是烘焙食品中最常用的防霉剂，对霉菌和部分芽孢杆菌有抑制作用，在面包中还能顺带补充少量钙。',
    adiability: '无需规定 ADI',
    note: '在规定用量下安全性良好。它的存在通常意味着这是一款需要较长货架期的工业化面点。'
  },
  {
    id: 'sulfite',
    name: '亚硫酸钠',
    en: 'Sodium Sulfite',
    ins: '221',
    category: 'preservative',
    safety: 'caution',
    safetyText: '敏感人群留意',
    caution: '哮喘患者留意',
    allergens: ['sulfite'],
    usage: '防腐 / 抗氧化 / 漂白',
    foods: ['果干', '葡萄酒', '蜜饯', '淀粉制品'],
    intro: '亚硫酸盐通过释放二氧化硫抑制微生物并防止褐变，在果干和葡萄酒中尤其常见。',
    adiability: 'ADI 0–0.7 mg/kg 体重（以二氧化硫计）',
    note: '部分哮喘患者对亚硫酸盐敏感，可能诱发支气管痉挛。含亚硫酸盐的食品需在标签上标注，残留量有严格限量。'
  },
  {
    id: 'bha',
    name: '特丁基对苯二酚（TBHQ）',
    en: 'TBHQ',
    ins: '319',
    category: 'antioxidant',
    safety: 'safe',
    safetyText: '较安全',
    usage: '延缓油脂酸败',
    foods: ['食用油', '油炸食品', '膨化食品'],
    intro: 'TBHQ 是目前常用的油脂抗氧化剂，能有效延缓油脂氧化酸败，延长煎炸油使用寿命。',
    adiability: 'ADI 0–0.7 mg/kg 体重',
    note: '在规定剂量内使用是安全的，但油炸食品本身油脂含量高，建议适量食用。'
  },
  {
    id: 'ascorbate',
    name: '抗坏血酸（维生素C）',
    en: 'Ascorbic Acid',
    ins: '300',
    category: 'antioxidant',
    safety: 'safe',
    safetyText: '友好',
    usage: '抗氧化 / 营养强化',
    foods: ['果汁', '饮料', '罐头', '肉制品'],
    intro: '抗坏血酸就是我们熟悉的维生素C，既是营养素又是天然抗氧化剂，安全性极高。',
    adiability: '无需规定 ADI（GRAS 一般认为安全）',
    note: '属于“加分项”添加剂，在配料表中看到它不必担心。'
  },
  {
    id: 'aspartame',
    name: '阿斯巴甜',
    en: 'Aspartame',
    ins: '951',
    category: 'sweetener',
    safety: 'caution',
    safetyText: '需留意',
    caution: '苯丙酮尿症忌用',
    usage: '提供甜味 / 低热量',
    foods: ['无糖饮料', '口香糖', '低糖酸奶'],
    intro: '阿斯巴甜甜度约为蔗糖的 200 倍，热量极低，广泛用于无糖产品。进入人体后会分解为苯丙氨酸、天冬氨酸和甲醇。',
    adiability: 'ADI 0–40 mg/kg 体重（JECFA）',
    note: '苯丙酮尿症（PKU）患者必须避免摄入。IARC 将其列为“可能对人类致癌”（2B 类），但 JECFA 认为在 ADI 范围内食用是安全的，日常适量无需恐慌。'
  },
  {
    id: 'sucralose',
    name: '三氯蔗糖',
    en: 'Sucralose',
    ins: '955',
    category: 'sweetener',
    safety: 'safe',
    safetyText: '较安全',
    usage: '高倍甜味 / 几乎不吸收',
    foods: ['无糖饮料', '烘焙食品', '酸奶'],
    intro: '三氯蔗糖甜度约为蔗糖的 600 倍，几乎不被人体吸收，大部分原样排出体外。',
    adiability: 'ADI 0–15 mg/kg 体重',
    note: '是目前应用最广的高倍甜味剂之一，在规定用量下安全性良好。'
  },
  {
    id: 'stevia',
    name: '甜菊糖苷',
    en: 'Steviol Glycosides',
    ins: '960',
    category: 'sweetener',
    safety: 'safe',
    safetyText: '天然来源',
    usage: '植物来源甜味',
    foods: ['无糖饮料', '茶饮料', '低糖食品'],
    intro: '甜菊糖苷提取自甜叶菊植物，甜度为蔗糖的 200–300 倍，热量几乎为零。',
    adiability: 'ADI 0–4 mg/kg 体重（以甜菊醇计）',
    note: '属于植物来源甜味剂，部分人会觉得有轻微后苦味，常与其他甜味剂复配使用。'
  },
  {
    id: 'xylitol',
    name: '木糖醇',
    en: 'Xylitol',
    ins: '967',
    category: 'sweetener',
    safety: 'safe',
    safetyText: '友好',
    usage: '提供甜味 / 不易致龋',
    foods: ['无糖口香糖', '糖尿病患者食品'],
    intro: '木糖醇是天然存在的五碳糖醇，甜度与蔗糖接近但热量更低，且不会被口腔细菌利用产酸，有助于防龋齿。',
    adiability: '无 ADI 限制',
    note: '一次摄入过多可能引起腹胀或腹泻。需注意：木糖醇对狗有剧毒，养狗家庭务必妥善存放。'
  },
  {
    id: 'sorbitol',
    name: '山梨糖醇',
    en: 'Sorbitol',
    ins: '420',
    category: 'sweetener',
    safety: 'caution',
    safetyText: '过量留意',
    caution: '一次别吃太多',
    usage: '提供甜味 / 保湿',
    foods: ['无糖糖果', '口香糖', '糕点', '蜜饯'],
    intro: '山梨糖醇甜度约为蔗糖的 0.6 倍，兼具保湿作用，常用于无糖糖果和蜜饯，让产品不易变干。',
    adiability: '无需规定 ADI',
    note: '糖醇在肠道中吸收不完全，一次摄入 20 g 以上容易引起腹胀、肠鸣或腹泻，肠易激人群尤其要注意。'
  },
  {
    id: 'tartrazine',
    name: '柠檬黄',
    en: 'Tartrazine',
    ins: '102',
    category: 'colorant',
    safety: 'caution',
    safetyText: '敏感人群留意',
    caution: '儿童少食',
    usage: '着黄色',
    foods: ['糖果', '饮料', '糕点', '冰淇淋'],
    intro: '柠檬黄是常见的黄色合成色素，色泽鲜艳、稳定性好、成本低廉。',
    adiability: 'ADI 0–7.5 mg/kg 体重',
    note: '少数人可能对合成色素敏感，出现注意力不集中或多动症状，儿童食品应尽量减少人工色素摄入。'
  },
  {
    id: 'sunsetyellow',
    name: '日落黄',
    en: 'Sunset Yellow',
    ins: '110',
    category: 'colorant',
    safety: 'caution',
    safetyText: '敏感人群留意',
    caution: '儿童少食',
    usage: '着橙黄色',
    foods: ['橙味饮料', '糖果', '糕点'],
    intro: '日落黄为橙黄色合成色素，常与柠檬黄复配调出各种暖色调。',
    adiability: 'ADI 0–2.5 mg/kg 体重',
    note: '与柠檬黄类似，建议儿童少吃颜色过分鲜艳的加工食品。'
  },
  {
    id: 'caramel',
    name: '焦糖色',
    en: 'Caramel Color',
    ins: '150',
    category: 'colorant',
    safety: 'safe',
    safetyText: '较安全',
    usage: '着棕褐色',
    foods: ['酱油', '可乐', '啤酒', '糖果'],
    intro: '焦糖色由糖类加热脱水制成，是应用最广泛的食用色素之一。',
    adiability: 'ADI 0–200 mg/kg 体重（氨法焦糖除外需限量）',
    note: '你喝的可乐之所以是深褐色，靠的就是它。安全性良好。'
  },
  {
    id: 'riboflavin',
    name: '核黄素（维生素B2）',
    en: 'Riboflavin',
    ins: '101',
    category: 'colorant',
    safety: 'safe',
    safetyText: '友好',
    usage: '着黄色 / 补充维生素B2',
    foods: ['乳制品', '谷物制品', '饮料'],
    intro: '核黄素即维生素 B2，本身就是人体必需营养素，同时可作为黄色天然色素使用。',
    adiability: '无需规定 ADI',
    note: '属于“营养+着色”双重身份的添加剂，看到它大可放心。'
  },
  {
    id: 'titanium',
    name: '二氧化钛',
    en: 'Titanium Dioxide',
    ins: '171',
    category: 'colorant',
    safety: 'caution',
    safetyText: '法规有变化',
    caution: '关注法规差异',
    usage: '着白色 / 增白',
    foods: ['口香糖', '糖果包衣', '巧克力制品'],
    intro: '二氧化钛是最常用的白色着色剂，能让糖果包衣和口香糖呈现干净的白色。',
    adiability: '我国 GB 2760 允许在限定食品类别中按限量使用',
    note: '欧盟自 2022 年起已禁止将 E171 用作食品添加剂，我国目前仍允许在部分类别中限量使用。这类“法规差异”值得持续关注，但不必因此恐慌。'
  },
  {
    id: 'xanthan',
    name: '黄原胶',
    en: 'Xanthan Gum',
    ins: '415',
    category: 'thickener',
    safety: 'safe',
    safetyText: '友好',
    usage: '增稠 / 稳定体系',
    foods: ['沙拉酱', '酸奶', '饮料', '面包'],
    intro: '黄原胶由微生物发酵产生，是食品工业中最常用的增稠剂之一，少量即可显著提升体系黏度。',
    adiability: '无需规定 ADI（JECFA）',
    note: '在配料表中非常常见，安全性高，主要作用是让酱料“挂壁”、让面包更柔软。'
  },
  {
    id: 'carrageenan',
    name: '卡拉胶',
    en: 'Carrageenan',
    ins: '407',
    category: 'thickener',
    safety: 'safe',
    safetyText: '较安全',
    usage: '凝胶 / 增稠',
    foods: ['牛奶布丁', '冰淇淋', '果冻', '加工肉'],
    intro: '卡拉胶提取自红藻类海藻，是天然来源的增稠凝胶剂。',
    adiability: 'ADI 0–75 mg/kg 体重',
    note: '食品级卡拉胶在规定用量下安全。注意区分“食品级”与“降解型卡拉胶”（后者在实验研究中存在争议，不用于食品）。'
  },
  {
    id: 'pectin',
    name: '果胶',
    en: 'Pectin',
    ins: '440',
    category: 'thickener',
    safety: 'safe',
    safetyText: '天然来源',
    usage: '凝胶 / 补充膳食纤维',
    foods: ['果酱', '酸奶', '果冻'],
    intro: '果胶天然存在于水果细胞壁中，是制作果酱的“灵魂”成分，也是膳食纤维的一种。',
    adiability: '无需规定 ADI',
    note: '属于“清洁标签”趋势下备受青睐的天然添加剂。'
  },
  {
    id: 'cmc',
    name: '羧甲基纤维素钠',
    en: 'Sodium Carboxymethyl Cellulose',
    ins: '466',
    category: 'thickener',
    safety: 'safe',
    safetyText: '较安全',
    usage: '增稠 / 防止分层',
    foods: ['酸奶', '冰淇淋', '植物蛋白饮料'],
    intro: 'CMC 是纤维素经化学改性得到的水溶性增稠剂，能让饮料中的颗粒悬浮、防止分层沉淀。',
    adiability: 'ADI 0–25 mg/kg 体重',
    note: '在规定用量下安全性良好，是酸奶和植物奶中防止“分层”的常见成分。'
  },
  {
    id: 'lecithin',
    name: '大豆卵磷脂',
    en: 'Soy Lecithin',
    ins: '322',
    category: 'emulsifier',
    safety: 'safe',
    safetyText: '友好',
    allergens: ['soy'],
    usage: '乳化油与水',
    foods: ['巧克力', '人造黄油', '烘焙食品', '饮料'],
    intro: '卵磷脂是天然存在的磷脂类物质，能让油和水“和平共处”，是巧克力顺滑口感的关键。',
    adiability: '无需规定 ADI',
    note: '大豆来源，对大豆严重过敏者需注意。一般人群安全性良好。'
  },
  {
    id: 'monoglyceride',
    name: '单硬脂酸甘油酯',
    en: 'Mono and Diglycerides',
    ins: '471',
    category: 'emulsifier',
    safety: 'safe',
    safetyText: '较安全',
    usage: '乳化 / 延缓淀粉老化',
    foods: ['面包', '蛋糕', '人造奶油', '冰淇淋'],
    intro: '单甘酯是最常用的食品乳化剂之一，能改善面制品组织结构、延缓淀粉老化。',
    adiability: '无需规定 ADI',
    note: '让面包保持松软的“幕后功臣”，安全性良好。'
  },
  {
    id: 'bakingpowder',
    name: '碳酸氢钠（小苏打）',
    en: 'Sodium Bicarbonate',
    ins: '500',
    category: 'leavening',
    safety: 'safe',
    safetyText: '友好',
    usage: '受热产气使面食蓬松',
    foods: ['馒头', '面包', '饼干', '糕点'],
    intro: '碳酸氢钠就是家里的小苏打，加热后释放二氧化碳使面食蓬松，是最古老的膨松剂之一。',
    adiability: '无需规定 ADI',
    note: '安全性极高，家庭烘焙也常用。'
  },
  {
    id: 'aluminum',
    name: '硫酸铝钾（明矾）',
    en: 'Aluminum Potassium Sulfate',
    ins: '523',
    category: 'leavening',
    safety: 'alert',
    safetyText: '含铝需控制',
    caution: '控制铝摄入',
    usage: '受热产气使面食蓬松',
    foods: ['油条', '炸油糕', '粉丝', '海蜇'],
    intro: '明矾是传统膨松剂，含铝。我国已严格限制铝在食品中的残留量，并推广“无铝膨松剂”替代。',
    adiability: '铝的每周耐受摄入量 2 mg/kg 体重（JECFA）',
    note: '长期过量摄入铝可能对神经系统和骨骼健康不利。建议少吃街边油炸面食，购买时留意“无铝”标识。'
  },
  {
    id: 'citric',
    name: '柠檬酸',
    en: 'Citric Acid',
    ins: '330',
    category: 'acidity',
    safety: 'safe',
    safetyText: '友好',
    usage: '调节酸度',
    foods: ['饮料', '糖果', '罐头', '果酱'],
    intro: '柠檬酸天然存在于柑橘类水果中，是食品中最常用的酸味剂和螯合剂。',
    adiability: '无需规定 ADI',
    note: '安全性极高，还能帮助抗氧化剂发挥更好效果。'
  },
  {
    id: 'malic',
    name: '苹果酸',
    en: 'Malic Acid',
    ins: '296',
    category: 'acidity',
    safety: 'safe',
    safetyText: '友好',
    usage: '调节酸度 / 柔和酸味',
    foods: ['果汁', '饮料', '糖果'],
    intro: '苹果酸最初从苹果中提取，酸味柔和持久，常与柠檬酸复配使用。',
    adiability: '无需规定 ADI',
    note: '安全性良好，带来清爽的酸味体验。'
  },
  {
    id: 'phosphate',
    name: '三聚磷酸钠',
    en: 'Sodium Tripolyphosphate',
    ins: '451',
    category: 'humectant',
    safety: 'caution',
    safetyText: '需留意总量',
    caution: '肾病人群控制',
    usage: '保水 / 改善嫩度',
    foods: ['火腿肠', '速冻虾仁', '肉丸', '方便面'],
    intro: '磷酸盐能提高肉的持水性，让加工肉制品更嫩、出品率更高，也能防止速冻水产表面失水。',
    adiability: 'ADI 0–70 mg/kg 体重（以磷计，JECFA）',
    note: '单看一种食品的磷酸盐并不可怕，问题在于加工食品吃得多时“总量叠加”。肾功能不全者需要严格控制磷摄入。'
  },
  {
    id: 'msg',
    name: '谷氨酸钠（味精）',
    en: 'Monosodium Glutamate',
    ins: '621',
    category: 'flavor',
    safety: 'safe',
    safetyText: '较安全',
    usage: '提鲜 / 增强风味',
    foods: ['方便面', '调味料', '膨化食品', '酱料'],
    intro: '谷氨酸钠就是味精的主要成分，鲜味来自谷氨酸——它天然存在于番茄、海带、奶酪中。',
    adiability: '无需规定 ADI（JECFA）',
    note: '所谓“中餐馆综合征”始终缺乏严谨证据。正常食用安全，但婴幼儿食品不建议添加，且它常与高钠同时出现，控钠才是重点。'
  },
  {
    id: 'tocopherol',
    name: '维生素E（生育酚）',
    en: 'Tocopherol',
    ins: '307',
    category: 'antioxidant',
    safety: 'safe',
    safetyText: '友好',
    usage: '抗氧化 / 营养强化',
    foods: ['食用油', '坚果制品', '方便面', '饮料'],
    intro: '维生素 E 即生育酚，既是人体必需营养素，也是最常用的天然抗氧化剂之一，能延缓油脂氧化酸败。',
    adiability: '无需规定 ADI',
    note: '属于营养与抗氧化双重身份的添加剂。油炸面饼、坚果类食品里常见，用来防止油脂哈喇味。'
  },
  {
    id: 'paprika',
    name: '辣椒红',
    en: 'Paprika Red',
    ins: '160c',
    category: 'colorant',
    safety: 'safe',
    safetyText: '天然来源',
    usage: '着红橙色',
    foods: ['调味料', '肉制品', '方便面', '酱料'],
    intro: '辣椒红从辣椒中提取，属于天然着色剂，能给出稳定的红橙色调，微量带入的辣椒素几乎可以忽略。',
    adiability: 'ADI 0–5 mg/kg 体重（JECFA，以辣椒红素计）',
    note: '天然色素，安全性良好。它不会让食品变辣——辣味来自辣椒素，与色素是两回事。'
  },
  {
    id: 'phosphoric',
    name: '磷酸',
    en: 'Phosphoric Acid',
    ins: '338',
    category: 'acidity',
    safety: 'caution',
    safetyText: '需留意总量',
    caution: '可乐少喝 / 关注磷摄入',
    usage: '调节酸度 / 提供酸味',
    foods: ['可乐', '碳酸饮料', '果味饮料'],
    intro: '磷酸是可乐类饮料的关键酸味来源，也是可乐区别于其他碳酸饮料的风味基础之一。',
    adiability: 'ADI 0–70 mg/kg 体重（以磷计，JECFA）',
    note: '单瓶可乐的磷不足为虑，但长期用含磷饮料替代饮水会挤占钙的摄入。肾功能不全者需严格控磷。'
  },
  {
    id: 'potassiumcarbonate',
    name: '碳酸钾',
    en: 'Potassium Carbonate',
    ins: '501',
    category: 'acidity',
    safety: 'safe',
    safetyText: '较安全',
    usage: '调节酸度 / 让面条筋道',
    foods: ['方便面', '生湿面制品', '拉面'],
    intro: '碳酸钾在面制品中用来调节酸碱度，让面条更筋道、更耐煮，是拉面里碱水的主要成分之一。',
    adiability: '无需规定 ADI',
    note: '安全性良好。它带来的碱性正是面条弹牙口感的来源，也会让面汤略带碱味。'
  }
];

// 示例标签数据：categoryId + 每 100 g(mL) 营养成分，用于一键填充
const SAMPLE_LABELS = [
  {
    id: 'sample1',
    name: '某品牌碳酸饮料',
    type: '饮料',
    categoryId: 'drink',
    basis: '每 100 mL',
    text: '配料：水、果葡糖浆、白砂糖、二氧化碳、焦糖色、磷酸、咖啡因、山梨酸钾、阿斯巴甜、柠檬酸、香精。',
    nutrition: { energy: 180, protein: 0, fat: 0, carb: 10.6, sugar: 10.6, sodium: 12, fiber: 0 }
  },
  {
    id: 'sample2',
    name: '某品牌切片面包',
    type: '烘焙面点',
    categoryId: 'bakery',
    basis: '每 100 g',
    text: '配料：小麦粉、水、白砂糖、酵母、食用盐、大豆卵磷脂、单硬脂酸甘油酯、黄原胶、抗坏血酸、丙酸钙。',
    nutrition: { energy: 1100, protein: 8.2, fat: 4.5, carb: 48, sugar: 6, sodium: 380, fiber: 2.6 }
  },
  {
    id: 'sample3',
    name: '某品牌火腿肠',
    type: '肉制品',
    categoryId: 'meat',
    basis: '每 100 g',
    text: '配料：猪肉、鸡肉、水、食用盐、白砂糖、亚硝酸钠、山梨酸钾、卡拉胶、大豆蛋白、香辛料、三聚磷酸钠。',
    nutrition: { energy: 1000, protein: 12, fat: 18, carb: 6, sugar: 3, sodium: 900, fiber: 0 }
  },
  {
    id: 'sample4',
    name: '某品牌无糖口香糖',
    type: '零食糖果',
    categoryId: 'snack',
    basis: '每 100 g',
    text: '配料：木糖醇、山梨糖醇、胶基、麦芽糊精、阿拉伯胶、柠檬黄、二氧化钛、薄荷香精、阿斯巴甜。',
    nutrition: { energy: 720, protein: 0, fat: 0, carb: 45, sugar: 0, sodium: 0, fiber: 0 }
  },
  {
    id: 'sample5',
    name: '某品牌果味酸奶',
    type: '乳制品',
    categoryId: 'dairy',
    basis: '每 100 g',
    text: '配料：生牛乳、白砂糖、水、全脂奶粉、果胶、羧甲基纤维素钠、三氯蔗糖、柠檬黄、日落黄、乳酸菌、食用香精。',
    nutrition: { energy: 380, protein: 2.8, fat: 2.5, carb: 12, sugar: 11, sodium: 45, fiber: 0 }
  },
  {
    id: 'sample6',
    name: '某品牌红烧牛肉面',
    type: '方便速食',
    categoryId: 'instant',
    basis: '每 100 g',
    text: '配料：小麦粉、棕榈油、食用盐、谷氨酸钠、白砂糖、酱油、三聚磷酸钠、碳酸钾、维生素E、香辛料、脱水牛肉粒、辣椒红。',
    nutrition: { energy: 1900, protein: 9, fat: 18, carb: 60, sugar: 4, sodium: 1800, fiber: 1.2 }
  }
];

// AI 问答知识条目
const QA_KNOWLEDGE = [
  {
    keywords: ['添加剂有害吗', '添加剂安全吗', '添加剂是不是有害', '食品安全', '有害吗', '添加剂有毒', '添加剂能不能吃'],
    question: '食品添加剂都有害吗？',
    answer: '不是的。食品添加剂在**批准使用的范围和剂量内**是安全的，它们要经过严格的毒理学评估才被允许使用。真正需要警惕的是：①超范围超限量使用；②非法添加物（如三聚氰胺、苏丹红，它们根本不是食品添加剂）；③长期大量食用高度加工食品。建议看配料表、控制加工食品摄入频率，而不是一味恐惧添加剂。'
  },
  {
    keywords: ['配料表', '怎么看', '配料表顺序', '怎么看配料表'],
    question: '看食品标签时应该注意什么？',
    answer: '重点看三处：①**配料表**：按含量从高到低排列，前三位基本决定了食品的主要成分；②**营养成分表**：关注能量、脂肪、钠、糖的 NRV%；③**生产日期和保质期**。配料表越短通常意味着加工程度越低，但也不绝对。建议优先选择配料表简单、钠和糖含量低的产品。'
  },
  {
    keywords: ['亚硝酸盐', '亚硝酸钠', '火腿肠', '培根', '加工肉'],
    question: '亚硝酸盐为什么用在肉制品里？',
    answer: '亚硝酸盐有三个作用：护色（让肉保持粉红色）、防腐（尤其抑制肉毒杆菌）、增味。它确实是管理最严格的添加剂之一，因为过量有急性毒性。但正规产品添加量受到严格限制（残留量通常 ≤30mg/kg）。建议：控制加工肉制品食用频率，多吃新鲜肉类。世界卫生组织下属 IARC 将加工肉制品列为 1 类致癌物，主要是基于长期大量食用的流行病学证据，偶尔吃不必过度担心。'
  },
  {
    keywords: ['无糖', '代糖', '甜味剂', '阿斯巴甜', '三氯蔗糖', '木糖醇', '甜菊糖'],
    question: '无糖饮料里的甜味剂安全吗？',
    answer: '目前主流甜味剂（三氯蔗糖、阿斯巴甜、甜菊糖苷、木糖醇等）在规定的每日允许摄入量（ADI）范围内是安全的。需要注意：①阿斯巴甜不适合苯丙酮尿症患者；②木糖醇对狗有剧毒；③部分人大量摄入糖醇可能腹胀腹泻。另外，“无糖”不等于“健康”——还要看整体营养构成。'
  },
  {
    keywords: ['色素', '着色剂', '柠檬黄', '日落黄', '儿童', '多动'],
    question: '人工色素会影响儿童健康吗？',
    answer: '部分研究提示，某些合成色素（如柠檬黄、日落黄）与防腐剂苯甲酸钠复配时，可能与儿童注意力不集中、多动行为存在关联。欧盟已要求含这些色素的食品标注“可能对儿童活动及注意力产生不良影响”的警示语。建议：儿童少吃颜色过分鲜艳的糖果饮料，优先选择天然着色（如胡萝卜素、花青素）的产品。'
  },
  {
    keywords: ['保质期', '过期', '保存', '贮存'],
    question: '保质期过了还能吃吗？',
    answer: '保质期是厂家对产品品质的承诺期限，不是绝对的“安全分界线”。过期食品不一定立即变质，但风味、质地、营养可能下降，且存在微生物风险，建议不要食用。另外要注意：保质期依赖正确的贮存条件（冷藏、避光、干燥等），如果贮存不当，即使在保质期内也可能提前变质。'
  },
  {
    keywords: ['清洁标签', '天然添加剂', '配料表短'],
    question: '什么是“清洁标签”？',
    answer: '清洁标签（Clean Label）是食品行业的一种趋势，指消费者倾向于选择配料表简短、成分可识别、添加剂天然来源的产品。比如用果胶代替明胶、用甜菊糖代替阿斯巴甜。但要注意：配料表短不等于更安全，天然也不等于绝对无害——关键还是看具体成分和使用量。'
  },
  {
    keywords: ['非法添加物', '三聚氰胺', '苏丹红', '区别'],
    question: '非法添加物和食品添加剂有什么区别？',
    answer: '这是两个完全不同的概念。**食品添加剂**是法律法规允许使用的、经过安全评估的物质（如山梨酸钾、维生素C）；**非法添加物**是根本不允许加到食品里的物质（如三聚氰胺、苏丹红、工业明胶）。很多食品安全事件被误传为“添加剂有害”，其实是非法添加物作祟。学会区分这两者，是理性看待食品安全的第一步。'
  },
  {
    keywords: ['nrv', '营养素参考值', '每日参考', '百分比'],
    question: '营养成分表里的 NRV% 是什么意思？',
    answer: 'NRV% 指这份食品中某营养素占**每日推荐摄入量**的比例。比如钠的 NRV 是 2000 mg，某食品每 100 g 含钠 600 mg，NRV% 就是 30%。读法建议：①钠、脂肪、添加糖的 NRV% 越高越要谨慎；②蛋白质、膳食纤维的 NRV% 越高越好；③注意它通常按每 100 g 计算，吃完整包要按实际重量换算。'
  },
  {
    keywords: ['红绿灯', '交通灯', '营养评分', '小叶子'],
    question: '营养红绿灯和小叶子评分怎么来的？',
    answer: '红绿灯针对能量、脂肪、糖、钠四项，按每 100 g 的阈值分成低/中/高三档，思路参考了英国 FSA 的前端包装标识。小叶子评分从 5 片叶子起算：每出现一项“偏高”扣分，“适中”少量扣分，蛋白质和膳食纤维充足则适当加分。它是**规则化估算**，用来快速比较同类产品，不等于精确的营养评价。'
  },
  {
    keywords: ['过敏原', '过敏', '致敏'],
    question: '配料表里的过敏原怎么识别？',
    answer: '我国 GB 7718 建议标示八类致敏物质：含麸质谷物、甲壳类、鱼类、蛋类、花生、大豆、乳及乳制品、坚果，另外亚硫酸盐也常需关注。识别时可以抓关键词：小麦粉/面筋→麸质，生牛乳/乳粉/乳清→乳，大豆卵磷脂/酱油→大豆。你可以在本站「我的过敏原」里勾选自己的过敏原，解读时会自动标红提醒——但请记住，标签识别不能替代医生的诊断与建议。'
  }
];

// 每日一贴小知识
const DAILY_TIPS = [
  { tag: '读标签', title: '配料表前三位，决定了一包食品的“本质”', text: '配料按含量从高到低排列。如果白砂糖、果葡糖浆排在前两位，那它本质上就是一份糖。' },
  { tag: '读标签', title: 'NRV% 比绝对值更好用', text: '同样写“钠 600 mg”，配 100 g 和配 30 g 差别巨大。看 NRV% 才知道这一份占了你一天多少额度。' },
  { tag: '控糖', title: '“无糖”不等于“无热量”', text: '无糖只要求糖 ≤0.5 g/100 g，脂肪和淀粉照样能带来不少热量。无糖饼干常常油更多。' },
  { tag: '控盐', title: '1 g 盐 ≈ 400 mg 钠', text: '每日 5 g 盐的建议，换算过来就是 2000 mg 钠。一包方便面的钠常常就接近全天额度。' },
  { tag: '饮料', title: '“果汁饮料”和“果汁”是两种东西', text: '果汁含量 10% 也能叫果汁饮料。想喝真果汁，看配料表第一位是不是浓缩果汁或原果汁。' },
  { tag: '油脂', title: '反式脂肪标“0”不等于完全没有', text: '国标允许每 100 g 低于 0.3 g 时标为 0。配料表里出现“氢化植物油”“起酥油”仍要留意。' },
  { tag: '儿童', title: '颜色越鲜艳，色素往往越多', text: '糖果饮料里那些漂亮的荧光色，多半来自合成色素复配。给孩子选零食，颜色朴素一点更稳妥。' },
  { tag: '储存', title: '保质期建立在贮存条件之上', text: '写着“冷藏保存”的酸奶放在常温下，保质期就不再成立。买回家后的储存方式同样重要。' },
  { tag: '读标签', title: '“零添加”是个营销词，不是安全等级', text: '零添加通常只指某几类添加剂未使用，不代表更安全或更有营养，也可能靠高盐高糖来防腐保鲜。' },
  { tag: '全谷物', title: '“全麦面包”里可能没有多少全麦', text: '看配料表：全麦粉排第一位才算真正的全麦面包；只写“小麦粉 + 麸皮”的是复配出来的颜色。' },
  { tag: '添加剂', title: '添加剂的名字陌生，不代表它危险', text: '抗坏血酸就是维生素C，碳酸氢钠就是小苏打。陌生感来自命名方式，不是毒性。' },
  { tag: '平衡', title: '偶尔吃一次，不必有负罪感', text: '风险评估看的是长期摄入总量。真正影响健康的是一天三顿的日常结构，而不是偶尔一根火腿肠。' }
];

// 食品安全小贴士
const TIPS = [
  {
    icon: 'list',
    title: '先看配料表前三位',
    desc: '配料按含量递减排列，前三位决定食品“本质”。若白砂糖、果葡糖浆排在前面，说明含糖量高。'
  },
  {
    icon: 'gauge',
    title: '关注 NRV% 而非绝对值',
    desc: '营养成分表中的 NRV% 表示占每日推荐摄入量的比例。钠超过 30% NRV 就要留意了。'
  },
  {
    icon: 'salt',
    title: '把钠换算成盐来理解',
    desc: '钠 × 2.5 约等于食盐量。每日 5 g 盐的建议，对应钠摄入不宜超过 2000 mg。'
  },
  {
    icon: 'ban',
    title: '区分添加剂与非法添加物',
    desc: '山梨酸钾、维生素C 是合法添加剂；三聚氰胺、苏丹红是非法添加物，两者不可混为一谈。'
  },
  {
    icon: 'child',
    title: '儿童少吃高色素零食',
    desc: '颜色过分鲜艳的糖果饮料往往含较多人工色素，建议优先选择天然着色的产品。'
  },
  {
    icon: 'shield',
    title: '过敏人群先看致敏物质提示',
    desc: '八类致敏物质需重点关注，配料表中的“小麦粉”“生牛乳”“大豆卵磷脂”都是关键线索。'
  }
];

// 风险等级说明（配色统一到实验室色板，深色仅用于文字以保证对比度）
const RISK_LEVELS = {
  safe: { label: '良好', color: '#3A7D44', text: '#2C5F33', bg: '#E8F3EC', icon: 'check' },
  caution: { label: '留意', color: '#C08A2E', text: '#8A6220', bg: '#FBF6EC', icon: 'alert' },
  alert: { label: '关注', color: '#B4483F', text: '#9A3B33', bg: '#FAF0EE', icon: 'alertCircle' },
  unknown: { label: '未知', color: '#8A9A90', text: '#5F6F65', bg: '#F2F6F8', icon: 'question' }
};
