/**
 * Unified Pure-ID Bidirectional Knowledge Graph Builder
 *
 * Distinct Entity Types (cleanly separates resource vs component!):
 *   planet    (planet:<planetId>)
 *   node      (node:<nodeId>)
 *   warframe  (wf:<uniqueName>)
 *   weapon    (wpn:<uniqueName>)
 *   relic     (relic:<relicId>)
 *   resource  (item:<uniqueName>)   — Emerald Green (#10b981)
 *   component (item:<uniqueName>)   — Bright Orange (#fb923c)
 */

export function buildKnowledgeGraph({
  planetIndex,
  nodeIndex,
  junctionLinks,
  discoveredResources,
  relicIndex,
  warframesIndex,
  weaponsIndex,
  modsIndex = {},
  arcanesIndex = {},
  i18n,
}) {
  const entities = {};
  const itemsIndex = {};
  const adjMap = new Map();
  const enNormToItemRawId = new Map();
  const enNormToModKey = new Map();
  const enNormToArcaneKey = new Map();

  const registerEntity = (key, payload) => {
    if (!entities[key]) {
      entities[key] = payload;
    }
  };

  const registerItem = (rawId, { kind = 'component', nameTc, nameEn, descTc = '', rarity = '' }) => {
    if (!rawId) return null;
    const isResource =
      kind === 'resource' ||
      Boolean(discoveredResources[rawId]) ||
      (/\/Items\/MiscItems\/|\/Items\/Research\/|\/Items\/RailjackMiscItems\/|\/Items\/Plants\/|\/Items\/Fish\//i.test(rawId) &&
        !/Blueprint$/i.test(rawId));
    const entityType = isResource ? 'resource' : 'component';

    if (!itemsIndex[rawId]) {
      itemsIndex[rawId] = {
        id: rawId,
        kind: entityType,
        nameTc: nameTc || nameEn || rawId,
        nameEn: nameEn || rawId,
        descTc,
        rarity,
      };
    } else {
      if (descTc && !itemsIndex[rawId].descTc) itemsIndex[rawId].descTc = descTc;
      if (entityType === 'resource') itemsIndex[rawId].kind = 'resource';
    }

    const key = `item:${rawId}`;
    const finalType = itemsIndex[rawId].kind;
    if (!entities[key]) {
      registerEntity(key, {
        id: key,
        type: finalType,
        rawId,
        nameTc: itemsIndex[rawId].nameTc,
        nameEn: itemsIndex[rawId].nameEn,
        sub: finalType === 'resource' ? '資源材料' : '裝備部件／藍圖',
      });
    } else if (finalType === 'resource' && entities[key].type !== 'resource') {
      entities[key].type = 'resource';
      entities[key].sub = '資源材料';
    }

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

  // 1. Planets
  for (const planet of Object.values(planetIndex)) {
    registerEntity(`planet:${planet.id}`, {
      id: `planet:${planet.id}`,
      type: 'planet',
      rawId: planet.id,
      nameTc: planet.nameTc,
      nameEn: planet.nameEn,
      sub: planet.layer === 'proxima' ? '九重天星域' : '始源星域',
    });
  }

  // 2. Planet Junctions
  for (const [a, b] of junctionLinks) {
    addBidirectionalEdge(`planet:${a}`, `planet:${b}`, 'JUNCTION_TO', 'JUNCTION_TO');
  }

  // 3. Discovered Planet Resources & link to Planets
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

  // 4. Mission Nodes & link to Planets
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

  // 5. Warframes + Components + Sub-ingredients
  for (const wf of Object.values(warframesIndex)) {
    const wfKey = `wf:${wf.id}`;
    registerEntity(wfKey, {
      id: wfKey,
      type: 'warframe',
      rawId: wf.id,
      nameTc: wf.nameTc,
      nameEn: wf.nameEn,
      sub: wf.pendingStats ? '新上架 Prime 戰甲' : wf.variantId === 'prime' ? 'Prime 戰甲' : '戰甲',
    });

    for (const comp of wf.components || []) {
      const compRes = discoveredResources[comp.id];
      const compKey = registerItem(comp.id, {
        kind: comp.kind,
        nameTc: comp.nameTc,
        nameEn: comp.nameEn,
        descTc: compRes?.descTc || '',
        rarity: compRes?.rarity || '',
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

  // 6. Weapons + Components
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

  // 7. Relics & link Relic <-> Reward Items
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

  // 7.5 Register Mods & Arcanes as first-class graph entities
  const slotGroupLabel = {
    warframe: '戰甲',
    primary: '主武器',
    secondary: '次要武器',
    melee: '近戰武器',
    operator: '指揮官',
    amp: '增幅器',
    other: '通用',
  };

  for (const mod of Object.values(modsIndex)) {
    const mKey = `mod:${mod.id}`;
    registerEntity(mKey, {
      id: mKey,
      type: 'mod',
      rawId: mod.id,
      nameTc: mod.nameTc,
      nameEn: mod.nameEn,
      sub: `${slotGroupLabel[mod.slotGroup] || '通用'} MOD`,
    });
    const normEn = i18n.normalizeKey(mod.nameEn);
    if (normEn && !enNormToModKey.has(normEn)) enNormToModKey.set(normEn, mKey);
  }

  for (const arc of Object.values(arcanesIndex)) {
    const aKey = `arcane:${arc.id}`;
    registerEntity(aKey, {
      id: aKey,
      type: 'arcane',
      rawId: arc.id,
      nameTc: arc.nameTc,
      nameEn: arc.nameEn,
      sub: `${slotGroupLabel[arc.slotGroup] || '戰甲'} 賦能`,
    });
    const normEn = i18n.normalizeKey(arc.nameEn);
    if (normEn && !enNormToArcaneKey.has(normEn)) enNormToArcaneKey.set(normEn, aKey);
  }

  // 8. Mission Node Drops <-> Relics, Mods, Arcanes & Items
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
          // Match official Mod or Arcane first so Mission Drops directly link to MOD/Arcane cards!
          if (enNormToModKey.has(normEn)) {
            const mKey = enNormToModKey.get(normEn);
            d.targetType = 'mod';
            d.targetId = entities[mKey].rawId;
            addBidirectionalEdge(mKey, nKey, 'DROPS_AT', 'DROPS_ITEM', { chance: d.chance, rot });
            continue;
          }
          if (enNormToArcaneKey.has(normEn)) {
            const aKey = enNormToArcaneKey.get(normEn);
            d.targetType = 'arcane';
            d.targetId = entities[aKey].rawId;
            addBidirectionalEdge(aKey, nKey, 'DROPS_AT', 'DROPS_ITEM', { chance: d.chance, rot });
            continue;
          }

          const unifiedRawId = enNormToItemRawId.get(normEn) || d.targetId;
          d.targetId = unifiedRawId;
          const itemKey = registerItem(unifiedRawId, {
            kind: itemsIndex[unifiedRawId]?.kind || 'component',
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

  const adj = {};
  let edgeCount = 0;
  for (const [fromKey, map] of adjMap.entries()) {
    adj[fromKey] = Array.from(map.values());
    edgeCount += adj[fromKey].length;
  }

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
