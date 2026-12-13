import { dataStore, ENTITY_TYPE_LABELS } from '../core/data-store.js?v=20261213-p2';
import { createModCardElement, createArcaneCardElement } from './mod-card.js?v=20261213-p0b';
import { FACTION_COLORS, resolvePlanetEmblemKey, getFactionSvgMarkup } from './icons.js';

/**
 * Global Omnibox Search + Slim Left Category Rail + Pull-Out Translucent List Drawer
 * - Supports 7 Pure-ID categories: warframes / weapons / mods / arcanes / enemies / relics / planets
 * - Non-blocking translucent drawer keeps live 3D Star Chart & Link Graph visible and interactive beside it
 * - Clicking items spawns/focuses floating HUD windows without losing your list position
 */
export class CatalogAndOmniboxController {
  constructor({ onSelectEntity, onDrawerToggle }) {
    this.onSelectEntity = onSelectEntity;
    this.onDrawerToggle = onDrawerToggle;

    // Omnibox DOM
    this.omniWrap = document.getElementById('omnibox-wrap');
    this.omniInput = document.getElementById('omnibox-input');
    this.omniClear = document.getElementById('omnibox-clear');
    this.omniResults = document.getElementById('omnibox-results');

    // Left Rail + Pull-Out Drawer DOM
    this.railBtns = Array.from(document.querySelectorAll('.rail-btn[data-catalog]'));
    this.drawerEl = document.getElementById('list-drawer');
    this.kickerEl = document.getElementById('catalog-kicker');
    this.titleEl = document.getElementById('catalog-title');
    this.countEl = document.getElementById('catalog-count');
    this.searchEl = document.getElementById('catalog-search-input');
    this.searchClearEl = document.getElementById('catalog-search-clear');
    this.primaryFiltersEl = document.getElementById('catalog-primary-filters');
    this.secondaryFiltersEl = document.getElementById('catalog-secondary-filters');
    this.gridEl = document.getElementById('catalog-grid');

    this.activeCatalog = null; // 'warframes' | 'weapons' | 'mods' | 'arcanes' | 'enemies' | 'relics' | 'planets'
    this.primaryFilter = 'all';
    this.secondaryFilter = 'all';
    this.catalogData = [];

    this.bindOmnibox();
    this.bindCatalogDrawer();
  }

  bindOmnibox() {
    this.omniInput?.addEventListener('input', () => {
      const q = this.omniInput.value.trim();
      this.omniClear?.classList.toggle('hidden', !q);
      if (!q) {
        this.omniResults.classList.add('hidden');
        this.omniResults.innerHTML = '';
        return;
      }

      const matches = dataStore.searchEntities(q, 18);
      if (matches.length === 0) {
        this.omniResults.innerHTML = `<div style="padding:12px;font-size:12.5px;color:var(--text-muted);text-align:center;">找不到符合「${q}」的星系物件</div>`;
        this.omniResults.classList.remove('hidden');
        return;
      }

      this.omniResults.innerHTML = '';
      matches.forEach((m) => {
        const row = document.createElement('div');
        row.className = 'omnibox-item';
        row.innerHTML = `
          <div class="omnibox-item-main">
            <div class="omnibox-item-title">${m.nameTc}</div>
            <div class="omnibox-item-sub">${m.nameEn}${m.sub ? ` · ${m.sub}` : ''}</div>
          </div>
          <span class="type-pill type-${m.type}">${ENTITY_TYPE_LABELS[m.type] || m.type}</span>
        `;
        row.addEventListener('click', () => {
          this.omniResults.classList.add('hidden');
          this.omniInput.blur();
          this.onSelectEntity?.(m.id);
        });
        this.omniResults.appendChild(row);
      });
      this.omniResults.classList.remove('hidden');
    });

    this.omniClear?.addEventListener('click', () => {
      this.omniInput.value = '';
      this.omniClear.classList.add('hidden');
      this.omniResults.classList.add('hidden');
      this.omniInput.focus();
    });

    document.addEventListener('click', (e) => {
      if (this.omniWrap && !this.omniWrap.contains(e.target)) {
        this.omniResults?.classList.add('hidden');
      }
    });
  }

  bindCatalogDrawer() {
    this.railBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cat = btn.dataset.catalog;
        if (this.isCatalogOpen() && this.activeCatalog === cat) {
          this.closeCatalog();
        } else {
          this.openCatalog(cat);
        }
      });
    });

    document.getElementById('btn-close-catalog')?.addEventListener('click', () => this.closeCatalog());

    document.getElementById('btn-mobile-drawer-toggle')?.addEventListener('click', () => {
      if (this.isCatalogOpen()) {
        this.closeCatalog();
      } else {
        this.openCatalog(this.activeCatalog || 'warframes');
      }
    });

    this.searchEl?.addEventListener('input', () => {
      this.searchClearEl?.classList.toggle('hidden', !this.searchEl.value);
      this.renderCatalogGrid();
    });

    this.searchClearEl?.addEventListener('click', () => {
      this.searchEl.value = '';
      this.searchClearEl.classList.add('hidden');
      this.renderCatalogGrid();
      this.searchEl.focus();
    });
  }

  isCatalogOpen() {
    return Boolean(this.drawerEl?.classList.contains('open'));
  }

  _syncRailActive() {
    const isOpen = this.isCatalogOpen();
    this.railBtns.forEach((btn) => {
      btn.classList.toggle('active', isOpen && btn.dataset.catalog === this.activeCatalog);
    });
    document.body.classList.toggle('drawer-open', isOpen);
    this.onDrawerToggle?.(isOpen);
  }

  closeCatalog() {
    this.drawerEl?.classList.remove('open');
    this.drawerEl?.setAttribute('aria-hidden', 'true');
    this._syncRailActive();
  }

  async openCatalog(catalogType) {
    this.activeCatalog = catalogType;
    this.primaryFilter = 'all';
    this.secondaryFilter = 'all';
    if (this.searchEl) this.searchEl.value = '';
    this.searchClearEl?.classList.add('hidden');

    this.drawerEl?.classList.add('open');
    this.drawerEl?.setAttribute('aria-hidden', 'false');
    this._syncRailActive();

    if (this.gridEl) {
      this.gridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--wf-cyan);padding:32px;font-size:0.85rem;">讀取純 ID 資料庫中...</div>`;
    }

    if (catalogType === 'planets') {
      this.catalogData = dataStore.getAllPlanetsSorted();
    } else {
      const rawMap = await dataStore.loadCatalog(catalogType);
      this.catalogData = Object.values(rawMap).sort((a, b) => (a.nameEn || '').localeCompare(b.nameEn || ''));
    }

    this.setupCatalogFilters(catalogType);
    this.renderCatalogGrid();
  }

  setupCatalogFilters(catalogType) {
    const configs = {
      warframes: {
        kicker: 'WARFRAME ARCHIVE',
        title: '戰甲條列目錄',
        primary: [
          { id: 'all', label: '全部' },
          { id: 'prime', label: 'Prime' },
          { id: 'normal', label: '普版' },
        ],
        secondary: null,
      },
      weapons: {
        kicker: 'ARSENAL ARCHIVE',
        title: '軍械武器目錄',
        primary: [
          { id: 'all', label: '全部' },
          { id: 'primary', label: '主武器' },
          { id: 'secondary', label: '次要' },
          { id: 'melee', label: '近戰' },
          { id: 'zaw', label: 'Zaw' },
        ],
        secondary: null,
      },
      relics: {
        kicker: 'VOID RELIC ARCHIVE',
        title: '虛空遺物目錄',
        primary: [
          { id: 'all', label: '全部' },
          { id: 'lith', label: '古紀' },
          { id: 'meso', label: '前紀' },
          { id: 'neo', label: '中紀' },
          { id: 'axi', label: '後紀' },
          { id: 'requiem', label: '鎮魂' },
        ],
        secondary: [
          { id: 'all', label: '全部狀態' },
          { id: 'active', label: '可掉落' },
          { id: 'vaulted', label: '已入庫' },
        ],
      },
      mods: {
        kicker: 'MODS ARCHIVE // TC CARDS',
        title: 'MOD 卡片目錄',
        primary: [
          { id: 'all', label: '全部' },
          { id: 'warframe', label: '戰甲' },
          { id: 'primary', label: '主武器' },
          { id: 'secondary', label: '次要' },
          { id: 'melee', label: '近戰' },
          { id: 'other', label: '同伴／其他' },
        ],
        secondary: [
          { id: 'all', label: '全部卡面' },
          { id: 'archon', label: '執政官' },
          { id: 'umbra', label: '暗影' },
          { id: 'primed', label: 'Prime' },
          { id: 'galvanized', label: '激昂' },
          { id: 'amalgam', label: '並合' },
          { id: 'rare', label: '金卡' },
          { id: 'uncommon', label: '銀卡' },
          { id: 'common', label: '銅卡' },
        ],
      },
      arcanes: {
        kicker: 'ARCANES ARCHIVE',
        title: '賦能條列目錄',
        primary: [
          { id: 'all', label: '全部' },
          { id: 'warframe', label: '戰甲' },
          { id: 'primary', label: '主武器' },
          { id: 'secondary', label: '次要' },
          { id: 'melee', label: '近戰' },
          { id: 'operator', label: '指揮官' },
          { id: 'amp', label: '增幅器' },
        ],
        secondary: null,
      },
      enemies: {
        kicker: 'ENEMIES ARCHIVE // SPAWNS & DROPS',
        title: '敵人出沒與掉落',
        primary: [
          { id: 'all', label: '全部陣營' },
          { id: 'grineer', label: 'Grineer' },
          { id: 'corpus', label: 'Corpus' },
          { id: 'infested', label: 'Infested' },
          { id: 'orokin', label: 'Orokin' },
          { id: 'sentient', label: 'Sentient' },
          { id: 'narmer', label: '那爾邁' },
          { id: 'murmur', label: '喃喃者' },
          { id: 'hollvania', label: '1999' },
          { id: 'other', label: '追獵者／其他' },
        ],
        secondary: [
          { id: 'all', label: '全部單位' },
          { id: 'hasDrops', label: '有掉落' },
          { id: 'modDrops', label: '掉 MOD／賦能' },
          { id: 'bpDrops', label: '掉藍圖／部件' },
        ],
      },
      planets: {
        kicker: 'ORIGIN & PROXIMA SECTORS',
        title: '始源與九重天星域',
        primary: [
          { id: 'all', label: '全部星域' },
          { id: 'origin', label: '始源星系' },
          { id: 'proxima', label: '九重天（銳捷號）' },
        ],
        secondary: null,
      },
    };

    const cfg = configs[catalogType];
    if (!cfg) return;
    this.kickerEl.textContent = cfg.kicker;
    this.titleEl.textContent = cfg.title;

    this.primaryFiltersEl.innerHTML = cfg.primary
      .map((f) => `<button type="button" class="filter-tab ${f.id === 'all' ? 'active' : ''}" data-filter-id="${f.id}">${f.label}</button>`)
      .join('');
    this.primaryFiltersEl.querySelectorAll('.filter-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.primaryFilter = btn.dataset.filterId;
        this.primaryFiltersEl.querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b === btn));
        this.renderCatalogGrid();
      });
    });

    if (cfg.secondary) {
      this.secondaryFiltersEl.classList.remove('hidden');
      this.secondaryFiltersEl.innerHTML = cfg.secondary
        .map((f) => `<button type="button" class="filter-tab ${f.id === 'all' ? 'active' : ''}" data-status-id="${f.id}">${f.label}</button>`)
        .join('');
      this.secondaryFiltersEl.querySelectorAll('.filter-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.secondaryFilter = btn.dataset.statusId;
          this.secondaryFiltersEl.querySelectorAll('.filter-tab').forEach((b) => b.classList.toggle('active', b === btn));
          this.renderCatalogGrid();
        });
      });
    } else {
      this.secondaryFiltersEl.classList.add('hidden');
      this.secondaryFiltersEl.innerHTML = '';
    }
  }

  _handleItemPick(entityKey) {
    this.onSelectEntity?.(entityKey);
    // Keep pull-out drawer open on desktop for rapid multi-window comparison; collapse on tablet/mobile
    if (window.innerWidth < 960) {
      this.closeCatalog();
    }
  }

  renderCatalogGrid() {
    const q = (this.searchEl?.value || '').trim().toLowerCase();
    const isCardGrid = this.activeCatalog === 'mods' || this.activeCatalog === 'arcanes';
    this.gridEl.classList.toggle('mode-cards', isCardGrid);
    this.gridEl.classList.toggle('mode-list', !isCardGrid);

    const filtered = this.catalogData.filter((item) => {
      if (this.activeCatalog === 'warframes') {
        if (this.primaryFilter !== 'all' && item.variantId !== this.primaryFilter) return false;
      } else if (this.activeCatalog === 'weapons') {
        if (this.primaryFilter !== 'all' && item.categoryId !== this.primaryFilter) return false;
      } else if (this.activeCatalog === 'relics') {
        if (this.primaryFilter !== 'all' && item.eraId !== this.primaryFilter) return false;
        if (this.secondaryFilter !== 'all' && item.statusId !== this.secondaryFilter) return false;
      } else if (this.activeCatalog === 'mods') {
        if (this.primaryFilter !== 'all' && item.slotGroup !== this.primaryFilter) return false;
        if (this.secondaryFilter !== 'all' && (item.cardStyle || item.rarityId) !== this.secondaryFilter) return false;
      } else if (this.activeCatalog === 'arcanes') {
        if (this.primaryFilter !== 'all' && item.slotGroup !== this.primaryFilter) return false;
      } else if (this.activeCatalog === 'enemies') {
        if (this.primaryFilter !== 'all' && item.factionGroup !== this.primaryFilter) return false;
        if (this.secondaryFilter === 'hasDrops' && (!item.drops || item.drops.length === 0)) return false;
        if (this.secondaryFilter === 'modDrops' && !item.hasModDrops) return false;
        if (this.secondaryFilter === 'bpDrops' && !item.hasBlueprintDrops) return false;
      } else if (this.activeCatalog === 'planets') {
        const layer = item.regionLayer || 'origin';
        if (this.primaryFilter !== 'all' && layer !== this.primaryFilter) return false;
      }

      if (!q) return true;
      const baseMatch =
        (item.nameTc || '').toLowerCase().includes(q) ||
        (item.nameEn || '').toLowerCase().includes(q) ||
        (item.typeTc || '').toLowerCase().includes(q) ||
        (item.factionTc || '').toLowerCase().includes(q) ||
        (item.compatName || '').toLowerCase().includes(q) ||
        (item.compatNameTc || '').toLowerCase().includes(q);
      if (baseMatch) return true;
      if ((this.activeCatalog === 'mods' || this.activeCatalog === 'arcanes') && Array.isArray(item.statsMaxTc)) {
        return item.statsMaxTc.join(' ').toLowerCase().includes(q);
      }
      if (this.activeCatalog === 'relics' && Array.isArray(item.rewards)) {
        return item.rewards.some((r) => (r.nameTc || '').toLowerCase().includes(q) || (r.nameEn || '').toLowerCase().includes(q));
      }
      if (this.activeCatalog === 'enemies') {
        if (Array.isArray(item.drops) && item.drops.some((d) => (d.nameTc || '').toLowerCase().includes(q) || (d.nameEn || '').toLowerCase().includes(q))) {
          return true;
        }
        if (
          Array.isArray(item.planetIds) &&
          item.planetIds.some((pid) => {
            const p = dataStore.getPlanet(pid);
            return p && ((p.nameTc || '').toLowerCase().includes(q) || (p.nameEn || '').toLowerCase().includes(q));
          })
        ) {
          return true;
        }
        if (Array.isArray(item.spawnMissionsTc) && item.spawnMissionsTc.some((m) => m.toLowerCase().includes(q))) {
          return true;
        }
      }
      return false;
    });

    if (this.activeCatalog === 'mods') {
      const styleOrder = {
        archon: 1, umbra: 2, primed: 3, kinbound: 4, galvanized: 5, amalgam: 6, tome: 7, rare: 8, uncommon: 9, common: 10,
      };
      filtered.sort((a, b) => {
        const sr = (styleOrder[a.cardStyle || a.rarityId] || 99) - (styleOrder[b.cardStyle || b.rarityId] || 99);
        if (sr !== 0) return sr;
        return (a.nameTc || '').localeCompare(b.nameTc || '', 'zh-Hant');
      });
    } else if (this.activeCatalog === 'arcanes') {
      filtered.sort((a, b) => (a.nameTc || '').localeCompare(b.nameTc || '', 'zh-Hant'));
    } else if (this.activeCatalog === 'enemies') {
      filtered.sort((a, b) => {
        const scoreA = (a.imageUrl ? 4 : 0) + (a.drops?.length > 0 ? 2 : 0) + (a.planetIds?.length > 0 || a.spawnMissionsTc?.length > 0 ? 1 : 0);
        const scoreB = (b.imageUrl ? 4 : 0) + (b.drops?.length > 0 ? 2 : 0) + (b.planetIds?.length > 0 || b.spawnMissionsTc?.length > 0 ? 1 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return (a.nameTc || '').localeCompare(b.nameTc || '', 'zh-Hant');
      });
    }

    this.countEl.textContent = String(filtered.length);
    this.gridEl.innerHTML = '';

    if (filtered.length === 0) {
      this.gridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:32px;font-size:0.85rem;">找不到符合條件的項目。</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    const limit = this.activeCatalog === 'mods' ? 120 : 220;

    filtered.slice(0, limit).forEach((item) => {
      if (this.activeCatalog === 'mods') {
        const modCard = createModCardElement(item, {
          rank: item.maxRank,
          compact: true,
          onClick: () => this._handleItemPick(`mod:${item.id}`),
        });
        frag.appendChild(modCard);
        return;
      }

      if (this.activeCatalog === 'arcanes') {
        const arcCard = createArcaneCardElement(item, {
          rank: item.maxRank,
          onClick: () => this._handleItemPick(`arcane:${item.id}`),
        });
        frag.appendChild(arcCard);
        return;
      }

      if (this.activeCatalog === 'enemies') {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'drawer-list-row row-enemy';
        const dropCount = item.drops?.length || 0;
        const planetNames = (item.planetIds || []).map((pid) => dataStore.getPlanet(pid)?.nameTc).filter(Boolean);
        const spawnParts = [];
        if (planetNames.length > 0) {
          spawnParts.push(planetNames.length <= 2 ? planetNames.join(' · ') : `${planetNames.slice(0, 2).join(' · ')} +${planetNames.length - 2}`);
        }
        if (item.spawnMissionsTc?.length > 0) spawnParts.push(item.spawnMissionsTc[0]);
        const spawnText = spawnParts.join('｜');

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'drawer-row-thumb';
        const fallbackSpan = document.createElement('span');
        fallbackSpan.className = 'drawer-thumb-placeholder';
        fallbackSpan.textContent = '◌';

        if (item.imageUrl) {
          const img = document.createElement('img');
          img.src = item.imageUrl;
          img.loading = 'lazy';
          img.alt = item.nameEn || item.nameTc;
          let triedFallback = false;
          img.addEventListener('error', () => {
            if (!triedFallback && item.fallbackIconUrl) {
              triedFallback = true;
              img.src = item.fallbackIconUrl;
            } else {
              img.style.display = 'none';
              fallbackSpan.classList.remove('hidden');
            }
          });
          fallbackSpan.classList.add('hidden');
          thumbWrap.appendChild(img);
          thumbWrap.appendChild(fallbackSpan);
        } else {
          thumbWrap.appendChild(fallbackSpan);
        }

        row.appendChild(thumbWrap);
        const info = document.createElement('div');
        info.className = 'drawer-row-main';
        info.innerHTML = `
          <div class="drawer-row-title-line">
            <span class="drawer-row-title">${item.nameTc}</span>
            <span class="enemy-faction-pill">${item.factionTc}</span>
          </div>
          ${spawnText ? `<div class="drawer-row-spawn">📍 ${spawnText}</div>` : `<div class="drawer-row-sub">${item.nameEn}</div>`}
        `;
        row.appendChild(info);

        const rightMeta = document.createElement('span');
        rightMeta.className = `enemy-drop-badge${dropCount === 0 ? ' empty' : ''}`;
        rightMeta.textContent = dropCount > 0 ? `掉落 ${dropCount}` : '圖鑑';
        row.appendChild(rightMeta);

        row.addEventListener('click', () => this._handleItemPick(`enemy:${item.id}`));
        frag.appendChild(row);
        return;
      }

      if (this.activeCatalog === 'planets') {
        const row = document.createElement('button');
        row.type = 'button';
        row.className = 'drawer-list-row row-planet';
        const emblemKey = resolvePlanetEmblemKey(item.id, item.factionId);
        const factionColor = FACTION_COLORS[emblemKey] || '#f2da9f';
        const layerLabel = item.regionLayer === 'proxima' ? '九重天' : '始源星系';
        const nodes = dataStore.getPlanetNodes(item.id);
        row.innerHTML = `
          <div class="drawer-row-thumb" style="color:${factionColor};">${getFactionSvgMarkup(emblemKey, 24)}</div>
          <div class="drawer-row-main">
            <div class="drawer-row-title-line">
              <span class="drawer-row-title">${item.nameTc}</span>
              <span class="drawer-row-tag">${layerLabel}</span>
            </div>
            <div class="drawer-row-sub">${item.nameEn} · ${item.factionTc || ''} · ${nodes.length} 節點</div>
          </div>
          <span class="drawer-row-meta">3D</span>
        `;
        row.addEventListener('click', () => this._handleItemPick(`planet:${item.id}`));
        frag.appendChild(row);
        return;
      }

      // Warframes / Weapons / Relics — Scannable Horizontal List Row
      const row = document.createElement('button');
      row.type = 'button';
      row.className = `drawer-list-row row-${this.activeCatalog}`;

      let thumbHtml = '';
      let subText = item.nameEn || '';
      let metaText = '';
      let entityKey = '';

      if (this.activeCatalog === 'warframes') {
        entityKey = `wf:${item.id}`;
        thumbHtml = item.imageName
          ? `<img src="https://cdn.warframestat.us/img/${item.imageName}" loading="lazy" alt="${item.nameEn}" onerror="this.style.display='none'" />`
          : `<span class="drawer-thumb-placeholder" style="color:var(--wf-gold-bright);">✦</span>`;
        metaText = item.pendingStats ? '新 Prime' : item.variantId === 'prime' ? `Prime` : `MR ${item.mr}`;
      } else if (this.activeCatalog === 'weapons') {
        entityKey = `wpn:${item.id}`;
        thumbHtml = item.imageName
          ? `<img src="https://cdn.warframestat.us/img/${item.imageName}" loading="lazy" alt="${item.nameEn}" onerror="this.style.display='none'" />`
          : `<span class="drawer-thumb-placeholder" style="color:var(--wf-gold-bright);">⚔</span>`;
        subText = `${item.categoryTc} · ${item.typeTc}`;
        metaText = item.maxLevelCap > 30 ? `Lv.${item.maxLevelCap}` : item.pendingStats ? '新 Prime' : `MR ${item.mr}`;
      } else if (this.activeCatalog === 'relics') {
        entityKey = `relic:${item.id}`;
        thumbHtml = `<img src="./assets/images/relics/${item.eraId}.png" loading="lazy" alt="${item.eraEn}" onerror="this.style.display='none'" />`;
        subText = `${item.eraTc}遺物 · ${item.rewards?.length || 0} 項獎勵`;
        metaText = item.statusTc;
      }

      row.innerHTML = `
        <div class="drawer-row-thumb">${thumbHtml}</div>
        <div class="drawer-row-main">
          <div class="drawer-row-title">${item.nameTc}</div>
          <div class="drawer-row-sub">${subText}</div>
        </div>
        <span class="drawer-row-meta">${metaText}</span>
      `;

      row.addEventListener('click', () => this._handleItemPick(entityKey));
      frag.appendChild(row);
    });

    if (filtered.length > limit) {
      const note = document.createElement('div');
      note.style.cssText = 'grid-column:1/-1;text-align:center;color:var(--text-muted);font-size:0.78rem;padding:10px;';
      note.textContent = `目前顯示前 ${limit} 筆，請輸入關鍵字或篩選縮小範圍（共 ${filtered.length} 筆）`;
      frag.appendChild(note);
    }

    this.gridEl.appendChild(frag);
  }
}
