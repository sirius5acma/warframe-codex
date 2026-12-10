/**
 * Pure-ID Planets & Mission Nodes Builder
 * - Keys planets strictly by canonical planetId (from ExportRegions systemName key)
 * - Keys nodes strictly by official nodeId (SolNode*, CetusHub4, 1999Hub, etc.)
 * - Fixes nested drops.missionRewards[planet][node] traversal
 * - Auto-derives planet resources by official resource uniqueName from ExportResources.json
 */

const JUNK_ITEM_KEYWORDS = [
  'Credits',
  'Credit Cache',
  'Endo',
  'Void Traces',
  'Return:',
];

function classifyNodeCategory(region, missionTypeId, isPeaceful) {
  if (region.nodeType === 1 || missionTypeId === 'MT_JUNCTION') return 'junction';
  if (isPeaceful || region.nodeType === 2 || missionTypeId === 'MT_HUB') return 'hub';
  if (missionTypeId === 'MT_LANDSCAPE') return 'openworld';
  if (missionTypeId === 'MT_ASSASSINATION') return 'boss';
  if (
    [
      'MT_DEFENSE',
      'MT_SURVIVAL',
      'MT_TERRITORY',
      'MT_EXCAVATE',
      'MT_ARTIFACT',
      'MT_VOID_CASCADE',
      'MT_VOID_FLOOD',
      'MT_ARMAGEDDON',
      'MT_ALCHEMY',
      'MT_CORRUPTION',
      'MT_PURIFY',
      'MT_RAILJACK_SURVIVAL',
      'MT_RAILJACK_DEFENSE',
      'MT_HELLSCRUB',
    ].includes(missionTypeId)
  ) {
    return 'endless';
  }
  return 'standard';
}

function normalizeSolFaction(rawEnemy) {
  if (!rawEnemy) return null;
  const key = rawEnemy.toLowerCase();
  if (key.includes('grineer')) return 'FC_GRINEER';
  if (key.includes('corpus')) return 'FC_CORPUS';
  if (key.includes('infest')) return 'FC_INFESTATION';
  if (key.includes('corrupt') || key.includes('orokin')) return 'FC_OROKIN';
  if (key.includes('sentient')) return 'FC_SENTIENT';
  if (key.includes('murmur')) return 'FC_MITW';
  if (key.includes('crossfire')) return 'FC_CROSSFIRE';
  if (key.includes('tenno')) return 'FC_TENNO';
  if (key.includes('scaldra')) return 'FC_SCALDRA';
  if (key.includes('techrot')) return 'FC_TECHROT';
  return null;
}

export function buildPlanetsAndNodes({
  exportRegions,
  solNodes,
  dropData,
  exportResources,
  starchartMeta,
  i18n,
}) {
  const regionsObj = exportRegions?.ExportRegions || exportRegions || {};
  const systemMap = starchartMeta.systemKeyToPlanetId || {};
  const planetConfigs = starchartMeta.planets || {};

  const planetIndex = {};
  const nodeIndex = {};

  // Build planet & node skeletons from ExportRegions (authoritative ID source)
  for (const [nodeId, region] of Object.entries(regionsObj)) {
    if (!region || region.hidden === true) continue;
    if (!region.name || !region.systemName) continue;

    // Resolve canonical planetId strictly from official systemName key
    let planetId = systemMap[region.systemName];
    if (!planetId) {
      const slug = region.systemName
        .split('/')
        .pop()
        .replace(/_SPACE$/i, '_proxima')
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .toLowerCase();
      planetId = slug;
    }

    const meta = planetConfigs[planetId] || {};
    const planetNameEn = i18n.resolveLangKeyEn(region.systemName, planetId).replace('_SPACE', ' Proxima');
    const planetNameTc = i18n.resolveLangKey(region.systemName, planetNameEn);

    const nodeNameEn = i18n.resolveLangKeyEn(region.name, nodeId);
    const nodeNameTc = i18n.resolveLangKey(region.name, nodeNameEn);

    const minLvl = Number(region.minEnemyLevel || 0);
    const maxLvl = Number(region.maxEnemyLevel || 0);
    const isPeaceful = minLvl === 0 && maxLvl === 0;

    // Mission type ID & translation
    const missionTypeId = isPeaceful
      ? 'MT_HUB'
      : region.missionType || (region.nodeType === 1 ? 'MT_JUNCTION' : 'MT_UNKNOWN');

    const missionTypeEn = region.missionName
      ? i18n.resolveLangKeyEn(region.missionName, missionTypeId)
      : missionTypeId;
    let missionTypeTc = region.missionName
      ? i18n.resolveLangKey(region.missionName, i18n.resolveEnum('missionTypes', missionTypeId, missionTypeEn))
      : i18n.resolveEnum('missionTypes', missionTypeId, missionTypeEn);

    const isArchwing = [region.name, region.tileset, region.levelOverride].some(
      (attr) => typeof attr === 'string' && (attr.includes('Archwing') || attr.includes('SpaceBattles'))
    );
    if (isPeaceful) {
      missionTypeTc = i18n.resolveEnum('missionTypes', 'MT_HUB', '中繼站 / 聚落');
    } else if (isArchwing && !missionTypeTc.includes('Archwing')) {
      missionTypeTc = `${missionTypeTc} (Archwing)`;
    }

    // Faction ID strictly from ExportRegions or solNodes[nodeId]
    const solEntry = solNodes?.[nodeId];
    const factionId =
      region.faction ||
      normalizeSolFaction(solEntry?.enemy) ||
      meta.factionId ||
      (isPeaceful ? 'FC_TENNO' : 'FC_UNKNOWN');
    const factionTc = i18n.resolveEnum('factions', factionId, factionId);

    const category = classifyNodeCategory(region, missionTypeId, isPeaceful);

    const nodeRecord = {
      id: nodeId,
      planetId,
      nameTc: nodeNameTc,
      nameEn: nodeNameEn,
      missionTypeId,
      missionTypeTc,
      missionTypeEn,
      category,
      factionId,
      factionTc,
      isArchwing,
      isPeaceful,
      levels: {
        normal: [minLvl, maxLvl],
        steelPath: isPeaceful ? [0, 0] : [minLvl + 100, maxLvl + 100],
      },
      nextNodes: Array.isArray(region.nextNodes) ? region.nextNodes : [],
      drops: null,
    };

    nodeIndex[nodeId] = nodeRecord;

    if (!planetIndex[planetId]) {
      planetIndex[planetId] = {
        id: planetId,
        systemKey: region.systemName,
        nameTc: planetNameTc,
        nameEn: planetNameEn,
        layer: meta.layer || (planetId.endsWith('_proxima') ? 'proxima' : 'origin'),
        order: meta.order ?? 99,
        factionId: meta.factionId || factionId,
        factionTc: i18n.resolveEnum('factions', meta.factionId || factionId, factionTc),
        bodyType: meta.bodyType || 'planet',
        parentId: meta.parentId || null,
        levelRange: [Infinity, 0],
        bossNodeId: null,
        resourceIds: [],
        nodeIds: [],
        visual: {
          orbitRadius: meta.orbitRadius ?? 56,
          orbitAngle: meta.orbitAngle ?? 0,
          orbitSpeed: meta.orbitSpeed ?? 0.004,
          orbitTiltX: meta.orbitTiltX ?? 0,
          orbitTiltZ: meta.orbitTiltZ ?? 0,
          size: meta.size ?? 1.2,
          style: meta.style || 'mercury',
          color: meta.color || '#64748b',
          accent: meta.accent || '#6ee7f9',
          hasSaturnRing: Boolean(meta.hasSaturnRing),
          hasVerticalRing: Boolean(meta.hasVerticalRing),
        },
      };
    }

    const p = planetIndex[planetId];
    p.nodeIds.push(nodeId);
    if (!isPeaceful && minLvl > 0) {
      p.levelRange[0] = Math.min(p.levelRange[0], minLvl);
      p.levelRange[1] = Math.max(p.levelRange[1], maxLvl);
    }
    if (category === 'boss' && !p.bossNodeId) {
      p.bossNodeId = nodeId;
    }
  }

  // Finalize planet levelRange fallbacks
  for (const p of Object.values(planetIndex)) {
    if (!Number.isFinite(p.levelRange[0])) p.levelRange = [0, 0];
  }

  // =========================================================================
  // Match 2-level nested missionRewards[planetEn][nodeEn] -> nodeId
  // =========================================================================
  const lookupNodeByPlanetAndName = new Map();
  for (const node of Object.values(nodeIndex)) {
    const planet = planetIndex[node.planetId];
    const pKey = i18n.normalizeKey(planet.nameEn);
    const nKey = i18n.normalizeKey(node.nameEn);
    lookupNodeByPlanetAndName.set(`${pKey}::${nKey}`, node.id);
    // Also map without Proxima suffix for Railjack missionRewards keys if needed
    if (pKey.endsWith(' proxima')) {
      lookupNodeByPlanetAndName.set(`${pKey.replace(' proxima', '')}::${nKey}`, node.id);
    }
  }

  let matchedMissionDrops = 0;
  const missionRewards = dropData?.missionRewards || {};
  for (const [rawPlanetName, planetNodesObj] of Object.entries(missionRewards)) {
    if (!planetNodesObj || typeof planetNodesObj !== 'object') continue;
    const normPlanet = i18n.normalizeKey(rawPlanetName);

    for (const [rawNodeName, rewardPayload] of Object.entries(planetNodesObj)) {
      const cleanNodeName = rawNodeName.replace(/\s*\(.*?\)\s*/g, '').trim();
      const normNode = i18n.normalizeKey(cleanNodeName);

      // Prefer exact planet+node match
      const targetNodeId = lookupNodeByPlanetAndName.get(`${normPlanet}::${normNode}`);
      if (!targetNodeId || !nodeIndex[targetNodeId]) continue;

      const rawRewards = rewardPayload?.rewards;
      if (!rawRewards) continue;

      const formatDropEntry = (d) => {
        if (!d?.itemName) return null;
        if (JUNK_ITEM_KEYWORDS.some((kw) => d.itemName.includes(kw))) return null;
        const relicMatch = d.itemName.match(/^(Lith|Meso|Neo|Axi|Requiem|Vanguard)\s+([^\s]+)\s+Relic$/i);
        let targetType = 'item';
        let targetId = null;

        if (relicMatch) {
          targetType = 'relic';
          targetId = `${relicMatch[1].toLowerCase()}_${relicMatch[2].toLowerCase()}`;
        } else {
          targetId = i18n.findUniqueNameByEn(d.itemName) || `drop:${i18n.normalizeKey(d.itemName).replace(/\s+/g, '_')}`;
        }

        return {
          targetType,
          targetId,
          nameTc: i18n.resolveByEnText(d.itemName),
          nameEn: d.itemName,
          chance: Number(d.chance || 0),
          rarity: d.rarity || '',
        };
      };

      const structured = { mode: rewardPayload.gameMode || '', rotations: null, items: null };
      if (Array.isArray(rawRewards)) {
        const list = rawRewards.map(formatDropEntry).filter(Boolean);
        if (list.length > 0) structured.items = list;
      } else if (rawRewards.A || rawRewards.B || rawRewards.C) {
        structured.rotations = {};
        for (const rot of ['A', 'B', 'C']) {
          if (Array.isArray(rawRewards[rot])) {
            const list = rawRewards[rot].map(formatDropEntry).filter(Boolean);
            if (list.length > 0) structured.rotations[rot] = list;
          }
        }
      }

      if (structured.items || (structured.rotations && Object.keys(structured.rotations).length > 0)) {
        // Merge if a node had e.g. Caches + main rewards, preferring main rewards first
        if (!nodeIndex[targetNodeId].drops || !rawNodeName.includes('(')) {
          nodeIndex[targetNodeId].drops = structured;
          matchedMissionDrops++;
        }
      }
    }
  }

  // =========================================================================
  // Auto-extract planet resources by official uniqueName from ExportResources
  // =========================================================================
  const planetEnToId = new Map();
  for (const p of Object.values(planetIndex)) {
    planetEnToId.set(i18n.normalizeKey(p.nameEn), p.id);
  }
  const planetResourceSets = new Map();
  const discoveredResources = {};

  const addPlanetResource = (planetId, resUid) => {
    if (!planetIndex[planetId] || !exportResources?.[resUid]) return;
    if (!planetResourceSets.has(planetId)) planetResourceSets.set(planetId, new Set());
    planetResourceSets.get(planetId).add(resUid);

    if (!discoveredResources[resUid]) {
      const resolved = i18n.resolveUniqueName(resUid);
      discoveredResources[resUid] = {
        id: resUid,
        nameTc: resolved.nameTc,
        nameEn: resolved.nameEn,
        descTc: resolved.descTc,
        rarity: exportResources[resUid].rarity || 'COMMON',
      };
    }
  };

  for (const [resUid, resObj] of Object.entries(exportResources || {})) {
    const descEn = resObj?.description ? i18n.resolveLangKeyEn(resObj.description, '') : '';
    const locMatch = descEn.match(/Location\s*:\s*([^\r\n]+)/i);
    if (!locMatch) continue;

    const locText = locMatch[1].toLowerCase();
    for (const [pEn, pId] of planetEnToId.entries()) {
      if (pEn.length < 3 || pId.endsWith('_proxima')) continue;
      // Match whole planet word inside English Location line
      const regex = new RegExp(`\\b${pEn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (regex.test(locText)) {
        addPlanetResource(pId, resUid);
      }
    }
  }

  // Add supplemental Pure-ID resources (e.g. Railjack Proxima regions)
  for (const [pId, resList] of Object.entries(starchartMeta.supplementalPlanetResources || {})) {
    for (const resUid of resList) {
      addPlanetResource(pId, resUid);
    }
  }

  for (const [pId, resSet] of planetResourceSets.entries()) {
    planetIndex[pId].resourceIds = Array.from(resSet);
  }

  // Filter junctionLinks to valid planetIds
  const junctionLinks = (starchartMeta.junctionLinks || []).filter(
    ([a, b]) => planetIndex[a] && planetIndex[b]
  );

  return {
    planetIndex,
    nodeIndex,
    junctionLinks,
    discoveredResources,
    stats: {
      planets: Object.keys(planetIndex).length,
      nodes: Object.keys(nodeIndex).length,
      matchedMissionDrops,
      resourcesLinked: Object.keys(discoveredResources).length,
    },
  };
}
