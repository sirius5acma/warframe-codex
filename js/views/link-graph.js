import { dataStore, ENTITY_TYPE_COLORS, ENTITY_TYPE_LABELS, EDGE_REL_LABELS } from '../core/data-store.js';

const MAX_GRAPH_NODES = 80;

/**
 * Interactive Object-to-Object Link Graph View (Upgraded)
 * - Click an unexpanded node -> expands ONLY its immediate 1-hop neighbors (clean & uncluttered!)
 * - Click an already-expanded node -> collapses its owned sub-branch cleanly (Toggle!)
 * - Warframes & Weapons default to showing ONLY their direct crafting components (no auto 2nd-hop explosion)
 * - Distinct colors for Resource (#10b981) vs Equipment Component (#fb923c)
 * - Smooth LRU auto-pruning of oldest branches when exceeding 80 nodes (never freezes or wipes the whole screen)
 */
export class LinkGraphView {
  constructor({ canvasEl, trailEl, onFocusEntity, onAutoPrune }) {
    this.canvasEl = canvasEl;
    this.trailEl = trailEl;
    this.onFocusEntity = onFocusEntity;
    this.onAutoPrune = onAutoPrune;

    this.graph = null;
    this.centerEntityId = null;
    this.trail = [];
    this.nodeMap = new Map();
    this.linkMap = new Map();

    // Expansion state for Toggle Collapse & LRU Auto-Prune
    this.expandedOrder = []; // oldest -> newest expanded entityKeys
    this.expandedEdges = new Map(); // parentKey -> Set<linkKey>

    this.initGraph();
  }

  initGraph() {
    if (typeof window.ForceGraph !== 'function') {
      console.error('ForceGraph library failed to load.');
      return;
    }

    const width = this.canvasEl.clientWidth || window.innerWidth;
    const height = this.canvasEl.clientHeight || window.innerHeight;

    this.graph = window.ForceGraph()(this.canvasEl)
      .width(width)
      .height(height)
      .backgroundColor('rgba(0,0,0,0)')
      .nodeId('id')
      .linkDirectionalParticles(2)
      .linkDirectionalParticleSpeed(0.0042)
      .linkDirectionalParticleWidth(2.2)
      .linkDirectionalParticleColor((link) => {
        const target = typeof link.target === 'object' ? link.target : this.nodeMap.get(link.target);
        return ENTITY_TYPE_COLORS[target?.type] || '#6ee7f9';
      })
      .linkColor((link) => {
        const srcId = typeof link.source === 'object' ? link.source.id : link.source;
        const dstId = typeof link.target === 'object' ? link.target.id : link.target;
        const isCenter = srcId === this.centerEntityId || dstId === this.centerEntityId;
        return isCenter ? 'rgba(217, 184, 120, 0.5)' : 'rgba(110, 231, 249, 0.22)';
      })
      .linkWidth((link) => {
        const srcId = typeof link.source === 'object' ? link.source.id : link.source;
        const dstId = typeof link.target === 'object' ? link.target.id : link.target;
        return srcId === this.centerEntityId || dstId === this.centerEntityId ? 2 : 1.1;
      })
      .linkLabel((link) => {
        const label = EDGE_REL_LABELS[link.rel] || link.rel;
        const extra = link.meta?.count
          ? ` ×${link.meta.count}`
          : link.meta?.chance
          ? ` (${link.meta.chance}%${link.meta.rot ? ` · 輪次 ${link.meta.rot}` : ''})`
          : '';
        return `<div style="background:rgba(8,13,24,0.95);border:1px solid #d9b878;padding:4px 9px;color:#f2da9f;font-size:12px;">${label}${extra}</div>`;
      })
      .nodeLabel((node) => {
        const typeLabel = ENTITY_TYPE_LABELS[node.type] || node.type;
        const color = ENTITY_TYPE_COLORS[node.type] || '#6ee7f9';
        const isExpanded = this.expandedEdges.has(node.id);
        const totalNeighbors = dataStore.getNeighbors(node.id).length;
        const tip = isExpanded
          ? '已展開 · 再次點擊可收合此分支'
          : totalNeighbors > 0
          ? `點擊展開關聯（共 ${totalNeighbors} 項關聯）`
          : '點擊檢視詳情';
        return `
          <div style="background:rgba(8,13,24,0.96);border:1px solid ${color};border-left:3px solid ${color};padding:8px 12px;color:#edf3fa;max-width:250px;">
            <div style="font-size:10px;color:${color};letter-spacing:0.1em;margin-bottom:2px;">${typeLabel}</div>
            <div style="font-size:13.5px;font-weight:600;">${node.nameTc}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${node.sub || node.nameEn}</div>
            <div style="font-size:10px;color:#f2da9f;margin-top:6px;border-top:1px dashed rgba(255,255,255,0.12);padding-top:4px;">${tip}</div>
          </div>
        `;
      })
      .nodeCanvasObject((node, ctx, globalScale) => {
        const isCenter = node.id === this.centerEntityId;
        const isExpanded = this.expandedEdges.has(node.id);
        const color = ENTITY_TYPE_COLORS[node.type] || '#6ee7f9';
        const radius = isCenter ? 10.5 : isExpanded ? 7.5 : 5.8;

        // Soft outer halo
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius + (isCenter ? 6 : 2.8), 0, 2 * Math.PI);
        ctx.fillStyle = isCenter ? `${color}44` : `${color}22`;
        ctx.fill();

        // Dashed/glowing indicator ring on expanded nodes (signals "click again to collapse")
        if (isExpanded && !isCenter) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius + 3.6, 0, 2 * Math.PI);
          ctx.setLineDash([3 / globalScale, 2.5 / globalScale]);
          ctx.lineWidth = 1.2 / globalScale;
          ctx.strokeStyle = `${color}cc`;
          ctx.stroke();
          ctx.restore();
        }

        // Main circle
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = isCenter ? '#ffffff' : color;
        ctx.fill();
        ctx.lineWidth = (isCenter ? 2.4 : 1.2) / globalScale;
        ctx.strokeStyle = isCenter ? color : 'rgba(255,255,255,0.65)';
        ctx.stroke();

        // Crisp readable label
        if (isCenter || isExpanded || globalScale > 0.78 || this.nodeMap.size <= 32) {
          const fontSize = Math.max(9.5, (isCenter ? 13.5 : 11) / Math.sqrt(Math.max(globalScale, 0.72)));
          ctx.font = `${isCenter ? '600' : '400'} ${fontSize}px "Noto Sans TC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const textY = node.y + radius + 4.5;
          ctx.lineWidth = 3.2 / globalScale;
          ctx.strokeStyle = 'rgba(4, 6, 13, 0.92)';
          ctx.strokeText(node.nameTc, node.x, textY);
          ctx.fillStyle = isCenter ? '#fff8e6' : '#e6eefc';
          ctx.fillText(node.nameTc, node.x, textY);
        }
      })
      .nodePointerAreaPaint((node, color, ctx) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.id === this.centerEntityId ? 15 : 10.5, 0, 2 * Math.PI);
        ctx.fill();
      })
      .onNodeClick((node) => {
        if (!node) return;
        this.handleNodeClick(node.id);
      });

    // Stronger repulsion & link distance so labels don't overlap
    this.graph.d3Force('charge').strength(-420);
    this.graph.d3Force('link').distance((link) => {
      const srcId = typeof link.source === 'object' ? link.source.id : link.source;
      return srcId === this.centerEntityId ? 115 : 130;
    });

    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    if (!this.graph) return;
    const w = this.canvasEl.clientWidth || window.innerWidth;
    const h = this.canvasEl.clientHeight || window.innerHeight;
    this.graph.width(w).height(h);
  }

  /**
   * Clicking a node in the canvas:
   * - If already expanded -> collapse its owned sub-branch (Toggle!)
   * - If not expanded -> expand its 1-hop neighbors & focus it
   */
  handleNodeClick(entityKey) {
    if (this.expandedEdges.has(entityKey)) {
      this.collapseBranch(entityKey);
      this.centerEntityId = entityKey;
      this._pushToGraph();
      this.onFocusEntity?.(entityKey);
      return;
    }

    this.focusEntity(entityKey, { preserveExisting: true });
    this.onFocusEntity?.(entityKey);
  }

  /**
   * Pick clean, focused 1-hop neighbors based on entity type:
   * - Warframe / Weapon: ONLY direct crafting components (pure components first; avoids clutter)
   * - Resource: ALL drop planets + at most 8 representative crafting usages (full list lives in Inspector!)
   * - Component: Drops-from relics + crafting ingredients + owning equipment (capped cleanly)
   * - Relic: All rewards + top 6 mission drop nodes
   */
  _pickCleanNeighbors(entityKey) {
    const entity = dataStore.getEntity(entityKey);
    const all = dataStore.getNeighbors(entityKey);
    if (!entity || all.length === 0) return [];

    // 1. Warframe / Weapon: strictly direct crafting parts/components ONLY (default no 2nd hop!)
    if (entity.type === 'warframe' || entity.type === 'weapon') {
      const craftEdges = all.filter((e) => e.rel === 'CRAFTED_FROM');
      const onlyComponents = craftEdges.filter((e) => e.entity.type === 'component');
      // For Prime weapons / Warframes with component parts, show ONLY those parts first!
      // (For non-Prime weapons built directly from resources + 1 blueprint, show all direct CRAFTED_FROM)
      if (onlyComponents.length >= 2) {
        return onlyComponents;
      }
      return craftEdges.slice(0, 10);
    }

    // 2. Resource (e.g. Salvage / Orokin Cell): show ALL drop planets + small sample of usages
    if (entity.type === 'resource') {
      const planets = all.filter((e) => e.rel === 'RESOURCE_IN');
      const dropNodes = all.filter((e) => e.rel === 'DROPS_AT').slice(0, 4);
      const usages = all
        .filter((e) => e.rel === 'USED_IN')
        .sort((a, b) => (a.entity.type === 'warframe' ? -1 : 1))
        .slice(0, 8);
      return [...planets, ...dropNodes, ...usages];
    }

    // 3. Component (e.g. Volt Prime Systems): show owner + crafting materials + drop relics/nodes
    if (entity.type === 'component') {
      const owners = all.filter((e) => e.rel === 'USED_IN').slice(0, 4);
      const mats = all.filter((e) => e.rel === 'CRAFTED_FROM').slice(0, 6);
      const relics = all.filter((e) => e.rel === 'DROPS_FROM').slice(0, 6);
      const nodes = all.filter((e) => e.rel === 'DROPS_AT').slice(0, 4);
      return [...owners, ...mats, ...relics, ...nodes];
    }

    // 4. Relic: all rewards (6 or 8) + top 6 drop nodes
    if (entity.type === 'relic') {
      const rewards = all.filter((e) => e.rel === 'DROPS_ITEM');
      const nodes = all
        .filter((e) => e.rel === 'DROPS_AT')
        .sort((a, b) => (b.meta?.chance || 0) - (a.meta?.chance || 0))
        .slice(0, 6);
      return [...rewards, ...nodes];
    }

    // 5. Mission Node: parent planet + top 10 drops
    if (entity.type === 'node') {
      const planet = all.filter((e) => e.rel === 'LOCATED_IN');
      const drops = all
        .filter((e) => e.rel === 'DROPS_RELIC' || e.rel === 'DROPS_ITEM')
        .sort((a, b) => (b.meta?.chance || 0) - (a.meta?.chance || 0))
        .slice(0, 10);
      return [...planet, ...drops];
    }

    // 6. Planet: resources + junctions + top 6 nodes
    if (entity.type === 'planet') {
      const resources = all.filter((e) => e.rel === 'HAS_RESOURCE').slice(0, 8);
      const junctions = all.filter((e) => e.rel === 'JUNCTION_TO').slice(0, 5);
      const nodes = all.filter((e) => e.rel === 'HAS_NODE').slice(0, 5);
      return [...resources, ...junctions, ...nodes];
    }

    return all.slice(0, 12);
  }

  focusEntity(entityKey, { preserveExisting = false, fromTrailIndex = -1 } = {}) {
    const center = dataStore.getEntity(entityKey);
    if (!center || !this.graph) return;

    this.centerEntityId = entityKey;

    // Update breadcrumb trail
    if (fromTrailIndex >= 0) {
      this.trail = this.trail.slice(0, fromTrailIndex + 1);
    } else if (this.trail[this.trail.length - 1] !== entityKey) {
      const existingIdx = this.trail.indexOf(entityKey);
      if (existingIdx >= 0) {
        this.trail = this.trail.slice(0, existingIdx + 1);
      } else {
        this.trail.push(entityKey);
        if (this.trail.length > 8) this.trail.shift();
      }
    }

    if (!preserveExisting) {
      this.nodeMap.clear();
      this.linkMap.clear();
      this.expandedOrder = [];
      this.expandedEdges.clear();
    }

    this._ensureNode(center);
    this._expandNode(entityKey);
    this._enforceNodeCap(entityKey);
    this._pushToGraph();

    this.renderTrail();
    setTimeout(() => this.recenter(entityKey), 260);
  }

  _ensureNode(entity) {
    if (!this.nodeMap.has(entity.id)) {
      this.nodeMap.set(entity.id, { ...entity });
    }
    return this.nodeMap.get(entity.id);
  }

  _expandNode(entityKey) {
    const neighbors = this._pickCleanNeighbors(entityKey);
    const ownedLinks = this.expandedEdges.get(entityKey) || new Set();

    for (const edge of neighbors) {
      this._ensureNode(edge.entity);
      const pairKey = [entityKey, edge.target].sort().join('<->');
      const linkKey = `${pairKey}::${edge.rel}`;

      if (!this.linkMap.has(linkKey)) {
        this.linkMap.set(linkKey, {
          _key: linkKey,
          source: entityKey,
          target: edge.target,
          rel: edge.rel,
          meta: edge.meta || null,
          owners: new Set([entityKey]),
        });
      } else {
        this.linkMap.get(linkKey).owners.add(entityKey);
      }
      ownedLinks.add(linkKey);
    }

    this.expandedEdges.set(entityKey, ownedLinks);
    this.expandedOrder = this.expandedOrder.filter((k) => k !== entityKey);
    this.expandedOrder.push(entityKey);
  }

  /**
   * Collapses an expanded node's exclusively-owned edges & orphaned leaf/sub-branch nodes.
   */
  collapseBranch(entityKey) {
    const ownedLinks = this.expandedEdges.get(entityKey);
    if (!ownedLinks) return;

    this.expandedEdges.delete(entityKey);
    this.expandedOrder = this.expandedOrder.filter((k) => k !== entityKey);

    for (const linkKey of ownedLinks) {
      const link = this.linkMap.get(linkKey);
      if (!link) continue;
      link.owners.delete(entityKey);
      if (link.owners.size === 0) {
        this.linkMap.delete(linkKey);
      }
    }

    // Prune any nodes that are no longer connected to the current center or any expanded node
    this._pruneOrphanNodes(entityKey);
  }

  _pruneOrphanNodes(anchorKey) {
    const keepIds = new Set();
    if (anchorKey && this.nodeMap.has(anchorKey)) keepIds.add(anchorKey);
    if (this.centerEntityId && this.nodeMap.has(this.centerEntityId)) keepIds.add(this.centerEntityId);

    // Build undirected adjacency of remaining active links
    const remAdj = new Map();
    for (const link of this.linkMap.values()) {
      const s = typeof link.source === 'object' ? link.source.id : link.source;
      const t = typeof link.target === 'object' ? link.target.id : link.target;
      if (!remAdj.has(s)) remAdj.set(s, []);
      if (!remAdj.has(t)) remAdj.set(t, []);
      remAdj.get(s).push(t);
      remAdj.get(t).push(s);
    }

    // BFS from anchor / center to keep only connected component
    const queue = Array.from(keepIds);
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const next of remAdj.get(curr) || []) {
        if (!keepIds.has(next)) {
          keepIds.add(next);
          queue.push(next);
        }
      }
    }

    for (const id of Array.from(this.nodeMap.keys())) {
      if (!keepIds.has(id)) {
        this.nodeMap.delete(id);
        this.expandedEdges.delete(id);
        this.expandedOrder = this.expandedOrder.filter((k) => k !== id);
      }
    }

    for (const [lk, link] of Array.from(this.linkMap.entries())) {
      const s = typeof link.source === 'object' ? link.source.id : link.source;
      const t = typeof link.target === 'object' ? link.target.id : link.target;
      if (!keepIds.has(s) || !keepIds.has(t)) {
        this.linkMap.delete(lk);
      }
    }
  }

  /**
   * Smooth LRU auto-pruning: if total nodes exceed MAX_GRAPH_NODES (80),
   * collapse the oldest expanded branches first instead of wiping the whole screen!
   */
  _enforceNodeCap(protectedKey) {
    let prunedCount = 0;
    while (this.nodeMap.size > MAX_GRAPH_NODES && this.expandedOrder.length > 1) {
      const oldest = this.expandedOrder.find((k) => k !== protectedKey);
      if (!oldest) break;
      this.collapseBranch(oldest);
      prunedCount++;
    }
    if (prunedCount > 0) {
      this.onAutoPrune?.(prunedCount);
    }
  }

  collapseAll() {
    if (!this.centerEntityId) return;
    const center = dataStore.getEntity(this.centerEntityId);
    if (!center) return;
    this.nodeMap.clear();
    this.linkMap.clear();
    this.expandedOrder = [];
    this.expandedEdges.clear();
    this._ensureNode(center);
    this._pushToGraph();
    setTimeout(() => this.recenter(this.centerEntityId), 120);
  }

  _pushToGraph() {
    if (!this.graph) return;
    const nodes = Array.from(this.nodeMap.values());
    const links = Array.from(this.linkMap.values());
    this.graph.graphData({ nodes, links });
  }

  recenter(targetId = this.centerEntityId) {
    if (!this.graph) return;
    const node = this.nodeMap.get(targetId);
    if (node && Number.isFinite(node.x) && Number.isFinite(node.y)) {
      const offsetX = window.innerWidth > 900 ? 75 : 0;
      this.graph.centerAt(node.x + offsetX, node.y, 480);
      this.graph.zoom(1.35, 480);
    } else {
      this.graph.zoomToFit(450, 90);
    }
  }

  renderTrail() {
    if (!this.trailEl) return;
    this.trailEl.innerHTML = `<span class="trail-label">穿梭軌跡</span>`;
    this.trail.forEach((entityKey, idx) => {
      const entity = dataStore.getEntity(entityKey);
      if (!entity) return;
      if (idx > 0) {
        const sep = document.createElement('span');
        sep.className = 'trail-sep';
        sep.textContent = '→';
        this.trailEl.appendChild(sep);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `trail-crumb${idx === this.trail.length - 1 ? ' current' : ''}`;
      btn.textContent = entity.nameTc;
      btn.addEventListener('click', () => {
        this.focusEntity(entityKey, { preserveExisting: false, fromTrailIndex: idx });
        this.onFocusEntity?.(entityKey);
      });
      this.trailEl.appendChild(btn);
    });
  }
}
