/**
 * Pure-ID Void Relics Builder (Compact Format)
 * - Stores canonical relicId (e.g. "lith_v1", "requiem_eterna"), eraId, statusId
 * - Deduplicates rewards across all 4 refinement tiers into:
 *     rewards: [{ itemId, nameTc, nameEn, chances: { intact, exceptional, flawless, radiant } }]
 *   which cuts relicIndex.json size by ~70% while accurately supporting 8-reward Requiem Eterna.
 */

const VALID_ERAS = new Set(['lith', 'meso', 'neo', 'axi', 'requiem']);

export function buildRelics({ dropData, wfcdRelics, i18n }) {
  const statusByRelicId = new Map();
  const uniqueNameByRelicId = new Map();

  for (const item of wfcdRelics || []) {
    if (!item?.name) continue;
    const match = item.name.match(/^(Lith|Meso|Neo|Axi|Requiem|Vanguard)\s+([^\s]+)/i);
    if (!match) continue;
    const eraId = match[1].toLowerCase();
    const code = match[2];
    const relicId = `${eraId}_${code.toLowerCase()}`;
    statusByRelicId.set(relicId, item.vaulted ? 'vaulted' : 'active');
    if (item.uniqueName && item.name.toLowerCase().includes('intact')) {
      uniqueNameByRelicId.set(relicId, item.uniqueName);
    }
  }

  const relicMap = new Map();

  for (const rawRelic of dropData?.relics || []) {
    const eraId = (rawRelic.tier || '').toLowerCase();
    const code = rawRelic.relicName;
    if (!VALID_ERAS.has(eraId) || !code) continue;

    const relicId = `${eraId}_${code.toLowerCase()}`;
    const stateId = (rawRelic.state || 'intact').toLowerCase();

    if (!relicMap.has(relicId)) {
      const eraTc = i18n.resolveEnum('relicEras', eraId, rawRelic.tier);
      const statusId = eraId === 'requiem' ? 'active' : statusByRelicId.get(relicId) || 'active';
      const statusTc = i18n.resolveEnum('relicStatus', statusId, statusId);
      const codeTc = code.toUpperCase() === 'ETERNA' ? '永恆' : code;

      relicMap.set(relicId, {
        id: relicId,
        uniqueName: uniqueNameByRelicId.get(relicId) || null,
        eraId,
        eraTc,
        eraEn: rawRelic.tier,
        code,
        nameTc: `${eraTc} ${codeTc}`,
        nameEn: `${rawRelic.tier} ${code}`,
        statusId,
        statusTc,
        _rewardMap: new Map(),
      });
    }

    const relicObj = relicMap.get(relicId);
    for (const r of rawRelic.rewards || []) {
      const normEn = i18n.normalizeKey(r.itemName);
      if (!relicObj._rewardMap.has(normEn)) {
        const uid = i18n.findUniqueNameByEn(r.itemName);
        const itemId = uid || `drop:${normEn.replace(/\s+/g, '_')}`;
        relicObj._rewardMap.set(normEn, {
          itemId,
          nameTc: i18n.resolveByEnText(r.itemName),
          nameEn: r.itemName,
          chances: {},
        });
      }
      relicObj._rewardMap.get(normEn).chances[stateId] = Number(r.chance || 0);
    }
  }

  const relicIndex = {};
  for (const [id, relic] of relicMap.entries()) {
    const rewards = Array.from(relic._rewardMap.values()).sort(
      (a, b) => (b.chances.intact ?? 0) - (a.chances.intact ?? 0)
    );
    if (rewards.length === 0) continue;
    const { _rewardMap, ...clean } = relic;
    clean.rewards = rewards;
    relicIndex[id] = clean;
  }

  return {
    relicIndex,
    stats: {
      relics: Object.keys(relicIndex).length,
    },
  };
}
