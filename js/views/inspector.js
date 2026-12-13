import { dataStore, ENTITY_TYPE_LABELS, EDGE_REL_LABELS } from '../core/data-store.js?v=20261213-p2';
import { FACTION_COLORS, resolvePlanetEmblemKey, getFactionSvgMarkup, getMissionIconSvg } from './icons.js';
import { POLARITY_LABELS, getPolaritySvg, createModCardElement, createArcaneCardElement } from './mod-card.js?v=20261213-p0b';

const REFINEMENT_TABS = [
  { id: 'intact', label: '完整' },
  { id: 'exceptional', label: '優良' },
  { id: 'flawless', label: '無瑕' },
  { id: 'radiant', label: '光輝' },
];

export class InspectorView {
  constructor({
    panelEl = null,
    emblemEl = null,
    kickerEl = null,
    titleEl = null,
    bodyEl = null,
    footerEl = null,
    onNavigateEntity,
    onSplitEntity,
    onFlyToPlanet,
    onFlyToNode,
    onToggleNodeCleared,
    onDeleteCustomNode,
    onOpenAddNodeModal,
    onOpenBuilder,
    onRendered,
    onClose,
  }) {
    this.panelEl = panelEl;
    this.emblemEl = emblemEl;
    this.kickerEl = kickerEl;
    this.titleEl = titleEl;
    this.bodyEl = bodyEl;
    this.footerEl = footerEl;

    this.onNavigateEntity = onNavigateEntity;
    this.onSplitEntity = onSplitEntity;
    this.onFlyToPlanet = onFlyToPlanet;
    this.onFlyToNode = onFlyToNode;
    this.onToggleNodeCleared = onToggleNodeCleared;
    this.onDeleteCustomNode = onDeleteCustomNode;
    this.onOpenAddNodeModal = onOpenAddNodeModal;
    this.onOpenBuilder = onOpenBuilder;
    this.onRendered = onRendered;
    this.onClose = onClose;

    this.currentEntityKey = null;
    this.planetNodeFilter = 'all';
    this.planetNodeSearch = '';
    this.activeNodeId = null;
  }

  open() {
    this.panelEl?.classList.add('open');
    this.panelEl?.setAttribute('aria-hidden', 'false');
  }

  close() {
    this.panelEl?.classList.remove('open');
    this.panelEl?.setAttribute('aria-hidden', 'true');
    this.currentEntityKey = null;
  }

  isOpen() {
    return Boolean(this.panelEl && !this.panelEl.classList.contains('is-minimized'));
  }

  formatLevels(levels) {
    const arr = dataStore.userState.steelPath ? levels?.steelPath : levels?.normal;
    if (!arr || (arr[0] === 0 && arr[1] === 0)) return '中繼／聚落';
    return arr[0] === arr[1] ? `Lv. ${arr[0]}` : `Lv. ${arr[0]}–${arr[1]}`;
  }

  async showEntity(entityKey, { activeNodeId = null } = {}) {
    this.currentEntityKey = entityKey;
    if (activeNodeId !== null) this.activeNodeId = activeNodeId;

    const record = await dataStore.getDetailedRecord(entityKey);
    if (!record || !record.entity) return null;

    const { entity, detail } = record;
    this.open();
    if (this.bodyEl) this.bodyEl.scrollTop = 0;

    switch (entity.type) {
      case 'planet':
        this.renderPlanet(entity, detail);
        break;
      case 'node':
        this.renderNode(entity, detail);
        break;
      case 'warframe':
        this.renderWarframe(entity, detail);
        break;
      case 'weapon':
        this.renderWeapon(entity, detail);
        break;
      case 'relic':
        this.renderRelic(entity, detail);
        break;
      case 'mod':
        this.renderMod(entity, detail);
        break;
      case 'arcane':
        this.renderArcane(entity, detail);
        break;
      case 'enemy':
        this.renderEnemy(entity, detail);
        break;
      case 'resource':
      case 'component':
      case 'item':
        this.renderItem(entity, detail);
        break;
      default:
        this.renderGeneric(entity);
    }

    this.onRendered?.(entity, detail);
    return entity;
  }

  _makeChip(targetEntityKey, extraText = '') {
    const target = dataStore.getEntity(targetEntityKey);
    if (!target) return null;

    const wrap = document.createElement('span');
    wrap.className = `entity-chip-group chip-${target.type}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `entity-chip chip-${target.type}`;
    btn.innerHTML = `<span>${target.nameTc}</span>${extraText ? `<span class="chip-meta">${extraText}</span>` : ''}`;
    btn.addEventListener('click', (e) => {
      if ((e.ctrlKey || e.metaKey) && this.onSplitEntity) {
        e.stopPropagation();
        this.onSplitEntity(target.id);
      } else {
        this.onNavigateEntity?.(target.id);
      }
    });
    wrap.appendChild(btn);

    if (this.onSplitEntity) {
      const splitBtn = document.createElement('button');
      splitBtn.type = 'button';
      splitBtn.className = `entity-chip-split chip-${target.type}`;
      splitBtn.title = `拆出「${target.nameTc}」為獨立浮動視窗`;
      splitBtn.setAttribute('aria-label', `拆出 ${target.nameTc}`);
      splitBtn.textContent = '⧉';
      splitBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSplitEntity(target.id);
      });
      wrap.appendChild(splitBtn);
    }

    return wrap;
  }

  _renderGroupedNeighbors(entityKey, excludeRels = []) {
    const neighbors = dataStore.getNeighbors(entityKey).filter((e) => !excludeRels.includes(e.rel));
    if (neighbors.length === 0) return null;

    const byRel = new Map();
    for (const edge of neighbors) {
      if (!byRel.has(edge.rel)) byRel.set(edge.rel, []);
      byRel.get(edge.rel).push(edge);
    }

    const typeRank = { warframe: 1, weapon: 2, mod: 3, arcane: 4, enemy: 5, relic: 6, component: 7, resource: 8, node: 9, planet: 10 };
    const frag = document.createDocumentFragment();

    for (const [rel, rawList] of byRel.entries()) {
      const list = [...rawList].sort((a, b) => {
        const tr = (typeRank[a.entity.type] || 10) - (typeRank[b.entity.type] || 10);
        if (tr !== 0) return tr;
        // Sort enemy/node drops by highest chance first when available
        const chDiff = (b.meta?.chance || 0) - (a.meta?.chance || 0);
        if (chDiff !== 0) return chDiff;
        return (a.entity.nameTc || '').localeCompare(b.entity.nameTc || '', 'zh-Hant');
      });

      const sec = document.createElement('section');
      sec.className = 'section-block';
      const label = EDGE_REL_LABELS[rel] || rel;

      const header = document.createElement('div');
      header.className = 'section-label';
      const countPill = document.createElement('span');
      countPill.className = 'count-pill';
      countPill.textContent = String(list.length);
      header.innerHTML = `<span>${label}</span>`;
      header.appendChild(countPill);
      sec.appendChild(header);

      let searchQuery = '';
      let visibleLimit = 24;

      if (list.length > 12) {
        const searchWrap = document.createElement('div');
        searchWrap.className = 'search-input-wrap';
        const searchInput = document.createElement('input');
        searchInput.type = 'text';
        searchInput.className = 'section-mini-search';
        searchInput.placeholder = `在 ${list.length} 項中搜尋關鍵字 (支援中英文)...`;
        searchInput.autocomplete = 'off';
        const clearBtn = document.createElement('button');
        clearBtn.type = 'button';
        clearBtn.className = 'search-clear-btn hidden';
        clearBtn.setAttribute('aria-label', '清除篩選');
        clearBtn.textContent = '✕';

        searchInput.addEventListener('input', () => {
          searchQuery = searchInput.value.trim().toLowerCase();
          clearBtn.classList.toggle('hidden', !searchInput.value);
          visibleLimit = 24;
          renderChips();
        });
        clearBtn.addEventListener('click', () => {
          searchInput.value = '';
          searchQuery = '';
          clearBtn.classList.add('hidden');
          visibleLimit = 24;
          renderChips();
          searchInput.focus();
        });

        searchWrap.appendChild(searchInput);
        searchWrap.appendChild(clearBtn);
        sec.appendChild(searchWrap);
      }

      const chipWrap = document.createElement('div');
      chipWrap.className = 'chip-list';
      sec.appendChild(chipWrap);

      const paginationBar = document.createElement('div');
      paginationBar.className = 'section-pagination-bar';
      sec.appendChild(paginationBar);

      const renderChips = () => {
        const filtered = searchQuery
          ? list.filter((edge) => {
              const tc = (edge.entity.nameTc || '').toLowerCase();
              const en = (edge.entity.nameEn || '').toLowerCase();
              return tc.includes(searchQuery) || en.includes(searchQuery);
            })
          : list;

        countPill.textContent = searchQuery ? `${filtered.length} / ${list.length}` : String(list.length);
        chipWrap.innerHTML = '';
        paginationBar.innerHTML = '';

        if (filtered.length === 0) {
          chipWrap.innerHTML = `<span style="font-size:11.5px;color:var(--text-muted);padding:4px 2px;">找不到符合「${searchQuery}」的項目</span>`;
          return;
        }

        const slice = filtered.slice(0, visibleLimit);
        slice.forEach((edge) => {
          const metaStr = edge.meta?.count
            ? `×${edge.meta.count}`
            : edge.meta?.chance
            ? `${edge.meta.chance}%${edge.meta.rot ? ` (${edge.meta.rot})` : ''}`
            : '';
          const chip = this._makeChip(edge.target, metaStr);
          if (chip) chipWrap.appendChild(chip);
        });

        const remaining = filtered.length - slice.length;
        if (remaining > 0) {
          const loadMoreBtn = document.createElement('button');
          loadMoreBtn.type = 'button';
          loadMoreBtn.className = 'section-more-btn';
          const step = Math.min(40, remaining);
          loadMoreBtn.textContent = `展開更多 (+${step})`;
          loadMoreBtn.addEventListener('click', () => {
            visibleLimit += 40;
            renderChips();
          });
          paginationBar.appendChild(loadMoreBtn);

          const showAllBtn = document.createElement('button');
          showAllBtn.type = 'button';
          showAllBtn.className = 'section-more-btn';
          showAllBtn.textContent = `顯示全部 (${filtered.length})`;
          showAllBtn.addEventListener('click', () => {
            visibleLimit = filtered.length;
            renderChips();
          });
          paginationBar.appendChild(showAllBtn);
        } else if (filtered.length > 24 && visibleLimit > 24) {
          const collapseBtn = document.createElement('button');
          collapseBtn.type = 'button';
          collapseBtn.className = 'section-more-btn';
          collapseBtn.textContent = '收合清單';
          collapseBtn.addEventListener('click', () => {
            visibleLimit = 24;
            renderChips();
          });
          paginationBar.appendChild(collapseBtn);
        }
      };

      renderChips();
      frag.appendChild(sec);
    }
    return frag;
  }

  // =========================================================================
  // 1. Planet Inspector (3D Star Chart Mode & Graph Mode)
  // =========================================================================
  renderPlanet(entity, planet) {
    if (!planet) return;
    const emblemKey = resolvePlanetEmblemKey(planet);
    this.emblemEl.innerHTML = getFactionSvgMarkup(emblemKey, 26);
    this.emblemEl.style.color = FACTION_COLORS[emblemKey] || FACTION_COLORS[planet.factionId] || '#f2da9f';
    this.kickerEl.textContent = `${planet.nameEn} // ${planet.factionTc}${dataStore.userState.steelPath ? ' // 鋼韌之道' : ''}`;
    this.titleEl.textContent = planet.nameTc;

    const nodes = dataStore.getPlanetNodes(planet.id);
    const clearedCount = nodes.filter((n) => dataStore.userState.clearedNodes[n.id]).length;
    const lvlRange = dataStore.userState.steelPath
      ? [planet.levelRange[0] + 100, planet.levelRange[1] + 100]
      : planet.levelRange;

    this.bodyEl.innerHTML = `
      <div class="telemetry-strip">
        <div class="tele-cell"><span class="tele-label">建議等級</span><span class="tele-value">Lv. ${lvlRange[0]}–${lvlRange[1]}</span></div>
        <div class="tele-cell"><span class="tele-label">主導派系</span><span class="tele-value">${planet.factionTc}</span></div>
        <div class="tele-cell"><span class="tele-label">節點進度</span><span class="tele-value">${clearedCount} / ${nodes.length}</span></div>
      </div>
    `;

    // Resources (clickable -> opens Link Graph for that Resource!)
    const resSec = document.createElement('section');
    resSec.className = 'section-block';
    resSec.innerHTML = `<div class="section-label"><span>星域特產資源（點擊展開關聯裝備）</span><span class="count-pill">${planet.resourceIds.length}</span></div>`;
    const resWrap = document.createElement('div');
    resWrap.className = 'chip-list';
    if (planet.resourceIds.length > 0) {
      planet.resourceIds.forEach((uid) => {
        const chip = this._makeChip(`item:${uid}`);
        if (chip) resWrap.appendChild(chip);
      });
    } else {
      resWrap.innerHTML = `<span style="font-size:11.5px;color:var(--text-muted);">此星域無常規地表資源</span>`;
    }
    resSec.appendChild(resWrap);
    this.bodyEl.appendChild(resSec);

    // Mission Nodes section with search + category filter tabs
    const nodesSec = document.createElement('section');
    nodesSec.className = 'section-block';
    nodesSec.innerHTML = `
      <div class="section-label"><span>星區任務節點</span><span class="count-pill ins-node-count">${nodes.length}</span></div>
      <div class="search-input-wrap">
        <input class="wf-input ins-node-search" type="text" placeholder="篩選此星域節點或任務類型..." value="${this.planetNodeSearch}" autocomplete="off" />
        <button class="search-clear-btn ins-node-search-clear${this.planetNodeSearch ? '' : ' hidden'}" type="button" aria-label="清除節點搜尋" title="清除搜尋">✕</button>
      </div>
      <div class="filter-tabs ins-node-filters">
        <button type="button" class="filter-tab ${this.planetNodeFilter === 'all' ? 'active' : ''}" data-filter="all">全部</button>
        <button type="button" class="filter-tab ${this.planetNodeFilter === 'endless' ? 'active' : ''}" data-filter="endless">無盡</button>
        <button type="button" class="filter-tab ${this.planetNodeFilter === 'boss' ? 'active' : ''}" data-filter="boss">刺殺</button>
        <button type="button" class="filter-tab ${this.planetNodeFilter === 'openworld' ? 'active' : ''}" data-filter="openworld">自由探索/聚落</button>
        <button type="button" class="filter-tab ${this.planetNodeFilter === 'junction' ? 'active' : ''}" data-filter="junction">接合點</button>
      </div>
      <div class="mission-nodes-list ins-nodes-list"></div>
    `;
    this.bodyEl.appendChild(nodesSec);

    const renderFilteredNodes = () => {
      const listEl = nodesSec.querySelector('.ins-nodes-list');
      const countEl = nodesSec.querySelector('.ins-node-count');
      if (!listEl) return;

      const q = this.planetNodeSearch.trim().toLowerCase();
      const filtered = nodes.filter((n) => {
        if (this.planetNodeFilter !== 'all') {
          if (this.planetNodeFilter === 'openworld') {
            if (n.category !== 'openworld' && n.category !== 'hub') return false;
          } else if (n.category !== this.planetNodeFilter) {
            return false;
          }
        }
        if (q) {
          const hay = `${n.nameTc} ${n.nameEn} ${n.missionTypeTc} ${n.factionTc}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      if (countEl) countEl.textContent = String(filtered.length);
      listEl.innerHTML = '';

      if (filtered.length === 0) {
        listEl.innerHTML = `<div style="font-size:12px;color:var(--text-muted);padding:10px;text-align:center;">無符合條件的任務節點</div>`;
        return;
      }

      filtered.forEach((node) => {
        const isCleared = Boolean(dataStore.userState.clearedNodes[node.id]);
        const row = document.createElement('div');
        row.className = `mission-node-row cat-${node.category}${isCleared ? ' cleared' : ''}${this.activeNodeId === node.id ? ' active-node' : ''}`;
        row.innerHTML = `
          <button type="button" class="node-check-btn" title="切換通關狀態">${isCleared ? '✓' : ''}</button>
          <span style="color:var(--wf-cyan);display:flex;flex-shrink:0;">${getMissionIconSvg(node.category)}</span>
          <div class="node-info">
            <div class="node-name">${node.nameTc}</div>
            <div class="node-sub">
              <span>${node.missionTypeTc}</span>
              <span>·</span>
              <span>${node.factionTc}</span>
            </div>
          </div>
          <span class="node-level">${this.formatLevels(node.levels)}</span>
          ${node.drops ? `<button type="button" class="node-graph-btn" title="檢視掉落與關聯星雲">掉落</button>` : ''}
          ${node.isCustom ? `<button type="button" class="node-graph-btn btn-del-custom" style="border-color:#e05a47;color:#fca5a5;">✕</button>` : ''}
        `;

        row.querySelector('.node-check-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          this.onToggleNodeCleared?.(planet.id, node.id);
        });

        const dropBtn = row.querySelector('.node-graph-btn:not(.btn-del-custom)');
        if (dropBtn) {
          dropBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.onNavigateEntity?.(`node:${node.id}`);
          });
        }

        const delBtn = row.querySelector('.btn-del-custom');
        if (delBtn) {
          delBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            this.onDeleteCustomNode?.(planet.id, node.id);
          });
        }

        row.addEventListener('click', () => {
          this.activeNodeId = node.id;
          this.onFlyToNode?.(node.id);
          renderFilteredNodes();
        });

        listEl.appendChild(row);
      });
    };

    const nodeSearchInput = nodesSec.querySelector('.ins-node-search');
    const nodeSearchClear = nodesSec.querySelector('.ins-node-search-clear');
    nodeSearchInput.addEventListener('input', (e) => {
      this.planetNodeSearch = e.target.value;
      nodeSearchClear?.classList.toggle('hidden', !this.planetNodeSearch);
      renderFilteredNodes();
    });
    nodeSearchClear?.addEventListener('click', () => {
      this.planetNodeSearch = '';
      nodeSearchInput.value = '';
      nodeSearchClear.classList.add('hidden');
      renderFilteredNodes();
      nodeSearchInput.focus();
    });
    nodesSec.querySelectorAll('.ins-node-filters .filter-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.planetNodeFilter = btn.dataset.filter;
        nodesSec.querySelectorAll('.ins-node-filters .filter-tab').forEach((b) => b.classList.toggle('active', b === btn));
        renderFilteredNodes();
      });
    });
    renderFilteredNodes();

    // Junction links
    const junctionNeighbors = dataStore.getNeighbors(`planet:${planet.id}`).filter((e) => e.rel === 'JUNCTION_TO');
    if (junctionNeighbors.length > 0) {
      const jSec = document.createElement('section');
      jSec.className = 'section-block';
      jSec.innerHTML = `<div class="section-label"><span>相鄰接合點航線</span><span class="count-pill">${junctionNeighbors.length}</span></div>`;
      const jWrap = document.createElement('div');
      jWrap.className = 'chip-list';
      junctionNeighbors.forEach((edge) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'entity-chip chip-planet';
        btn.innerHTML = `<span>${edge.entity.nameTc}</span><span class="chip-meta">→</span>`;
        btn.addEventListener('click', () => this.onFlyToPlanet?.(edge.entity.rawId));
        jWrap.appendChild(btn);
      });
      jSec.appendChild(jWrap);
      this.bodyEl.appendChild(jSec);
    }

    this.footerEl.innerHTML = `
      <button type="button" class="wf-btn btn-ghost btn-ins-open-graph">在關聯星雲開啟</button>
      <button type="button" class="wf-btn btn-gold btn-ins-add-node">＋ 新增農點標記</button>
    `;
    this.footerEl.querySelector('.btn-ins-open-graph').addEventListener('click', () => {
      this.onNavigateEntity?.(`planet:${planet.id}`);
    });
    this.footerEl.querySelector('.btn-ins-add-node').addEventListener('click', () => {
      this.onOpenAddNodeModal?.(planet.id);
    });
  }

  // =========================================================================
  // 2. Mission Node Inspector (with full A/B/C drop tables!)
  // =========================================================================
  renderNode(entity, node) {
    if (!node) return;
    const planet = dataStore.getPlanet(node.planetId);
    this.emblemEl.innerHTML = getMissionIconSvg(node.category);
    this.emblemEl.style.color = '#f472b6';
    this.kickerEl.textContent = `MISSION NODE // ${planet?.nameTc || node.planetId}`;
    this.titleEl.textContent = node.nameTc;

    this.bodyEl.innerHTML = `
      <div class="telemetry-strip">
        <div class="tele-cell"><span class="tele-label">任務類型</span><span class="tele-value">${node.missionTypeTc}</span></div>
        <div class="tele-cell"><span class="tele-label">敵方派系</span><span class="tele-value">${node.factionTc}</span></div>
        <div class="tele-cell"><span class="tele-label">敵人等級</span><span class="tele-value">${this.formatLevels(node.levels)}</span></div>
      </div>
    `;

    // Planet back-link
    if (planet) {
      const pSec = document.createElement('section');
      pSec.className = 'section-block';
      pSec.innerHTML = `<div class="section-label"><span>所屬星域</span></div>`;
      const wrap = document.createElement('div');
      wrap.className = 'chip-list';
      const chip = this._makeChip(`planet:${planet.id}`);
      if (chip) wrap.appendChild(chip);
      pSec.appendChild(wrap);
      this.bodyEl.appendChild(pSec);
    }

    // Real Drop Tables
    if (node.drops) {
      const renderDropList = (title, items) => {
        const sec = document.createElement('section');
        sec.className = 'section-block';
        sec.innerHTML = `<div class="section-label"><span>${title}</span><span class="count-pill">${items.length}</span></div>`;
        items.forEach((d) => {
          const targetKey =
            d.targetType === 'relic'
              ? `relic:${d.targetId}`
              : d.targetType === 'mod'
              ? `mod:${d.targetId}`
              : d.targetType === 'arcane'
              ? `arcane:${d.targetId}`
              : `item:${d.targetId}`;
          const row = document.createElement('div');
          row.className = `drop-row${d.chance <= 5 ? ' rarity-rare' : d.chance <= 15 ? ' rarity-uncommon' : ' rarity-common'}`;
          row.innerHTML = `
            <span class="drop-row-name">${d.nameTc}</span>
            <span class="drop-row-chance">${d.chance}%</span>
          `;
          row.addEventListener('click', () => {
            if (dataStore.getEntity(targetKey)) this.onNavigateEntity?.(targetKey);
          });
          sec.appendChild(row);
        });
        this.bodyEl.appendChild(sec);
      };

      if (node.drops.rotations) {
        for (const rot of ['A', 'B', 'C']) {
          if (node.drops.rotations[rot]?.length) {
            renderDropList(`輪次 ${rot} 獎勵池（點擊繼續追蹤）`, node.drops.rotations[rot]);
          }
        }
      } else if (node.drops.items?.length) {
        renderDropList('任務結算獎勵池（點擊繼續追蹤）', node.drops.items);
      }
    } else {
      const empty = document.createElement('div');
      empty.className = 'detail-desc';
      empty.textContent = '此節點無常規輪次任務掉落表（可能為開放世界賞金、中繼站或接合點）。';
      this.bodyEl.appendChild(empty);
    }

    this.footerEl.innerHTML = `
      <button type="button" class="wf-btn btn-gold btn-fly-node-3d" style="width:100%;">🌍 飛往 3D 星圖鎖定此節點</button>
    `;
    this.footerEl.querySelector('.btn-fly-node-3d').addEventListener('click', () => {
      this.onFlyToNode?.(node.id, true);
    });
  }

  // =========================================================================
  // 3. Warframe Inspector
  // =========================================================================
  renderWarframe(entity, wf) {
    if (!wf) return;
    this.emblemEl.innerHTML = getFactionSvgMarkup('FC_TENNO', 22);
    this.emblemEl.style.color = '#38bdf8';
    this.kickerEl.textContent = `WARFRAME // ${wf.variantId === 'prime' ? 'PRIME' : 'STANDARD'} // MR ${wf.mr}`;
    this.titleEl.textContent = wf.nameTc;

    const imgUrl = wf.imageName ? `https://cdn.warframestat.us/img/${wf.imageName}` : '';
    const heroHtml = imgUrl
      ? `<img class="detail-hero-img" src="${imgUrl}" alt="${wf.nameEn}" onerror="this.style.display='none'" />`
      : wf.pendingStats
      ? `<div class="prime-img-placeholder"><span class="prime-crest">✦</span><span>官方 Prime 圖片同步中</span></div>`
      : '';
    const pendingHtml = wf.pendingStats
      ? `<div class="pending-badge">★ 最新上架 Prime：遺物掉落與部件關聯已同步，官方圖片與完整數值將於上游更新後自動補齊。</div>`
      : '';
    this.bodyEl.innerHTML = `
      ${pendingHtml}
      ${heroHtml}
      <div class="detail-desc">${wf.descTc || '無描述資料。'}</div>
      <div class="stats-mini-grid">
        <div class="stat-tile"><div class="stat-tile-label">生命值</div><div class="stat-tile-val">${wf.stats.health}</div></div>
        <div class="stat-tile"><div class="stat-tile-label">護盾</div><div class="stat-tile-val">${wf.stats.shield}</div></div>
        <div class="stat-tile"><div class="stat-tile-label">護甲</div><div class="stat-tile-val">${wf.stats.armor}</div></div>
        <div class="stat-tile"><div class="stat-tile-label">能量</div><div class="stat-tile-val">${wf.stats.power}</div></div>
        <div class="stat-tile"><div class="stat-tile-label">衝刺</div><div class="stat-tile-val">${wf.stats.sprintSpeed}</div></div>
      </div>
    `;

    // Linked Crafting Components (clickable -> jump to Component/Relic/Resource!)
    const neighborsFrag = this._renderGroupedNeighbors(entity.id);
    if (neighborsFrag) this.bodyEl.appendChild(neighborsFrag);

    // Passive & Abilities
    const abSec = document.createElement('section');
    abSec.className = 'section-block';
    abSec.innerHTML = `<div class="section-label"><span>技能與被動能力</span><span class="count-pill">${wf.abilities.length}</span></div>`;
    if (wf.passiveTc) {
      abSec.innerHTML += `
        <div class="ability-row">
          <div><div class="ability-title">被動能力</div><div class="ability-desc">${wf.passiveTc}</div></div>
        </div>
      `;
    }
    wf.abilities.forEach((ab) => {
      const icon = ab.imageName ? `<img class="ability-icon" src="https://cdn.warframestat.us/img/${ab.imageName}" onerror="this.style.display='none'" />` : '';
      abSec.innerHTML += `
        <div class="ability-row">
          ${icon}
          <div><div class="ability-title">${ab.nameTc}</div><div class="ability-desc">${ab.descTc}</div></div>
        </div>
      `;
    });
    this.bodyEl.appendChild(abSec);

    this.footerEl.innerHTML = `
      <button type="button" class="wf-btn btn-gold btn-ins-open-builder" style="width:100%;">🛠️ 進入「${wf.nameTc}」浮動配卡模擬</button>
    `;
    this.footerEl.querySelector('.btn-ins-open-builder').addEventListener('click', () => {
      this.onOpenBuilder?.('warframe', wf.id);
    });
  }

  // =========================================================================
  // 4. Weapon Inspector
  // =========================================================================
  renderWeapon(entity, wpn) {
    if (!wpn) return;
    this.emblemEl.innerHTML = `<span style="font-size:18px;">⚔</span>`;
    this.emblemEl.style.color = '#fbbf24';
    this.kickerEl.textContent = `${wpn.categoryTc} // ${wpn.typeTc} // 專精 ${wpn.mr} 段`;
    this.titleEl.textContent = wpn.nameTc;

    const imgUrl = wpn.imageName ? `https://cdn.warframestat.us/img/${wpn.imageName}` : '';
    const heroHtml = imgUrl
      ? `<img class="detail-hero-img" src="${imgUrl}" alt="${wpn.nameEn}" onerror="this.style.display='none'" />`
      : wpn.pendingStats
      ? `<div class="prime-img-placeholder"><span class="prime-crest">✦</span><span>官方 Prime 圖片同步中</span></div>`
      : '';
    const pendingHtml = wpn.pendingStats
      ? `<div class="pending-badge">★ 最新上架 Prime：遺物掉落與部件關聯已同步，官方圖片與完整面板數值待上游更新。</div>`
      : '';
    this.bodyEl.innerHTML = `
      ${pendingHtml}
      ${heroHtml}
      <div class="detail-desc">${wpn.descTc || '無描述資料。'}</div>
      <div class="stats-mini-grid">
        <div class="stat-tile"><div class="stat-tile-label">暴擊機率</div><div class="stat-tile-val">${wpn.stats.critChance}%</div></div>
        <div class="stat-tile"><div class="stat-tile-label">暴擊倍率</div><div class="stat-tile-val">${wpn.stats.critMultiplier}x</div></div>
        <div class="stat-tile"><div class="stat-tile-label">觸發機率</div><div class="stat-tile-val">${wpn.stats.statusChance}%</div></div>
        <div class="stat-tile"><div class="stat-tile-label">總傷害</div><div class="stat-tile-val">${wpn.stats.totalDamage}</div></div>
      </div>
    `;

    const neighborsFrag = this._renderGroupedNeighbors(entity.id);
    if (neighborsFrag) this.bodyEl.appendChild(neighborsFrag);

    this.footerEl.innerHTML = `
      <button type="button" class="wf-btn btn-gold btn-ins-open-builder" style="width:100%;">🛠️ 進入「${wpn.nameTc}」浮動配卡模擬</button>
    `;
    this.footerEl.querySelector('.btn-ins-open-builder').addEventListener('click', () => {
      this.onOpenBuilder?.('weapon', wpn.id);
    });
  }

  // =========================================================================
  // 5. Relic Inspector (4-tier refinement + mission drop nodes!)
  // =========================================================================
  renderRelic(entity, relic) {
    if (!relic) return;
    this.emblemEl.innerHTML = `<img src="./assets/images/relics/${relic.eraId}.png" alt="${relic.eraEn}" onerror="this.style.display='none'" />`;
    this.kickerEl.textContent = `${relic.eraEn} RELIC // ${relic.statusTc}`;
    this.titleEl.textContent = relic.nameTc;

    let activeRefinement = 'intact';

    this.bodyEl.innerHTML = `
      <div class="telemetry-strip">
        <div class="tele-cell"><span class="tele-label">紀元</span><span class="tele-value">${relic.eraTc}</span></div>
        <div class="tele-cell"><span class="tele-label">狀態</span><span class="tele-value" style="color:${relic.statusId === 'active' ? '#10b981' : '#94a3b8'}">${relic.statusTc}</span></div>
        <div class="tele-cell"><span class="tele-label">獎勵項目</span><span class="tele-value">${relic.rewards.length} 項</span></div>
      </div>
      <section class="section-block">
        <div class="section-label"><span>精煉等級機率（點擊獎勵追蹤裝備）</span></div>
        <div class="filter-tabs ins-relic-refinements">
          ${REFINEMENT_TABS.map(
            (t) => `<button type="button" class="filter-tab ${t.id === 'intact' ? 'active' : ''}" data-ref="${t.id}">${t.label}</button>`
          ).join('')}
        </div>
        <div class="ins-relic-rewards" style="display:flex;flex-direction:column;gap:6px;"></div>
      </section>
    `;

    const renderRewards = () => {
      const container = this.bodyEl.querySelector('.ins-relic-rewards');
      if (!container) return;
      container.innerHTML = '';
      relic.rewards.forEach((r) => {
        const chance = r.chances?.[activeRefinement] ?? r.chances?.intact ?? 0;
        const intactChance = r.chances?.intact ?? chance;
        const rarityClass = intactChance <= 2.5 ? 'rarity-rare' : intactChance <= 12 ? 'rarity-uncommon' : 'rarity-common';
        const key = `item:${r.itemId}`;
        const linked = Boolean(dataStore.getEntity(key));
        const row = document.createElement('div');
        row.className = `drop-row ${rarityClass}`;
        row.innerHTML = `
          <span class="drop-row-name">${r.nameTc}</span>
          <span class="drop-row-right">
            <span class="drop-row-chance">${chance}%</span>
            ${linked && this.onSplitEntity ? `<button type="button" class="drop-split-btn" title="拆出獨立浮動視窗">⧉</button>` : ''}
          </span>
        `;
        if (linked) {
          row.addEventListener('click', () => this.onNavigateEntity?.(key));
          row.querySelector('.drop-split-btn')?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.onSplitEntity(key);
          });
        }
        container.appendChild(row);
      });
    };

    this.bodyEl.querySelectorAll('.ins-relic-refinements .filter-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeRefinement = btn.dataset.ref;
        this.bodyEl.querySelectorAll('.ins-relic-refinements .filter-tab').forEach((b) => b.classList.toggle('active', b === btn));
        renderRewards();
      });
    });
    renderRewards();

    const neighborsFrag = this._renderGroupedNeighbors(entity.id, ['DROPS_ITEM']);
    if (neighborsFrag) this.bodyEl.appendChild(neighborsFrag);

    this.footerEl.innerHTML = `
      <span style="font-size:12px;color:var(--text-muted);">支援所有精煉機率（含 8 格鎮魂永恆遺物）</span>
    `;
  }

  // =========================================================================
  // 5.5 MOD Inspector (Interactive 100% Traditional Chinese Dynamic Card!)
  // =========================================================================
  renderMod(entity, mod) {
    if (!mod) {
      this.renderGeneric(entity);
      return;
    }
    const rarityLabels = {
      common: '常見（銅）',
      uncommon: '罕見（銀）',
      rare: '稀有（金）',
      legendary: '傳奇 / Prime',
    };

    this.emblemEl.innerHTML = getPolaritySvg(mod.polarityId, 20) || `<span style="font-size:16px;">◈</span>`;
    this.emblemEl.style.color = '#2dd4bf';
    this.kickerEl.textContent = `MOD // ${mod.compatNameTc || mod.compatName || mod.slotGroup.toUpperCase()} // ${rarityLabels[mod.rarityId] || mod.rarityId}`;
    this.titleEl.textContent = mod.nameTc;

    let currentRank = mod.maxRank || 0;
    const polGlyph = getPolaritySvg(mod.polarityId, 15);
    this.bodyEl.innerHTML = `
      <div class="ins-mod-card-host" style="max-width:225px;margin:0 auto;width:100%;"></div>
      <div class="telemetry-strip">
        <div class="tele-cell"><span class="tele-label">極性</span><span class="tele-value" style="display:inline-flex;align-items:center;gap:5px;">${polGlyph}${POLARITY_LABELS[mod.polarityId] || mod.polarityId}</span></div>
        <div class="tele-cell"><span class="tele-label">容量範圍</span><span class="tele-value">${mod.baseDrain} → ${mod.baseDrain + mod.maxRank}</span></div>
        <div class="tele-cell"><span class="tele-label">最高等級</span><span class="tele-value">Rank ${mod.maxRank}</span></div>
      </div>
      <div class="ins-mod-full-stats detail-desc"></div>
    `;

    const renderInteractiveCard = () => {
      const host = this.bodyEl.querySelector('.ins-mod-card-host');
      const fullStatsEl = this.bodyEl.querySelector('.ins-mod-full-stats');
      if (!host) return;
      host.innerHTML = '';
      const card = createModCardElement(mod, {
        rank: currentRank,
        isBonusSlot: mod.slotKind === 'aura' || mod.slotKind === 'stance',
        interactiveRank: mod.maxRank > 0,
        onRankChange: (newRank) => {
          currentRank = newRank;
          renderInteractiveCard();
        },
      });
      card.style.cursor = 'default';
      host.appendChild(card);

      if (fullStatsEl) {
        const stats = mod.rankStatsTc?.[currentRank] || mod.statsMaxTc || [];
        fullStatsEl.textContent = stats.length
          ? `【等級 ${currentRank} 完整效果】\n${stats.join('\n')}`
          : `${mod.compatNameTc || 'MOD'}（${mod.nameEn}）`;
      }
    };
    renderInteractiveCard();

    const neighborsFrag = this._renderGroupedNeighbors(entity.id);
    if (neighborsFrag) {
      this.bodyEl.appendChild(neighborsFrag);
    } else {
      const note = document.createElement('div');
      note.className = 'detail-desc';
      note.textContent = `${mod.nameEn}：此 MOD 透過敵人擊殺、Baro 虛空商人、集團聲望、密室或特定活動取得（非任務結算輪次獎勵池）。`;
      this.bodyEl.appendChild(note);
    }

    this.footerEl.innerHTML = `
      <button type="button" class="wf-btn btn-gold btn-mod-open-builder" style="width:100%;">🛠️ 開啟浮動配卡模擬器試裝 MOD</button>
    `;
    this.footerEl.querySelector('.btn-mod-open-builder').addEventListener('click', () => {
      this.onOpenBuilder?.(mod.slotGroup === 'warframe' ? 'warframe' : 'weapon', null);
    });
  }

  // =========================================================================
  // 5.6 Arcane Inspector
  // =========================================================================
  renderArcane(entity, arcane) {
    if (!arcane) {
      this.renderGeneric(entity);
      return;
    }
    this.emblemEl.innerHTML = `<span style="font-size:17px;">✦</span>`;
    this.emblemEl.style.color = '#e879f9';
    this.kickerEl.textContent = `ARCANE // ${arcane.typeTc || arcane.typeEn || arcane.slotGroup.toUpperCase()}`;
    this.titleEl.textContent = arcane.nameTc;

    this.bodyEl.innerHTML = `<div class="ins-arcane-card-host"></div>`;
    const host = this.bodyEl.querySelector('.ins-arcane-card-host');
    const card = createArcaneCardElement(arcane, { rank: arcane.maxRank });
    card.style.cursor = 'default';
    host.appendChild(card);

    if (Array.isArray(arcane.rankStatsTc) && arcane.rankStatsTc.length > 0) {
      const rankSec = document.createElement('section');
      rankSec.className = 'section-block';
      rankSec.innerHTML = `<div class="section-label"><span>各等級效果成長</span><span class="count-pill">Rank 0–${arcane.maxRank}</span></div>`;
      arcane.rankStatsTc.forEach((lines, idx) => {
        const row = document.createElement('div');
        row.className = 'ability-row';
        row.innerHTML = `
          <div>
            <div class="ability-title">等級 ${idx}${idx === arcane.maxRank ? '（滿級）' : ''}</div>
            <div class="ability-desc">${lines.join(' · ') || '—'}</div>
          </div>
        `;
        rankSec.appendChild(row);
      });
      this.bodyEl.appendChild(rankSec);
    }

    const neighborsFrag = this._renderGroupedNeighbors(entity.id);
    if (neighborsFrag) this.bodyEl.appendChild(neighborsFrag);

    this.footerEl.innerHTML = `
      <button type="button" class="wf-btn btn-gold btn-arc-open-builder" style="width:100%;">🛠️ 開啟浮動配卡模擬器試裝賦能</button>
    `;
    this.footerEl.querySelector('.btn-arc-open-builder').addEventListener('click', () => {
      this.onOpenBuilder?.(arcane.slotGroup === 'warframe' ? 'warframe' : 'weapon', null);
    });
  }

  // =========================================================================
  // 5.7 Enemy Inspector (#13 — Real DE Portrait, Spawn Planets/Missions & Drops!)
  // =========================================================================
  renderEnemy(entity, enemy) {
    if (!enemy) {
      this.renderGeneric(entity);
      return;
    }

    const factionColor = FACTION_COLORS[enemy.factionId] || '#f87171';
    this.emblemEl.innerHTML = getFactionSvgMarkup(enemy.factionId, 24);
    this.emblemEl.style.color = factionColor;
    this.kickerEl.textContent = `ENEMY // ${enemy.factionTc}${enemy.nameTc !== enemy.nameEn ? ` // ${enemy.nameEn}` : ''}`;
    this.titleEl.textContent = enemy.nameTc;

    const modDropNote =
      enemy.modDropChance > 0
        ? `<div class="telemetry-strip">
            <div class="tele-cell"><span class="tele-label">陣營</span><span class="tele-value" style="color:${factionColor}">${enemy.factionTc}</span></div>
            <div class="tele-cell"><span class="tele-label">MOD 掉率</span><span class="tele-value">${enemy.modDropChance}%</span></div>
            <div class="tele-cell"><span class="tele-label">掉落項目</span><span class="tele-value">${enemy.drops?.length || 0} 項</span></div>
          </div>`
        : `<div class="telemetry-strip">
            <div class="tele-cell"><span class="tele-label">陣營</span><span class="tele-value" style="color:${factionColor}">${enemy.factionTc}</span></div>
            <div class="tele-cell"><span class="tele-label">圖鑑掃描</span><span class="tele-value">${enemy.codexScans || '—'}</span></div>
            <div class="tele-cell"><span class="tele-label">掉落項目</span><span class="tele-value">${enemy.drops?.length || 0} 項</span></div>
          </div>`;

    this.bodyEl.innerHTML = `
      <div class="ins-enemy-hero-host"></div>
      ${modDropNote}
      ${enemy.descTc ? `<div class="detail-desc">${enemy.descTc}</div>` : ''}
      <div class="stats-mini-grid">
        <div class="stat-tile"><div class="stat-tile-label">基礎生命</div><div class="stat-tile-val">${enemy.stats?.health ?? 0}</div></div>
        <div class="stat-tile"><div class="stat-tile-label">基礎護盾</div><div class="stat-tile-val">${enemy.stats?.shield ?? 0}</div></div>
        <div class="stat-tile"><div class="stat-tile-label">基礎護甲</div><div class="stat-tile-val">${enemy.stats?.armor ?? 0}</div></div>
        <div class="stat-tile"><div class="stat-tile-label">擊殺經驗</div><div class="stat-tile-val">${enemy.stats?.xp ?? 0}</div></div>
      </div>
    `;

    // Real DE enemy portrait with automatic fallbackIconUrl
    const heroHost = this.bodyEl.querySelector('.ins-enemy-hero-host');
    if (heroHost && enemy.imageUrl) {
      const heroWrap = document.createElement('div');
      heroWrap.className = 'detail-hero';
      const img = document.createElement('img');
      img.src = enemy.imageUrl;
      img.alt = enemy.nameEn || enemy.nameTc;
      let triedFallback = false;
      img.addEventListener('error', () => {
        if (!triedFallback && enemy.fallbackIconUrl) {
          triedFallback = true;
          img.src = enemy.fallbackIconUrl;
        } else {
          heroWrap.style.display = 'none';
        }
      });
      heroWrap.appendChild(img);
      heroHost.appendChild(heroWrap);
    }

    // Spawn Planets (clickable -> Fly straight to 3D Star Chart!)
    const planetIds = (enemy.planetIds || []).filter((pid) => dataStore.getPlanet(pid));
    if (planetIds.length > 0) {
      const pSec = document.createElement('section');
      pSec.className = 'section-block';
      pSec.innerHTML = `<div class="section-label"><span>出沒星域（點擊飛往 3D 星圖）</span><span class="count-pill">${planetIds.length}</span></div>`;
      const pWrap = document.createElement('div');
      pWrap.className = 'chip-list';
      planetIds.forEach((pid) => {
        const planet = dataStore.getPlanet(pid);
        if (!planet) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'entity-chip chip-planet';
        btn.innerHTML = `<span>🌍 ${planet.nameTc}</span><span class="chip-meta">飛往 3D</span>`;
        btn.addEventListener('click', () => this.onFlyToPlanet?.(pid, true));
        pWrap.appendChild(btn);
      });
      pSec.appendChild(pWrap);
      this.bodyEl.appendChild(pSec);
    }

    // Specific Spawn Nodes + Mission Modes (Rescue, Spy, Assassination, Bounties, etc.)
    const spawnNodes = (enemy.spawnNodeIds || []).map((nid) => dataStore.getNode(nid)).filter(Boolean);
    const spawnMissions = enemy.spawnMissionsTc || [];
    if (spawnNodes.length > 0 || spawnMissions.length > 0) {
      const mSec = document.createElement('section');
      mSec.className = 'section-block';
      mSec.innerHTML = `<div class="section-label"><span>出沒任務與地點</span><span class="count-pill">${spawnNodes.length + spawnMissions.length}</span></div>`;
      const mWrap = document.createElement('div');
      mWrap.className = 'chip-list';

      spawnNodes.forEach((node) => {
        const planet = dataStore.getPlanet(node.planetId);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'entity-chip chip-node';
        btn.innerHTML = `<span>📍 ${node.nameTc}</span><span class="chip-meta">${planet ? `${planet.nameTc} · ` : ''}${node.missionTypeTc}</span>`;
        btn.addEventListener('click', () => this.onNavigateEntity?.(`node:${node.id}`));
        mWrap.appendChild(btn);
      });

      spawnMissions.forEach((label) => {
        const pill = document.createElement('span');
        pill.className = 'enemy-mission-pill';
        pill.textContent = label;
        mWrap.appendChild(pill);
      });

      mSec.appendChild(mWrap);
      this.bodyEl.appendChild(mSec);
    }

    // Render structured clickable kill-drop tables
    const drops = enemy.drops || [];
    if (drops.length > 0) {
      const groups = [
        {
          title: '擊殺掉落：MOD 與賦能',
          items: drops.filter((d) => d.kind === 'mod' || d.resolvedKind === 'mod' || d.resolvedKind === 'arcane'),
        },
        {
          title: '擊殺掉落：藍圖、部件與特殊道具',
          items: drops.filter(
            (d) => (d.kind === 'blueprint' || d.kind === 'item') && d.resolvedKind !== 'mod' && d.resolvedKind !== 'arcane'
          ),
        },
        {
          title: '擊殺掉落：資源材料',
          items: drops.filter((d) => d.kind === 'resource' && d.resolvedKind !== 'mod' && d.resolvedKind !== 'arcane'),
        },
      ];

      groups.forEach((grp) => {
        if (grp.items.length === 0) return;
        const sec = document.createElement('section');
        sec.className = 'section-block';
        sec.innerHTML = `<div class="section-label"><span>${grp.title}</span><span class="count-pill">${grp.items.length}</span></div>`;

        const listEl = document.createElement('div');
        listEl.style.cssText = 'display:flex;flex-direction:column;gap:5px;';

        grp.items.forEach((d) => {
          const eff = d.effectiveChance || d.chance || 0;
          const rarityClass =
            eff > 0 && eff <= 2 ? 'rarity-rare' : eff > 0 && eff <= 12 ? 'rarity-uncommon' : 'rarity-common';
          const linked = Boolean(d.targetKey && dataStore.getEntity(d.targetKey));
          const row = document.createElement('div');
          row.className = `drop-row ${rarityClass}`;
          if (!linked) row.style.cursor = 'default';
          const typeTag =
            d.resolvedKind && ENTITY_TYPE_LABELS[d.resolvedKind]
              ? `<span class="type-pill type-${d.resolvedKind}" style="margin-right:6px;font-size:10px;">${ENTITY_TYPE_LABELS[d.resolvedKind]}</span>`
              : '';
          row.innerHTML = `
            <span class="drop-row-name">${typeTag}${d.nameTc}</span>
            <span class="drop-row-right">
              <span class="drop-row-chance">${eff > 0 ? `${eff}%` : '—'}</span>
              ${linked && this.onSplitEntity ? `<button type="button" class="drop-split-btn" title="拆出獨立浮動視窗">⧉</button>` : ''}
            </span>
          `;
          if (linked) {
            row.addEventListener('click', () => this.onNavigateEntity?.(d.targetKey));
            row.querySelector('.drop-split-btn')?.addEventListener('click', (e) => {
              e.stopPropagation();
              this.onSplitEntity(d.targetKey);
            });
          }
          listEl.appendChild(row);
        });

        sec.appendChild(listEl);
        this.bodyEl.appendChild(sec);
      });
    } else {
      const emptyNote = document.createElement('div');
      emptyNote.className = 'detail-desc';
      emptyNote.textContent = '此圖鑑敵人無獨立擊殺掉落表（或僅於特定任務／劇情出現）。';
      this.bodyEl.appendChild(emptyNote);
    }

    this.footerEl.innerHTML = `
      <span style="font-size:11.5px;color:var(--text-muted);">出沒地點同步自官方 Warframe Wiki (CC BY-SA 4.0) · 點擊掉落項可延伸星雲</span>
    `;
  }

  // =========================================================================
  // 6. Resource / Component / Drop Item Inspector
  // =========================================================================
  renderItem(entity, item) {
    const isResource = entity.type === 'resource';
    this.emblemEl.innerHTML = `<span style="font-size:16px;">${isResource ? '◆' : '⚙'}</span>`;
    this.emblemEl.style.color = isResource ? '#10b981' : '#fb923c';
    this.kickerEl.textContent = `${ENTITY_TYPE_LABELS[entity.type] || '物件'} // ${item?.rarity || (isResource ? 'RESOURCE' : 'COMPONENT')}`;
    this.titleEl.textContent = item?.nameTc || entity.nameTc;

    this.bodyEl.innerHTML = item?.descTc
      ? `<div class="detail-desc">${item.descTc}</div>`
      : `<div class="detail-desc">${item?.nameEn || entity.nameEn}</div>`;

    // Planet sources get a special "飛往 3D 星圖" shortcut!
    const planetEdges = dataStore.getNeighbors(entity.id).filter((e) => e.rel === 'RESOURCE_IN');
    if (planetEdges.length > 0) {
      const pSec = document.createElement('section');
      pSec.className = 'section-block';
      pSec.innerHTML = `<div class="section-label"><span>產出星域（點擊飛往 3D 星圖）</span><span class="count-pill">${planetEdges.length}</span></div>`;
      const wrap = document.createElement('div');
      wrap.className = 'chip-list';
      planetEdges.forEach((edge) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'entity-chip chip-planet';
        btn.innerHTML = `<span>🌍 ${edge.entity.nameTc}</span><span class="chip-meta">飛往 3D</span>`;
        btn.addEventListener('click', () => this.onFlyToPlanet?.(edge.entity.rawId, true));
        wrap.appendChild(btn);
      });
      pSec.appendChild(wrap);
      this.bodyEl.appendChild(pSec);
    }

    const neighborsFrag = this._renderGroupedNeighbors(entity.id, ['RESOURCE_IN']);
    if (neighborsFrag) this.bodyEl.appendChild(neighborsFrag);

    this.footerEl.innerHTML = `
      <span style="font-size:12px;color:var(--text-muted);">點擊任一關聯物件即可在星雲中繼續延伸探索</span>
    `;
  }

  renderGeneric(entity) {
    this.emblemEl.innerHTML = '◆';
    this.kickerEl.textContent = ENTITY_TYPE_LABELS[entity.type] || entity.type;
    this.titleEl.textContent = entity.nameTc;
    this.bodyEl.innerHTML = '';
    const frag = this._renderGroupedNeighbors(entity.id);
    if (frag) this.bodyEl.appendChild(frag);
    this.footerEl.innerHTML = '';
  }
}
