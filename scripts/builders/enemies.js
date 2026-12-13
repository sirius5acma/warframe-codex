/**
 * Pure-ID Enemy Catalog, Real Portraits & Official Spawn Locations Builder (#13)
 * - Sources:
 *   1. Official DE ExportEnemies.json (Pure-ID uniqueNames, official langKeys, stats & DE original icon paths!)
 *   2. WFCD Enemy.json (Codex curation, CDN imageName & official regionBits bitmask)
 *   3. Official DE Warframe Wiki Module:Enemies/data/* (CC BY-SA 4.0 — exact Planets, Missions & Tilesets)
 *   4. warframe-drop-data all.json (enemyModTables, enemyBlueprintTables, resourceByAvatar, additionalItemByAvatar)
 */

const EXCLUDED_FACTIONS = new Set(['Dummy', 'TENNO', 'Tenno', 'Ash', 'Garuda', 'Prey', 'None', 'Neutral', 'NEUTRAL']);

// Official DE systemIndex -> canonical planetId (used for decoding WFCD regionBits = 1 << systemIndex)
const SYSTEM_INDEX_TO_PLANET_ID = {
  0: 'mercury',
  1: 'venus',
  2: 'earth',
  3: 'mars',
  4: 'jupiter',
  5: 'saturn',
  6: 'uranus',
  7: 'neptune',
  8: 'pluto',
  9: 'ceres',
  10: 'eris',
  11: 'sedna',
  12: 'europa',
  14: 'void',
  15: 'phobos',
  16: 'deimos',
  17: 'lua',
  18: 'kuva_fortress',
  21: 'zariman',
  22: 'duviri',
  23: 'hollvania',
};

// Official Warframe Wiki Planet names -> canonical Pure-ID planetId
const WIKI_PLANET_TO_ID = {
  mercury: 'mercury',
  venus: 'venus',
  earth: 'earth',
  mars: 'mars',
  jupiter: 'jupiter',
  saturn: 'saturn',
  uranus: 'uranus',
  neptune: 'neptune',
  pluto: 'pluto',
  ceres: 'ceres',
  eris: 'eris',
  sedna: 'sedna',
  europa: 'europa',
  void: 'void',
  phobos: 'phobos',
  deimos: 'deimos',
  lua: 'lua',
  'kuva fortress': 'kuva_fortress',
  'any near kuva fortress': 'kuva_fortress',
  'zariman ten zero': 'zariman',
  zariman: 'zariman',
  duviri: 'duviri',
  höllvania: 'hollvania',
  hollvania: 'hollvania',
  'the descendia': 'dark_refractory',
  perita: 'dark_refractory',
  'earth proxima': 'earth_proxima',
  'venus proxima': 'venus_proxima',
  'saturn proxima': 'saturn_proxima',
  'neptune proxima': 'neptune_proxima',
  'pluto proxima': 'pluto_proxima',
  'veil proxima': 'veil_proxima',
  'uranus proxima': 'uranus_proxima',
};

// Official DE Mission Type enum mapping for Wiki Missions strings
const WIKI_MISSION_TO_MT = {
  assassination: 'MT_ASSASSINATION',
  capture: 'MT_CAPTURE',
  defense: 'MT_DEFENSE',
  defection: 'MT_EVACUATION',
  disruption: 'MT_ARTIFACT',
  excavation: 'MT_EXCAVATE',
  exterminate: 'MT_EXTERMINATION',
  extermination: 'MT_EXTERMINATION',
  'free roam': 'MT_LANDSCAPE',
  hijack: 'MT_RETRIEVAL',
  hive: 'MT_HIVE',
  interception: 'MT_TERRITORY',
  'mobile defense': 'MT_MOBILE_DEFENSE',
  rescue: 'MT_RESCUE',
  sabotage: 'MT_SABOTAGE',
  spy: 'MT_INTEL',
  survival: 'MT_SURVIVAL',
  alchemy: 'MT_ALCHEMY',
  ascension: 'MT_ASCENSION',
  'void cascade': 'MT_VOID_CASCADE',
  'void flood': 'MT_CORRUPTION',
  'void armageddon': 'MT_ARMAGEDDON',
  'mirror defense': 'MT_DEFENSE',
};

// Special Warframe game modes, bounties & open-world zones (official TC terminology)
const SPECIAL_MISSION_TC = {
  arbitrations: '仲裁任務',
  'archon hunt': '執政官獵殺',
  'archwing (mission)': 'Archwing 任務',
  'arcana isolation vault bounty': '奧秘隔離庫賞金',
  'isolation vault': '隔離庫賞金',
  'break narmer bounty': '擊破那爾邁任務',
  'cambion drift': '魔胎之境（火衛二）',
  'cetus bounties': '希圖斯賞金任務',
  'cetus bounty': '希圖斯賞金任務',
  'conjunction survival': '聯結生存（月球）',
  'deep archimedea': '深層科研',
  descendia: '憶夢池：深淵墜落',
  duviri: '渡域探索',
  empyrean: '九重天（銳捷號）',
  faceoff: '對決（霍爾瓦尼亞）',
  'fomorian sabotage': '巨人戰艦破壞',
  'fortuna bounty': '福爾圖娜賞金任務',
  'orb vallis': '奧布山谷（金星）',
  'orb vallis bounty': '奧布山谷賞金任務',
  'plains of eidolon': '夜靈平野（地球）',
  'granum void': '格拉努虛空',
  'grineer spy': 'Grineer 間諜',
  'orokin sabotage': 'Orokin 破壞',
  invasion: '星系入侵任務',
  junction: '星域接合點',
  'kuva siphon': '赤毒虹吸器／赤毒洪潮',
  'legacyte harvest': '傳承種收割',
  'level ≥40 orokin void missions': '虛空 40 級以上任務',
  'mutalist alad v assassination': '異融 Alad V 刺殺',
  'jordas golem assassinate': 'Jordas 魔像刺殺',
  'jordas golem assassanation': 'Jordas 魔像刺殺',
  'narmer bounty': '那爾邁賞金任務',
  'necralisk bounty': '亡骸殿賞金任務',
  'profit-taker bounty': '利潤收割者賞金',
  rathuum: '賽德娜競技場（Rathuum）',
  relay: '中繼站',
  'sentient anomaly': '面紗毗鄰星 Sentient 異常',
  'shrine defense': '神社防禦',
  'shrine defence': '神社防禦',
  'stage defense': '舞台防禦',
  'technocyte coda concert': '終幕戰演場對決',
  'the circuit': '渡域無盡迴廊',
  'the index': '海王星指數之場',
  'the perita rebellion': '憶夢池：佩里塔起義',
  'the undercroft exterminate': '地穴殲滅（渡域）',
  'thermia fractures': '熱美亞裂縫',
  'sanctuary onslaught': '聖殿突襲',
  'elite sanctuary onslaught': '菁英聖殿突襲',
  'the silver grove': '落銀樹庭系列任務',
  'the new war': '《新世戰紀》系列任務',
  'the war within': '《內戰》系列任務',
  'the deadlock protocol': '《僵局協議》系列任務',
  'sands of inaros': '《Inaros 之沙》系列任務',
  "octavia's anthem": '《Octavia 的讚歌》系列任務',
  'patient zero': '《零號病患》系列任務',
  'stolen dreams': '《被偷走的夢》系列任務',
  'hidden messages': '《隱藏的訊息》系列任務',
  'a man of few words': '《寡言少語》系列任務',
  'help clem': '協助 Clem 週常任務',
  'galleon of ghouls': '食屍鬼威脅',
  'hallowed nightmares': '萬聖節活動',
  'scarlet spear': '緋紅之矛活動',
  'operation: shadow debt': '暗影債活動／侍僧',
  'eyes of blight': '枯萎之眼活動',
  'nightwave/series 1': '午夜電波系列任務',
  'nightwave/series 2': '午夜電波系列任務',
  isleweaver: '織嶼者',
  'ties that bind': '系列任務',
  'the guilty': '系列任務',
  'the law of retribution': '因果報應（舊版）',
};

function mapFaction(rawFaction, i18n) {
  const f = String(rawFaction || '').trim();
  let factionId = 'FC_OTHER';
  let factionGroup = 'other';

  if (f === 'Grineer') {
    factionId = 'FC_GRINEER';
    factionGroup = 'grineer';
  } else if (f === 'Corpus') {
    factionId = 'FC_CORPUS';
    factionGroup = 'corpus';
  } else if (f === 'Infestation' || f === 'Infested') {
    factionId = 'FC_INFESTATION';
    factionGroup = 'infested';
  } else if (f === 'Orokin' || f === 'Orokin Empire' || f === 'OrokinEmpire') {
    factionId = 'FC_OROKIN';
    factionGroup = 'orokin';
  } else if (f === 'Sentient') {
    factionId = 'FC_SENTIENT';
    factionGroup = 'sentient';
  } else if (f === 'Narmer' || f === 'NarmerVeil') {
    factionId = 'FC_NARMER';
    factionGroup = 'narmer';
  } else if (f === 'MITW') {
    factionId = 'FC_MITW';
    factionGroup = 'murmur';
  } else if (f === 'Scaldra') {
    factionId = 'FC_SCALDRA';
    factionGroup = 'hollvania';
  } else if (f === 'Techrot') {
    factionId = 'FC_TECHROT';
    factionGroup = 'hollvania';
  } else if (f === 'Duviri') {
    factionId = 'FC_DUVIRI';
    factionGroup = 'other';
  } else if (f === 'Stalker') {
    factionId = 'FC_STALKER';
    factionGroup = 'other';
  } else if (f === 'Anarch') {
    factionId = 'FC_ANARCH';
    factionGroup = 'other';
  }

  let factionTc = '';
  if (factionId === 'FC_STALKER') {
    factionTc = '追獵者／侍僧';
  } else if (factionId === 'FC_ANARCH') {
    factionTc = '無政府派';
  } else if (factionId === 'FC_OTHER') {
    factionTc = f || '特殊單位';
  } else {
    factionTc = i18n.resolveEnum('factions', factionId, f);
  }

  return { factionId, factionTc, factionGroup };
}

function parseChance(val) {
  const n = Number.parseFloat(val);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

/**
 * Parses official DE Warframe Wiki Module:Enemies/data/* Lua tables into
 * Pure-ID (InternalName) & normalized English Name lookup maps.
 */
function parseWikiEnemyModules(wikiTexts, i18n) {
  const byInternalName = new Map();
  const byNormName = new Map();

  const extractString = (block, key) => {
    const m = block.match(new RegExp(`\\b${key}\\s*=\\s*"([^"]*)"`));
    return m ? m[1].trim() : '';
  };

  const extractArray = (block, key) => {
    const m = block.match(new RegExp(`\\b${key}\\s*=\\s*\\{([^}]*)\\}`));
    if (!m) return [];
    const out = [];
    const re = /"([^"]+)"/g;
    let mm;
    while ((mm = re.exec(m[1])) !== null) {
      const v = mm[1].trim();
      if (v && v !== '?') out.push(v);
    }
    return out;
  };

  for (const txt of wikiTexts || []) {
    if (!txt) continue;
    const chunks = txt.split(/\n\t\["/).slice(1);
    for (const chunk of chunks) {
      const keyEnd = chunk.indexOf('"]');
      if (keyEnd < 0) continue;
      const entryKey = chunk.slice(0, keyEnd).trim();
      const body = chunk.slice(keyEnd + 2);

      const internalName = extractString(body, 'InternalName');
      const displayName = extractString(body, 'Name') || entryKey;
      const planets = extractArray(body, 'Planets');
      const missions = extractArray(body, 'Missions');
      const tilesets = extractArray(body, 'Tilesets');

      if (planets.length === 0 && missions.length === 0 && tilesets.length === 0) continue;

      const record = { entryKey, displayName, internalName, planets, missions, tilesets };

      if (internalName && !byInternalName.has(internalName)) {
        byInternalName.set(internalName, record);
      }
      const normDisplay = i18n.normalizeKey(displayName);
      if (normDisplay && !byNormName.has(normDisplay)) {
        byNormName.set(normDisplay, record);
      }
      const normKey = i18n.normalizeKey(entryKey);
      if (normKey && !byNormName.has(normKey)) {
        byNormName.set(normKey, record);
      }
    }
  }

  return { byInternalName, byNormName };
}

function decodeRegionBits(bits) {
  const n = Number(bits || 0);
  if (!Number.isFinite(n) || n <= 0) return [];
  const out = [];
  for (const [idxStr, planetId] of Object.entries(SYSTEM_INDEX_TO_PLANET_ID)) {
    const idx = Number(idxStr);
    // Use Math.floor division for safe bit check above 31-bit signed int if needed
    if (Math.floor(n / 2 ** idx) % 2 === 1) {
      out.push(planetId);
    }
  }
  return out;
}

function inferPathPlanets(uid, factionId) {
  const u = String(uid || '');
  const out = [];
  if (/WF1999|Lasrian|Techrot|Scaldra/i.test(u) || factionId === 'FC_SCALDRA' || factionId === 'FC_TECHROT') {
    out.push('hollvania');
  }
  if (/\/Zariman\//i.test(u)) out.push('zariman');
  if (/\/Duviri\//i.test(u) || factionId === 'FC_DUVIRI') out.push('duviri');
  if (/EntratiLab|Murmur|Sanctum/i.test(u) || factionId === 'FC_MITW') out.push('deimos');
  if (/\/Kuva\//i.test(u) || /KuvaFortress/i.test(u)) out.push('kuva_fortress');
  if (/\/OrbVallis\/|Terra/i.test(u) && factionId === 'FC_CORPUS') out.push('venus');
  if (/\/Eidolon\/|\/Plains\/|Tusk/i.test(u)) out.push('earth');
  if (/\/Deimos\/|Cambion/i.test(u)) out.push('deimos');
  if (/\/Space\/|Railjack|Crewship|SpaceFighter/i.test(u)) {
    out.push('earth_proxima', 'saturn_proxima', 'veil_proxima');
  }
  return out;
}

export function buildEnemies({
  exportEnemies,
  wfcdEnemies,
  dropData,
  wikiEnemyTexts = [],
  planetIndex = {},
  nodeIndex = {},
  i18n,
}) {
  const avatars = exportEnemies?.avatars || {};
  const wfcdByUid = new Map();
  const wfcdByNormName = new Map();

  for (const e of wfcdEnemies || []) {
    if (!e?.uniqueName) continue;
    wfcdByUid.set(e.uniqueName, e);
    const k = i18n.normalizeKey(e.name);
    if (k && !wfcdByNormName.has(k)) wfcdByNormName.set(k, e);
  }

  const wikiLookup = parseWikiEnemyModules(wikiEnemyTexts, i18n);

  // Build normalized English node-name lookup so Boss/Node spawns link directly to Pure-ID nodes!
  const nodeByNormEn = new Map();
  for (const node of Object.values(nodeIndex || {})) {
    const k = i18n.normalizeKey(node.nameEn);
    if (k && !nodeByNormEn.has(k)) nodeByNormEn.set(k, node);
  }

  // 1. Canonicalize & deduplicate ExportEnemies.avatars by normalized official English name
  const byNormName = new Map();
  for (const [uid, av] of Object.entries(avatars)) {
    if (!av || typeof av !== 'object') continue;
    const wfcdMatch = wfcdByUid.get(uid) || null;
    const nameEn = i18n.resolveLangKeyEn(av.name) || wfcdMatch?.name || '';
    if (!nameEn) continue;

    const cleanNameEn = nameEn.replace(/<[^>]+>/g, '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    if (!cleanNameEn) continue;
    const norm = i18n.normalizeKey(cleanNameEn);
    if (!norm) continue;

    const rawTc = i18n.resolveLangKey(av.name, cleanNameEn) || cleanNameEn;
    const nameTc = rawTc.replace(/<[^>]+>/g, '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim() || cleanNameEn;
    let descTc = '';
    if (av.description && !av.description.startsWith('[HC]')) {
      const rawDesc = i18n.resolveLangKey(av.description, '');
      if (rawDesc && !rawDesc.startsWith('/Lotus/') && !rawDesc.startsWith('[HC]') && !/Desc$/.test(rawDesc)) {
        descTc = i18n.cleanDescription(rawDesc);
      }
    }

    const isExcludedFaction = EXCLUDED_FACTIONS.has(av.faction);
    const score =
      (wfcdMatch ? 100 : 0) +
      (av.icon ? 50 : 0) +
      (!isExcludedFaction ? 40 : 0) +
      (av.codexScansRequired > 0 ? 20 : 0) +
      (descTc ? 12 : 0) +
      (av.droptable ? 6 : 0) +
      (av.health > 0 ? 2 : 0);

    const prev = byNormName.get(norm);
    if (!prev || score > prev.score) {
      const wfcd = wfcdMatch || wfcdByNormName.get(norm) || null;
      byNormName.set(norm, {
        uid,
        av,
        wfcd,
        nameEn: cleanNameEn,
        nameTc,
        descTc: descTc || prev?.descTc || '',
        iconPath: av.icon || prev?.iconPath || null,
        score,
        isExcludedFaction,
      });
    } else {
      if (!prev.descTc && descTc) prev.descTc = descTc;
      if (!prev.iconPath && av.icon) prev.iconPath = av.icon;
    }
  }

  // 2. Attach enemy kill-drop tables from official warframe-drop-data
  const dropsByNorm = new Map();
  const getDropBucket = (norm) => {
    if (!dropsByNorm.has(norm)) {
      dropsByNorm.set(norm, { modDropChance: 0, bpDropChance: 0, items: new Map() });
    }
    return dropsByNorm.get(norm);
  };

  const resolveEnemyNorm = (rawName) => {
    const direct = i18n.normalizeKey(rawName);
    if (byNormName.has(direct)) return direct;
    const stripped = i18n.normalizeKey(String(rawName || '').replace(/\s*\([^)]*\)\s*/g, ' '));
    if (byNormName.has(stripped)) return stripped;
    return null;
  };

  const formatDropNameTc = (cleanEn) => {
    const endoMatch = cleanEn.match(/^(\d[\d,]*)\s+Endo$/i);
    if (endoMatch) return `${endoMatch[1]} 內融核心`;
    return i18n.resolveByEnText(cleanEn, false);
  };

  const upsertDrop = (norm, { kind, nameEn, chance, effectiveChance, rarity }) => {
    const cleanEn = String(nameEn || '').trim();
    if (!cleanEn) return;
    if (/^\d[\d,]*\s*Credits?$/i.test(cleanEn)) return;
    const itemNorm = i18n.normalizeKey(cleanEn);
    if (!itemNorm) return;

    const bucket = getDropBucket(norm);
    const dedupeKey = `${kind}::${itemNorm}`;
    const existing = bucket.items.get(dedupeKey);
    const eff = round2(effectiveChance || chance || 0);
    if (!existing || eff > existing.effectiveChance) {
      bucket.items.set(dedupeKey, {
        kind,
        nameEn: cleanEn,
        nameTc: formatDropNameTc(cleanEn),
        chance: round2(chance || 0),
        effectiveChance: eff,
        rarity: rarity || '',
        targetKey: null,
      });
    }
  };

  // 2a. enemyModTables
  for (const row of dropData?.enemyModTables || []) {
    const norm = resolveEnemyNorm(row.enemyName);
    if (!norm) continue;
    const baseChance = parseChance(row.enemyModDropChance ?? row.ememyModDropChance ?? 0);
    const bucket = getDropBucket(norm);
    if (baseChance > bucket.modDropChance) bucket.modDropChance = baseChance;

    for (const m of row.mods || []) {
      const tableChance = parseChance(m.chance);
      const eff = baseChance > 0 ? (baseChance * tableChance) / 100 : tableChance;
      upsertDrop(norm, {
        kind: 'mod',
        nameEn: m.modName,
        chance: tableChance,
        effectiveChance: eff,
        rarity: m.rarity,
      });
    }
  }

  // 2b. enemyBlueprintTables
  for (const row of dropData?.enemyBlueprintTables || []) {
    const norm = resolveEnemyNorm(row.enemyName);
    if (!norm) continue;
    const baseChance = parseChance(row.blueprintDropChance ?? row.enemyBlueprintDropChance ?? row.enemyItemDropChance ?? 100);
    const bucket = getDropBucket(norm);
    if (baseChance > bucket.bpDropChance) bucket.bpDropChance = baseChance;

    const list = [...(row.items || []), ...(row.mods || [])];
    for (const it of list) {
      const tableChance = parseChance(it.chance);
      const eff = baseChance > 0 && baseChance < 100 ? (baseChance * tableChance) / 100 : tableChance;
      upsertDrop(norm, {
        kind: 'blueprint',
        nameEn: it.itemName || it.modName,
        chance: tableChance,
        effectiveChance: eff,
        rarity: it.rarity,
      });
    }
  }

  // 2c. resourceByAvatar
  for (const row of dropData?.resourceByAvatar || []) {
    const norm = resolveEnemyNorm(row.source);
    if (!norm) continue;
    const baseChance = parseChance(row.dropChance ?? 100);
    for (const it of row.items || []) {
      const tableChance = parseChance(it.chance);
      const eff = baseChance > 0 && baseChance < 100 ? (baseChance * tableChance) / 100 : tableChance;
      upsertDrop(norm, {
        kind: 'resource',
        nameEn: it.item,
        chance: tableChance,
        effectiveChance: eff,
        rarity: it.rarity,
      });
    }
  }

  // 2d. additionalItemByAvatar
  for (const row of dropData?.additionalItemByAvatar || []) {
    const norm = resolveEnemyNorm(row.source);
    if (!norm) continue;
    const baseChance = parseChance(row.dropChance ?? 100);
    for (const it of row.items || []) {
      const tableChance = parseChance(it.chance);
      const eff = baseChance > 0 && baseChance < 100 ? (baseChance * tableChance) / 100 : tableChance;
      upsertDrop(norm, {
        kind: 'item',
        nameEn: it.item,
        chance: tableChance,
        effectiveChance: eff,
        rarity: it.rarity,
      });
    }
  }

  // 3. Build final curated Pure-ID enemiesIndex with Real Portraits & Spawn Locations
  const enemiesIndex = {};
  let withDropsCount = 0;
  let withRealImageCount = 0;
  let withSpawnInfoCount = 0;

  for (const [norm, entry] of byNormName.entries()) {
    const dropBucket = dropsByNorm.get(norm);
    const drops = dropBucket
      ? Array.from(dropBucket.items.values()).sort((a, b) => {
          const kindOrder = { mod: 1, blueprint: 2, item: 3, resource: 4 };
          const kr = (kindOrder[a.kind] || 9) - (kindOrder[b.kind] || 9);
          if (kr !== 0) return kr;
          return (b.effectiveChance || 0) - (a.effectiveChance || 0);
        })
      : [];

    const wfcdImg = entry.wfcd?.imageName ? `https://cdn.warframestat.us/img/${entry.wfcd.imageName}` : null;
    const officialDeIcon = entry.iconPath ? `https://browse.wf${entry.iconPath}` : null;
    const imageUrl = wfcdImg || officialDeIcon;
    const fallbackIconUrl = wfcdImg && officialDeIcon ? officialDeIcon : null;

    // Exclude internal/quest sub-entities that have NO real image AND NO drops
    if (!entry.wfcd && drops.length === 0) continue;
    if (entry.isExcludedFaction && drops.length === 0) continue;
    if (!imageUrl && drops.length === 0) continue;

    const { factionId, factionTc, factionGroup } = mapFaction(entry.av.faction || entry.wfcd?.type, i18n);

    // Resolve official spawn locations:
    // Priority 1: Official Warframe Wiki Module:Enemies/data (Planets + Missions)
    // Priority 2: WFCD official regionBits bitmask
    // Priority 3: Unambiguous DE uniqueName zone paths (1999 / Zariman / Duviri / EntratiLab / Kuva / OrbVallis / Plains)
    const wikiRec =
      wikiLookup.byInternalName.get(entry.uid) ||
      wikiLookup.byNormName.get(norm) ||
      null;

    const planetIdSet = new Set();
    const spawnNodeIds = [];
    const spawnNodeSet = new Set();
    const spawnMissionsSet = new Set();

    if (wikiRec) {
      for (const pName of wikiRec.planets || []) {
        const pid = WIKI_PLANET_TO_ID[pName.toLowerCase()];
        if (pid && planetIndex[pid]) planetIdSet.add(pid);
      }
      for (const mRaw of wikiRec.missions || []) {
        const mClean = mRaw.replace(/\s*\(Node\)\s*$/i, '').trim();
        const mLow = mClean.toLowerCase();
        // Check if it's an exact Mission Node in our Pure-ID nodeIndex (e.g., Merrow, Themisto, Tolstoj, Hades)
        const nodeHit = nodeByNormEn.get(i18n.normalizeKey(mClean));
        if (nodeHit) {
          if (!spawnNodeSet.has(nodeHit.id)) {
            spawnNodeSet.add(nodeHit.id);
            spawnNodeIds.push(nodeHit.id);
          }
          if (nodeHit.planetId && planetIndex[nodeHit.planetId]) {
            planetIdSet.add(nodeHit.planetId);
          }
          continue;
        }
        // Standard official DE mission type enum
        if (WIKI_MISSION_TO_MT[mLow]) {
          spawnMissionsSet.add(i18n.resolveEnum('missionTypes', WIKI_MISSION_TO_MT[mLow], mClean));
          continue;
        }
        // Special Warframe modes & bounties
        if (SPECIAL_MISSION_TC[mLow]) {
          spawnMissionsSet.add(SPECIAL_MISSION_TC[mLow]);
          continue;
        }
        // Fallback: resolve via DE i18n if available
        const resolvedTc = i18n.resolveByEnText(mClean, false);
        spawnMissionsSet.add(resolvedTc || mClean);
      }
    }

    // Merge official WFCD regionBits
    if (entry.wfcd?.regionBits) {
      for (const pid of decodeRegionBits(entry.wfcd.regionBits)) {
        if (planetIndex[pid]) planetIdSet.add(pid);
      }
    }

    // Fill unambiguous DE uniqueName zone paths if still empty
    if (planetIdSet.size === 0) {
      for (const pid of inferPathPlanets(entry.uid, factionId)) {
        if (planetIndex[pid]) planetIdSet.add(pid);
      }
    }

    // Special Stalker / Acolyte note when no fixed planet
    if (factionId === 'FC_STALKER' && spawnMissionsSet.size === 0) {
      spawnMissionsSet.add('全星系隨機入侵／鋼韌之道侍僧');
    }

    const planetIds = Array.from(planetIdSet).sort(
      (a, b) => (planetIndex[a]?.order ?? 99) - (planetIndex[b]?.order ?? 99)
    );
    const spawnMissionsTc = Array.from(spawnMissionsSet);

    if (drops.length > 0) withDropsCount++;
    if (imageUrl) withRealImageCount++;
    if (planetIds.length > 0 || spawnNodeIds.length > 0 || spawnMissionsTc.length > 0) withSpawnInfoCount++;

    enemiesIndex[entry.uid] = {
      id: entry.uid,
      nameTc: entry.nameTc,
      nameEn: entry.nameEn,
      descTc: entry.descTc,
      factionId,
      factionTc,
      factionGroup,
      imageUrl,
      fallbackIconUrl,
      codexScans: entry.av.codexScansRequired || 0,
      stats: {
        health: Math.round(entry.av.health ?? entry.wfcd?.health ?? 0),
        shield: Math.round(entry.av.shield ?? entry.wfcd?.shield ?? 0),
        armor: Math.round(entry.av.armor ?? entry.wfcd?.armor ?? 0),
        xp: Math.round(entry.av.killXPReward ?? 0),
      },
      planetIds,
      spawnNodeIds,
      spawnMissionsTc,
      modDropChance: dropBucket?.modDropChance || 0,
      hasModDrops: drops.some((d) => d.kind === 'mod'),
      hasBlueprintDrops: drops.some((d) => d.kind === 'blueprint' || d.kind === 'item'),
      drops,
    };
  }

  return {
    enemiesIndex,
    stats: {
      enemies: Object.keys(enemiesIndex).length,
      enemiesWithDrops: withDropsCount,
      enemiesWithImages: withRealImageCount,
      enemiesWithSpawns: withSpawnInfoCount,
    },
  };
}
