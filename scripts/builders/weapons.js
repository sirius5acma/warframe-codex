/**
 * Pure-ID Weapons Builder
 * - Uses official uniqueName from WFCD Primary/Secondary/Melee datasets
 * - Fixes Zaw categoryId ("zaw") and properly writes generated Zaw fallback descriptions
 * - Preserves crafting components (uniqueName + count) for knowledge graph linking
 */

export function buildWeapons({ wfcdPrimary, wfcdSecondary, wfcdMelee, i18n }) {
  const weaponsIndex = {};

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

      const resolved = i18n.resolveUniqueName(w.uniqueName, w.name);
      const isZaw = w.type === 'Zaw Component' || w.uniqueName.includes('/ModularMelee') || w.name.includes('Zaw');
      const categoryId = isZaw ? 'zaw' : defaultCatId;
      const categoryTc = i18n.resolveEnum('weaponCategories', categoryId, categoryId);

      const typeEn = w.type || 'Unknown';
      const typeTc = i18n.resolveEnum('weaponTypes', typeEn, i18n.resolveByEnText(typeEn, false) || typeEn);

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

        let compNameEn = depRes.nameEn;
        let compNameTc = depRes.nameTc;
        if (/Blueprint$/i.test(depUid) && !compNameEn.toLowerCase().includes(w.name.toLowerCase())) {
          compNameEn = `${w.name} Blueprint`;
          compNameTc = `${resolved.nameTc} 藍圖`;
        }

        components.push({
          id: depUid,
          kind: isPart ? 'component' : 'resource',
          nameTc: compNameTc,
          nameEn: compNameEn,
          count: Number(dep.itemCount || 1),
        });
      }

      weaponsIndex[w.uniqueName] = {
        id: w.uniqueName,
        nameTc: resolved.nameTc,
        nameEn: w.name,
        categoryId,
        categoryTc,
        typeEn,
        typeTc,
        mr: Number(w.masteryReq || 0),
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
    }
  }

  return {
    weaponsIndex,
    stats: {
      weapons: Object.keys(weaponsIndex).length,
    },
  };
}
