/**
 * Two-Layer Pure-ID Translation Engine
 * Layer 1: Official Public Export Plus (dict.tc.json / dict.en.json)
 *          indexed via official uniqueName -> ExportWarframes / ExportWeapons / ExportResources / ExportRecipes
 * Layer 2: External ID-keyed override file (scripts/config/i18n-overrides.json)
 */

export function normalizeKey(str) {
  return String(str || '')
    .replace(/['’`]/g, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function cleanDescription(text) {
  return String(text || '')
    .replace(/<DT_[^>]+>/g, '')
    .replace(/<ARCHWING>\s*/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\|[A-Z0-9_]+\|/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const PART_SUFFIX_TC = {
  blueprint: '藍圖',
  systems: '系統',
  chassis: '機體',
  neuroptics: '頭部神經光元',
  helmet: '頭部神經光元',
  barrel: '槍管',
  receiver: '槍機',
  stock: '槍托',
  blade: '刀刃',
  handle: '握柄',
  grip: '握把',
  string: '弓弦',
  'upper limb': '上弓臂',
  'lower limb': '下弓臂',
  hilt: '劍柄',
  guard: '護手',
  gauntlet: '拳套',
  disc: '圓盤',
  head: '錘頭',
  ornament: '飾品',
  pouch: '彈袋',
  stars: '飛鏢',
  link: '連接環',
  carapace: '外殼',
  cerebrum: '頭部',
  harness: '外甲',
  wings: '機翼',
  motor: '馬達',
  chain: '鍊條',
  boot: '靴套',
};

export function createI18nResolver({
  dictTc,
  dictEn,
  exportResources,
  exportWarframes,
  exportWeapons,
  exportRecipes,
  exportFactions,
  exportMissionTypes,
  overrides,
}) {
  const missingTracker = new Map();

  // Unified catalog: uniqueName -> { name, description }
  const exportCatalog = new Map();
  const registerCatalog = (obj) => {
    for (const [uid, entry] of Object.entries(obj || {})) {
      if (entry && typeof entry === 'object') {
        exportCatalog.set(uid, entry);
      }
    }
  };
  registerCatalog(exportResources);
  registerCatalog(exportWarframes);
  registerCatalog(exportWeapons);

  const recipesObj = exportRecipes?.ExportRecipes || exportRecipes || {};

  // Reverse index: normalized official EN string -> official langKey
  const enToLangKey = new Map();
  for (const [langKey, enText] of Object.entries(dictEn || {})) {
    if (!enText || typeof enText !== 'string') continue;
    const cleaned = enText.replace(/<ARCHWING>\s*/gi, '').trim();
    const norm = normalizeKey(cleaned);
    if (!norm) continue;
    if (
      !enToLangKey.has(norm) ||
      langKey.includes('/Items/') ||
      langKey.includes('/Suits/') ||
      langKey.includes('/Weapons/') ||
      langKey.includes('/Primes/')
    ) {
      enToLangKey.set(norm, langKey);
    }
  }

  // Normalized EN name -> canonical uniqueName
  const enToUniqueName = new Map();
  for (const [uid, entry] of exportCatalog.entries()) {
    const rawEn = entry?.name ? dictEn?.[entry.name] : null;
    if (rawEn) {
      const cleaned = rawEn.replace(/<ARCHWING>\s*/gi, '').trim();
      const norm = normalizeKey(cleaned);
      if (!enToUniqueName.has(norm)) enToUniqueName.set(norm, uid);
    }
  }

  // Build Pure-ID Blueprint/Component Owner Map from ExportRecipes!
  // 1) blueprintUid -> resultType (e.g., VOLTBlueprint -> /Lotus/Powersuits/Volt/Volt)
  // 2) warframe/weapon componentUid -> owner resultType (only when component stem matches owner, never cross-frame like Chroma->VoltHelmet!)
  const recipeResultByUid = new Map();
  const componentOwnerByUid = new Map();

  for (const [recipeUid, recipe] of Object.entries(recipesObj)) {
    if (!recipe?.resultType) continue;
    recipeResultByUid.set(recipeUid, recipe.resultType);

    // Register warframe/weapon part ownership ONLY if the recipe builds a Warframe or Weapon
    // and the component's own filename stem matches that Warframe/Weapon!
    const resultEntry = exportCatalog.get(recipe.resultType);
    if (resultEntry && Array.isArray(recipe.ingredients)) {
      const resultEnRaw = resultEntry.name ? dictEn?.[resultEntry.name] || '' : '';
      const resultStem = normalizeKey(resultEnRaw.replace(/<ARCHWING>\s*/gi, '')).replace(/[^a-z0-9]/g, '');
      const resultUidStem = recipe.resultType.split('/').pop().toLowerCase().replace(/[^a-z0-9]/g, '');

      for (const ing of recipe.ingredients) {
        const ingUid = ing?.ItemType;
        if (!ingUid || exportCatalog.has(ingUid)) continue; // skip real resources
        if (!/Component$|Helmet|Chassis|Systems|WeaponParts/i.test(ingUid)) continue;

        const ingFile = ingUid.split('/').pop().toLowerCase().replace(/[^a-z0-9]/g, '');
        const matchesOwner =
          (resultStem.length >= 3 && ingFile.startsWith(resultStem)) ||
          (resultUidStem.length >= 3 && ingFile.startsWith(resultUidStem));

        if (matchesOwner && !componentOwnerByUid.has(ingUid)) {
          componentOwnerByUid.set(ingUid, recipe.resultType);
        }
      }
    }
  }

  function recordMissing(category, key, enHint = '') {
    const id = `${category}:${key}`;
    if (!missingTracker.has(id)) {
      missingTracker.set(id, { category, key, enHint });
    }
  }

  function stripArchwingTag(str) {
    return String(str || '').replace(/<ARCHWING>\s*/gi, '').trim();
  }

  function resolveLangKey(langKey, fallback = '') {
    if (!langKey) return fallback;
    if (overrides?.langKeys?.[langKey]) return overrides.langKeys[langKey];
    if (dictTc?.[langKey]) return stripArchwingTag(dictTc[langKey]);
    const en = stripArchwingTag(dictEn?.[langKey] || fallback || langKey.split('/').pop());
    recordMissing('langKey', langKey, en);
    return en;
  }

  function resolveLangKeyEn(langKey, fallback = '') {
    if (!langKey) return fallback;
    if (dictEn?.[langKey]) return stripArchwingTag(dictEn[langKey]);
    return stripArchwingTag(fallback || langKey.split('/').pop());
  }

  function resolveEnum(group, id, fallback = '') {
    if (!id) return fallback;
    if (group === 'factions' && exportFactions?.[id]?.name) {
      const langKey = exportFactions[id].name;
      if (dictTc?.[langKey]) return stripArchwingTag(dictTc[langKey]);
    }
    if (group === 'missionTypes' && exportMissionTypes?.[id]?.name) {
      const langKey = exportMissionTypes[id].name;
      if (dictTc?.[langKey]) return stripArchwingTag(dictTc[langKey]);
    }
    const hit = overrides?.[group]?.[id];
    if (hit) return hit;
    recordMissing(group, id, fallback || id);
    return fallback || id;
  }

  /**
   * Resolve any official uniqueName (/Lotus/...) cleanly:
   * 1. Direct ExportCatalog lookup (Warframes / Weapons / Resources)
   * 2. Direct ExportRecipes lookup (VOLTBlueprint -> Volt 藍圖, BoltorBlueprint -> 螺釘步槍 藍圖)
   * 3. Direct componentOwnerByUid lookup (VOLTHelmetComponent -> Volt 頭部神經光元 — never overwritten by Chroma!)
   */
  function resolveUniqueName(uniqueName, fallbackEn = '') {
    if (!uniqueName) return { nameTc: fallbackEn, nameEn: fallbackEn, descTc: '', descEn: '' };

    const entry = exportCatalog.get(uniqueName);
    if (entry) {
      const expNameEn = entry.name ? stripArchwingTag(dictEn?.[entry.name] || '') : '';
      const expNameTc = entry.name ? stripArchwingTag(dictTc?.[entry.name] || '') : '';
      const expDescEn = entry.description ? dictEn?.[entry.description] || '' : '';
      const expDescTc = entry.description ? dictTc?.[entry.description] || '' : '';

      const nameEn = expNameEn || fallbackEn || uniqueName.split('/').pop();
      const nameTc = overrides?.uniqueNames?.[uniqueName] || expNameTc || resolveByEnText(nameEn, false) || nameEn;
      return {
        nameTc,
        nameEn,
        descTc: cleanDescription(expDescTc || expDescEn),
        descEn: cleanDescription(expDescEn),
      };
    }

    // 2. Blueprint recipe uniqueName -> look up its resultType in official catalog!
    const recipeResultUid = recipeResultByUid.get(uniqueName);
    if (recipeResultUid && recipeResultUid !== uniqueName && exportCatalog.has(recipeResultUid)) {
      const parent = resolveUniqueName(recipeResultUid);
      return {
        nameTc: overrides?.uniqueNames?.[uniqueName] || (parent.nameTc.includes('藍圖') ? parent.nameTc : `${parent.nameTc} 藍圖`),
        nameEn: parent.nameEn.toLowerCase().includes('blueprint') ? parent.nameEn : `${parent.nameEn} Blueprint`,
        descTc: '',
        descEn: '',
      };
    }

    // 3. Warframe/Weapon sub-component uniqueName -> look up its true owner!
    const ownerUid = componentOwnerByUid.get(uniqueName);
    if (ownerUid && exportCatalog.has(ownerUid)) {
      const owner = resolveUniqueName(ownerUid);
      let partEn = '';
      let partTc = '';
      if (/Helmet|Neuroptics/i.test(uniqueName)) { partEn = 'Neuroptics'; partTc = '頭部神經光元'; }
      else if (/Chassis/i.test(uniqueName)) { partEn = 'Chassis'; partTc = '機體'; }
      else if (/Systems/i.test(uniqueName)) { partEn = 'Systems'; partTc = '系統'; }
      else if (/Blueprint$/i.test(uniqueName)) { partEn = 'Blueprint'; partTc = '藍圖'; }

      if (partTc) {
        return {
          nameTc: overrides?.uniqueNames?.[uniqueName] || `${owner.nameTc} ${partTc}`,
          nameEn: `${owner.nameEn} ${partEn}`,
          descTc: '',
          descEn: '',
        };
      }
    }

    const nameEn = fallbackEn || uniqueName.split('/').pop();
    let nameTc = overrides?.uniqueNames?.[uniqueName] || null;
    if (!nameTc && nameEn) {
      nameTc = resolveByEnText(nameEn, false);
    }
    if (!nameTc) {
      recordMissing('uniqueName', uniqueName, nameEn);
      nameTc = nameEn;
    }
    return { nameTc, nameEn, descTc: '', descEn: '' };
  }

  /**
   * Resolve base equipment name, supporting new Primes (e.g. "Rauta Prime" -> base "Rauta" -> "牢銕 Prime")
   */
  function resolveBaseOrPrimeName(enName) {
    const norm = normalizeKey(enName);
    if (overrides?.enFallback?.[norm]) return overrides.enFallback[norm];

    const directKey = enToLangKey.get(norm);
    if (directKey && dictTc?.[directKey]) return stripArchwingTag(dictTc[directKey]);

    // If "<Base> Prime" is too new for dict.tc.json, look up "<Base>" in official dict.tc.json!
    if (norm.endsWith(' prime')) {
      const baseEn = enName.replace(/\s+prime$/i, '').trim();
      const baseKey = enToLangKey.get(normalizeKey(baseEn));
      if (baseKey && dictTc?.[baseKey]) {
        return `${stripArchwingTag(dictTc[baseKey])} Prime`;
      }
    }
    return null;
  }

  function resolveByEnText(enText, trackMissing = true) {
    if (!enText) return '';
    const cleaned = stripArchwingTag(enText);
    const norm = normalizeKey(cleaned);
    if (!norm) return cleaned;

    if (overrides?.enFallback?.[norm]) return overrides.enFallback[norm];

    // 1. Direct official EN -> langKey -> TC
    const directLangKey = enToLangKey.get(norm);
    if (directLangKey && dictTc?.[directLangKey]) {
      return stripArchwingTag(dictTc[directLangKey]);
    }

    // 2. Quantity prefixes like "240X Polymer Bundle" or "1200X Kuva"
    const qtyMatch = cleaned.match(/^(\d+(?:,\d+)*)\s*[xX]\s+(.+)$/);
    if (qtyMatch) {
      const baseTc = resolveByEnText(qtyMatch[2], false);
      if (baseTc && baseTc !== qtyMatch[2]) {
        return `${qtyMatch[1]}x ${baseTc}`;
      }
    }

    // 3. Relic drop strings like "Lith V1 Relic"
    const relicMatch = cleaned.match(/^(Lith|Meso|Neo|Axi|Requiem|Vanguard)\s+([^\s]+)\s+Relic$/i);
    if (relicMatch) {
      const eraId = relicMatch[1].toLowerCase();
      const eraTc = overrides?.relicEras?.[eraId] || relicMatch[1];
      return `${eraTc} ${relicMatch[2]} 遺物`;
    }

    // 4. Equipment + Part + optional Blueprint (e.g. "Kullervo Prime Systems Blueprint", "Rauta Prime Stock", "Vitrica Prime Blade")
    const hasBp = /\s+blueprint$/i.test(cleaned);
    const withoutBp = hasBp ? cleaned.replace(/\s+blueprint$/i, '').trim() : cleaned;

    const partRegex = /^(.+?)\s+(upper limb|lower limb|neuroptics|chassis|systems|helmet|barrel|receiver|stock|blade|handle|grip|string|hilt|guard|gauntlet|disc|head|ornament|pouch|stars|link|carapace|cerebrum|harness|wings|motor|chain|boot)$/i;
    const partMatch = withoutBp.match(partRegex);
    if (partMatch) {
      const parentEn = partMatch[1].trim();
      const partKey = partMatch[2].toLowerCase();
      const parentTc = resolveBaseOrPrimeName(parentEn) || parentEn;
      const partTc = PART_SUFFIX_TC[partKey] || partMatch[2];
      // If parent resolved OR it's a known Prime item (like Kullervo Prime whose official TC is also Kullervo Prime)
      if (parentTc !== parentEn || /\bprime\b/i.test(parentEn)) {
        return `${parentTc} ${partTc}${hasBp ? ' 藍圖' : ''}`;
      }
    }

    // 5. Standalone "<Item> Blueprint" (e.g. "Odonata Prime Blueprint", "Vitrica Prime Blueprint", "Kullervo Prime Blueprint")
    if (hasBp) {
      const parentTc = resolveBaseOrPrimeName(withoutBp);
      if (parentTc) {
        return parentTc.includes('藍圖') ? parentTc : `${parentTc} 藍圖`;
      }
      if (/\bprime\b/i.test(withoutBp)) {
        return `${withoutBp} 藍圖`;
      }
    }

    // 6. Direct Prime base name fallback (e.g. "Rauta Prime" -> "牢銕 Prime")
    const primeResolved = resolveBaseOrPrimeName(cleaned);
    if (primeResolved) return primeResolved;

    if (trackMissing) {
      recordMissing('enText', norm, cleaned);
    }
    return cleaned;
  }

  function findUniqueNameByEn(enText) {
    if (!enText) return null;
    const norm = normalizeKey(stripArchwingTag(enText));
    if (enToUniqueName.has(norm)) return enToUniqueName.get(norm);
    if (norm.endsWith(' blueprint')) {
      const baseNorm = norm.slice(0, -' blueprint'.length).trim();
      if (enToUniqueName.has(baseNorm)) return enToUniqueName.get(baseNorm);
    }
    return null;
  }

  return {
    normalizeKey,
    cleanDescription,
    resolveLangKey,
    resolveLangKeyEn,
    resolveEnum,
    resolveUniqueName,
    resolveBaseOrPrimeName,
    resolveByEnText,
    findUniqueNameByEn,
    getMissingReport: () => Array.from(missingTracker.values()),
  };
}
