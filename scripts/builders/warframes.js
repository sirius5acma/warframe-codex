/**
 * Pure-ID Warframes & Crafting Recipes Builder
 * Uses ExportWarframes.json + dict.tc.json (official IDs) merged with WFCD Warframes.json stats/images.
 */

export function buildWarframes({ wfcdWarframes, exportWarframes, exportRecipes, i18n }) {
  const recipesObj = exportRecipes?.ExportRecipes || exportRecipes || {};
  const recipeByResult = new Map();
  for (const [recipeUid, recipe] of Object.entries(recipesObj)) {
    if (recipe?.resultType) {
      recipeByResult.set(recipe.resultType, { recipeUid, ...recipe });
    }
  }

  const warframesIndex = {};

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

      const depRes = i18n.resolveUniqueName(depUid, dep.name || '');
      const isBlueprint = /Blueprint$/i.test(depUid);
      const isPart = /Component$|Chassis|Systems|Helmet|Neuroptics|Blueprint$/i.test(depUid);

      let compNameEn = depRes.nameEn;
      let compNameTc = depRes.nameTc;
      if (isBlueprint && !compNameEn.toLowerCase().includes(wf.name.toLowerCase())) {
        compNameEn = `${wf.name} Blueprint`;
        compNameTc = `${resolved.nameTc} 藍圖`;
      } else if (/Helmet|Neuroptics/i.test(depUid) && !compNameEn.toLowerCase().includes(wf.name.toLowerCase())) {
        compNameEn = `${wf.name} Neuroptics`;
        compNameTc = `${resolved.nameTc} 頭部神經光元`;
      } else if (/Chassis/i.test(depUid) && !compNameEn.toLowerCase().includes(wf.name.toLowerCase())) {
        compNameEn = `${wf.name} Chassis`;
        compNameTc = `${resolved.nameTc} 機體`;
      } else if (/Systems/i.test(depUid) && !compNameEn.toLowerCase().includes(wf.name.toLowerCase())) {
        compNameEn = `${wf.name} Systems`;
        compNameTc = `${resolved.nameTc} 系統`;
      }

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
        nameTc: compNameTc,
        nameEn: compNameEn,
        count: Number(dep.itemCount || 1),
        ingredients,
      });
    }

    warframesIndex[wf.uniqueName] = {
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
  }

  return {
    warframesIndex,
    stats: {
      warframes: Object.keys(warframesIndex).length,
    },
  };
}
