/**
 * Pure-ID Warframes & Crafting Recipes Builder
 * - Uses ExportWarframes + ExportRecipes + dict.tc.json (100% Pure-ID naming, never overwrites cross-frame parts like Chroma -> VoltHelmet!)
 * - Auto-synthesizes brand-new Prime Warframes detected in official Relic drop tables (e.g. Kullervo Prime)
 *   until WFCD/PublicExport publishes their full stats, so they immediately appear in the Catalog & Link Graph!
 */

export function buildWarframes({ wfcdWarframes, exportWarframes, exportRecipes, relicIndex, i18n }) {
  const recipesObj = exportRecipes?.ExportRecipes || exportRecipes || {};
  const recipeByResult = new Map();
  for (const [recipeUid, recipe] of Object.entries(recipesObj)) {
    if (recipe?.resultType) {
      recipeByResult.set(recipe.resultType, { recipeUid, ...recipe });
    }
  }

  const warframesIndex = {};
  const existingNamesNorm = new Set();
  const baseByNorm = new Map();

  for (const wf of wfcdWarframes || []) {
    if (!wf?.uniqueName || wf.productCategory !== 'Suits') continue;
    if (wf.name && wf.name.includes('Dev ')) continue;

    const expWf = exportWarframes?.[wf.uniqueName] || null;
    const resolved = i18n.resolveUniqueName(wf.uniqueName, wf.name);
    const variantId = wf.isPrime || (wf.name && wf.name.includes('Prime')) ? 'prime' : 'normal';

    const expAbilities = Array.isArray(expWf?.abilities) ? expWf.abilities : [];
    const abilities = (wf.abilities || []).map((ab, idx) => {
      const expAb = expAbilities[idx] || null;
      const nameTc = expAb?.name
        ? i18n.resolveLangKey(expAb.name, ab.name)
        : i18n.resolveByEnText(ab.name, false) || ab.name;
      const descTc = i18n.cleanDescription(
        expAb?.description ? i18n.resolveLangKey(expAb.description, ab.description) : ab.description || ''
      );
      return {
        id: ab.uniqueName || expAb?.abilityUniqueName || `${wf.uniqueName}#ab${idx}`,
        nameTc,
        nameEn: ab.name || '',
        descTc,
        imageName: ab.imageName || null,
      };
    });

    const passiveTc = i18n.cleanDescription(
      expWf?.passiveDescription
        ? i18n.resolveLangKey(expWf.passiveDescription, wf.passiveDescription || '')
        : wf.passiveDescription || ''
    );

    const components = [];
    for (const dep of wf.components || []) {
      const depUid = dep.uniqueName;
      if (!depUid || depUid === wf.uniqueName) continue;

      // Resolve STRICTLY by the component's own uniqueName (via ExportCatalog + ExportRecipes owner map)
      const depRes = i18n.resolveUniqueName(depUid, dep.name || '');
      const isPart = /Component$|Chassis|Systems|Helmet|Neuroptics|Blueprint$/i.test(depUid);

      const subRecipe = recipeByResult.get(depUid);
      const ingredients = [];
      if (subRecipe?.ingredients) {
        for (const ing of subRecipe.ingredients) {
          if (!ing?.ItemType) continue;
          const matRes = i18n.resolveUniqueName(ing.ItemType);
          ingredients.push({
            id: ing.ItemType,
            nameTc: matRes.nameTc,
            nameEn: matRes.nameEn,
            count: Number(ing.ItemCount || 1),
          });
        }
      }

      components.push({
        id: depUid,
        kind: isPart ? 'component' : 'resource',
        nameTc: depRes.nameTc,
        nameEn: depRes.nameEn,
        count: Number(dep.itemCount || 1),
        ingredients,
      });
    }

    const record = {
      id: wf.uniqueName,
      nameTc: resolved.nameTc,
      nameEn: wf.name || resolved.nameEn,
      variantId,
      mr: Number(wf.masteryReq || 0),
      vaulted: Boolean(wf.vaulted),
      imageName: wf.imageName || null,
      descTc: resolved.descTc || wf.description || '',
      passiveTc,
      stats: {
        health: Number(wf.health || 0),
        shield: Number(wf.shield || 0),
        armor: Number(wf.armor || 0),
        power: Number(wf.power || 0),
        sprintSpeed: Number(wf.sprintSpeed || 1),
      },
      aura: wf.aura || null,
      polarities: Array.isArray(wf.polarities) ? wf.polarities : [],
      build: {
        timeSec: Number(wf.buildTime || 0),
        credits: Number(wf.buildPrice || 0),
        rushPlat: Number(wf.skipBuildTimePrice || 0),
      },
      abilities,
      components,
    };

    warframesIndex[wf.uniqueName] = record;
    const normName = i18n.normalizeKey(record.nameEn);
    existingNamesNorm.add(normName);
    if (variantId === 'normal') baseByNorm.set(normName, record);
  }

  // =========================================================================
  // Auto-detect newest Prime Warframes present in official Relic drop tables
  // (e.g. Kullervo Prime) that WFCD/PublicExport hasn't synced stats for yet.
  // =========================================================================
  const pendingPrimeParts = new Map(); // normParentEn -> { nameEn, parts: Map<itemId, reward> }
  for (const relic of Object.values(relicIndex || {})) {
    for (const r of relic.rewards || []) {
      const m = (r.nameEn || '').match(/^(.+?\s+Prime)\s+(Blueprint|Neuroptics Blueprint|Chassis Blueprint|Systems Blueprint)$/i);
      if (!m) continue;
      const parentEn = m[1].trim();
      const parentNorm = i18n.normalizeKey(parentEn);
      if (existingNamesNorm.has(parentNorm)) continue;

      if (!pendingPrimeParts.has(parentNorm)) {
        pendingPrimeParts.set(parentNorm, { nameEn: parentEn, parts: new Map() });
      }
      pendingPrimeParts.get(parentNorm).parts.set(r.itemId, r);
    }
  }

  let autoAddedPending = 0;
  for (const [parentNorm, group] of pendingPrimeParts.entries()) {
    // Only synthesize as Warframe if it has Neuroptics or Chassis (excludes Archwings like Odonata Prime)
    const partNames = Array.from(group.parts.values()).map((p) => p.nameEn.toLowerCase());
    const hasWfPart = partNames.some((n) => n.includes('neuroptics') || n.includes('chassis'));
    if (!hasWfPart) continue;

    const baseEn = group.nameEn.replace(/\s+prime$/i, '').trim();
    const baseWf = baseByNorm.get(i18n.normalizeKey(baseEn)) || null;
    const pendingId = `pending:wf:${parentNorm.replace(/\s+/g, '_')}`;
    const nameTc = i18n.resolveBaseOrPrimeName(group.nameEn) || group.nameEn;

    warframesIndex[pendingId] = {
      id: pendingId,
      nameTc,
      nameEn: group.nameEn,
      variantId: 'prime',
      mr: baseWf?.mr || 0,
      vaulted: false,
      pendingStats: true,
      imageName: baseWf?.imageName || null,
      descTc: `【最新上架 Prime 戰甲】官方掉落表已收錄其遺物部件，詳細數值與技能將待官方資料庫同步後自動更新。${baseWf?.descTc ? `\n\n原型簡介：${baseWf.descTc}` : ''}`,
      passiveTc: baseWf?.passiveTc || '',
      stats: baseWf?.stats || { health: 0, shield: 0, armor: 0, power: 0, sprintSpeed: 1 },
      aura: baseWf?.aura || null,
      polarities: baseWf?.polarities || [],
      build: { timeSec: 259200, credits: 25000, rushPlat: 50 },
      abilities: baseWf?.abilities || [],
      components: Array.from(group.parts.values()).map((r) => ({
        id: r.itemId,
        kind: 'component',
        nameTc: r.nameTc,
        nameEn: r.nameEn,
        count: 1,
        ingredients: [],
      })),
    };
    autoAddedPending++;
  }

  return {
    warframesIndex,
    stats: {
      warframes: Object.keys(warframesIndex).length,
      pendingWarframesAdded: autoAddedPending,
    },
  };
}
