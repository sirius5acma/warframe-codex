import { dataStore, ENTITY_TYPE_COLORS, ENTITY_TYPE_LABELS, EDGE_REL_LABELS } from '../core/data-store.js';

/**
 * Interactive Object-to-Object Link Graph View
 * Powered by force-graph (Canvas 2D).
 * Clicking any node selects & inspects it; double-clicking or focusing traverses
 * directly to its neighbors, growing a live visual constellation with a breadcrumb trail!
 */
export class LinkGraphView {
  constructor({ canvasEl, trailEl, onFocusEntity }) {
    this.canvasEl = canvasEl;
    this.trailEl = trailEl;
    this.onFocusEntity = onFocusEntity;

    this.graph = null;
    this.centerEntityId = null;
    this.trail = []; // array of entityKeys
    this.nodeMap = new Map();
    this.linkMap = new Map();
    this.lastClickInfo = { id: null, time: 0 };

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
      .linkDirectionalParticleSpeed(0.0045)
      .linkDirectionalParticleWidth(2.4)
      .linkDirectionalParticleColor((link) => {
        const target = typeof link.target === 'object' ? link.target : this.nodeMap.get(link.target);
        return ENTITY_TYPE_COLORS[target?.type] || '#6ee7f9';
      })
      .linkColor((link) => {
        const srcId = typeof link.source === 'object' ? link.source.id : link.source;
        const dstId = typeof link.target === 'object' ? link.target.id : link.target;
        const isCenter = srcId === this.centerEntityId || dstId === this.centerEntityId;
        return isCenter ? 'rgba(217, 184, 120, 0.45)' : 'rgba(110, 231, 249, 0.2)';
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
        const tip = node.id === this.centerEntityId ? '當前中心物件' : '點擊檢視並以此為中心展開關聯';
        return `
          <div style="background:rgba(8,13,24,0.96);border:1px solid ${color};border-left:3px solid ${color};padding:8px 12px;color:#edf3fa;max-width:240px;">
            <div style="font-size:10px;color:${color};letter-spacing:0.1em;margin-bottom:2px;">${typeLabel}</div>
            <div style="font-size:13.5px;font-weight:600;">${node.nameTc}</div>
            <div style="font-size:11px;color:#94a3b8;margin-top:2px;">${node.sub || node.nameEn}</div>
            <div style="font-size:10px;color:#f2da9f;margin-top:6px;border-top:1px dashed rgba(255,255,255,0.12);padding-top:4px;">${tip}</div>
          </div>
        `;
      })
      .nodeCanvasObject((node, ctx, globalScale) => {
        const isCenter = node.id === this.centerEntityId;
        const color = ENTITY_TYPE_COLORS[node.type] || '#6ee7f9';
        const radius = isCenter ? 11 : node.isHubNeighbor ? 6.5 : 5.5;

        // Soft outer halo
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius + (isCenter ? 6 : 2.8), 0, 2 * Math.PI);
        ctx.fillStyle = isCenter ? `${color}44` : `${color}22`;
        ctx.fill();

        // Main circle
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, 2 * Math.PI);
        ctx.fillStyle = isCenter ? '#ffffff' : color;
        ctx.fill();
        ctx.lineWidth = (isCenter ? 2.4 : 1.2) / globalScale;
        ctx.strokeStyle = isCenter ? color : 'rgba(255,255,255,0.6)';
        ctx.stroke();

        // Crisp label
        if (isCenter || globalScale > 0.85 || this.nodeMap.size <= 35) {
          const fontSize = Math.max(10, (isCenter ? 14 : 11.5) / Math.sqrt(Math.max(globalScale, 0.7)));
          ctx.font = `${isCenter ? '600' : '400'} ${fontSize}px "Noto Sans TC", sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          const textY = node.y + radius + 3.5;
          ctx.lineWidth = 3 / globalScale;
          ctx.strokeStyle = 'rgba(4, 6, 13, 0.88)';
          ctx.strokeText(node.nameTc, node.x, textY);
          ctx.fillStyle = isCenter ? '#fff8e6' : '#e2ecfa';
          ctx.fillText(node.nameTc, node.x, textY);
        }
      })
      .nodePointerAreaPaint((node, color, ctx) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(node.x, node.y, node.id === this.centerEntityId ? 15 : 10, 0, 2 * Math.PI);
        ctx.fill();
      })
      .onNodeClick((node) => {
        if (!node) return;
        this.focusEntity(node.id, { preserveExisting: true });
        this.onFocusEntity?.(node.id);
      });

    this.graph.d3Force('charge').strength(-310);
    this.graph.d3Force('link').distance((link) => {
      const srcId = typeof link.source === 'object' ? link.source.id : link.source;
      return srcId === this.centerEntityId ? 95 : 115;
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
   * Smartly select top categorized neighbors so high-degree hubs (like Orokin Cell with 257 edges)
   * stay visually crisp while preserving all link types.
   */
  _pickRepresentativeNeighbors(entityKey, maxTotal = 28) {
    const all = dataStore.getNeighbors(entityKey);
    if (all.length <= maxTotal) return all;

    // Group by relationship type and pick a balanced slice from every category!
    const byRel = new Map();
    for (const edge of all) {
      if (!byRel.has(edge.rel)) byRel.set(edge.rel, []);
      byRel.get(edge.rel).push(edge);
    }

    const priorityRels = ['CRAFTED_FROM', 'DROPS_FROM', 'RESOURCE_IN', 'LOCATED_IN', 'DROPS_AT', 'DROPS_ITEM', 'DROPS_RELIC', 'JUNCTION_TO', 'USED_IN', 'HAS_RESOURCE', 'HAS_NODE'];
    const orderedRels = [...priorityRels.filter((r) => byRel.has(r)), ...[...byRel.keys()].filter((r) => !priorityRels.includes(r))];

    const picked = [];
    const quotaPerRel = Math.max(4, Math.floor(maxTotal / Math.max(orderedRels.length, 1)));
    for (const rel of orderedRels) {
      const group = byRel.get(rel);
      // Prefer active relics or higher drop chance when slicing
      group.sort((a, b) => (b.meta?.chance || 0) - (a.meta?.chance || 0));
      picked.push(...group.slice(0, quotaPerRel));
    }
    return picked.slice(0, maxTotal);
  }

  focusEntity(entityKey, { preserveExisting = false, fromTrailIndex = -1 } = {}) {
    const center = dataStore.getEntity(entityKey);
    if (!center || !this.graph) return;

    this.centerEntityId = entityKey;

    // Update traversal trail (breadcrumb)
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

    if (!preserveExisting || this.nodeMap.size > 65) {
      this.nodeMap.clear();
      this.linkMap.clear();
    }

    const ensureNode = (entity, isHubNeighbor = false) => {
      if (!this.nodeMap.has(entity.id)) {
        this.nodeMap.set(entity.id, { ...entity, isHubNeighbor });
      }
      return this.nodeMap.get(entity.id);
    };

    ensureNode(center, false);
    const neighbors = this._pickRepresentativeNeighbors(entityKey, 26);

    for (const edge of neighbors) {
      ensureNode(edge.entity, true);
      const linkKey = `${entityKey}->${edge.target}::${edge.rel}`;
      const revKey = `${edge.target}->${entityKey}`;
      if (!this.linkMap.has(linkKey) && !Array.from(this.linkMap.keys()).some((k) => k.startsWith(revKey))) {
        this.linkMap.set(linkKey, {
          source: entityKey,
          target: edge.target,
          rel: edge.rel,
          meta: edge.meta || null,
        });
      }
    }

    // Also auto-expand 1 extra hop for Warframe/Weapon components so crafting tree is immediately rich!
    if ((center.type === 'warframe' || center.type === 'weapon') && !preserveExisting) {
      for (const edge of neighbors) {
        if (edge.rel !== 'CRAFTED_FROM') continue;
        const subEdges = dataStore.getNeighbors(edge.target).filter((e) => e.rel === 'DROPS_FROM' || e.rel === 'CRAFTED_FROM').slice(0, 4);
        for (const sub of subEdges) {
          ensureNode(sub.entity, false);
          const lk = `${edge.target}->${sub.target}::${sub.rel}`;
          if (!this.linkMap.has(lk)) {
            this.linkMap.set(lk, { source: edge.target, target: sub.target, rel: sub.rel, meta: sub.meta || null });
          }
        }
      }
    }

    const nodes = Array.from(this.nodeMap.values());
    const links = Array.from(this.linkMap.values());
    this.graph.graphData({ nodes, links });

    this.renderTrail();
    setTimeout(() => this.recenter(entityKey), 280);
  }

  recenter(targetId = this.centerEntityId) {
    if (!this.graph) return;
    const node = this.nodeMap.get(targetId);
    if (node && Number.isFinite(node.x) && Number.isFinite(node.y)) {
      // Shift slightly left so right-hand inspector drawer doesn't cover the center node
      const offsetX = window.innerWidth > 900 ? 75 : 0;
      this.graph.centerAt(node.x + offsetX, node.y, 500);
      this.graph.zoom(1.45, 500);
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
