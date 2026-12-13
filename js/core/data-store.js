/**
 * Pure-ID Data Store
 * Loads ./data/manifest.json + core indices on boot, lazy-loads detail catalogs on demand.
 */

const USER_STATE_KEY = 'warframe_codex_state_v1';

export const ENTITY_TYPE_LABELS = {
  warframe: '戰甲',
  weapon: '武器',
  relic: '遺物',
  mod: 'MOD',
  arcane: '賦能',
  enemy: '敵人',
  resource: '資源材料',
  component: '裝備部件',
  node: '任務節點',
  planet: '星域',
};

export const ENTITY_TYPE_COLORS = {
  warframe: '#38bdf8',
  weapon: '#fbbf24',
  relic: '#a78bfa',
  mod: '#2dd4bf',
  arcane: '#e879f9',
  enemy: '#f87171',
  resource: '#10b981',
  component: '#fb923c',
  node: '#f472b6',
  planet: '#f2da9f',
};

export const EDGE_REL_LABELS = {
  CRAFTED_FROM: '製造需求',
  USED_IN: '用於製造',
  DROPS_FROM: '掉落自',
  DROPS_ITEM: '掉落內容',
  DROPS_AT: '掉落節點',
  DROPS_RELIC: '掉落遺物',
  LOCATED_IN: '所屬星域',
  HAS_NODE: '包含節點',
  RESOURCE_IN: '產出星域',
  HAS_RESOURCE: '特產資源',
  JUNCTION_TO: '接合點航線',
};

class CodexDataStore {
  constructor() {
    this.manifest = null;
    this.version = 'dev';
    this.planets = {};
    this.junctionLinks = [];
    this.nodes = {};
    this.searchIndex = [];
    this.graph = { entities: {}, adj: {} };

    // Lazy-loaded detail indices
    this._cache = new Map();
    this._inflight = new Map();

    this.userState = this.loadUserState();
  }

  loadUserState() {
    try {
      const raw = localStorage.getItem(USER_STATE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          steelPath: Boolean(parsed.steelPath),
          clearedNodes: parsed.clearedNodes || {},
          customNodes: parsed.customNodes || {},
        };
      }
    } catch {
      // Ignore storage errors
    }
    return { steelPath: false, clearedNodes: {}, customNodes: {} };
  }

  saveUserState() {
    try {
      localStorage.setItem(USER_STATE_KEY, JSON.stringify(this.userState));
    } catch {
      // Ignore quota errors
    }
  }

  async _fetchJson(relPath) {
    const url = `./data/${relPath}?v=${encodeURIComponent(this.version)}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`無法載入 ${relPath} (HTTP ${res.status})`);
    return res.json();
  }

  async init() {
    const manifestRes = await fetch(`./data/manifest.json?t=${Date.now()}`);
    if (!manifestRes.ok) throw new Error('找不到 data/manifest.json');
    this.manifest = await manifestRes.json();
    this.version = this.manifest.version || '1';

    const [planetBundle, nodeIndex, searchIndex, graphIndex] = await Promise.all([
      this._fetchJson('planetIndex.json'),
      this._fetchJson('nodeIndex.json'),
      this._fetchJson('searchIndex.json'),
      this._fetchJson('graphIndex.json'),
    ]);

    this.planets = planetBundle.planets || {};
    this.junctionLinks = planetBundle.junctionLinks || [];
    this.nodes = nodeIndex || {};
    this.searchIndex = searchIndex || [];
    this.graph = graphIndex || { entities: {}, adj: {} };

    // Hydrate saved user custom nodes into planets & nodeIndex
    for (const [planetId, list] of Object.entries(this.userState.customNodes || {})) {
      const planet = this.planets[planetId];
      if (!planet || !Array.isArray(list)) continue;
      for (const cn of list) {
        this.nodes[cn.id] = cn;
        if (!planet.nodeIds.includes(cn.id)) {
          planet.nodeIds.unshift(cn.id);
        }
      }
    }

    return this.manifest;
  }

  async loadCatalog(name) {
    if (this._cache.has(name)) return this._cache.get(name);
    if (this._inflight.has(name)) return this._inflight.get(name);

    const fileMap = {
      warframes: 'warframesIndex.json',
      weapons: 'weaponsIndex.json',
      relics: 'relicIndex.json',
      items: 'itemsIndex.json',
      mods: 'modsIndex.json',
      arcanes: 'arcanesIndex.json',
      enemies: 'enemiesIndex.json',
      changelog: 'changelog.json',
    };
    const fileName = fileMap[name];
    if (!fileName) throw new Error(`Unknown catalog: ${name}`);

    const promise = this._fetchJson(fileName).then((data) => {
      this._cache.set(name, data);
      this._inflight.delete(name);
      return data;
    });
    this._inflight.set(name, promise);
    return promise;
  }

  getPlanetsByLayer(layer = 'origin') {
    return Object.values(this.planets)
      .filter((p) => p.layer === layer)
      .sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  }

  getAllPlanetsSorted() {
    return Object.values(this.planets).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  }

  getPlanet(planetId) {
    return this.planets[planetId] || null;
  }

  getNode(nodeId) {
    return this.nodes[nodeId] || null;
  }

  getPlanetNodes(planetId) {
    const p = this.planets[planetId];
    if (!p) return [];
    return (p.nodeIds || []).map((id) => this.nodes[id]).filter(Boolean);
  }

  getEntity(entityKey) {
    return this.graph.entities[entityKey] || null;
  }

  getNeighbors(entityKey) {
    const edges = this.graph.adj[entityKey] || [];
    return edges
      .map((edge) => {
        const entity = this.graph.entities[edge.target];
        if (!entity) return null;
        return { ...edge, entity };
      })
      .filter(Boolean);
  }

  async getDetailedRecord(entityKey) {
    const entity = this.getEntity(entityKey);
    if (!entity) return null;

    switch (entity.type) {
      case 'planet':
        return { entity, detail: this.getPlanet(entity.rawId) };
      case 'node':
        return { entity, detail: this.getNode(entity.rawId) };
      case 'warframe': {
        const map = await this.loadCatalog('warframes');
        return { entity, detail: map[entity.rawId] || null };
      }
      case 'weapon': {
        const map = await this.loadCatalog('weapons');
        return { entity, detail: map[entity.rawId] || null };
      }
      case 'relic': {
        const map = await this.loadCatalog('relics');
        return { entity, detail: map[entity.rawId] || null };
      }
      case 'mod': {
        const map = await this.loadCatalog('mods');
        return { entity, detail: map[entity.rawId] || null };
      }
      case 'arcane': {
        const map = await this.loadCatalog('arcanes');
        return { entity, detail: map[entity.rawId] || null };
      }
      case 'enemy': {
        const map = await this.loadCatalog('enemies');
        return { entity, detail: map[entity.rawId] || null };
      }
      case 'resource':
      case 'component':
      case 'item': {
        const map = await this.loadCatalog('items');
        return { entity, detail: map[entity.rawId] || null };
      }
      default:
        return { entity, detail: null };
    }
  }

  searchEntities(query, limit = 16) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];

    const exact = [];
    const prefix = [];
    const partial = [];

    for (const entry of this.searchIndex) {
      const tc = (entry.nameTc || '').toLowerCase();
      const en = (entry.nameEn || '').toLowerCase();
      const sub = (entry.sub || '').toLowerCase();

      if (tc === q || en === q) {
        exact.push(entry);
      } else if (tc.startsWith(q) || en.startsWith(q)) {
        prefix.push(entry);
      } else if (tc.includes(q) || en.includes(q) || sub.includes(q)) {
        partial.push(entry);
      }
    }

    const typePriority = {
      warframe: 1,
      weapon: 2,
      mod: 3,
      arcane: 4,
      enemy: 5,
      planet: 6,
      relic: 7,
      resource: 8,
      component: 9,
      node: 10,
    };
    const sortFn = (a, b) => (typePriority[a.type] || 10) - (typePriority[b.type] || 10);

    return [...exact.sort(sortFn), ...prefix.sort(sortFn), ...partial.sort(sortFn)].slice(0, limit);
  }

  addCustomNode({ planetId, title, missionTypeId, missionTypeTc, levelRange }) {
    const planet = this.planets[planetId];
    if (!planet) return null;

    const id = `CustomNode_${Date.now()}`;
    const node = {
      id,
      planetId,
      nameTc: title,
      nameEn: title,
      missionTypeId,
      missionTypeTc,
      missionTypeEn: missionTypeId,
      category: missionTypeId === 'MT_ASSASSINATION' ? 'boss' : missionTypeId === 'MT_LANDSCAPE' ? 'openworld' : 'standard',
      factionId: planet.factionId,
      factionTc: planet.factionTc,
      isArchwing: false,
      isPeaceful: false,
      levels: {
        normal: levelRange,
        steelPath: [levelRange[0] + 100, levelRange[1] + 100],
      },
      nextNodes: [],
      drops: null,
      isCustom: true,
    };

    this.nodes[id] = node;
    planet.nodeIds.unshift(id);

    if (!this.userState.customNodes[planetId]) this.userState.customNodes[planetId] = [];
    this.userState.customNodes[planetId].push(node);
    this.saveUserState();
    return node;
  }

  deleteCustomNode(planetId, nodeId) {
    const planet = this.planets[planetId];
    if (planet) {
      planet.nodeIds = planet.nodeIds.filter((id) => id !== nodeId);
    }
    delete this.nodes[nodeId];
    delete this.userState.clearedNodes[nodeId];
    if (Array.isArray(this.userState.customNodes[planetId])) {
      this.userState.customNodes[planetId] = this.userState.customNodes[planetId].filter((n) => n.id !== nodeId);
    }
    this.saveUserState();
  }

  toggleNodeCleared(nodeId) {
    if (this.userState.clearedNodes[nodeId]) {
      delete this.userState.clearedNodes[nodeId];
    } else {
      this.userState.clearedNodes[nodeId] = true;
    }
    this.saveUserState();
    return Boolean(this.userState.clearedNodes[nodeId]);
  }
}

export const dataStore = new CodexDataStore();
