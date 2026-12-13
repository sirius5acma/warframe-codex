/**
 * Pure-ID Weapons Builder
 * - Uses official uniqueName from WFCD Primary/Secondary/Melee datasets + DE ExportWeapons.json
 * - Extracts official maxLevelCap (40 for Kuva/Tenet/Coda/Paracesis), built-in polarities & stancePolarity,
 *   and official compatibilityTags / stanceTag for exact Stance & Exilus filtering
 * - Auto-synthesizes newest Prime Weapons detected in official Relic drop tables
 */

const STANCE_TAG_TO_TYPE_EN = {
  SWORDS_STANCE: 'Sword',
  DUAL_SWORDS_STANCE: 'Dual Swords',
  NIKANAS_STANCE: 'Nikana',
  LONG_KATANA_STANCE: 'Two-Handed Nikana',
  DUAL_KATANAS_STANCE: 'Dual Swords',
  SCYTHES_STANCE: 'Scythe',
  'HEAVY SCYTHE_STANCE': 'Heavy Scythe',
  POLEARMS_STANCE: 'Polearm',
  STAVES_STANCE: 'Staff',
  HEAVY_BLADE_STANCE: 'Heavy Blade',
  HAMMERS_STANCE: 'Hammer',
  DAGGERS_STANCE: 'Dagger',
  DUAL_DAGGERS_STANCE: 'Dual Daggers',
  FIST_STANCE: 'Fist',
  SPARRING_STANCE: 'Sparring',
  GLAIVES_STANCE: 'Glaive',
  GUNBLADE_STANCE: 'Gunblade',
  WHIPS_STANCE: 'Whip',
  SWORDS_AND_SHIELD_STANCE: 'Sword and Shield',
  TONFA_STANCE: 'Tonfa',
  NUNCHAKU_STANCE: 'Nunchaku',
  RAPIER_STANCE: 'Rapier',
  CLAWS_STANCE_STANCE: 'Claws',
  BLADE_AND_WHIP_STANCE: 'Blade and Whip',
  WARFAN_STANCE: 'Warfan',
  BLADESAW_STANCE: 'Assault Saw',
  MACHETES_STANCE: 'Sword',
  BAYONET: 'Melee',
};

const STANCE_TAG_TO_TC = {
  SWORDS_STANCE: '單手劍',
  DUAL_SWORDS_STANCE: '雙劍',
  NIKANAS_STANCE: '侍刃',
  LONG_KATANA_STANCE: '雙手侍刃',
  DUAL_KATANAS_STANCE: '雙侍刃',
  SCYTHES_STANCE: '鐮刀',
  'HEAVY SCYTHE_STANCE': '重型鐮刀',
  POLEARMS_STANCE: '長柄武器',
  STAVES_STANCE: '長棍',
  HEAVY_BLADE_STANCE: '巨刃',
  HAMMERS_STANCE: '戰錘',
  DAGGERS_STANCE: '匕首',
  DUAL_DAGGERS_STANCE: '雙匕首',
  FIST_STANCE: '拳套',
  SPARRING_STANCE: '搏擊',
  GLAIVES_STANCE: '戰刃',
  GUNBLADE_STANCE: '槍刃',
  WHIPS_STANCE: '長鞭',
  SWORDS_AND_SHIELD_STANCE: '劍盾',
  TONFA_STANCE: '拐刃',
  NUNCHAKU_STANCE: '雙截棍',
  RAPIER_STANCE: '細劍',
  CLAWS_STANCE_STANCE: '利爪',
  BLADE_AND_WHIP_STANCE: '劍鞭',
  WARFAN_STANCE: '戰扇',
  BLADESAW_STANCE: '突擊鋸',
  MACHETES_STANCE: '大砍刀',
  BAYONET: '刺刀',
};

function inferStanceTagFromUid(uid) {
  const s = String(uid || '').toLowerCase();
  if (s.includes('tonfa')) return 'TONFA_STANCE';
  if (s.includes('fist')) return 'FIST_STANCE';
  if (s.includes('glaive')) return 'GLAIVES_STANCE';
  if (s.includes('nikana') || s.includes('katana')) return 'NIKANAS_STANCE';
  if (s.includes('heavyblade') || s.includes('greatsword')) return 'HEAVY_BLADE_STANCE';
  if (s.includes('polearm')) return 'POLEARMS_STANCE';
  if (s.includes('hammer')) return 'HAMMERS_STANCE';
  if (s.includes('scythe')) return 'SCYTHES_STANCE';
  if (s.includes('claw')) return 'CLAWS_STANCE_STANCE';
  if (s.includes('dagger')) return 'DAGGERS_STANCE';
  if (s.includes('warfan')) return 'WARFAN_STANCE';
  if (s.includes('bayonet')) return 'BAYONET';
  return null;
}

function extractStanceTag(exp, uniqueName, exportWeapons) {
  const tags = Array.isArray(exp?.compatibilityTags) ? exp.compatibilityTags : [];
  const direct = tags.find((t) => t.endsWith('_STANCE') || t === 'BAYONET');
  if (direct) return direct;

  if (exp?.parentName && exportWeapons?.[exp.parentName]) {
    const pTags = exportWeapons[exp.parentName].compatibilityTags || [];
    const fromParent = pTags.find((t) => t.endsWith('_STANCE') || t === 'BAYONET');
    if (fromParent) return fromParent;
  }

  return inferStanceTagFromUid(uniqueName);
}

export function buildWeapons({ wfcdPrimary, wfcdSecondary, wfcdMelee, exportWeapons, relicIndex, i18n }) {
  const weaponsIndex = {};
  const existingNamesNorm = new Set();
  const baseByNorm = new Map();
  const expMap = exportWeapons || {};

  const datasets = [
    { categoryId: 'primary', items: wfcdPrimary || [] },
    { categoryId: 'secondary', items: wfcdSecondary || [] },
    { categoryId: 'melee', items: wfcdMelee || [] },
  ];

  for (const { categoryId: defaultCatId, items } of datasets) {
    for (const w of items) {
      if (!w?.uniqueName || !w?.name) continue;
      if (w.name.includes('Dev ')) continue;
      if (weaponsIndex[w.uniqueName]) continue;

      const exp = expMap[w.uniqueName] || null;
      const resolved = i18n.resolveUniqueName(w.uniqueName, w.name);
      const isZaw = w.type === 'Zaw Component' || w.uniqueName.includes('/ModularMelee') || w.name.includes('Zaw');
      const categoryId = isZaw ? 'zaw' : defaultCatId;
      const categoryTc = i18n.resolveEnum('weaponCategories', categoryId, categoryId);

      const compatibilityTags = Array.isArray(exp?.compatibilityTags) ? exp.compatibilityTags : [];
      let stanceTag = categoryId === 'melee' ? extractStanceTag(exp, w.uniqueName, expMap) : null;

      const typeEn =
        categoryId === 'melee' && stanceTag && STANCE_TAG_TO_TYPE_EN[stanceTag]
          ? STANCE_TAG_TO_TYPE_EN[stanceTag]
          : w.type || 'Unknown';
      const typeTc =
        categoryId === 'melee' && stanceTag && STANCE_TAG_TO_TC[stanceTag]
          ? STANCE_TAG_TO_TC[stanceTag]
          : i18n.resolveEnum('weaponTypes', typeEn, i18n.resolveByEnText(typeEn, false) || typeEn);

      let descTc = resolved.descTc || i18n.resolveByEnText(w.description || '', false) || w.description || '';
      if (isZaw && !descTc.trim()) {
        descTc = `模組化近戰武器 (Zaw) 的「${typeTc}」組件，可於地球希圖斯 Hok 鐵砧處組裝。`;
      }

      const components = [];
      for (const dep of w.components || []) {
        const depUid = dep.uniqueName;
        if (!depUid || depUid === w.uniqueName) continue;

        const depRes = i18n.resolveUniqueName(depUid, dep.name || '');
        const isPart = /Blueprint$|WeaponParts|Barrel|Receiver|Stock|Blade|Handle|Grip|Link|String|Limb|Hilt|Guard|Gauntlet|Disc|Head|Ornament|Pouch|Stars/i.test(depUid);

        components.push({
          id: depUid,
          kind: isPart ? 'component' : 'resource',
          nameTc: depRes.nameTc,
          nameEn: depRes.nameEn,
          count: Number(dep.itemCount || 1),
        });
      }

      const polarities = Array.isArray(w.polarities)
        ? w.polarities.map((p) => String(p || 'none').toLowerCase())
        : [];
      const stancePolarity = w.stancePolarity ? String(w.stancePolarity).toLowerCase() : 'none';
      const maxLevelCap = Number(exp?.maxLevelCap || 30);

      const record = {
        id: w.uniqueName,
        nameTc: resolved.nameTc,
        nameEn: w.name,
        categoryId,
        categoryTc,
        typeEn,
        typeTc,
        mr: Number(w.masteryReq || 0),
        maxLevelCap,
        polarities,
        stancePolarity,
        stanceTag,
        compatibilityTags,
        isPrime: Boolean(w.isPrime || w.name.includes('Prime')),
        vaulted: Boolean(w.vaulted),
        imageName: w.imageName || null,
        descTc,
        stats: {
          critChance: w.criticalChance ? Number((w.criticalChance * 100).toFixed(1)) : 0,
          critMultiplier: Number(w.criticalMultiplier || 0),
          statusChance: w.procChance ? Number((w.procChance * 100).toFixed(1)) : 0,
          totalDamage: Number((w.totalDamage || 0).toFixed ? Number(w.totalDamage).toFixed(1) : w.totalDamage || 0),
          fireRate: w.fireRate ? Number(Number(w.fireRate).toFixed(2)) : 0,
        },
        components,
      };

      weaponsIndex[w.uniqueName] = record;
      const normName = i18n.normalizeKey(w.name);
      existingNamesNorm.add(normName);
      if (!record.isPrime) baseByNorm.set(normName, record);
    }
  }

  // Inherit stanceTag from base weapon for brand-new Prime Melees whose ExportWeapons entry lacks *_STANCE (e.g. Vitrica Prime)
  for (const wpn of Object.values(weaponsIndex)) {
    if (wpn.categoryId === 'melee' && !wpn.stanceTag && wpn.isPrime) {
      const baseNorm = i18n.normalizeKey(wpn.nameEn.replace(/\s+prime$/i, '').trim());
      const baseWpn = baseByNorm.get(baseNorm);
      if (baseWpn?.stanceTag) {
        wpn.stanceTag = baseWpn.stanceTag;
        wpn.typeEn = baseWpn.typeEn;
        wpn.typeTc = baseWpn.typeTc;
      }
    }
  }

  // =========================================================================
  // Auto-detect newest Prime Weapons present in official Relic drop tables
  // =========================================================================
  const pendingWeaponParts = new Map();
  const weaponPartPattern = /^(.+?\s+Prime)\s+(Blueprint|Barrel|Receiver|Stock|Blade|Handle|Grip|String|Upper Limb|Lower Limb|Hilt|Guard|Gauntlet|Disc|Head|Ornament|Pouch|Stars|Link|Motor|Chain|Boot)$/i;

  for (const relic of Object.values(relicIndex || {})) {
    for (const r of relic.rewards || []) {
      const m = (r.nameEn || '').match(weaponPartPattern);
      if (!m) continue;
      const parentEn = m[1].trim();
      const parentNorm = i18n.normalizeKey(parentEn);
      if (existingNamesNorm.has(parentNorm)) continue;

      if (!pendingWeaponParts.has(parentNorm)) {
        pendingWeaponParts.set(parentNorm, { nameEn: parentEn, parts: new Map() });
      }
      pendingWeaponParts.get(parentNorm).parts.set(r.itemId, r);
    }
  }

  let autoAddedPending = 0;
  for (const [parentNorm, group] of pendingWeaponParts.entries()) {
    const partNames = Array.from(group.parts.values()).map((p) => p.nameEn.toLowerCase());
    const hasWeaponPart = partNames.some((n) => !n.endsWith(' blueprint'));
    if (!hasWeaponPart) continue;

    const baseEn = group.nameEn.replace(/\s+prime$/i, '').trim();
    const baseWpn = baseByNorm.get(i18n.normalizeKey(baseEn)) || null;
    if (!baseWpn) continue;
    const categoryId = baseWpn.categoryId;
    const categoryTc = i18n.resolveEnum('weaponCategories', categoryId, categoryId);

    const pendingId = `pending:wpn:${parentNorm.replace(/\s+/g, '_')}`;
    const nameTc = i18n.resolveBaseOrPrimeName(group.nameEn) || group.nameEn;

    weaponsIndex[pendingId] = {
      id: pendingId,
      nameTc,
      nameEn: group.nameEn,
      categoryId,
      categoryTc,
      typeEn: baseWpn?.typeEn || 'Prime',
      typeTc: baseWpn?.typeTc || 'Prime 武器',
      mr: baseWpn?.mr || 0,
      maxLevelCap: baseWpn?.maxLevelCap || 30,
      polarities: baseWpn?.polarities || [],
      stancePolarity: baseWpn?.stancePolarity || 'none',
      stanceTag: baseWpn?.stanceTag || null,
      compatibilityTags: baseWpn?.compatibilityTags || [],
      isPrime: true,
      vaulted: false,
      pendingStats: true,
      imageName: null,
      descTc: `【最新上架 Prime 武器】官方掉落表已收錄其遺物部件，官方 Prime 圖片與完整數值待上游資料庫同步後自動更新。${baseWpn?.descTc ? `\n\n原型簡介：${baseWpn.descTc}` : ''}`,
      stats: baseWpn?.stats || { critChance: 0, critMultiplier: 0, statusChance: 0, totalDamage: 0, fireRate: 0 },
      components: Array.from(group.parts.values()).map((r) => ({
        id: r.itemId,
        kind: 'component',
        nameTc: r.nameTc,
        nameEn: r.nameEn,
        count: 1,
      })),
    };
    autoAddedPending++;
  }

  return {
    weaponsIndex,
    stats: {
      weapons: Object.keys(weaponsIndex).length,
      pendingWeaponsAdded: autoAddedPending,
    },
  };
}
