/**
 * Pure-ID Enemy Catalog & Kill-Drop Builder (#13)
 * - Sources:
 *   1. Official DE ExportEnemies.json (avatars + Pure-ID uniqueNames + official langKeys + stats)
 *   2. WFCD Enemy.json (Codex curation + imageName thumbnails)
 *   3. warframe-drop-data all.json (enemyModTables, enemyBlueprintTables, resourceByAvatar, additionalItemByAvatar)
 */

const EXCLUDED_FACTIONS = new Set(['Dummy', 'TENNO', 'Tenno', 'Ash', 'Garuda', 'Prey', 'None', 'Neutral', 'NEUTRAL']);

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

export function buildEnemies({ exportEnemies, wfcdEnemies, dropData, i18n }) {
  const avatars = exportEnemies?.avatars || {};
  const wfcdByUid = new Map();
  const wfcdByNormName = new Map();

  for (const e of wfcdEnemies || []) {
    if (!e?.uniqueName) continue;
    wfcdByUid.set(e.uniqueName, e);
    const k = i18n.normalizeKey(e.name);
    if (k && !wfcdByNormName.has(k)) wfcdByNormName.set(k, e);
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
        score,
        isExcludedFaction,
      });
    } else if (!prev.descTc && descTc) {
      prev.descTc = descTc;
    }
  }

  // 2. Attach enemy kill-drop tables from official warframe-drop-data
  const dropsByNorm = new Map(); // norm -> { modDropChance, bpDropChance, items: Map<dropDedupeKey, dropObj> }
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
    // Skip trivial pure Credit drops (keep Endo, Resources, Mods, Arcanes, Blueprints, Components)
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

  // 2a. enemyModTables (MODs & Arcanes dropped on kill)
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

  // 2b. enemyBlueprintTables (Blueprints, Warframe/Weapon Parts & special Boss drops)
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

  // 2c. resourceByAvatar (Resources dropped on kill)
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

  // 2d. additionalItemByAvatar (Additional special drops)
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

  // 3. Build final curated Pure-ID enemiesIndex
  const enemiesIndex = {};
  let withDropsCount = 0;
  let withImageCount = 0;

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

    // Include if curated in WFCD Codex OR has kill drops (skip internal quest/dummy NPCs with 0 drops)
    if (!entry.wfcd && drops.length === 0) continue;
    if (entry.isExcludedFaction && drops.length === 0) continue;

    const { factionId, factionTc, factionGroup } = mapFaction(entry.av.faction || entry.wfcd?.type, i18n);
    const imageName = entry.wfcd?.imageName || null;

    if (drops.length > 0) withDropsCount++;
    if (imageName) withImageCount++;

    enemiesIndex[entry.uid] = {
      id: entry.uid,
      nameTc: entry.nameTc,
      nameEn: entry.nameEn,
      descTc: entry.descTc,
      factionId,
      factionTc,
      factionGroup,
      imageName,
      codexScans: entry.av.codexScansRequired || 0,
      stats: {
        health: Math.round(entry.av.health ?? entry.wfcd?.health ?? 0),
        shield: Math.round(entry.av.shield ?? entry.wfcd?.shield ?? 0),
        armor: Math.round(entry.av.armor ?? entry.wfcd?.armor ?? 0),
        xp: Math.round(entry.av.killXPReward ?? 0),
      },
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
      enemiesWithImages: withImageCount,
    },
  };
}
