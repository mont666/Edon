#!/usr/bin/env node
// Google Ads kit, generated from data/products.json and data/site.json so the ads carry exactly the prices, stock
// and terms the pages show (Google disapproves ads whose price or offer differs from the landing page).
//   node tools/ads.mjs  writes  marketing/google-ads.md   settings and copy to paste into the Google Ads web interface
//                       and     marketing/google-ads.csv  the same campaign for Google Ads Editor (Account > Import > From file)
// Stops with an error if any text breaks a Google Ads length limit or rule. Run it again after a price or stock change.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'marketing');
const cfg = JSON.parse(readFileSync(join(ROOT, 'data/site.json'), 'utf8'));
const products = JSON.parse(readFileSync(join(ROOT, 'data/products.json'), 'utf8')).sort((a, b) => a.kw - b.kw || a.price - b.price);
const { domain } = cfg;
if (!domain) throw new Error('ads: data/site.json needs a domain');

const CAMPAIGN = 'Search - Генератори - UA';
const BUDGET = 600;               // UAH a day to start; the owner sets the real figure in Google Ads
const HOURS = ['07:00', '22:00']; // ad schedule, every day
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

// ---------------------------------------------------------------- facts, worded once
const len = s => [...s].length;
const money = n => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ₴`;
const kva = p => String(p.kva).replace('.', ',');
const url = p => `${domain}/generatory/${p.slug}/`;
const inStock = p => p.stock === 'in_stock';
const stockText = p => (inStock(p) ? 'є в наявності' : 'під замовлення');
const sibling = p => products.find(q => q.kw === p.kw && q.sku !== p.sku);
const model = p => (p.sku.startsWith('EDON') ? 'EDON' : `EDON ${p.sku}`);
const plural = (n, one, few, many) => (n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many);
const kws = [...new Set(products.map(p => p.kw))];
const kwList = `${kws.slice(0, -1).join(', ')} і ${kws.at(-1)}`;
const range = `${kws[0]}–${kws.at(-1)}`;
const allInStock = products.every(inStock);
const anyAts = products.some(p => p.ats);
const hours = cfg.hours || '';

const H_COMMON = ['Доставка 0 ₴ по Україні', 'Запуск і навчання на об’єкті', 'Гарантія 12 місяців', 'Оплата без ПДВ або готівкою'];
const H_BRAND = `${cfg.name} — генератори`;
const H_CALL = 'Замовте дзвінок менеджера';
const D_SERVICE = 'Безкоштовна доставка по Україні, запуск на об’єкті й навчання персоналу. Гарантія 12 міс.';
const D_PAY = `Оплата на рахунок без ПДВ або готівкою при запуску.${hours ? ` Дзвоніть: ${hours}.` : ''}`;

// who each model is for, taken from the product texts (a headline: 30 characters at most)
const USE = {
  'GJ-30GF': 'Для ферми, СТО, будмайданчика',
  'EDON-50KW': 'Для магазину, СТО, ферми',
  'EDON-50KW-K': 'Можна ставити біля будівлі',
  'EDON-100KW': 'Для цеху, складу, виробництва',
  'EDON-100KW-K': '75 дБ, можна біля будівлі',
  'EDON-150KW': 'Для готелю, ТЦ, виробництва',
  'EDON-200KW': 'Для складу, заводу, лікарні',
};

// queries about a canopy go to the canopy ad group, not to the open frame of the same power
const CANOPY_WORDS = ['кожух', 'кожуха', 'кожусі', 'кожуху', 'кожухом', 'кожухе', 'шумозахисний', 'шумозахисному',
  'шумозахисним', 'шумозащитный', 'шумозащитном', 'шумоізоляційний', 'шумоизоляционный', 'закритий', 'закрытый',
  'всепогодний', 'всепогодный'];

// ---------------------------------------------------------------- ad groups: one per product page + one general
function productGroup(p) {
  const k = p.kw, sib = sibling(p), canopy = p.body === 'canopy';
  const phrase = canopy
    ? [`генератор ${k} квт у кожусі`, `генератор ${k} квт в кожусі`, `генератор ${k} квт в кожухе`,
      `генератор ${k} квт в шумозахисному кожусі`, `генератор ${k} квт в шумозащитном кожухе`, `генератор ${k} квт шумозахисний`,
      `генератор у кожусі ${k} квт`, `генератор в кожухе ${k} квт`, `генератор ${k} квт закритий`, `генератор ${k} квт закрытый`]
    : [`генератор ${k} квт`, `генератор на ${k} квт`, `дгу ${k} квт`, `електростанція ${k} квт`, `электростанция ${k} квт`,
      ...(/^\d+$/.test(kva(p)) ? [`генератор ${kva(p)} ква`] : [])];
  const exact = canopy
    ? [`генератор ${k} квт у кожусі`, `дизельний генератор ${k} квт у кожусі`]
    : [`генератор ${k} квт`, `дизельний генератор ${k} квт`, `дизельный генератор ${k} квт`];
  const body = len(`${model(p)} ${k} кВт у шумозахисному кожусі, ${kva(p)} кВА, АВР у комплекті. ${money(p.price)}, ${stockText(p)}.`) <= 90
    ? 'у шумозахисному кожусі' : 'у кожусі';
  return {
    name: `Генератор ${k} кВт${sib ? (canopy ? ', кожух' : ', рама') : ''}`,
    url: url(p),
    phrase, exact,
    negatives: !canopy && sib ? CANOPY_WORDS : [],
    negativesPhrase: [],
    headlines: [
      canopy ? `Генератор ${k} кВт у кожусі` : `Генератор ${k} кВт EDON`,
      `Дизельний генератор ${k} кВт`,
      `${money(p.price)}, ${stockText(p)}`,
      ...H_COMMON,
      p.ats ? 'АВР у комплекті' : 'АВР підберемо окремо',
      `${k} кВт / ${kva(p)} кВА, трифазний`,
      sib ? (canopy ? `Відкрита рама: ${money(sib.price)}` : `Є версія у кожусі: ${money(sib.price)}`) : `${p.cylinders}-циліндровий дизель`,
      USE[p.sku],
      H_BRAND, H_CALL, 'Допоможемо з вибором моделі',
    ].filter(Boolean),
    descriptions: [
      `${model(p)} ${k} кВт ${canopy ? body : 'на відкритій рамі'}, ${kva(p)} кВА${p.ats ? ', АВР у комплекті' : ''}. ${money(p.price)}, ${stockText(p)}.`,
      D_SERVICE, D_PAY,
      'Не впевнені в потужності? Порахуйте в калькуляторі або залиште заявку на сайті.',
    ],
    paths: ['генератори', `${k}-кВт${canopy ? '-кожух' : ''}`],
  };
}

const general = {
  name: 'Промислові генератори',
  url: `${domain}/`,
  phrase: ['промисловий генератор', 'промислові генератори', 'промышленный генератор', 'промышленные генераторы',
    'генератор для підприємства', 'генератор для предприятия', 'генератор для бізнесу', 'генератор для бизнеса',
    'генератор для виробництва', 'генератор для производства', 'генератор для цеху', 'генератор для цеха',
    'генератор для ферми', 'генератор для фермы', 'генератор для магазину', 'генератор для магазина',
    'генератор для осбб', 'генератор для котельні', 'генератор для котельной', 'генератор для зерносушарки',
    'дизельна електростанція', 'дизельная электростанция', 'дизельні електростанції', 'дизельные электростанции',
    'дизельна генераторна установка', 'дизельная генераторная установка', 'дгу купити', 'дгу купить',
    'генератор edon', 'генератори edon', 'edon генератор', 'едон генератор'],
  exact: ['промисловий генератор', 'промышленный генератор', 'генератор edon'],
  negatives: [],
  // a query with one of our powers goes to that model's group, not here
  negativesPhrase: [...new Set([...kws.map(k => `${k} квт`), ...products.map(kva).filter(v => /^\d+$/.test(v)).map(v => `${v} ква`)])],
  headlines: [
    `Дизельні генератори ${range} кВт`,
    'Промислові генератори EDON',
    `Від ${money(Math.min(...products.map(p => p.price)))}, ${allInStock ? 'є в наявності' : 'ціни на сайті'}`,
    ...H_COMMON,
    'Калькулятор потужності',
    ...(anyAts ? ['Моделі з АВР у комплекті'] : []),
    ...(products.some(p => p.body === 'canopy') ? ['Відкрита рама або кожух'] : []),
    `${products.length} ${plural(products.length, 'модель', 'моделі', 'моделей')} від ${kws[0]} до ${kws.at(-1)} кВт`,
    'Для цеху, ферми, магазину',
    H_BRAND, H_CALL,
  ],
  descriptions: [
    `EDON ${kwList} кВт на рамі й у кожусі. Ціни на сайті, ${allInStock ? 'усі моделі в наявності' : 'є в наявності'}.`,
    D_SERVICE, D_PAY,
    'Порахуйте потужність у калькуляторі на сайті або залиште заявку — підберемо модель.',
  ],
  paths: ['генератори', `${range.replace('–', '-')}-кВт`],
};

const groups = [...products.map(productGroup), general];

// ---------------------------------------------------------------- campaign negatives
const NEG_BROAD = [
  // used, rent, repair, parts
  'бу', 'вживаний', 'вживані', 'вживаного', 'уживаний', 'подержанный', 'подержанные',
  'оренда', 'оренду', 'аренда', 'аренду', 'прокат', 'напрокат',
  'ремонт', 'ремонту', 'запчастини', 'запчастина', 'запчасти', 'запчасть',
  // other fuels, small and household power
  'бензиновий', 'бензинові', 'бензиновый', 'бензиновые', 'бензин', 'газовий', 'газовый', 'газопоршневий', 'газопоршневой', 'пропан',
  'інверторний', 'инверторный', 'інвертор', 'инвертор', 'портативний', 'портативный', 'побутовий', 'бытовой',
  'сонячна', 'сонячні', 'солнечная', 'солнечные', 'вітрогенератор', 'ветрогенератор', 'вітряк', 'ветряк',
  'зарядна', 'зарядная', 'ecoflow', 'bluetti', 'стабілізатор', 'стабилизатор', 'дбж', 'ибп', 'ups',
  'зварювальний', 'сварочный', 'дачі', 'дачи', 'квартири', 'квартиры',
  // car and tractor alternators
  'автомобільний', 'автомобильный', 'авто', 'ваз', 'трактор', 'трактора', 'вом',
  // other things called "генератор"
  'ідей', 'идей', 'паролів', 'паролей', 'qr', 'назв', 'чисел', 'тексту', 'текста', 'картинок', 'логотипів', 'логотипов',
  'сигналів', 'сигналов', 'частоти', 'частоты', 'імпульсів', 'импульсов', 'озону', 'озона', 'азоту', 'азота',
  'кисню', 'кислорода', 'водню', 'водорода', 'туману', 'тумана', 'тепла', 'тепловий', 'тепловой',
  // research, jobs, free
  'схема', 'схеми', 'своїми', 'своими', 'креслення', 'чертеж', 'принцип', 'реферат', 'вікіпедія', 'википедия',
  'відео', 'видео', 'youtube', 'pdf', 'інструкція', 'инструкция',
  'безкоштовно', 'бесплатно', 'робота', 'работа', 'вакансія', 'вакансии', 'зарплата', 'olx', 'олх',
];
const NEG_PHRASE = ['що таке', 'что такое', 'як працює', 'как работает'];

// ---------------------------------------------------------------- assets
const sitelinks = [
  ...kws.map(k => {
    const same = products.filter(q => q.kw === k), p = same.find(q => q.body === 'open') || same[0];
    return { text: `Генератор ${k} кВт`, d1: `${same.length > 1 ? 'Від ' : ''}${money(p.price)}${p.ats ? ', АВР у комплекті' : ''}`,
      d2: same.length > 1 ? 'Відкрита рама або кожух' : (p.body === 'canopy' ? 'Шумозахисний кожух' : 'Відкрита рама'), url: url(p) };
  }),
  { text: 'Доставка й оплата', d1: 'Доставка 0 ₴ по Україні', d2: 'Рахунок без ПДВ або готівка', url: `${domain}/dostavka-i-oplata/` },
  { text: 'Гарантія й повернення', d1: 'Гарантія 12 місяців', d2: 'Умови обміну й повернення', url: `${domain}/harantiia-ta-povernennia/` },
  { text: 'Контакти', d1: [cfg.city, cfg.street].filter(Boolean).join(', '), d2: hours, url: `${domain}/kontakty/` },
];
const callouts = ['Доставка 0 ₴ по Україні', 'Запуск на об’єкті', 'Навчання персоналу', 'Гарантія 12 місяців',
  ...(allInStock ? ['Генератори в наявності'] : []), 'Оплата без ПДВ', 'Готівка при запуску', hours].filter(Boolean);
const snippets = [
  { header: 'Моделі (Models)', values: kws.map(k => `${k} кВт`) },
  { header: 'Типи (Types)', values: ['Відкрита рама', 'Шумозахисний кожух', ...(anyAts ? ['З АВР у комплекті'] : [])] },
];
const prices = products.map(p => ({
  header: `Генератор ${p.kw} кВт${sibling(p) ? (p.body === 'canopy' ? ', кожух' : ', рама') : ''}`,
  desc: p.ats ? 'АВР у комплекті' : 'Без АВР, ручний запуск', price: p.price, url: url(p),
}));

// ---------------------------------------------------------------- Google Ads limits
const errors = [];
const limit = (what, s, max) => { if (!s || len(s) > max) errors.push(`${what}: "${s}" (${s ? len(s) : 0}/${max})`); };
for (const g of groups) {
  if (g.headlines.length < 3 || g.headlines.length > 15) errors.push(`${g.name}: ${g.headlines.length} headlines (3–15)`);
  if (g.descriptions.length < 2 || g.descriptions.length > 4) errors.push(`${g.name}: ${g.descriptions.length} descriptions (2–4)`);
  if (new Set(g.headlines).size !== g.headlines.length) errors.push(`${g.name}: duplicate headlines`);
  for (const h of g.headlines) { limit(`${g.name} headline`, h, 30); if (h.includes('!')) errors.push(`${g.name}: "!" in headline "${h}"`); }
  for (const d of g.descriptions) limit(`${g.name} description`, d, 90);
  for (const p of g.paths) limit(`${g.name} path`, p, 15);
  for (const k of [...g.phrase, ...g.exact]) if (len(k) > 80 || k.split(' ').length > 10) errors.push(`${g.name}: keyword too long "${k}"`);
}
for (const s of sitelinks) { limit('sitelink', s.text, 25); limit('sitelink line', s.d1, 35); limit('sitelink line', s.d2, 35); }
for (const c of callouts) limit('callout', c, 25);
for (const s of snippets) { for (const v of s.values) limit('snippet value', v, 25); if (s.values.length < 3) errors.push(`snippet ${s.header}: needs 3+ values`); }
for (const p of prices) { limit('price header', p.header, 25); limit('price description', p.desc, 25); }
if (prices.length < 3 || prices.length > 8) errors.push(`price asset: ${prices.length} items (3–8)`);
if (errors.length) { console.error(`ads: fix these before using the ads:\n  ${errors.join('\n  ')}`); process.exit(1); }

// ---------------------------------------------------------------- marketing/google-ads.md
const block = a => ['```', ...a, '```'].join('\n');
const md = [
  `# Google Ads: кампанія «${CAMPAIGN}»`,
  '',
  'Згенеровано командою `node tools/ads.mjs` з `data/products.json` і `data/site.json`: ціни, наявність і умови в оголошеннях',
  'такі самі, як на сайті. Змінили ціну чи наявність — перезапустіть скрипт і оновіть оголошення в Google Ads. Не редагуйте цей файл вручну.',
  '',
  'Те саме для Google Ads Editor: `marketing/google-ads.csv` (Акаунт → Імпорт → З файлу). Кампанія імпортується призупиненою.',
  'Покроковий запуск: `marketing/ZAPUSK.md`.',
  '',
  '## Налаштування кампанії',
  '',
  '| Параметр | Значення |',
  '| --- | --- |',
  '| Мета | Потенційні клієнти |',
  '| Тип | Пошук |',
  '| Мережі | лише пошук Google: зніміть «Пошукові партнери Google» і «Контекстно-медійна мережа» |',
  '| Місцезнаходження | Україна; варіант «Присутність: люди, які перебувають або регулярно бувають у цих місцях» |',
  '| Мови | українська, російська, англійська |',
  `| Бюджет | ${BUDGET} ₴ на день для старту (≈ ${money(BUDGET * 30)} на місяць); точну ціну кліку покаже «Планувальник ключових слів» |`,
  '| Ставки | «Максимальна кількість конверсій» без цільової ціни; після 30+ заявок за 30 днів — «Цільова ціна за конверсію» на рівні фактичної |',
  `| Розклад | щодня ${HOURS[0]}–${HOURS[1]} |`,
  '| Конверсії | «Заявка з сайту» і «Контакт: дзвінок або месенджер» (див. ZAPUSK.md, крок 4) |',
  '| Ротація оголошень | оптимізувати |',
  '',
  '## Мінус-слова кампанії',
  '',
  'Ключові слова → Мінус-слова → «+» → рівень «Кампанія» → вставте весь список.',
  '',
  block([...NEG_BROAD, ...NEG_PHRASE.map(w => `"${w}"`)]),
  '',
  '## Групи оголошень',
  '',
  'У кожній групі: ключові слова вставляйте як є (`"фраза"` — фразова відповідність, `[фраза]` — точна), перший заголовок',
  'закріпіть на позиції 1, решту залиште вільними. Шлях — два поля «Шлях» у відображуваній URL-адресі.',
  ...groups.flatMap(g => [
    '',
    `### ${g.name}`,
    '',
    `Кінцева URL-адреса: ${g.url}  `,
    `Шлях: ${g.paths.join(' / ')}`,
    '',
    'Ключові слова:',
    '',
    block([...g.phrase.map(k => `"${k}"`), ...g.exact.map(k => `[${k}]`)]),
    ...(g.negatives.length ? ['', 'Мінус-слова групи (щоб запити про кожух ішли в групу з кожухом):', '', block(g.negatives)] : []),
    ...(g.negativesPhrase.length ? ['', 'Мінус-слова групи (запити з потужністю наших моделей ідуть у групи цих моделей):', '', block(g.negativesPhrase.map(w => `"${w}"`))] : []),
    '',
    `Заголовки (${g.headlines.length}, до 30 символів; перший — закріпити на позиції 1):`,
    '',
    block(g.headlines),
    '',
    'Описи (до 90 символів):',
    '',
    block(g.descriptions),
  ]),
  '',
  '## Ресурси кампанії',
  '',
  '### Додаткові посилання (sitelinks)',
  '',
  '| Текст | Рядок 1 | Рядок 2 | URL |',
  '| --- | --- | --- | --- |',
  ...sitelinks.map(s => `| ${s.text} | ${s.d1} | ${s.d2} | ${s.url} |`),
  '',
  '### Уточнення (callouts)',
  '',
  block(callouts),
  '',
  '### Структуровані описи',
  '',
  ...snippets.map(s => `- ${s.header}: ${s.values.join(', ')}`),
  '',
  '### Дзвінок',
  '',
  `Номер ${cfg.phoneDisplay || cfg.phone}, країна Україна; показувати ${hours || 'у робочі години'}.`,
  '',
  '### Ціни',
  '',
  'Тип «Рівні продуктів» (Product tiers), валюта UAH, без кваліфікатора (точна ціна).',
  '',
  '| Заголовок | Опис | Ціна | URL |',
  '| --- | --- | --- | --- |',
  ...prices.map(p => `| ${p.header} | ${p.desc} | ${money(p.price)} | ${p.url} |`),
  '',
].join('\n');

// ---------------------------------------------------------------- marketing/google-ads.csv (Google Ads Editor)
const H = Array.from({ length: 15 }, (_, i) => `Headline ${i + 1}`);
const D = Array.from({ length: 4 }, (_, i) => `Description ${i + 1}`);
const COLS = ['Campaign', 'Campaign Type', 'Networks', 'Budget', 'Budget type', 'Bid Strategy Type', 'Languages', 'Ad Schedule',
  'Campaign Status', 'Location', 'Ad Group', 'Ad Group Status', 'Keyword', 'Criterion Type', 'Ad type', 'Final URL', 'Path 1',
  'Path 2', ...H, 'Headline 1 position', ...D, 'Status'];
const rows = [];
const row = o => rows.push(COLS.map(c => o[c] ?? ''));
const C = { Campaign: CAMPAIGN };
row({ ...C, 'Campaign Type': 'Search', Networks: 'Google search', Budget: BUDGET, 'Budget type': 'Daily',
  'Bid Strategy Type': 'Maximize conversions', Languages: 'uk;ru;en',
  'Ad Schedule': DAYS.map(d => `(${d}[${HOURS[0]}-${HOURS[1]}])`).join(';'), 'Campaign Status': 'Paused' });
row({ ...C, Location: 'Ukraine' });
for (const w of NEG_BROAD) row({ ...C, Keyword: w, 'Criterion Type': 'Campaign Negative Broad' });
for (const w of NEG_PHRASE) row({ ...C, Keyword: w, 'Criterion Type': 'Campaign Negative Phrase' });
for (const g of groups) {
  const G = { ...C, 'Ad Group': g.name };
  row({ ...G, 'Ad Group Status': 'Enabled' });
  for (const k of g.phrase) row({ ...G, Keyword: k, 'Criterion Type': 'Phrase' });
  for (const k of g.exact) row({ ...G, Keyword: k, 'Criterion Type': 'Exact' });
  for (const k of g.negatives) row({ ...G, Keyword: k, 'Criterion Type': 'Negative Broad' });
  for (const k of g.negativesPhrase) row({ ...G, Keyword: k, 'Criterion Type': 'Negative Phrase' });
  const ad = { ...G, 'Ad type': 'Responsive search ad', 'Final URL': g.url, 'Path 1': g.paths[0], 'Path 2': g.paths[1],
    'Headline 1 position': '1', Status: 'Enabled' };
  g.headlines.forEach((h, i) => { ad[H[i]] = h; });
  g.descriptions.forEach((d, i) => { ad[D[i]] = d; });
  row(ad);
}
const cell = v => (/[",;\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const csv = `﻿${[COLS, ...rows].map(r => r.map(cell).join(',')).join('\r\n')}\r\n`;

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'google-ads.md'), md);
writeFileSync(join(OUT, 'google-ads.csv'), csv);
const kwCount = groups.reduce((n, g) => n + g.phrase.length + g.exact.length, 0);
console.log(`ads: ${groups.length} ad groups, ${kwCount} keywords, ${NEG_BROAD.length + NEG_PHRASE.length} campaign negatives, ` +
  `${sitelinks.length} sitelinks, ${callouts.length} callouts -> marketing/google-ads.md, marketing/google-ads.csv`);
