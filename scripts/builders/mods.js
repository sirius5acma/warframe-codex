/**
 * Pure-ID Mods & Arcanes Builder
 * - Combines WFCD Mods.json + Arcanes.json with official ExportUpgrades.json + dict.tc.json
 * - Translates Mod & Arcane names strictly via official IDs / dict.tc.json
 * - Translates English levelStats effect lines into crisp Traditional Chinese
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

// Ordered phrase replacements (longest/most-specific phrases first) for Mod/Arcane stat lines
const STAT_PHRASES = [
  [/\bOn Headshot Kill\s*:/gi, '爆頭擊殺時：'],
  [/\bOn Heavy Attack Hit\s*:/gi, '重擊命中時：'],
  [/\bOn Heavy Attack\s*:/gi, '重擊時：'],
  [/\bOn Melee Kill\s*:/gi, '近戰擊殺時：'],
  [/\bOn Ability Cast\s*:/gi, '施放技能時：'],
  [/\bOn Critical Hit\s*:/gi, '暴擊時：'],
  [/\bOn Status Effect\s*:/gi, '觸發異常狀態時：'],
  [/\bOn Energy Pickup\s*:/gi, '拾取能量球時：'],
  [/\bOn Health Pickup\s*:/gi, '拾取生命球時：'],
  [/\bOn Headshot\s*:/gi, '爆頭時：'],
  [/\bOn Damaged\s*:/gi, '受到傷害時：'],
  [/\bOn Reload\s*:/gi, '裝填時：'],
  [/\bOn Kill\s*:/gi, '擊殺時：'],
  [/\bOn Hit\s*:/gi, '命中時：'],
  [/\bOn Equip\s*:/gi, '裝備時：'],
  [/\bWhile Aiming\s*:/gi, '瞄準時：'],
  [/\bWhile Channeling\s*:/gi, '引導時：'],
  [/\bStacks up to (\d+)x\.?/gi, '最多疊加 $1 層。'],
  [/\bfor (\d+(?:\.\d+)?)s\b/gi, '持續 $1 秒'],
  [/\b(\d+(?:\.\d+)?)s Cooldown\b/gi, '冷卻 $1 秒'],
  [/\bchance to\b/gi, '機率'],
  [/\bArcane Revive\b/gi, '賦能復活次數'],
  [/\bAbility Strength\b/gi, '技能強度'],
  [/\bAbility Duration\b/gi, '技能持續時間'],
  [/\bAbility Efficiency\b/gi, '技能效率'],
  [/\bAbility Range\b/gi, '技能範圍'],
  [/\bCasting Speed\b/gi, '施放速度'],
  [/\bEnergy Max\b/gi, '最大能量'],
  [/\bEnergy Regeneration\b/gi, '能量回復'],
  [/\bHealth Regeneration\b/gi, '生命回復'],
  [/\bShield Capacity\b/gi, '護盾容量'],
  [/\bShield Recharge Delay\b/gi, '護盾充能延遲'],
  [/\bShield Recharge\b/gi, '護盾充能'],
  [/\bTau Resistance\b/gi, 'Tau 傷害抗性'],
  [/\bwhile Invisible\b/gi, '隱身時'],
  [/\bSprint Speed\b/gi, '衝刺速度'],
  [/\bParkour Velocity\b/gi, '跑酷速度'],
  [/\bBullet Jump\b/gi, '旋身飛躍'],
  [/\bAim Glide\b/gi, '飛身瞄準'],
  [/\bWall Latch\b/gi, '壁面攀附'],
  [/\bKnockdown Recovery\b/gi, '擊倒恢復'],
  [/\bChance to Resist Knockdown\b/gi, '抵抗擊倒機率'],
  [/\bLoot Radar\b/gi, '尋物雷達'],
  [/\bEnemy Radar\b/gi, '敵人感應'],
  [/\bDirect Damage per Status Type affecting the target\b/gi, '目標身上每種異常狀態提供直接傷害'],
  [/\bMelee Damage per Status Type affecting the target\b/gi, '目標身上每種異常狀態提供近戰傷害'],
  [/\bCritical Chance for Heavy Attacks\b/gi, '重擊暴擊機率'],
  [/\bCritical Chance\b/gi, '暴擊機率'],
  [/\bCritical Damage\b/gi, '暴擊傷害'],
  [/\bStatus Chance\b/gi, '觸發機率'],
  [/\bStatus Duration\b/gi, '觸發時間'],
  [/\bMultishot\b/gi, '多重射擊'],
  [/\bFire Rate\b/gi, '射速'],
  [/\bAttack Speed\b/gi, '攻擊速度'],
  [/\bReload Speed\b/gi, '裝填速度'],
  [/\bMagazine Capacity\b/gi, '彈匣容量'],
  [/\bAmmo Maximum\b/gi, '最大彈藥量'],
  [/\bPunch Through\b/gi, '穿透'],
  [/\bProjectile Speed\b/gi, '投射物飛行速度'],
  [/\bWeapon Recoil\b/gi, '武器後座力'],
  [/\bAccuracy\b/gi, '精準度'],
  [/\bZoom\b/gi, '縮放倍率'],
  [/\bHeadshot Multiplier\b/gi, '爆頭倍率'],
  [/\bMelee Damage\b/gi, '近戰傷害'],
  [/\bCombo Duration\b/gi, '連擊持續時間'],
  [/\bInitial Combo\b/gi, '初始連擊數'],
  [/\bCombo Count Chance\b/gi, '額外連擊數機率'],
  [/\bHeavy Attack Wind Up Speed\b/gi, '重擊蓄力速度'],
  [/\bHeavy Attack Efficiency\b/gi, '重擊效率'],
  [/\bFinisher Damage\b/gi, '處決傷害'],
  [/\bRange\b/gi, '攻擊範圍'],
  [/\bDamage to Grineer\b/gi, '對 Grineer 傷害'],
  [/\bDamage to Corpus\b/gi, '對 Corpus 傷害'],
  [/\bDamage to Infested\b/gi, '對 Infested 傷害'],
  [/\bDamage to Corrupted\b/gi, '對墮落者傷害'],
  [/\bDamage to Murmur\b/gi, '對低語者傷害'],
  [/\bElectricity\b/gi, '電擊傷害'],
  [/\bToxin\b/gi, '毒素傷害'],
  [/\bHeat\b/gi, '火焰傷害'],
  [/\bCold\b/gi, '冰凍傷害'],
  [/\bRadiation\b/gi, '輻射傷害'],
  [/\bMagnetic\b/gi, '磁力傷害'],
  [/\bViral\b/gi, '病毒傷害'],
  [/\bCorrosive\b/gi, '腐蝕傷害'],
  [/\bBlast\b/gi, '爆炸傷害'],
  [/\bGas\b/gi, '毒氣傷害'],
  [/\bImpact\b/gi, '衝擊傷害'],
  [/\bPuncture\b/gi, '穿刺傷害'],
  [/\bSlash\b/gi, '切割傷害'],
  [/\bDamage\b/gi, '傷害'],
  [/\bHealth\b/gi, '生命值'],
  [/\bArmor\b/gi, '護甲'],
  [/\bShields?\b/gi, '護盾'],
  [/\bEnergy\b/gi, '能量'],
  [/\bMovement Speed\b/gi, '移動速度'],
  [/\bReload\b/gi, '裝填'],
  [/\blose\b/gi, '降低'],
  [/\breplenish\b/gi, '回復'],
  [/\bto self and allies within (\d+)m\b/gi, '（自身及 $1 公尺內隊友）'],
  [/\bSquad\b/gi, '小隊'],
  [/\bEnemies\b/gi, '敵人'],
  [/\bEnemy\b/gi, '敵人'],
];

function translateStatLine(raw) {
  let text = String(raw || '')
    .replace(/<DT_[^>]+>/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/\\n/g, '\n')
    .trim();
  if (!text) return '';
  for (const [regex, rep] of STAT_PHRASES) {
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
    const tag =
      compat === 'SNIPER'
        ? 'sniper'
        : compat === 'BOW'
        ? 'bow'
        : 'rifle';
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

export function buildModsAndArcanes({ wfcdMods, wfcdArcanes, exportUpgrades, i18n }) {
  const modsIndex = {};
  const arcanesIndex = {};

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

    const exp = exportUpgrades?.[mod.uniqueName] || null;
    const nameTc = exp?.name
      ? i18n.resolveLangKey(exp.name, mod.name)
      : i18n.resolveByEnText(mod.name, false) || mod.name;

    const { slotGroup, slotKind, compatTag } = classifyModSlot(mod);
    const dedupeKey = `${slotGroup}::${mod.name.toLowerCase()}`;
    if (seenModNameAndGroup.has(dedupeKey)) continue;
    seenModNameAndGroup.add(dedupeKey);

    const maxRank = Number(mod.fusionLimit ?? exp?.fusionLimit ?? 0);
    const baseDrain = Math.abs(Number(mod.baseDrain ?? exp?.baseDrain ?? 0));
    const polarityId = (mod.polarity || 'none').toLowerCase();
    const rarityId = (mod.rarity || exp?.rarity || 'common').toLowerCase();

    const rawLevelStats = Array.isArray(mod.levelStats) ? mod.levelStats : [];
    const maxStatsRaw = rawLevelStats.length > 0 ? rawLevelStats[rawLevelStats.length - 1]?.stats || [] : [];
    const baseStatsRaw = rawLevelStats.length > 0 ? rawLevelStats[0]?.stats || [] : [];

    const statsMaxTc = dedupeStatLines(maxStatsRaw.map(translateStatLine));
    const statsBaseTc = dedupeStatLines(baseStatsRaw.map(translateStatLine));
    const rankStatsTc = rawLevelStats.map((lv) => dedupeStatLines((lv?.stats || []).map(translateStatLine)));

    modsIndex[mod.uniqueName] = {
      id: mod.uniqueName,
      nameTc,
      nameEn: mod.name,
      slotGroup,
      slotKind,
      compatTag,
      compatName: mod.compatName || '',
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

  // 2. Build Arcanes Index
  for (const arc of wfcdArcanes || []) {
    if (!arc?.uniqueName || !arc?.name) continue;
    if (arcanesIndex[arc.uniqueName]) continue;

    const exp = exportUpgrades?.[arc.uniqueName] || null;
    const nameTc = exp?.name
      ? i18n.resolveLangKey(exp.name, arc.name)
      : i18n.resolveByEnText(arc.name, false) || arc.name;

    const slotGroup = classifyArcaneGroup(arc);
    const rarityId = (arc.rarity || 'rare').toLowerCase();
    const rawLevelStats = Array.isArray(arc.levelStats) ? arc.levelStats : [];
    const maxRank = Math.max(0, rawLevelStats.length - 1);
    const maxStatsRaw = rawLevelStats.length > 0 ? rawLevelStats[rawLevelStats.length - 1]?.stats || [] : [];
    const rankStatsTc = rawLevelStats.map((lv) => dedupeStatLines((lv?.stats || []).map(translateStatLine)));

    arcanesIndex[arc.uniqueName] = {
      id: arc.uniqueName,
      nameTc,
      nameEn: arc.name,
      slotGroup,
      typeEn: arc.type || 'Arcane',
      rarityId,
      maxRank,
      imageName: arc.imageName || null,
      statsMaxTc: dedupeStatLines(maxStatsRaw.map(translateStatLine)),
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
