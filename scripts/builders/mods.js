/**
 * Pure-ID Mods & Arcanes Builder
 * - Uses official DE Traditional Chinese translations via WFCD i18n/tc.json (keyed strictly by uniqueName)
 *   plus Public Export Plus ExportUpgrades.json + dict.tc.json
 * - Cleans Warframe inline UI/damage tags (<DT_*_COLOR>, <ENERGY>, <SHIELD>, <LINE_SEPARATOR>, etc.)
 * - Translates compatibility tags into Traditional Chinese
 * - Preserves official textless artwork (imageName), polarityId, rarityId, baseDrain, maxRank
 */

const EXCLUDED_MOD_TYPES = new Set([
  'Focus Way',
  'Arch-Gun Riven Mod',
  'Companion Weapon Riven Mod',
  'Kitgun Riven Mod',
  'Melee Riven Mod',
  'Pistol Riven Mod',
  'Rifle Riven Mod',
  'Shotgun Riven Mod',
  'Zaw Riven Mod',
  'Transmutation Mod',
  'Peculiar Mod',
  'Plexus Mod',
  'Railjack Mod',
  'Tektolyst Artifact Mod',
]);

const COMPAT_NAME_TC = {
  WARFRAME: '戰甲',
  AURA: '光環',
  RIFLE: '步槍',
  'ASSAULT RIFLE': '步槍',
  SHOTGUN: '霰彈槍',
  SNIPER: '狙擊槍',
  BOW: '弓箭',
  LAUNCHER: '發射器',
  PRIMARY: '主武器',
  PISTOL: '手槍',
  SECONDARY: '次要武器',
  TOME: '魔典',
  MELEE: '近戰',
  STANCE: '架式',
  CLAWS: '利爪',
  'THROWN MELEE': '投擲近戰',
  DAGGER: '匕首',
  SWORDS: '單手劍',
  'HEAVY BLADE': '巨刃',
  COMPANION: '同伴',
  COMPANIONS: '同伴',
  BEAST: '野獸同伴',
  ROBOTIC: '機械同伴',
  SENTINEL: '守護',
  KAVAT: '庫娃',
  KUBROW: '庫狛',
  MOA: '恐鳥',
  HOUND: '獵犬',
  ARCHWING: 'Archwing',
  'ARCH-GUN': 'Archwing 槍械',
  'ARCH-MELEE': 'Archwing 近戰',
  'K-DRIVE': 'K 式懸浮板',
  NECRAMECH: '亡骸機甲',
  PARAZON: '滅骸之刃',
  EXALTED: '顯赫武器',
  ANY: '通用',
};

// Fallback translations ONLY for the ~4 Nightwave augments absent from upstream i18n/tc.json
const FALLBACK_PHRASES = [
  [/If (\d+) pellets are headshots, increase Reload Speed by \+(\d+)% for (\d+)s\.?/gi, '若 $1 發彈丸命中頭部，裝填速度提高 +$2%，持續 $3 秒。'],
  [/Headshots on Eximus enemies increase Secondary Damage by \+(\d+)% for (\d+) secs?\.?/gi, '爆頭命中卓越者敵人時，次要武器傷害提高 +$1%，持續 $2 秒。'],
  [/Inflicting (\d+) cumulative attacks on an enemy will petrify them for (\d+)s\.?/gi, '對敵人累積造成 $1 次攻擊將使其石化，持續 $2 秒。'],
  [/\+(\d+)% Damage if no enemies are within (\d+)m\.?/gi, '若 $2 公尺內沒有敵人，獲得 +$1% 傷害。'],
  [/\bMagazine Capacity\b/gi, '彈匣容量'],
  [/\bAmmo Maximum\b/gi, '最大彈藥量'],
  [/\bReload Speed\b/gi, '裝填速度'],
  [/\bDamage\b/gi, '傷害'],
  [/\bfor (\d+(?:\.\d+)?)s\b/gi, '持續 $1 秒'],
];

/**
 * Cleans official Warframe TC stat strings containing inline game UI tokens.
 */
function cleanOfficialTcStatLine(raw) {
  let text = String(raw || '')
    .replace(/\r\n/g, '\n')
    .replace(/\\n/g, '\n')
    .replace(/<LINE_SEPARATOR>/gi, '\n')
    .replace(/<LOWER_IS_BETTER>/gi, '')
    .replace(/<DT_[^>]+>/gi, '')
    .replace(/<ENERGY>\s*能量/gi, '能量')
    .replace(/<ENERGY>/gi, ' 點能量')
    .replace(/<SHIELD>\s*(?:點)?護盾/gi, ' 點護盾')
    .replace(/<SHIELD>/gi, ' 點護盾')
    .replace(/<SECONDARY_FIRE>/gi, '次要射擊鍵')
    .replace(/<PRE_ATTACK>/gi, '近戰攻擊鍵')
    .replace(/<[^>]+>/g, '')
    .trim();

  return text
    .split('\n')
    .map((line) => line.replace(/[ \t]{2,}/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

function translateFallbackLine(raw) {
  let text = cleanOfficialTcStatLine(raw);
  if (!text) return '';
  for (const [regex, rep] of FALLBACK_PHRASES) {
    text = text.replace(regex, rep);
  }
  return text.replace(/[ \t]{2,}/g, ' ').trim();
}

function dedupeStatLines(lines) {
  const seen = new Set();
  const out = [];
  for (const l of lines) {
    if (!l) continue;
    const subLines = l.split('\n').map((s) => s.trim()).filter(Boolean);
    for (const s of subLines) {
      if (!seen.has(s)) {
        seen.add(s);
        out.push(s);
      }
    }
  }
  return out;
}

function translateCompatName(compatName, slotKind, slotGroup, i18n) {
  if (slotKind === 'aura') return '光環';
  if (slotKind === 'stance') return '近戰架式';
  const raw = String(compatName || '').trim();
  if (!raw) {
    const fallbackGroup = { warframe: '戰甲', primary: '主武器', secondary: '次要武器', melee: '近戰', other: '通用' };
    return fallbackGroup[slotGroup] || 'MOD';
  }
  const upper = raw.toUpperCase();
  if (COMPAT_NAME_TC[upper]) return COMPAT_NAME_TC[upper];
  // Try official dictionary lookup (e.g. specific Warframe/weapon augment compat names like "Volt" or "Tigris")
  const resolved = i18n?.resolveByEnText(raw, false);
  if (resolved) return resolved;
  return raw;
}

function classifyModSlot(mod) {
  const compat = (mod.compatName || '').toUpperCase();
  const type = mod.type || '';

  if (compat === 'AURA') return { slotGroup: 'warframe', slotKind: 'aura', compatTag: 'aura' };
  if (type === 'Stance Mod') return { slotGroup: 'melee', slotKind: 'stance', compatTag: 'stance' };

  if (type === 'Warframe Mod' || compat === 'WARFRAME') {
    return { slotGroup: 'warframe', slotKind: mod.isExilus ? 'exilus' : 'normal', compatTag: 'warframe' };
  }
  if (type === 'Shotgun Mod' || compat === 'SHOTGUN') {
    return { slotGroup: 'primary', slotKind: mod.isExilus ? 'exilus' : 'normal', compatTag: 'shotgun' };
  }
  if (type === 'Primary Mod' || ['RIFLE', 'ASSAULT RIFLE', 'SNIPER', 'BOW', 'LAUNCHER', 'PRIMARY'].includes(compat)) {
    const tag = compat === 'SNIPER' ? 'sniper' : compat === 'BOW' ? 'bow' : 'rifle';
    return { slotGroup: 'primary', slotKind: mod.isExilus ? 'exilus' : 'normal', compatTag: tag };
  }
  if (type === 'Secondary Mod' || ['PISTOL', 'SECONDARY', 'TOME'].includes(compat)) {
    return { slotGroup: 'secondary', slotKind: mod.isExilus ? 'exilus' : 'normal', compatTag: 'pistol' };
  }
  if (type === 'Melee Mod' || ['MELEE', 'CLAWS', 'THROWN MELEE', 'DAGGER', 'SWORDS', 'HEAVY BLADE'].includes(compat)) {
    return { slotGroup: 'melee', slotKind: mod.isExilus ? 'exilus' : 'normal', compatTag: 'melee' };
  }

  return { slotGroup: 'other', slotKind: 'normal', compatTag: (mod.compatName || 'other').toLowerCase() };
}

function classifyArcaneGroup(arcane) {
  const t = (arcane.type || '').toLowerCase();
  if (t.includes('warframe')) return 'warframe';
  if (t.includes('primary') || t.includes('bow') || t.includes('shotgun')) return 'primary';
  if (t.includes('secondary')) return 'secondary';
  if (t.includes('melee') || t.includes('zaw')) return 'melee';
  if (t.includes('kitgun')) return 'secondary';
  if (t.includes('amp')) return 'amp';
  if (t.includes('operator')) return 'operator';
  return 'warframe';
}

const ARCANE_TYPE_TC = {
  warframe: '戰甲賦能',
  primary: '主武器賦能',
  secondary: '次要武器賦能',
  melee: '近戰武器賦能',
  operator: '指揮官賦能',
  amp: '增幅器賦能',
};

export function buildModsAndArcanes({ wfcdMods, wfcdArcanes, wfcdI18nTc, exportUpgrades, i18n }) {
  const modsIndex = {};
  const arcanesIndex = {};
  const i18nTc = wfcdI18nTc || {};

  // 1. Build Mods Index — sort by fusionLimit desc so real full-rank mods always win over flawed variants
  const sortedMods = [...(wfcdMods || [])].sort(
    (a, b) => Number(b.fusionLimit || 0) - Number(a.fusionLimit || 0)
  );
  const seenModNameAndGroup = new Set();

  for (const mod of sortedMods) {
    if (!mod?.uniqueName || !mod?.name) continue;
    if (EXCLUDED_MOD_TYPES.has(mod.type)) continue;
    if (
      mod.uniqueName.includes('/Beginner/') ||
      mod.uniqueName.includes('/Intermediate/') ||
      mod.uniqueName.includes('/PvPMods/')
    ) {
      continue;
    }
    if (modsIndex[mod.uniqueName]) continue;

    const tcEntry = i18nTc[mod.uniqueName] || null;
    const exp = exportUpgrades?.[mod.uniqueName] || null;

    // Pure-ID official Traditional Chinese name resolution
    const nameTc =
      tcEntry?.name ||
      (exp?.name ? i18n.resolveLangKey(exp.name, mod.name) : null) ||
      i18n.resolveByEnText(mod.name, false) ||
      mod.name;

    const { slotGroup, slotKind, compatTag } = classifyModSlot(mod);
    const dedupeKey = `${slotGroup}::${mod.name.toLowerCase()}`;
    if (seenModNameAndGroup.has(dedupeKey)) continue;
    seenModNameAndGroup.add(dedupeKey);

    const maxRank = Number(mod.fusionLimit ?? exp?.fusionLimit ?? 0);
    const baseDrain = Math.abs(Number(mod.baseDrain ?? exp?.baseDrain ?? 0));
    const polarityId = (mod.polarity || 'none').toLowerCase();
    const rarityId = (mod.rarity || exp?.rarity || 'common').toLowerCase();
    const compatNameTc = translateCompatName(mod.compatName, slotKind, slotGroup, i18n);

    // Prefer 100% official DE Traditional Chinese levelStats from i18n/tc.json!
    let rankStatsTc = [];
    if (Array.isArray(tcEntry?.levelStats) && tcEntry.levelStats.length > 0) {
      rankStatsTc = tcEntry.levelStats.map((lv) =>
        dedupeStatLines((lv?.stats || []).map(cleanOfficialTcStatLine))
      );
    } else if (tcEntry?.description) {
      const descLines = dedupeStatLines([cleanOfficialTcStatLine(tcEntry.description)]);
      rankStatsTc = Array(maxRank + 1).fill(descLines);
    } else if (Array.isArray(mod.levelStats) && mod.levelStats.length > 0) {
      rankStatsTc = mod.levelStats.map((lv) =>
        dedupeStatLines((lv?.stats || []).map(translateFallbackLine))
      );
    } else if (slotKind === 'stance') {
      rankStatsTc = [[`${compatNameTc}（提供連擊架式與額外容量）`]];
    }

    const statsMaxTc = rankStatsTc.length > 0 ? rankStatsTc[rankStatsTc.length - 1] : [];
    const statsBaseTc = rankStatsTc.length > 0 ? rankStatsTc[0] : [];

    modsIndex[mod.uniqueName] = {
      id: mod.uniqueName,
      nameTc,
      nameEn: mod.name,
      slotGroup,
      slotKind,
      compatTag,
      compatName: mod.compatName || '',
      compatNameTc,
      isExilus: Boolean(mod.isExilus),
      polarityId,
      rarityId,
      baseDrain,
      maxRank,
      imageName: mod.imageName || null,
      statsMaxTc,
      statsBaseTc,
      rankStatsTc: rankStatsTc.length > 0 ? rankStatsTc : [statsMaxTc],
    };
  }

  // 2. Build Arcanes Index (100% official DE Traditional Chinese via i18n/tc.json!)
  for (const arc of wfcdArcanes || []) {
    if (!arc?.uniqueName || !arc?.name) continue;
    // Skip internal listener helper records that have no stats (e.g., NoCostCastChanceAbility1..4Listener)
    if (arc.uniqueName.includes('Listener') && (!arc.levelStats || arc.levelStats.length === 0)) continue;
    if (arcanesIndex[arc.uniqueName]) continue;

    const tcEntry = i18nTc[arc.uniqueName] || null;
    const exp = exportUpgrades?.[arc.uniqueName] || null;

    const nameTc =
      tcEntry?.name ||
      (exp?.name ? i18n.resolveLangKey(exp.name, arc.name) : null) ||
      i18n.resolveByEnText(arc.name, false) ||
      arc.name;

    const slotGroup = classifyArcaneGroup(arc);
    const rarityId = (arc.rarity || 'rare').toLowerCase();

    let rankStatsTc = [];
    if (Array.isArray(tcEntry?.levelStats) && tcEntry.levelStats.length > 0) {
      rankStatsTc = tcEntry.levelStats.map((lv) =>
        dedupeStatLines((lv?.stats || []).map(cleanOfficialTcStatLine))
      );
    } else if (Array.isArray(arc.levelStats) && arc.levelStats.length > 0) {
      rankStatsTc = arc.levelStats.map((lv) =>
        dedupeStatLines((lv?.stats || []).map(translateFallbackLine))
      );
    }

    const maxRank = Math.max(0, rankStatsTc.length - 1);
    const statsMaxTc = rankStatsTc.length > 0 ? rankStatsTc[rankStatsTc.length - 1] : [];

    arcanesIndex[arc.uniqueName] = {
      id: arc.uniqueName,
      nameTc,
      nameEn: arc.name,
      slotGroup,
      typeEn: arc.type || 'Arcane',
      typeTc: ARCANE_TYPE_TC[slotGroup] || '賦能',
      rarityId,
      maxRank,
      imageName: arc.imageName || null,
      statsMaxTc,
      rankStatsTc,
    };
  }

  return {
    modsIndex,
    arcanesIndex,
    stats: {
      mods: Object.keys(modsIndex).length,
      arcanes: Object.keys(arcanesIndex).length,
    },
  };
}
