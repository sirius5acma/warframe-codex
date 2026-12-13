/**
 * Pure-ID Mods & Arcanes Builder
 * - Official DE Traditional Chinese translations via WFCD i18n/tc.json + ExportUpgrades.json + dict.tc.json
 * - Official ExportUpgrades.isUtility for complete Warframe & Weapon Exilus coverage (#02)
 * - Official compatibilityTags, incompatibilityTags, compatibleItems & conflictGroup for 100% game-accurate
 *   equippable-only filtering (#03 & #11)
 * - Authentic cardStyle classification (common / uncommon / rare / primed / umbra / archon / galvanized / amalgam / tome / kinbound)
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
  'RIFLE (NO AOE)': '步槍（非範圍）',
  'ASSAULT RIFLE': '突擊步槍',
  SHOTGUN: '霰彈槍',
  SNIPER: '狙擊槍',
  BOW: '弓箭',
  LAUNCHER: '發射器',
  UNIQUE: '特殊主武器',
  PRIMARY: '主武器',
  PISTOL: '手槍',
  'PISTOL (NO AOE)': '手槍（非範圍）',
  SECONDARY: '次要武器',
  TOME: '魔典',
  MELEE: '近戰',
  STANCE: '架式',
  CLAWS: '同伴利爪',
  'KAVAT CLAWS': '庫娃利爪',
  'KUBROW CLAWS': '庫狛利爪',
  'HELMINTH CLAWS': 'Helminth 利爪',
  'THROWN MELEE': '戰刃',
  DAGGER: '匕首',
  DAGGERS: '匕首',
  'DUAL DAGGERS': '雙匕首',
  SWORDS: '單手劍',
  'DUAL SWORDS': '雙劍',
  'HEAVY BLADE': '巨刃',
  NIKANAS: '侍刃',
  'TWO-HANDED NIKANA': '雙手侍刃',
  'DUAL NIKANAS': '雙侍刃',
  POLEARMS: '長柄武器',
  STAVES: '長棍',
  HAMMERS: '戰錘',
  SCYTHES: '鐮刀',
  'HEAVY SCYTHE': '重型鐮刀',
  GLAIVES: '戰刃',
  GUNBLADE: '槍刃',
  WHIPS: '長鞭',
  'BLADE AND WHIP': '劍鞭',
  'SWORD AND SHIELD': '劍盾',
  TONFAS: '拐刃',
  NUNCHAKU: '雙截棍',
  RAPIERS: '細劍',
  FISTS: '拳套',
  SPARRING: '搏擊',
  WARFANS: '戰扇',
  MACHETES: '大砍刀',
  'ASSAULT SAW': '突擊鋸',
  BAYONET: '刺刀',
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

const GENERIC_COMPAT_TAILS = new Set([
  'PlayerPowerSuit',
  'LotusLongGun',
  'LotusRifle',
  'LotusAssaultRifle',
  'LotusShotgun',
  'LotusSniperRifle',
  'LotusBow',
  'LotusSpecialRifle',
  'LotusWeapon',
  'LotusPistol',
  'LotusGrimoire',
  'PlayerMeleeWeapon',
  'LotusGlaiveWeaponBase',
  'LotusDualDagger',
  'LotusDagger',
  'LotusBeamWeapon',
  'LotusCrossbow',
]);

const GENERIC_COMPAT_NAMES_UPPER = new Set([
  'WARFRAME',
  'AURA',
  'PRIMARY',
  'RIFLE',
  'ASSAULT RIFLE',
  'RIFLE (NO AOE)',
  'SHOTGUN',
  'SNIPER',
  'BOW',
  'LAUNCHER',
  'UNIQUE',
  'PISTOL',
  'PISTOL (NO AOE)',
  'SECONDARY',
  'TOME',
  'MELEE',
  'THROWN MELEE',
  'DAGGER',
  'DAGGERS',
  'DUAL DAGGERS',
  'POLEARMS',
  'WHIPS',
  'SWORDS',
  'HEAVY BLADE',
  'STANCE',
  'ANY',
]);

// Explicit DE mutually-exclusive MOD families (cannot be equipped simultaneously on the same item)
const EXPLICIT_CONFLICT_GROUPS = {
  'steel fiber': 'warframe::fiber',
  'umbral fiber': 'warframe::fiber',
  'precision intensify': 'warframe::intensify',
  'split chamber': 'primary::rifle_multishot',
  'galvanized chamber': 'primary::rifle_multishot',
  "hell's chamber": 'primary::shotgun_multishot',
  'galvanized hell': 'primary::shotgun_multishot',
  'barrel diffusion': 'secondary::pistol_multishot',
  'amalgam barrel diffusion': 'secondary::pistol_multishot',
  'galvanized diffusion': 'secondary::pistol_multishot',
  'point strike': 'primary::rifle_crit_chance',
  'critical delay': 'primary::rifle_crit_chance',
  'blunderbuss': 'primary::shotgun_crit_chance',
  'critical deceleration': 'primary::shotgun_crit_chance',
  'pistol gambit': 'secondary::pistol_crit_chance',
  'primed pistol gambit': 'secondary::pistol_crit_chance',
  'creeping bullseye': 'secondary::pistol_crit_chance',
  'pressure point': 'melee::pressure_point',
  'primed pressure point': 'melee::pressure_point',
  'sacrificial pressure': 'melee::pressure_point',
  'true steel': 'melee::true_steel',
  'sacrificial steel': 'melee::true_steel',
  'galvanized steel': 'melee::true_steel',
  'reflex coil': 'melee::reflex_coil',
  'galvanized reflex': 'melee::reflex_coil',
  'melee elementalist': 'melee::elementalist',
  'galvanized elementalist': 'melee::elementalist',
  'argon scope': 'primary::rifle_aim_crit',
  'galvanized scope': 'primary::rifle_aim_crit',
  'hydraulic crosshairs': 'secondary::pistol_aim_crit',
  'galvanized crosshairs': 'secondary::pistol_aim_crit',
  'fatal acceleration': 'primary::shotgun_velocity',
  'galvanized acceleration': 'primary::shotgun_velocity',
  'rifle aptitude': 'primary::rifle_status',
  'galvanized aptitude': 'primary::rifle_status',
  'shotgun savvy': 'primary::shotgun_status',
  'galvanized savvy': 'primary::shotgun_status',
  'sure shot': 'secondary::pistol_status',
  'galvanized shot': 'secondary::pistol_status',
};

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
  const raw = String(compatName || '').trim();
  if (!raw) {
    const fallbackGroup = { warframe: '戰甲', primary: '主武器', secondary: '次要武器', melee: '近戰', other: '通用' };
    return fallbackGroup[slotGroup] || 'MOD';
  }
  const upper = raw.toUpperCase();
  if (COMPAT_NAME_TC[upper]) {
    return slotKind === 'stance' ? `${COMPAT_NAME_TC[upper]}架式` : COMPAT_NAME_TC[upper];
  }
  const resolved = i18n?.resolveByEnText(raw, false);
  if (resolved) return resolved;
  return raw;
}

/**
 * Determines authentic in-game Warframe MOD card frame style.
 */
function resolveCardStyle(mod, rarityId, polarityId, compatTag) {
  const en = String(mod.name || '');
  if (/\bArchon\b/i.test(en)) return 'archon';
  if (/\b(Umbral|Sacrificial)\b/i.test(en) || polarityId === 'umbra') return 'umbra';
  if (/\bGalvanized\b/i.test(en)) return 'galvanized';
  if (/\bAmalgam\b/i.test(en)) return 'amalgam';
  if (compatTag === 'tome') return 'tome';
  if (/\bKinbound\b/i.test(en)) return 'kinbound';
  if (rarityId === 'legendary' || /\bPrimed\b/i.test(en)) return 'primed';
  return rarityId || 'common';
}

/**
 * Computes canonical mutual-exclusion family key (so e.g. Flow / Primed Flow / Archon Flow cannot stack).
 */
function computeConflictGroup(modNameEn, slotGroup) {
  const lower = String(modNameEn || '').trim().toLowerCase();
  if (!lower) return null;
  if (EXPLICIT_CONFLICT_GROUPS[lower]) return EXPLICIT_CONFLICT_GROUPS[lower];
  const stripped = lower
    .replace(/^(primed|archon|umbral|sacrificial|galvanized|amalgam|flawed|kinbound)\s+/i, '')
    .trim();
  return `${slotGroup}::${stripped}`;
}

function classifyModSlot(mod, exp, isExilus) {
  const compatRaw = String(exp?.compatName || mod.compatName || '').trim();
  const compat = compatRaw.toUpperCase();
  const expCompatPath = String(exp?.compat || '');
  const expCompatTail = expCompatPath.split('/').pop() || '';
  const type = mod.type || '';

  if (compat === 'AURA' || exp?.type === 'AURA') {
    return { slotGroup: 'warframe', slotKind: 'aura', compatTag: 'aura', specificCompatEn: null };
  }
  if (type === 'Stance Mod' || exp?.type === 'STANCE') {
    return { slotGroup: 'melee', slotKind: 'stance', compatTag: 'stance', specificCompatEn: null };
  }

  // Strictly route Companion Beast Claws & Parazon mods OUT of Warframe/Melee!
  if (expCompatTail === 'TnHackingDeviceWeapon' || compat === 'PARAZON') {
    return { slotGroup: 'other', slotKind: 'normal', compatTag: 'parazon', specificCompatEn: null };
  }
  if (
    expCompatTail.includes('PetMeleeWeapon') ||
    expCompatTail.includes('PetWeapon') ||
    compat === 'CLAWS' ||
    compat.endsWith(' CLAWS')
  ) {
    return { slotGroup: 'other', slotKind: 'normal', compatTag: 'beast_claws', specificCompatEn: null };
  }

  // Exact Melee sub-class base paths
  if (expCompatTail === 'LotusGlaiveWeaponBase' || compat === 'THROWN MELEE') {
    return { slotGroup: 'melee', slotKind: isExilus ? 'exilus' : 'normal', compatTag: 'glaive', specificCompatEn: null };
  }
  if (expCompatTail === 'LotusDagger' || compat === 'DAGGERS' || compat === 'DAGGER') {
    return { slotGroup: 'melee', slotKind: isExilus ? 'exilus' : 'normal', compatTag: 'dagger', specificCompatEn: null };
  }
  if (expCompatTail === 'PlayerMeleeWeapon') {
    return { slotGroup: 'melee', slotKind: isExilus ? 'exilus' : 'normal', compatTag: 'melee', specificCompatEn: null };
  }

  const isSpecific =
    Boolean(compatRaw) &&
    !GENERIC_COMPAT_NAMES_UPPER.has(compat) &&
    (!expCompatTail || !GENERIC_COMPAT_TAILS.has(expCompatTail));
  const specificCompatEn = isSpecific ? compatRaw : null;

  if (type === 'Warframe Mod' || compat === 'WARFRAME' || exp?.type === 'WARFRAME') {
    return {
      slotGroup: 'warframe',
      slotKind: isExilus ? 'exilus' : 'normal',
      compatTag: 'warframe',
      specificCompatEn,
    };
  }
  if (type === 'Shotgun Mod' || compat === 'SHOTGUN' || expCompatTail === 'LotusShotgun') {
    return {
      slotGroup: 'primary',
      slotKind: isExilus ? 'exilus' : 'normal',
      compatTag: 'shotgun',
      specificCompatEn,
    };
  }
  if (
    type === 'Primary Mod' ||
    exp?.type === 'PRIMARY' ||
    ['PRIMARY', 'RIFLE', 'ASSAULT RIFLE', 'RIFLE (NO AOE)', 'SNIPER', 'BOW', 'LAUNCHER', 'UNIQUE'].includes(compat)
  ) {
    let tag = 'rifle';
    if (compat === 'PRIMARY' || expCompatTail === 'LotusLongGun' || compat === 'UNIQUE') tag = 'primary_any';
    else if (compat === 'SNIPER' && (exp?.compatibilityTags || []).includes('LAUNCHER_AMMO')) tag = 'primary_any';
    else if (compat === 'SNIPER' || expCompatTail === 'LotusSniperRifle') tag = 'sniper';
    else if (compat === 'BOW' || expCompatTail === 'LotusBow') tag = 'bow';
    else if (compat === 'SHOTGUN') tag = 'shotgun';
    return {
      slotGroup: 'primary',
      slotKind: isExilus ? 'exilus' : 'normal',
      compatTag: tag,
      specificCompatEn,
    };
  }
  if (
    type === 'Secondary Mod' ||
    exp?.type === 'SECONDARY' ||
    ['PISTOL', 'PISTOL (NO AOE)', 'SECONDARY', 'TOME'].includes(compat)
  ) {
    const tag = compat === 'TOME' || expCompatTail === 'LotusGrimoire' ? 'tome' : 'pistol';
    return {
      slotGroup: 'secondary',
      slotKind: isExilus ? 'exilus' : 'normal',
      compatTag: tag,
      specificCompatEn,
    };
  }
  if (
    type === 'Melee Mod' ||
    exp?.type === 'MELEE' ||
    ['MELEE', 'THROWN MELEE', 'DAGGER', 'DAGGERS', 'DUAL DAGGERS', 'POLEARMS', 'WHIPS', 'SWORDS', 'HEAVY BLADE'].includes(compat)
  ) {
    const tag = compat === 'THROWN MELEE' ? 'glaive' : compat === 'DAGGERS' || compat === 'DAGGER' ? 'dagger' : 'melee';
    return {
      slotGroup: 'melee',
      slotKind: isExilus ? 'exilus' : 'normal',
      compatTag: tag,
      specificCompatEn,
    };
  }

  return {
    slotGroup: 'other',
    slotKind: 'normal',
    compatTag: compatRaw.toLowerCase() || 'other',
    specificCompatEn,
  };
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

    const isExilus = Boolean(mod.isExilus || exp?.isUtility);

    const nameTc =
      tcEntry?.name ||
      (exp?.name ? i18n.resolveLangKey(exp.name, mod.name) : null) ||
      i18n.resolveByEnText(mod.name, false) ||
      mod.name;

    const { slotGroup, slotKind, compatTag, specificCompatEn } = classifyModSlot(mod, exp, isExilus);
    const dedupeKey = `${slotGroup}::${mod.name.toLowerCase()}`;
    if (seenModNameAndGroup.has(dedupeKey)) continue;
    seenModNameAndGroup.add(dedupeKey);

    const maxRank = Number(mod.fusionLimit ?? exp?.fusionLimit ?? 0);
    const baseDrain = Math.abs(Number(mod.baseDrain ?? exp?.baseDrain ?? 0));
    const polarityId = (mod.polarity || 'none').toLowerCase();
    const rarityId = (mod.rarity || exp?.rarity || 'common').toLowerCase();
    const cardStyle = resolveCardStyle(mod, rarityId, polarityId, compatTag);
    const compatNameRaw = exp?.compatName || mod.compatName || '';
    const compatNameTc = translateCompatName(compatNameRaw, slotKind, slotGroup, i18n);
    const compatibilityTags = Array.isArray(exp?.compatibilityTags) ? exp.compatibilityTags : [];
    const incompatibilityTags = Array.isArray(exp?.incompatibilityTags) ? exp.incompatibilityTags : [];
    const compatibleItems = Array.isArray(exp?.compatibleItems) && exp.compatibleItems.length > 0 ? exp.compatibleItems : null;
    const conflictGroup = computeConflictGroup(mod.name, slotGroup);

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
      compatName: compatNameRaw,
      compatNameTc,
      specificCompatEn,
      compatibilityTags,
      incompatibilityTags,
      compatibleItems,
      conflictGroup,
      isExilus,
      polarityId,
      rarityId,
      cardStyle,
      baseDrain,
      maxRank,
      imageName: mod.imageName || null,
      statsMaxTc,
      statsBaseTc,
      rankStatsTc: rankStatsTc.length > 0 ? rankStatsTc : [statsMaxTc],
    };
  }

  // 2. Build Arcanes Index
  for (const arc of wfcdArcanes || []) {
    if (!arc?.uniqueName || !arc?.name) continue;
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
