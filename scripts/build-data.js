import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { fetchJsonStrict, fetchTextStrict } from './lib/fetcher.js';
import { createI18nResolver } from './lib/i18n-resolver.js';
import { buildPlanetsAndNodes } from './builders/planets.js';
import { buildRelics } from './builders/relics.js';
import { buildWarframes } from './builders/warframes.js';
import { buildWeapons } from './builders/weapons.js';
import { buildModsAndArcanes } from './builders/mods.js';
import { buildEnemies } from './builders/enemies.js';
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
  exportUpgrades: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportUpgrades.json',
  exportEnemies: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportEnemies.json',
  exportFactions: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportFactions.json',
  exportMissionTypes: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/ExportMissionTypes.json',
  dictTc: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/dict.tc.json',
  dictEn: 'https://raw.githubusercontent.com/calamity-inc/warframe-public-export-plus/master/dict.en.json',
  solNodes: 'https://raw.githubusercontent.com/wfcd/warframe-worldstate-data/master/data/solNodes.json',
  dropData: 'https://raw.githubusercontent.com/wfcd/warframe-drop-data/master/data/all.json',
  wfcdRelics: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Relics.json',
  wfcdWarframes: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Warframes.json',
  wfcdPrimary: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Primary.json',
  wfcdSecondary: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Secondary.json',
  wfcdMelee: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Melee.json',
  wfcdMods: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Mods.json',
  wfcdArcanes: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Arcanes.json',
  wfcdEnemies: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/Enemy.json',
  wfcdI18nTc: 'https://raw.githubusercontent.com/wfcd/warframe-items/master/data/json/i18n/tc.json',
};

const WIKI_ENEMY_PARTITIONS = [
  'grineer',
  'corpus',
  'infestation',
  'orokin',
  'sentient',
  'stalker',
  'narmer',
  'themurmur',
  'techrot',
  'scaldra',
  'anarchs',
  'unaffiliated',
];

async function main() {
  const force = process.argv.includes('--force');
  console.log('🚀 [1/6] 啟動 Warframe Codex 純 ID 圖譜建置管線...');

  const overridesText = fs.readFileSync(path.join(__dirname, 'config/i18n-overrides.json'), 'utf8');
  const starchartMetaText = fs.readFileSync(path.join(__dirname, 'config/starchart-meta.json'), 'utf8');
  const changelogManualText = fs.readFileSync(path.join(__dirname, 'config/changelog-manual.json'), 'utf8');
  const overrides = JSON.parse(overridesText);
  const starchartMeta = JSON.parse(starchartMetaText);

  const entries = Object.entries(SOURCES);
  const [fetchedEntries, wikiEnemyTexts] = await Promise.all([
    Promise.all(
      entries.map(async ([key, url]) => {
        const res = await fetchJsonStrict(url);
        return [key, res];
      })
    ),
    Promise.all(
      WIKI_ENEMY_PARTITIONS.map(async (part) => {
        const url = `https://wiki.warframe.com/w/Module:Enemies/data/${part}?action=raw`;
        try {
          const res = await fetchTextStrict(url, { retries: 1, timeoutMs: 20000 });
          return res.text;
        } catch (err) {
          console.warn(`⚠️ 官方 Wiki 敵人出沒分檔 (${part}) 暫時無法存取，略過：${err.message}`);
          return '';
        }
      })
    ),
  ]);
  const fetched = Object.fromEntries(fetchedEntries);

  console.log('🛡️ [2/6] 計算完整上游與設定檔指紋...');
  const hash = crypto.createHash('md5');
  hash.update(overridesText);
  hash.update(starchartMetaText);
  hash.update(changelogManualText);
  for (const [key] of entries) {
    hash.update(key);
    hash.update(fetched[key].text);
  }
  for (const txt of wikiEnemyTexts) {
    hash.update(txt);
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
    exportFactions: fetched.exportFactions.data,
    exportMissionTypes: fetched.exportMissionTypes.data,
    overrides,
  });

  console.log('🌌 [4/6] 建置星域、節點、遺物、戰甲、武器、MOD、賦能與敵人純 ID 索引...');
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
    exportWeapons: fetched.exportWeapons.data,
    relicIndex: relicsRes.relicIndex,
    i18n,
  });

  const modsRes = buildModsAndArcanes({
    wfcdMods: fetched.wfcdMods.data,
    wfcdArcanes: fetched.wfcdArcanes.data,
    wfcdI18nTc: fetched.wfcdI18nTc.data,
    exportUpgrades: fetched.exportUpgrades.data,
    i18n,
  });

  const enemiesRes = buildEnemies({
    exportEnemies: fetched.exportEnemies.data,
    wfcdEnemies: fetched.wfcdEnemies.data,
    dropData: fetched.dropData.data,
    wikiEnemyTexts,
    planetIndex: planetsRes.planetIndex,
    nodeIndex: planetsRes.nodeIndex,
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
    modsIndex: modsRes.modsIndex,
    arcanesIndex: modsRes.arcanesIndex,
    enemiesIndex: enemiesRes.enemiesIndex,
    i18n,
  });

  console.log('📦 [6/6] 寫出本地靜態資料庫與自動更新日誌至 data/...');
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

  // Detect official upstream additions by diffing against previous local data/ snapshot
  const readPrevJson = (fileName) => {
    const p = path.join(DATA_DIR, fileName);
    if (!fs.existsSync(p)) return null;
    try {
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    } catch {
      return null;
    }
  };

  const prevWarframes = readPrevJson('warframesIndex.json');
  const prevWeapons = readPrevJson('weaponsIndex.json');
  const prevRelics = readPrevJson('relicIndex.json');
  const prevPlanets = readPrevJson('planetIndex.json')?.planets || null;
  const prevChangelog = readPrevJson('changelog.json') || [];

  const manualChangelog = JSON.parse(fs.readFileSync(path.join(__dirname, 'config/changelog-manual.json'), 'utf8'));
  const autoEntries = prevChangelog.filter((e) => e && e.autoGenerated);

  if (prevWarframes && prevWeapons && prevRelics) {
    const diffNames = (prevObj, nextObj) => {
      const prevNames = new Set(Object.values(prevObj).map((x) => (x.nameEn || x.id || '').toLowerCase()));
      return Object.values(nextObj)
        .filter((x) => !prevNames.has((x.nameEn || x.id || '').toLowerCase()))
        .map((x) => x.nameTc || x.nameEn);
    };

    const addedWfs = diffNames(prevWarframes, warframesRes.warframesIndex);
    const addedWpns = diffNames(prevWeapons, weaponsRes.weaponsIndex);
    const addedRelics = diffNames(prevRelics, relicsRes.relicIndex);
    const addedPlanets = prevPlanets ? diffNames(prevPlanets, planetsRes.planetIndex) : [];

    // Also detect pending Primes that graduated to full official stats/artwork!
    const graduated = [];
    for (const [uid, prevWf] of Object.entries(prevWarframes)) {
      if (!prevWf.pendingStats) continue;
      const nowOfficial = Object.values(warframesRes.warframesIndex).find(
        (w) => !w.pendingStats && w.nameEn.toLowerCase() === prevWf.nameEn.toLowerCase()
      );
      if (nowOfficial) graduated.push(`${nowOfficial.nameTc}（官方圖片與完整數值已補齊）`);
    }
    for (const [uid, prevWpn] of Object.entries(prevWeapons)) {
      if (!prevWpn.pendingStats) continue;
      const nowOfficial = Object.values(weaponsRes.weaponsIndex).find(
        (w) => !w.pendingStats && w.nameEn.toLowerCase() === prevWpn.nameEn.toLowerCase()
      );
      if (nowOfficial) graduated.push(`${nowOfficial.nameTc}（官方圖片與完整數值已補齊）`);
    }

    const autoItems = [];
    if (addedWfs.length) autoItems.push(`新增戰甲 (${addedWfs.length})：${addedWfs.slice(0, 8).join('、')}${addedWfs.length > 8 ? ' 等' : ''}`);
    if (addedWpns.length) autoItems.push(`新增武器 (${addedWpns.length})：${addedWpns.slice(0, 8).join('、')}${addedWpns.length > 8 ? ' 等' : ''}`);
    if (addedRelics.length) autoItems.push(`新增虛空遺物 (${addedRelics.length})：${addedRelics.slice(0, 8).join('、')}${addedRelics.length > 8 ? ' 等' : ''}`);
    if (addedPlanets.length) autoItems.push(`新增星域 (${addedPlanets.length})：${addedPlanets.join('、')}`);
    if (graduated.length) autoItems.push(`官方完整資料同步：${graduated.join('、')}`);

    if (autoItems.length > 0) {
      const today = new Date().toISOString().slice(0, 10);
      autoEntries.unshift({
        id: `auto-official-${today}-${sourceHash.slice(0, 6)}`,
        date: today,
        category: 'official',
        autoGenerated: true,
        title: `官方資料庫自動同步（${today}）`,
        summary: '每週自動建置偵測到官方遊戲資料新增或補齊項目。',
        items: autoItems,
      });
    }
  }

  // Merge auto-detected official updates + curated manual entries (deduped by id, newest first)
  const mergedMap = new Map();
  for (const entry of [...autoEntries, ...manualChangelog]) {
    if (entry?.id && !mergedMap.has(entry.id)) mergedMap.set(entry.id, entry);
  }
  const finalChangelog = Array.from(mergedMap.values()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));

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
  writeCompactJson('modsIndex.json', modsRes.modsIndex);
  writeCompactJson('arcanesIndex.json', modsRes.arcanesIndex);
  writeCompactJson('enemiesIndex.json', enemiesRes.enemiesIndex);
  writeCompactJson('itemsIndex.json', graphRes.itemsIndex);
  writeCompactJson('graphIndex.json', graphRes.graphIndex);
  writeCompactJson('searchIndex.json', graphRes.searchIndex);
  fs.writeFileSync(path.join(DATA_DIR, 'changelog.json'), JSON.stringify(finalChangelog, null, 2));

  const missingReport = i18n.getMissingReport();
  const manifest = {
    version: sourceHash.slice(0, 12),
    sourceHash,
    generatedAt: new Date().toISOString(),
    latestChangelogId: finalChangelog[0]?.id || null,
    stats: {
      ...planetsRes.stats,
      ...relicsRes.stats,
      ...warframesRes.stats,
      ...weaponsRes.stats,
      ...modsRes.stats,
      ...enemiesRes.stats,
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
