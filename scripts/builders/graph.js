/**
 * Unified Pure-ID Bidirectional Knowledge Graph Builder
 *
 * Entity Key Prefixes (guarantees global uniqueness across all entity types):
 *   planet:<planetId>
 *   node:<nodeId>
 *   wf:<uniqueName>
 *   wpn:<uniqueName>
 *   relic:<relicId>
 *   item:<uniqueName or drop:slug>
 *
 * Edge Types (bidirectional):
 *   CRAFTED_FROM  <-> USED_IN        (wf/wpn <-> item/component/resource)
 *   DROPS_FROM    <-> DROPS_ITEM     (item <-> relic, item <-> node)
 *   DROPS_AT      <-> DROPS_RELIC    (relic <-> node)
 *   LOCATED_IN    <-> HAS_NODE       (node <-> planet)
 *   RESOURCE_IN   <-> HAS_RESOURCE   (item(resource) <-> planet)
 *   JUNCTION_TO   <-> JUNCTION_TO    (planet <-> planet)
 */

export function buildKnowledgeGraph({
  planetIndex,
  nodeIndex,
  junctionLinks,
  discoveredResources,
  relicIndex,
  warframesIndex,
  weaponsIndex,
  i18n,
}) {
  const entities = {}; // entityKey -> { id, type, rawId, nameTc, nameEn, sub }
  const itemsIndex = {}; // rawItemId -> { id, kind, nameTc, nameEn, descTc, rarity }
  const adjMap = new Map(); // entityKey -> Map<targetKey::rel, { target, rel, meta }>

  // Canonical lookup to unify component/item uniqueNames with English relic/mission drop strings
  const enNormToItemRawId = new Map();

  const registerEntity = (key, payload) => {
    if (!entities[key]) {
      entities[key] = payload;
    }
  };

  const registerItem = (rawId, { kind = 'item', nameTc, nameEn, descTc = '', rarity = '' }) => {
    if (!rawId) return null;
    if (!itemsIndex[rawId]) {
      itemsIndex[rawId] = {
        id: rawId,
        kind,
        nameTc: nameTc || nameEn || rawId,
        nameEn: nameEn || rawId,
        descTc,
        rarity,
      };
    } else {
      if (descTc && !itemsIndex[rawId].descTc) itemsIndex[rawId].descTc = descTc;
      if (kind === 'resource') itemsIndex[rawId].kind = 'resource';
    }

    const key = `item:${rawId}`;
    registerEntity(key, {
      id: key,
      type: 'item',
      rawId,
      nameTc: itemsIndex[rawId].nameTc,
      nameEn: itemsIndex[rawId].nameEn,
      sub: kind === 'resource' ? '資源材料' : kind === 'component' ? '裝備部件' : '掉落物品',
    });

    const normEn = i18n.normalizeKey(nameEn);
    if (normEn && !enNormToItemRawId.has(normEn)) {
      enNormToItemRawId.set(normEn, rawId);
    }
    if (normEn && !normEn.endsWith(' blueprint')) {
      const bpNorm = `${normEn} blueprint`;
      if (!enNormToItemRawId.has(bpNorm)) enNormToItemRawId.set(bpNorm, rawId);
    }
    return key;
  };

  const addBidirectionalEdge = (srcKey, dstKey, relForward, relBackward, meta = null) => {
    if (!srcKey || !dstKey || srcKey === dstKey) return;
    if (!entities[srcKey] || !entities[dstKey]) return;

    const push = (from, to, rel) => {
      if (!adjMap.has(from)) adjMap.set(from, new Map());
      const map = adjMap.get(from);
      const dedupeKey = `${to}::${rel}`;
      if (!map.has(dedupeKey)) {
        const edge = { target: to, rel };
        if (meta) edge.meta = meta;
        map.set(dedupeKey, edge);
      }
    };

    push(srcKey, dstKey, relForward);
    push(dstKey, srcKey, relBackward);
  };

  // 1. Register Planets
  for (const planet of Object.values(planetIndex)) {
    const pKey = `planet:${planet.id}`;
    registerEntity(pKey, {
      id: pKey,
      type: 'planet',
      rawId: planet.id,
      nameTc: planet.nameTc,
      nameEn: planet.nameEn,
      sub: planet.layer === 'proxima' ? '九重天星域' : '始源星域',
    });
  }

  // 2. Register Planet Junctions
  for (const [a, b] of junctionLinks) {
    addBidirectionalEdge(`planet:${a}`, `planet:${b}`, 'JUNCTION_TO', 'JUNCTION_TO');
  }

  // 3. Register Discovered Planet Resources & link to Planets
  for (const res of Object.values(discoveredResources)) {
    registerItem(res.id, {
      kind: 'resource',
      nameTc: res.nameTc,
      nameEn: res.nameEn,
      descTc: res.descTc,
      rarity: res.rarity,
    });
  }
  for (const planet of Object.values(planetIndex)) {
    const pKey = `planet:${planet.id}`;
    for (const resUid of planet.resourceIds || []) {
      addBidirectionalEdge(`item:${resUid}`, pKey, 'RESOURCE_IN', 'HAS_RESOURCE');
    }
  }

  // 4. Register Mission Nodes & link to Planets
  for (const node of Object.values(nodeIndex)) {
    const nKey = `node:${node.id}`;
    const planet = planetIndex[node.planetId];
    registerEntity(nKey, {
      id: nKey,
      type: 'node',
      rawId: node.id,
      nameTc: node.nameTc,
      nameEn: node.nameEn,
      sub: `${planet?.nameTc || ''} · ${node.missionTypeTc}`,
    });
    addBidirectionalEdge(nKey, `planet:${node.planetId}`, 'LOCATED_IN', 'HAS_NODE');
  }

  // 5. Register Warframes + Components + Sub-ingredients
  for (const wf of Object.values(warframesIndex)) {
    const wfKey = `wf:${wf.id}`;
    registerEntity(wfKey, {
      id: wfKey,
      type: 'warframe',
      rawId: wf.id,
      nameTc: wf.nameTc,
      nameEn: wf.nameEn,
      sub: wf.variantId === 'prime' ? 'Prime 戰甲' : '戰甲',
    });

    for (const comp of wf.components || []) {
      const compKey = registerItem(comp.id, {
        kind: comp.kind,
        nameTc: comp.nameTc,
        nameEn: comp.nameEn,
      });
      addBidirectionalEdge(wfKey, compKey, 'CRAFTED_FROM', 'USED_IN', { count: comp.count });

      for (const ing of comp.ingredients || []) {
        const ingRes = discoveredResources[ing.id];
        const ingKey = registerItem(ing.id, {
          kind: 'resource',
          nameTc: ing.nameTc,
          nameEn: ing.nameEn,
          descTc: ingRes?.descTc || '',
          rarity: ingRes?.rarity || '',
        });
        addBidirectionalEdge(compKey, ingKey, 'CRAFTED_FROM', 'USED_IN', { count: ing.count });
      }
    }
  }

  // 6. Register Weapons + Components
  for (const wpn of Object.values(weaponsIndex)) {
    const wpnKey = `wpn:${wpn.id}`;
    registerEntity(wpnKey, {
      id: wpnKey,
      type: 'weapon',
      rawId: wpn.id,
      nameTc: wpn.nameTc,
      nameEn: wpn.nameEn,
      sub: `${wpn.categoryTc} · ${wpn.typeTc}`,
    });

    for (const comp of wpn.components || []) {
      const compRes = discoveredResources[comp.id];
      const compKey = registerItem(comp.id, {
        kind: comp.kind,
        nameTc: comp.nameTc,
        nameEn: comp.nameEn,
        descTc: compRes?.descTc || '',
        rarity: compRes?.rarity || '',
      });
      addBidirectionalEdge(wpnKey, compKey, 'CRAFTED_FROM', 'USED_IN', { count: comp.count });
    }
  }

  // 7. Register Relics & link Relic <-> Reward Items (resolving against Warframe/Weapon components!)
  for (const relic of Object.values(relicIndex)) {
    const rKey = `relic:${relic.id}`;
    registerEntity(rKey, {
      id: rKey,
      type: 'relic',
      rawId: relic.id,
      nameTc: relic.nameTc,
      nameEn: relic.nameEn,
      sub: `${relic.eraTc}遺物 · ${relic.statusTc}`,
    });

    for (const drop of relic.rewards || []) {
      const normEn = i18n.normalizeKey(drop.nameEn);
      const matchedRawId = enNormToItemRawId.get(normEn) || drop.itemId;
      // Update relic reward itemId to unified canonical ID so UI links directly!
      drop.itemId = matchedRawId;

      const itemKey = registerItem(matchedRawId, {
        kind: 'component',
        nameTc: drop.nameTc,
        nameEn: drop.nameEn,
      });
      addBidirectionalEdge(itemKey, rKey, 'DROPS_FROM', 'DROPS_ITEM', {
        chance: drop.chances?.intact ?? 0,
      });
    }
  }

  // 8. Link Mission Node Drops <-> Relics & Items
  for (const node of Object.values(nodeIndex)) {
    if (!node.drops) continue;
    const nKey = `node:${node.id}`;

    const linkDropList = (list, rot = null) => {
      for (const d of list || []) {
        if (d.targetType === 'relic') {
          const rKey = `relic:${d.targetId}`;
          if (entities[rKey]) {
            addBidirectionalEdge(rKey, nKey, 'DROPS_AT', 'DROPS_RELIC', {
              chance: d.chance,
              rot,
            });
          }
        } else {
          const normEn = i18n.normalizeKey(d.nameEn);
          const unifiedRawId = enNormToItemRawId.get(normEn) || d.targetId;
          d.targetId = unifiedRawId;
          const itemKey = registerItem(unifiedRawId, {
            kind: itemsIndex[unifiedRawId]?.kind || 'item',
            nameTc: d.nameTc,
            nameEn: d.nameEn,
          });
          addBidirectionalEdge(itemKey, nKey, 'DROPS_AT', 'DROPS_ITEM', {
            chance: d.chance,
            rot,
          });
        }
      }
    };

    if (node.drops.items) linkDropList(node.drops.items, null);
    if (node.drops.rotations) {
      for (const [rot, list] of Object.entries(node.drops.rotations)) {
        linkDropList(list, rot);
      }
    }
  }

  // Serialize adjacency lists cleanly
  const adj = {};
  let edgeCount = 0;
  for (const [fromKey, map] of adjMap.entries()) {
    adj[fromKey] = Array.from(map.values());
    edgeCount += adj[fromKey].length;
  }

  // Build lightweight searchIndex for instant Omnibox search
  const searchIndex = Object.values(entities).map((e) => ({
    id: e.id,
    type: e.type,
    nameTc: e.nameTc,
    nameEn: e.nameEn,
    sub: e.sub,
  }));

  return {
    graphIndex: { entities, adj },
    itemsIndex,
    searchIndex,
    stats: {
      entities: Object.keys(entities).length,
      directedEdges: edgeCount,
      items: Object.keys(itemsIndex).length,
    },
  };
}
