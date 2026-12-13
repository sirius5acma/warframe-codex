import { dataStore, ENTITY_TYPE_COLORS, ENTITY_TYPE_LABELS, EDGE_REL_LABELS } from '../core/data-store.js?v=20261213-p2';

const MAX_GRAPH_NODES = 80;

/**
 * Interactive Object-to-Object Link Graph View
 * - Warframes & Weapons default to 1-hop direct crafting components only
 * - Clicking an already-expanded node triggers onRequestCollapse(entityKey, descendants)
 *   so a confirmation modal lists every descendant node that will be cleanly folded!
 * - Confirming recursively collapses the entire descendant sub-tree (no messy leftovers)
 * - Larger, crisp typography on canvas nodes for effortless readability
 */
export class LinkGraphView {
  constructor({ canvasEl, trailEl, onFocusEntity, onRequestCollapse, onAutoPrune }) {
    this.canvasEl = canvasEl;
    this.trailEl = trailEl;
    this.onFocusEntity = onFocusEntity;
    this.onRequestCollapse = onRequestCollapse;
    this.onAutoPrune = onAutoPrune;

    this.graph = null;
    this.centerEntityId = null;
    this.rootEntityId = null;
    this.trail = [];
    this.nodeMap = new Map();
    this.linkMap = new Map();

    // True expansion tree tracking for clean recursive collapse preview & confirmation
    this.expandedOrder = []; // oldest -> newest expanded entityKeys
    this.expandedSet = new Set();
    this.nodeParent = new Map(); // childId -> parentId that spawned it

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
      .linkDirectionalParticleWidth(2.4)
      .linkDirectionalParticleColor((link) => {
        const target = typeof link.target === 'object' ? link.target : this.nodeMap.get(link.target);
        return ENTITY_TYPE_COLORS[target?.type] || '#6ee7f9';
      })
      .linkColor((link) => {
        const srcId = typeof link.source === 'object' ? link.source.id : link.source;
        const dstId = typeof link.target === 'object' ? link.target.id : link.target;
        const isCenter = srcId === this.centerEntityId || dstId === this.centerEntityId;
        return isCenter ? 'rgba(217, 184, 120, 0.55)' : 'rgba(110, 231, 249, 0.24)';
      })
      .linkWidth((link) => {
        const srcId = typeof link.source === 'object' ? link.source.id : link.source;
        const dstId = typeof link.target === 'object' ? link.target.id : link.target;
        return srcId === this.centerEntityId || dstId === this.centerEntityId ? 2.2 : 1.2;
      })
      .linkLabel((link) => {
        const label = EDGE_REL_LABELS[link.rel] || link.rel;
        const extra = link.meta?.count
          ? ` ×${link.meta.count}`
          : link.meta?.chance
          ? ` (${link.meta.chance}%${link.meta.rot ? ` · 輪次 ${link.meta.rot}` : ''})`
          : '';
        return `<div style="background:rgba(8,13,24,0.96);border:1px solid #d9b878;padding:6px 12px;color:#f2da9f;font-size:13.5px;">${label}${extra}</div>`;
      })
      .nodeLabel((node) => {
        const typeLabel = ENTITY_TYPE_LABELS[node.type] || node.type;
        const color = ENTITY_TYPE_COLORS[node.type] || '#6ee7f9';
        const isExpanded = this.expandedSet.has(node.id);
        const totalNeighbors = dataStore.getNeighbors(node.id).length;
        const descCount = isExpanded ? this.previewCollapse(node.id).length : 0;
        const tip = isExpanded
          ? descCount > 0
            ? `已展開 · 再次點擊可確認收起（影響 ${descCount} 個子節點）`
            : '已展開 · 當前中心節點'
          : totalNeighbors > 0
          ? `點擊展開關聯（共 ${totalNeighbors} 項關聯）`
          : '點擊檢視詳情';
        return `
          <div style="background:rgba(8,13,24,0.97);border:1px solid ${color};border-left:3px solid ${color};padding:10px 14px;color:#edf3fa;max-width:290px;">
            <div style="font-size:12px;color:${color};letter-spacing:0.08em;margin-bottom:3px;font-weight:600;">${typeLabel}</div>
            <div style="font-size:15.5px;font-weight:600;">${node.nameTc}</div>
            <div style="font-size:12.5px;color:#a0aec0;margin-top:3px;">${node.sub || node.nameEn}</div>
            <div style="font-size:12px;color:#f2da9f;margin-top:7px;border-top:1px dashed rgba(255,255,255,0.14);padding-top:5px;">${tip}</div>
          </div>
        `;
      })
      .nodeCanvasObject((node, ctx, globalScale) => {
        const isCenter = node.id === this.centerEntityId;
        const isExpanded = this.expandedSet.has(node.id);
        const color = ENTITY_TYPE_COLORS[node.type] || '#6ee7f9';
        const radius = isCenter ? 11.5 : isExpanded ? 8.2 : 6.4;

        // Soft outer halo
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius + (isCenter ? 6.5 : 3.2), 0, 2 * Math.PI);
        ctx.fillStyle = isCenter ? `${color}48` : `${color}24`;
        ctx.fill();

        // Dashed indicator ring on expanded nodes
        if (isExpanded && !isCenter) {
          ctx.save();
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius + 4, 0, 2 * Math.PI);
          ctx.setLineDash([3.5 / globalScale, 2.5 / globalScale]);
          ctx.lineWidth = 1.4 / globalScale;
          ctx.strokeStyle = `${color}dd`;
          ctx.stroke();
          ctx.restore();
        }

        // Main circle
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = isCenter ? '#ffffff' : color;
        ctx.fill();
        ctx.lineWidth = (isCenter ? 2.6 : 1.3) / globalScale;
        ctx.strokeStyle = isCenter ? color : 'rgba(255,255,255,0.72)';
        ctx.stroke();

        // Larger, crisp readable label
        if (isCenter || isExpanded || globalScale > 0.65 || this.nodeMap.size <= 40) {
          const fontSize = Math.max(12.5, (isCenter ? 16.5 : 13.8) / Math.sqrt(Math.max(globalScale, 0.72)));
          ctx.font = `${isCenter ? '700' : '500'} ${fontSize}px "Noto Sans TC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const textY = node.y + radius + 5;
          ctx.lineWidth = 3.8 / globalScale;
          ctx.strokeStyle = 'rgba(4, 6, 13, 0.94)';
          ctx.strokeText(node.nameTc, node.x, textY);
          ctx.fillStyle = isCenter ? '#fff8e6' : '#edf4ff';
          ctx.fillText(node.nameTc, node.x, textY);
        }
      })
      .nodePointerAreaPaint((node, color, ctx) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.id === this.centerEntityId ? 16 : 11.5, 0, 2 * Math.PI);
        ctx.fill();
      })
      .onNodeClick((node) => {
        if (!node) return;
        this.handleNodeClick(node.id);
      });

    // Generous repulsion & link spacing so larger labels breathe cleanly
    this.graph.d3Force('charge').strength(-520);
    this.graph.d3Force('link').distance((link) => {
      const srcId = typeof link.source === 'object' ? link.source.id : link.source;
      return srcId === this.centerEntityId ? 130 : 145;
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
   * - If already expanded -> compute exact descendants & ask user via confirmation modal!
   * - If not expanded -> expand its 1-hop neighbors & inspect it.
   */
  handleNodeClick(entityKey) {
    if (this.expandedSet.has(entityKey)) {
      const descendants = this.previewCollapse(entityKey);
      if (descendants.length > 0 && this.onRequestCollapse) {
        this.onRequestCollapse(entityKey, descendants);
      } else {
        // Nothing underneath to collapse; just inspect & focus
        this.centerEntityId = entityKey;
        this.onFocusEntity?.(entityKey);
      }
      return;
    }

    this.focusEntity(entityKey, { preserveExisting: true });
    this.onFocusEntity?.(entityKey);
  }

  /**
   * Recursively collect all descendant nodes spawned under entityKey (via nodeParent tree).
   */
  previewCollapse(entityKey) {
    const descendants = [];
    const visited = new Set([entityKey]);
    const queue = [entityKey];

    while (queue.length > 0) {
      const curr = queue.shift();
      for (const [childId, parentId] of this.nodeParent.entries()) {
        if (parentId === curr && !visited.has(childId) && this.nodeMap.has(childId)) {
          visited.add(childId);
          descendants.push(this.nodeMap.get(childId));
          queue.push(childId);
        }
      }
    }
    return descendants;
  }

  /**
   * Cleanly removes entityKey's entire descendant sub-tree after user confirms!
   */
  confirmCollapse(entityKey) {
    const descendants = this.previewCollapse(entityKey);
    const removeIds = new Set(descendants.map((n) => n.id));

    this.expandedSet.delete(entityKey);
    this.expandedOrder = this.expandedOrder.filter((k) => k !== entityKey && !removeIds.has(k));

    for (const id of removeIds) {
      this.nodeMap.delete(id);
      this.nodeParent.delete(id);
      this.expandedSet.delete(id);
    }

    for (const [lk, link] of Array.from(this.linkMap.entries())) {
      const s = typeof link.source === 'object' ? link.source.id : link.source;
      const t = typeof link.target === 'object' ? link.target.id : link.target;
      if (removeIds.has(s) || removeIds.has(t)) {
        this.linkMap.delete(lk);
      }
    }

    // Trim removed nodes from breadcrumb trail so trail stays consistent
    this.trail = this.trail.filter((k) => !removeIds.has(k));
    if (!this.trail.includes(entityKey)) this.trail.push(entityKey);

    this.centerEntityId = entityKey;
    this._pushToGraph();
    this.renderTrail();
    this.onFocusEntity?.(entityKey);
    setTimeout(() => this.recenter(entityKey), 200);
    return descendants.length;
  }

  _pickCleanNeighbors(entityKey) {
    const entity = dataStore.getEntity(entityKey);
    const all = dataStore.getNeighbors(entityKey);
    if (!entity || all.length === 0) return [];

    if (entity.type === 'warframe' || entity.type === 'weapon') {
      const craftEdges = all.filter((e) => e.rel === 'CRAFTED_FROM');
      const onlyComponents = craftEdges.filter((e) => e.entity.type === 'component');
      if (onlyComponents.length >= 2) return onlyComponents;
      return craftEdges.slice(0, 10);
    }

    if (entity.type === 'resource') {
      const planets = all.filter((e) => e.rel === 'RESOURCE_IN');
      const dropNodes = all.filter((e) => e.rel === 'DROPS_AT').slice(0, 4);
      const usages = all
        .filter((e) => e.rel === 'USED_IN')
        .sort((a, b) => (a.entity.type === 'warframe' ? -1 : 1))
        .slice(0, 8);
      return [...planets, ...dropNodes, ...usages];
    }

    if (entity.type === 'component') {
      const owners = all.filter((e) => e.rel === 'USED_IN').slice(0, 4);
      const mats = all.filter((e) => e.rel === 'CRAFTED_FROM').slice(0, 6);
      const relics = all.filter((e) => e.rel === 'DROPS_FROM').slice(0, 6);
      const nodes = all.filter((e) => e.rel === 'DROPS_AT').slice(0, 4);
      return [...owners, ...mats, ...relics, ...nodes];
    }

    if (entity.type === 'relic') {
      const rewards = all.filter((e) => e.rel === 'DROPS_ITEM');
      const nodes = all
        .filter((e) => e.rel === 'DROPS_AT')
        .sort((a, b) => (b.meta?.chance || 0) - (a.meta?.chance || 0))
        .slice(0, 6);
      return [...rewards, ...nodes];
    }

    if (entity.type === 'node') {
      const planet = all.filter((e) => e.rel === 'LOCATED_IN');
      const drops = all
        .filter((e) => e.rel === 'DROPS_RELIC' || e.rel === 'DROPS_ITEM')
        .sort((a, b) => (b.meta?.chance || 0) - (a.meta?.chance || 0))
        .slice(0, 10);
      return [...planet, ...drops];
    }

    if (entity.type === 'planet') {
      const resources = all.filter((e) => e.rel === 'HAS_RESOURCE').slice(0, 8);
      const junctions = all.filter((e) => e.rel === 'JUNCTION_TO').slice(0, 5);
      const nodes = all.filter((e) => e.rel === 'HAS_NODE').slice(0, 5);
      return [...resources, ...junctions, ...nodes];
    }

    if (entity.type === 'mod' || entity.type === 'arcane') {
      const dropNodes = all
        .filter((e) => e.rel === 'DROPS_AT')
        .sort((a, b) => (b.meta?.chance || 0) - (a.meta?.chance || 0))
        .slice(0, 12);
      return dropNodes.length > 0 ? dropNodes : all.slice(0, 12);
    }

    return all.slice(0, 12);
  }

  focusEntity(entityKey, { preserveExisting = false, fromTrailIndex = -1 } = {}) {
    const center = dataStore.getEntity(entityKey);
    if (!center || !this.graph) return;

    this.centerEntityId = entityKey;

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
      this.expandedSet.clear();
      this.nodeParent.clear();
      this.rootEntityId = entityKey;
    }

    if (!this.nodeMap.has(entityKey)) {
      this.nodeMap.set(entityKey, { ...center });
      if (!this.rootEntityId) this.rootEntityId = entityKey;
    }

    this._expandNode(entityKey);
    this._enforceNodeCap(entityKey);
    this._pushToGraph();

    this.renderTrail();
    setTimeout(() => this.recenter(entityKey), 260);
  }

  _expandNode(entityKey) {
    const neighbors = this._pickCleanNeighbors(entityKey);

    for (const edge of neighbors) {
      if (!this.nodeMap.has(edge.target)) {
        this.nodeMap.set(edge.target, { ...edge.entity });
        this.nodeParent.set(edge.target, entityKey);
      }

      const pairKey = [entityKey, edge.target].sort().join('<->');
      const linkKey = `${pairKey}::${edge.rel}`;
      if (!this.linkMap.has(linkKey)) {
        this.linkMap.set(linkKey, {
          _key: linkKey,
          source: entityKey,
          target: edge.target,
          rel: edge.rel,
          meta: edge.meta || null,
        });
      }
    }

    this.expandedSet.add(entityKey);
    this.expandedOrder = this.expandedOrder.filter((k) => k !== entityKey);
    this.expandedOrder.push(entityKey);
  }

  _enforceNodeCap(protectedKey) {
    let pruned = 0;
    while (this.nodeMap.size > MAX_GRAPH_NODES && this.expandedOrder.length > 1) {
      // Find oldest expanded non-root branch that is not an ancestor of protectedKey
      const ancestors = new Set([protectedKey]);
      let walk = protectedKey;
      while (this.nodeParent.has(walk)) {
        walk = this.nodeParent.get(walk);
        ancestors.add(walk);
      }
      const victim = this.expandedOrder.find((k) => !ancestors.has(k));
      if (!victim) break;
      const desc = this.previewCollapse(victim);
      const removeIds = new Set(desc.map((n) => n.id));
      this.expandedSet.delete(victim);
      this.expandedOrder = this.expandedOrder.filter((k) => k !== victim && !removeIds.has(k));
      for (const id of removeIds) {
        this.nodeMap.delete(id);
        this.nodeParent.delete(id);
        this.expandedSet.delete(id);
      }
      for (const [lk, link] of Array.from(this.linkMap.entries())) {
        const s = typeof link.source === 'object' ? link.source.id : link.source;
        const t = typeof link.target === 'object' ? link.target.id : link.target;
        if (removeIds.has(s) || removeIds.has(t)) this.linkMap.delete(lk);
      }
      pruned++;
    }
    if (pruned > 0) this.onAutoPrune?.(pruned);
  }

  collapseAll() {
    if (!this.centerEntityId) return;
    const center = dataStore.getEntity(this.centerEntityId);
    if (!center) return;
    this.nodeMap.clear();
    this.linkMap.clear();
    this.expandedOrder = [];
    this.expandedSet.clear();
    this.nodeParent.clear();
    this.rootEntityId = this.centerEntityId;
    this.nodeMap.set(center.id, { ...center });
    this._pushToGraph();
    this.trail = [this.centerEntityId];
    this.renderTrail();
    setTimeout(() => this.recenter(this.centerEntityId), 120);
  }

  _pushToGraph() {
    if (!this.graph) return;
    this.graph.graphData({
      nodes: Array.from(this.nodeMap.values()),
      links: Array.from(this.linkMap.values()),
    });
  }

  recenter(targetId = this.centerEntityId) {
    if (!this.graph) return;
    const node = this.nodeMap.get(targetId);
    if (node && Number.isFinite(node.x) && Number.isFinite(node.y)) {
      const offsetX = window.innerWidth > 900 ? 85 : 0;
      this.graph.centerAt(node.x + offsetX, node.y, 480);
      this.graph.zoom(1.3, 480);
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
