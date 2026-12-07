// 从 Baka V2 provider  manifest 生成官方订阅清单与页面展示目录。
// 官方订阅格式: { plugins: [{ id, name, author, version, url }] }
// 页面展示格式: baka-catalog.json（保留分类、能力、音质等扩展字段）
// 用法: node scripts/gen-baka-list.js
// 可选: BAKA_SRC_DIR=/path/to/private/baka-v2 BAKA_PUBLIC_BASE=https://...
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIR = process.env.BAKA_SRC_DIR || path.join(ROOT, 'baka-plugins');
// 稳定入口线路的事实源：scripts/active-proxy.json（rotate-download-proxy.js 切换时更新）
const ACTIVE_HOST = (() => {
  try {
    const { host } = JSON.parse(fs.readFileSync(path.join(__dirname, 'active-proxy.json'), 'utf8'));
    return /^[a-z0-9.-]+\.[a-z]{2,}$/.test(host || '') ? host : '';
  } catch { return ''; }
})();
const PUBLIC_BASE = (process.env.BAKA_PUBLIC_BASE || `https://${ACTIVE_HOST || 'gh.padao.fun'}/https://raw.githubusercontent.com/hebijunge/musicfree-plugins/master/baka-plugins/`).replace(/\/$/, '') + '/';
const CAT_EDM = /电音|舞曲|Mix|黑色音频|172|36dj|dianyinge|hy57|mixdj|spacedj|xxedm|y2002|82dj/i;
const CAT_DJ = /DJ|54dj|73dj|dj6|dj766|djcsj|djkk|djmei|djdjuu|djyule|djyyy|huole|huolongdj|pgdjz|qqdj|bibdj|bobidj|ddddj|djduoduo/i;
const CAT_COMMON = /^org\.hebijunge\.(qq|kuwo|kugou|migu|netease|qishui|bilibili)$/;
const CAT_RADIO = /^org\.hebijunge\.(fanqie-audio|fanqie|lrts|bokantingshu|missevan|qingting|ximalaya|lizhi|neteaseradio|cctv|xiangsheng-pingshu)$/;
const QUAL_RANK = { '64k': 1, '96k': 2, '128k': 3, '192k': 4, '320k': 5, flac: 6, flac24bit: 7, hires: 8, master: 9 };
function topQuality(qualities) {
  let best = '', rank = 0;
  for (const quality of qualities) {
    const next = QUAL_RANK[quality] || 0;
    if (next > rank) { rank = next; best = quality; }
  }
  return best;
}
function categorize(id, name, top) {
  if (CAT_EDM.test(id) || CAT_EDM.test(name) || CAT_DJ.test(id) || CAT_DJ.test(name)) {
    return ['320k', 'flac', '192k', '128k', 'flac24bit', 'hires', 'master'].includes(top) ? 'djhq' : 'dj64';
  }
  if (CAT_COMMON.test(id)) return 'common';
  if (CAT_RADIO.test(id)) return 'radio';
  return 'music';
}

const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.js')).sort();
const subscription = [];
const catalog = [];
for (const file of files) {
  const provider = require(path.join(DIR, file));
  const manifest = provider && provider.manifest;
  if (!manifest || !manifest.id || !manifest.name || !manifest.author || !manifest.version) throw new Error('invalid Baka manifest: ' + file);
  const url = PUBLIC_BASE + encodeURIComponent(file);
  subscription.push({ id: manifest.id, name: manifest.name, author: manifest.author, version: manifest.version, url });
  const supportedQualities = manifest.supportedQualities || [];
  const top = topQuality(supportedQualities);
  catalog.push({
    name: manifest.name,
    version: manifest.version,
    file,
    url,
    id: manifest.id,
    sourceId: manifest.sourceId,
    author: manifest.author,
    capabilities: manifest.capabilities || [],
    supportedSearchType: manifest.supportedSearchType || [],
    supportedQualities,
    category: categorize(manifest.id, manifest.name, top),
    topQuality: top,
  });
}

fs.writeFileSync(path.join(ROOT, 'baka-list.json'), JSON.stringify({ plugins: subscription }, null, 2) + '\n');
fs.writeFileSync(path.join(ROOT, 'baka-catalog.json'), JSON.stringify({ generatedAt: new Date().toISOString(), count: catalog.length, plugins: catalog }, null, 2) + '\n');
console.log('baka-list.json written: ' + subscription.length + ' plugins');
console.log('baka-catalog.json written: ' + catalog.length + ' plugins');

const SUB_CATS = ['common', 'djhq', 'dj64', 'radio', 'music'];
for (const cat of SUB_CATS) {
  const ids = new Set(catalog.filter((item) => item.category === cat).map((item) => item.id));
  const plugins = subscription.filter((item) => ids.has(item.id));
  fs.writeFileSync(path.join(ROOT, `baka-list-${cat}.json`), JSON.stringify({ plugins }, null, 2) + '\n');
}
console.log('Baka 分类订阅清单已生成');
