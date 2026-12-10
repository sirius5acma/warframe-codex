/**
 * Two-Layer Pure-ID Translation Engine
 * Layer 1: Official Public Export Plus (dict.tc.json / dict.en.json)
 *          indexed via official uniqueName -> ExportWarframes / ExportWeapons / ExportResources langKeys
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
    .replace(/<[^>]+>/g, ' ')
    .replace(/\|[A-Z0-9_]+\|/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function createI18nResolver({
  dictTc,
  dictEn,
  exportResources,
  exportWarframes,
  exportWeapons,
  overrides,
}) {
  const missingTracker = new Map();

  // Unified lookup: uniqueName -> { nameKey, descKey }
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

  // Reverse index: normalized official EN string -> official langKey
  const enToLangKey = new Map();
  for (const [langKey, enText] of Object.entries(dictEn || {})) {
    if (!enText || typeof enText !== 'string') continue;
    const norm = normalizeKey(enText);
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
    const enName = entry?.name ? dictEn?.[entry.name] : null;
    if (enName) {
      const norm = normalizeKey(enName);
      if (!enToUniqueName.has(norm)) enToUniqueName.set(norm, uid);
    }
  }

  function recordMissing(category, key, enHint = '') {
    const id = `${category}:${key}`;
    if (!missingTracker.has(id)) {
      missingTracker.set(id, { category, key, enHint });
    }
  }

  function resolveLangKey(langKey, fallback = '') {
    if (!langKey) return fallback;
    if (overrides?.langKeys?.[langKey]) return overrides.langKeys[langKey];
    if (dictTc?.[langKey]) return dictTc[langKey];
    const en = dictEn?.[langKey] || fallback || langKey.split('/').pop();
    recordMissing('langKey', langKey, en);
    return en;
  }

  function resolveLangKeyEn(langKey, fallback = '') {
    if (!langKey) return fallback;
    if (dictEn?.[langKey]) return dictEn[langKey];
    return fallback || langKey.split('/').pop();
  }

  function resolveEnum(group, id, fallback = '') {
    if (!id) return fallback;
    const hit = overrides?.[group]?.[id];
    if (hit) return hit;
    recordMissing(group, id, fallback || id);
    return fallback || id;
  }

  function resolveUniqueName(uniqueName, fallbackEn = '') {
    if (!uniqueName) return { nameTc: fallbackEn, nameEn: fallbackEn, descTc: '', descEn: '' };

    const entry = exportCatalog.get(uniqueName);
    const expNameTc = entry?.name ? dictTc?.[entry.name] : null;
    const expNameEn = entry?.name ? dictEn?.[entry.name] : null;
    const expDescTc = entry?.description ? dictTc?.[entry.description] : null;
    const expDescEn = entry?.description ? dictEn?.[entry.description] : null;

    const nameEn = expNameEn || fallbackEn || uniqueName.split('/').pop();
    let nameTc = overrides?.uniqueNames?.[uniqueName] || expNameTc || null;

    if (!nameTc && nameEn) {
      nameTc = resolveByEnText(nameEn, false);
    }
    if (!nameTc) {
      recordMissing('uniqueName', uniqueName, nameEn);
      nameTc = nameEn;
    }

    const descEn = cleanDescription(expDescEn || '');
    const descTc = cleanDescription(expDescTc || descEn);

    return { nameTc, nameEn, descTc, descEn };
  }

  function resolveByEnText(enText, trackMissing = true) {
    if (!enText) return '';
    const norm = normalizeKey(enText);
    if (!norm) return enText;

    if (overrides?.enFallback?.[norm]) return overrides.enFallback[norm];

    const directLangKey = enToLangKey.get(norm);
    if (directLangKey && dictTc?.[directLangKey]) {
      return dictTc[directLangKey];
    }

    if (norm.endsWith(' blueprint')) {
      const baseNorm = norm.slice(0, -' blueprint'.length).trim();
      const baseLangKey = enToLangKey.get(baseNorm);
      if (baseLangKey && dictTc?.[baseLangKey]) {
        const baseTc = dictTc[baseLangKey];
        return baseTc.includes('藍圖') ? baseTc : `${baseTc} 藍圖`;
      }
      // Handle Warframe prime parts like "Volt Prime Systems Blueprint"
      const partMatch = baseNorm.match(/^(.+?)\s+(systems|chassis|neuroptics|barrel|receiver|stock|blade|handle|grip|string|upper limb|lower limb|blueprint)$/i);
      if (partMatch) {
        const parentTc = resolveByEnText(partMatch[1], false);
        const partEn = partMatch[2].toLowerCase();
        const partKey = enToLangKey.get(partEn);
        const partTc = (partKey && dictTc?.[partKey]) || partMatch[2];
        if (parentTc && parentTc !== partMatch[1]) {
          return `${parentTc} ${partTc} 藍圖`;
        }
      }
    }

    // Handle quantity prefixes like "240X Polymer Bundle" or "1200X Kuva"
    const qtyMatch = enText.match(/^(\d+(?:,\d+)*)\s*[xX]\s+(.+)$/);
    if (qtyMatch) {
      const qty = qtyMatch[1];
      const baseTc = resolveByEnText(qtyMatch[2], false);
      if (baseTc && baseTc !== qtyMatch[2]) {
        return `${qty}x ${baseTc}`;
      }
    }

    const relicMatch = enText.match(/^(Lith|Meso|Neo|Axi|Requiem|Vanguard)\s+([^\s]+)\s+Relic$/i);
    if (relicMatch) {
      const eraId = relicMatch[1].toLowerCase();
      const code = relicMatch[2];
      const eraTc = overrides?.relicEras?.[eraId] || relicMatch[1];
      return `${eraTc} ${code} 遺物`;
    }

    if (trackMissing) {
      recordMissing('enText', norm, enText);
    }
    return enText;
  }

  function findUniqueNameByEn(enText) {
    if (!enText) return null;
    const norm = normalizeKey(enText);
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
    resolveByEnText,
    findUniqueNameByEn,
    getMissingReport: () => Array.from(missingTracker.values()),
  };
}
