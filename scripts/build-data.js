import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { fetchJsonStrict } from './lib/fetcher.js';
import { createI18nResolver } from './lib/i18n-resolver.js';
import { buildPlanetsAndNodes } from './builders/planets.js';
import { buildRelics } from './builders/relics.js';
import { buildWarframes } from './builders/warframes.js';
import { buildWeapons } from './builders/weapons.js';
import { buildKnowledgeGraph } from './builders/graph.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');

const SOURCES = {
  exportRegions: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportRegions.json',
  exportResources: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportResources.json',
  exportRecipes: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportRecipes.json',
  exportWarframes: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportWarframes.json',
  exportWeapons: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportWeapons.json',
  dictTc: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/dict.tc.json',
  dictEn: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/dict.en.json',
  solNodes: 'https://raw.githubusercontent.com/wfcd/warframe-worldstate-data/master/data/solNodes.json',
  dropData: 'https://raw.githubusercontent.com/wfcd/warframe-drop-data/master/data/all.json',
  wfcdRelics: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Relics.json',
  wfcdWarframes: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Warframes.json',
  wfcdPrimary: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Primary.json',
  wfcdSecondary: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Secondary.json',
  wfcdMelee: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Melee.json',
};

async function main() {
  const force = process.argv.includes('--force');
  console.log('🚀 [1/6] 啟動 Warframe Codex 純 ID 圖譜建置管線...');

  const overridesText = fs.readFileSync(path.join(__dirname, 'config/i18n-overrides.json'), 'utf8');
  const starchartMetaText = fs.readFileSync(path.join(__dirname, 'config/starchart-meta.json'), 'utf8');
  const overrides = JSON.parse(overridesText);
  const starchartMeta = JSON.parse(starchartMetaText);

  const entries = Object.entries(SOURCES);
  const fetchedEntries = await Promise.all(
    entries.map(async ([key, url]) => {
      const res = await fetchJsonStrict(url);
      return [key, res];
    })
  );
  const fetched = Object.fromEntries(fetchedEntries);

  console.log('🛡️ [2/6] 計算完整上游與設定檔指紋...');
  const hash = crypto.createHash('md5');
  hash.update(overridesText);
  hash.update(starchartMetaText);
  for (const [key] of entries) {
    hash.update(key);
    hash.update(fetched[key].text);
  }
  const sourceHash = hash.digest('hex');

  const manifestPath = path.join(DATA_DIR, 'manifest.json');
  if (!force && fs.existsSync(manifestPath)) {
    try {
      const prev = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      if (prev.sourceHash === sourceHash) {
        console.log(`✅ 所有上游與設定檔指紋未變動 (${sourceHash.slice(0, 8)})，跳過重建。`);
        return;
      }
    } catch {
      // Rebuild if manifest unreadable
    }
  }

  console.log('🔤 [3/6] 初始化兩層純 ID 翻譯引擎 (Public Export Plus + Overrides)...');
  const i18n = createI18nResolver({
    dictTc: fetched.dictTc.data,
    dictEn: fetched.dictEn.data,
    exportResources: fetched.exportResources.data,
    exportWarframes: fetched.exportWarframes.data,
    exportWeapons: fetched.exportWeapons.data,
    exportRecipes: fetched.exportRecipes.data,
    overrides,
  });

  console.log('🌌 [4/6] 建置星域、節點、遺物、戰甲與武器純 ID 索引...');
  const planetsRes = buildPlanetsAndNodes({
    exportRegions: fetched.exportRegions.data,
    solNodes: fetched.solNodes.data,
    dropData: fetched.dropData.data,
    exportResources: fetched.exportResources.data,
    starchartMeta,
    i18n,
  });

  const relicsRes = buildRelics({
    dropData: fetched.dropData.data,
    wfcdRelics: fetched.wfcdRelics.data,
    i18n,
  });

  const warframesRes = buildWarframes({
    wfcdWarframes: fetched.wfcdWarframes.data,
    exportWarframes: fetched.exportWarframes.data,
    exportRecipes: fetched.exportRecipes.data,
    relicIndex: relicsRes.relicIndex,
    i18n,
  });

  const weaponsRes = buildWeapons({
    wfcdPrimary: fetched.wfcdPrimary.data,
    wfcdSecondary: fetched.wfcdSecondary.data,
    wfcdMelee: fetched.wfcdMelee.data,
    relicIndex: relicsRes.relicIndex,
    i18n,
  });

  console.log('🕸️ [5/6] 建置跨物件雙向關聯圖譜 (Knowledge Graph)...');
  const graphRes = buildKnowledgeGraph({
    planetIndex: planetsRes.planetIndex,
    nodeIndex: planetsRes.nodeIndex,
    junctionLinks: planetsRes.junctionLinks,
    discoveredResources: planetsRes.discoveredResources,
    relicIndex: relicsRes.relicIndex,
    warframesIndex: warframesRes.warframesIndex,
    weaponsIndex: weaponsRes.weaponsIndex,
    i18n,
  });

  console.log('📦 [6/6] 寫出本地靜態資料庫至 data/...');
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  const writeCompactJson = (fileName, obj) => {
    fs.writeFileSync(path.join(DATA_DIR, fileName), JSON.stringify(obj));
  };

  writeCompactJson('planetIndex.json', {
    planets: planetsRes.planetIndex,
    junctionLinks: planetsRes.junctionLinks,
  });
  writeCompactJson('nodeIndex.json', planetsRes.nodeIndex);
  writeCompactJson('relicIndex.json', relicsRes.relicIndex);
  writeCompactJson('warframesIndex.json', warframesRes.warframesIndex);
  writeCompactJson('weaponsIndex.json', weaponsRes.weaponsIndex);
  writeCompactJson('itemsIndex.json', graphRes.itemsIndex);
  writeCompactJson('graphIndex.json', graphRes.graphIndex);
  writeCompactJson('searchIndex.json', graphRes.searchIndex);

  const missingReport = i18n.getMissingReport();
  const manifest = {
    version: sourceHash.slice(0, 12),
    sourceHash,
    generatedAt: new Date().toISOString(),
    stats: {
      ...planetsRes.stats,
      ...relicsRes.stats,
      ...warframesRes.stats,
      ...weaponsRes.stats,
      ...graphRes.stats,
      missingTranslations: missingReport.length,
    },
  };
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

  console.log('\n🎉 建置完成！統計摘要：');
  console.table(manifest.stats);

  if (missingReport.length > 0) {
    console.log(`\n📝 發現 ${missingReport.length} 筆待補翻譯（可於 scripts/config/i18n-overrides.json 補齊，僅顯示前 15 筆）：`);
    missingReport.slice(0, 15).forEach((m) => {
      console.log(`   - [${m.category}] ${m.key} (EN: ${m.enHint})`);
    });
  }
}

main().catch((err) => {
  console.error('❌ 建置中止（未覆寫既有資料庫）：', err);
  process.exit(1);
});
