import { dataStore, ENTITY_TYPE_LABELS } from '../core/data-store.js?v=20261213-p2';
import { createModCardElement, createArcaneCardElement } from './mod-card.js?v=20261213-p0b';

/**
 * Global Omnibox Search + Pure-ID Catalog Browse Drawer (Warframes / Weapons / Relics / Mods / Arcanes / Enemies)
 * Every filter attribute uses strict IDs (all / prime / normal / primary / secondary / melee / zaw / lith / active / vaulted / warframe / operator / amp).
 */
export class CatalogAndOmniboxController {
  constructor({ onSelectEntity }) {
    this.onSelectEntity = onSelectEntity;

    // Omnibox DOM
    this.omniWrap = document.getElementById('omnibox-wrap');
    this.omniInput = document.getElementById('omnibox-input');
    this.omniClear = document.getElementById('omnibox-clear');
    this.omniResults = document.getElementById('omnibox-results');

    // Catalog Drawer DOM
    this.backdrop = document.getElementById('catalog-backdrop');
    this.kickerEl = document.getElementById('catalog-kicker');
    this.titleEl = document.getElementById('catalog-title');
    this.countEl = document.getElementById('catalog-count');
    this.searchEl = document.getElementById('catalog-search-input');
    this.searchClearEl = document.getElementById('catalog-search-clear');
    this.primaryFiltersEl = document.getElementById('catalog-primary-filters');
    this.secondaryFiltersEl = document.getElementById('catalog-secondary-filters');
    this.gridEl = document.getElementById('catalog-grid');

    this.activeCatalog = null; // 'warframes' | 'weapons' | 'relics'
    this.primaryFilter = 'all';
    this.secondaryFilter = 'all';
    this.catalogData = [];

    this.bindOmnibox();
    this.bindCatalogDrawer();
  }

  bindOmnibox() {
    this.omniInput.addEventListener('input', () => {
      const q = this.omniInput.value.trim();
      this.omniClear.classList.toggle('hidden', !q);
      if (!q) {
        this.omniResults.classList.add('hidden');
        this.omniResults.innerHTML = '';
        return;
      }

      const matches = dataStore.searchEntities(q, 18);
      if (matches.length === 0) {
        this.omniResults.innerHTML = `<div style="padding:12px;font-size:12px;color:var(--text-muted);text-align:center;">找不到符合「${q}」的星系物件</div>`;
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

    this.omniClear.addEventListener('click', () => {
      this.omniInput.value = '';
      this.omniClear.classList.add('hidden');
      this.omniResults.classList.add('hidden');
      this.omniInput.focus();
    });

    document.addEventListener('click', (e) => {
      if (!this.omniWrap.contains(e.target)) {
        this.omniResults.classList.add('hidden');
      }
    });
  }

  bindCatalogDrawer() {
    document.querySelectorAll('.btn-open-catalog').forEach((btn) => {
      btn.addEventListener('click', () => this.openCatalog(btn.dataset.catalog));
    });

    document.getElementById('btn-close-catalog').addEventListener('click', () => this.closeCatalog());
    this.backdrop.addEventListener('click', (e) => {
      if (e.target === this.backdrop) this.closeCatalog();
    });

    this.searchEl.addEventListener('input', () => {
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
    return this.backdrop.classList.contains('open');
  }

  closeCatalog() {
    this.backdrop.classList.remove('open');
    this.backdrop.setAttribute('aria-hidden', 'true');
  }

  async openCatalog(catalogType) {
    this.activeCatalog = catalogType;
    this.primaryFilter = 'all';
    this.secondaryFilter = 'all';
    this.searchEl.value = '';
    this.searchClearEl?.classList.add('hidden');

    this.backdrop.classList.add('open');
    this.backdrop.setAttribute('aria-hidden', 'false');
    this.gridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--wf-cyan);padding:40px;">讀取純 ID 資料庫中...</div>`;

    const rawMap = await dataStore.loadCatalog(catalogType);
    this.catalogData = Object.values(rawMap).sort((a, b) => (a.nameEn || '').localeCompare(b.nameEn || ''));

    this.setupCatalogFilters(catalogType);
    this.renderCatalogGrid();
    setTimeout(() => this.searchEl.focus(), 60);
  }

  setupCatalogFilters(catalogType) {
    const configs = {
      warframes: {
        kicker: 'WARFRAME ARCHIVE',
        title: '戰甲圖鑑（點擊進入互動關聯星雲）',
        primary: [
          { id: 'all', label: '全部戰甲' },
          { id: 'prime', label: 'Prime 系列' },
          { id: 'normal', label: '普版系列' },
        ],
        secondary: null,
      },
      weapons: {
        kicker: 'ARSENAL ARCHIVE',
        title: '軍械武器庫（點擊進入互動關聯星雲）',
        primary: [
          { id: 'all', label: '全部武器' },
          { id: 'primary', label: '主武器' },
          { id: 'secondary', label: '次要武器' },
          { id: 'melee', label: '近戰武器' },
          { id: 'zaw', label: 'Zaw 組件' },
        ],
        secondary: null,
      },
      relics: {
        kicker: 'VOID RELIC ARCHIVE',
        title: '虛空遺物庫（點擊追蹤獎勵與掉落節點）',
        primary: [
          { id: 'all', label: '全部紀元' },
          { id: 'lith', label: '古紀' },
          { id: 'meso', label: '前紀' },
          { id: 'neo', label: '中紀' },
          { id: 'axi', label: '後紀' },
          { id: 'requiem', label: '鎮魂' },
        ],
        secondary: [
          { id: 'all', label: '所有狀態' },
          { id: 'active', label: '可掉落' },
          { id: 'vaulted', label: '已入庫' },
        ],
      },
      mods: {
        kicker: 'MODS ARCHIVE // TC DYNAMIC CARDS',
        title: 'MOD 卡片資料庫（全繁中動態卡面 · 點擊追蹤出處）',
        primary: [
          { id: 'all', label: '全部 MOD' },
          { id: 'warframe', label: '戰甲' },
          { id: 'primary', label: '主武器' },
          { id: 'secondary', label: '次要武器' },
          { id: 'melee', label: '近戰武器' },
          { id: 'other', label: '同伴／其他' },
        ],
        secondary: [
          { id: 'all', label: '所有卡面' },
          { id: 'archon', label: '執政官' },
          { id: 'umbra', label: '暗影' },
          { id: 'primed', label: 'Prime 白金' },
          { id: 'galvanized', label: '激昂' },
          { id: 'amalgam', label: '並合' },
          { id: 'rare', label: '稀有（金）' },
          { id: 'uncommon', label: '罕見（銀）' },
          { id: 'common', label: '常見（銅）' },
        ],
      },
      arcanes: {
        kicker: 'ARCANES ARCHIVE',
        title: '賦能圖鑑（點擊追蹤詳情與關聯星雲）',
        primary: [
          { id: 'all', label: '全部賦能' },
          { id: 'warframe', label: '戰甲賦能' },
          { id: 'primary', label: '主武器' },
          { id: 'secondary', label: '次要武器' },
          { id: 'melee', label: '近戰武器' },
          { id: 'operator', label: '指揮官' },
          { id: 'amp', label: '增幅器' },
        ],
        secondary: null,
      },
      enemies: {
        kicker: 'ENEMIES ARCHIVE // KILL DROPS & CODEX',
        title: '敵人圖鑑（點擊檢視擊殺掉落並進入關聯星雲）',
        primary: [
          { id: 'all', label: '全部陣營' },
          { id: 'grineer', label: 'Grineer' },
          { id: 'corpus', label: 'Corpus' },
          { id: 'infested', label: 'Infested' },
          { id: 'orokin', label: 'Orokin' },
          { id: 'sentient', label: 'Sentient' },
          { id: 'narmer', label: '那爾邁' },
          { id: 'murmur', label: '喃喃者' },
          { id: 'hollvania', label: '1999 勢力' },
          { id: 'other', label: '追獵者／渡域／其他' },
        ],
        secondary: [
          { id: 'all', label: '全部單位' },
          { id: 'hasDrops', label: '有掉落資料' },
          { id: 'modDrops', label: '掉落 MOD／賦能' },
          { id: 'bpDrops', label: '掉落藍圖／部件' },
        ],
      },
    };

    const cfg = configs[catalogType];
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

  renderCatalogGrid() {
    const q = this.searchEl.value.trim().toLowerCase();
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
        archon: 1,
        umbra: 2,
        primed: 3,
        kinbound: 4,
        galvanized: 5,
        amalgam: 6,
        tome: 7,
        rare: 8,
        uncommon: 9,
        common: 10,
      };
      filtered.sort((a, b) => {
        const sr = (styleOrder[a.cardStyle || a.rarityId] || 99) - (styleOrder[b.cardStyle || b.rarityId] || 99);
        if (sr !== 0) return sr;
        return (a.nameTc || '').localeCompare(b.nameTc || '', 'zh-Hant');
      });
    } else if (this.activeCatalog === 'arcanes') {
      filtered.sort((a, b) => (a.nameTc || '').localeCompare(b.nameTc || '', 'zh-Hant'));
    } else if (this.activeCatalog === 'enemies') {
      // Prioritize enemies with real portraits, spawn locations & drop tables first, then alphabetical TC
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
      this.gridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:40px;">找不到符合條件的項目。</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    const limit = this.activeCatalog === 'mods' ? 160 : 240;

    filtered.slice(0, limit).forEach((item) => {
      if (this.activeCatalog === 'mods') {
        const modCard = createModCardElement(item, {
          rank: item.maxRank,
          onClick: () => {
            this.closeCatalog();
            this.onSelectEntity?.(`mod:${item.id}`);
          },
        });
        frag.appendChild(modCard);
        return;
      }

      if (this.activeCatalog === 'arcanes') {
        const arcCard = createArcaneCardElement(item, {
          rank: item.maxRank,
          onClick: () => {
            this.closeCatalog();
            this.onSelectEntity?.(`arcane:${item.id}`);
          },
        });
        frag.appendChild(arcCard);
        return;
      }

      if (this.activeCatalog === 'enemies') {
        const card = document.createElement('div');
        card.className = 'catalog-card enemy-card';
        const dropCount = item.drops?.length || 0;
        const statsBits = [];
        if (item.stats?.health > 0) statsBits.push(`HP ${item.stats.health}`);
        if (item.stats?.shield > 0) statsBits.push(`盾 ${item.stats.shield}`);
        if (item.stats?.armor > 0) statsBits.push(`甲 ${item.stats.armor}`);

        // Build concise spawn location line from Pure-ID planetIds + official spawnMissionsTc
        const planetNames = (item.planetIds || []).map((pid) => dataStore.getPlanet(pid)?.nameTc).filter(Boolean);
        const spawnParts = [];
        if (planetNames.length > 0) {
          spawnParts.push(
            planetNames.length <= 2
              ? planetNames.join(' · ')
              : `${planetNames.slice(0, 2).join(' · ')} +${planetNames.length - 2}`
          );
        }
        if (item.spawnMissionsTc?.length > 0) {
          spawnParts.push(item.spawnMissionsTc[0]);
        }
        const spawnText = spawnParts.join('｜');

        const mediaWrap = document.createElement('div');
        mediaWrap.className = 'enemy-card-media';
        const noImgBox = document.createElement('div');
        noImgBox.className = 'enemy-no-portrait';
        noImgBox.innerHTML = `<span>◌</span><small>無圖鑑影像</small>`;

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
              noImgBox.classList.remove('hidden');
            }
          });
          noImgBox.classList.add('hidden');
          mediaWrap.appendChild(img);
          mediaWrap.appendChild(noImgBox);
        } else {
          mediaWrap.appendChild(noImgBox);
        }

        card.appendChild(mediaWrap);
        const infoFrag = document.createElement('div');
        infoFrag.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:5px;width:100%;flex:1;';
        infoFrag.innerHTML = `
          <span class="enemy-faction-pill">${item.factionTc}</span>
          <div class="catalog-card-title">${item.nameTc}</div>
          ${item.nameTc !== item.nameEn ? `<div class="catalog-card-sub">${item.nameEn}</div>` : ''}
          ${spawnText ? `<div class="enemy-spawn-line" title="${[...planetNames, ...(item.spawnMissionsTc || [])].join(' · ')}">📍 ${spawnText}</div>` : ''}
          ${statsBits.length ? `<div class="enemy-stats-mini">${statsBits.map((s) => `<span>${s}</span>`).join('')}</div>` : ''}
          <div class="enemy-drop-badge${dropCount === 0 ? ' empty' : ''}">${dropCount > 0 ? `掉落 ${dropCount} 項` : '圖鑑單位'}</div>
        `;
        card.appendChild(infoFrag);
        card.addEventListener('click', () => {
          this.closeCatalog();
          this.onSelectEntity?.(`enemy:${item.id}`);
        });
        frag.appendChild(card);
        return;
      }

      const card = document.createElement('div');
      card.className = 'catalog-card';

      let imgHtml = '';
      let subText = item.nameEn;
      let metaText = '';
      let entityKey = '';

      if (this.activeCatalog === 'warframes') {
        entityKey = `wf:${item.id}`;
        imgHtml = item.imageName
          ? `<img src="https://cdn.warframestat.us/img/${item.imageName}" loading="lazy" alt="${item.nameEn}" onerror="this.style.display='none'" />`
          : `<div class="catalog-prime-placeholder"><span>✦</span><small>圖片同步中</small></div>`;
        metaText = item.pendingStats ? '★ 新上架 Prime' : item.variantId === 'prime' ? `Prime · MR ${item.mr}` : `MR ${item.mr}`;
      } else if (this.activeCatalog === 'weapons') {
        entityKey = `wpn:${item.id}`;
        imgHtml = item.imageName
          ? `<img src="https://cdn.warframestat.us/img/${item.imageName}" loading="lazy" alt="${item.nameEn}" onerror="this.style.display='none'" />`
          : `<div class="catalog-prime-placeholder"><span>✦</span><small>圖片同步中</small></div>`;
        subText = `${item.categoryTc} · ${item.typeTc}`;
        metaText = item.pendingStats ? '★ 新上架 Prime' : `專精 ${item.mr} 段`;
      } else if (this.activeCatalog === 'relics') {
        entityKey = `relic:${item.id}`;
        imgHtml = `<img src="./assets/images/relics/${item.eraId}.png" loading="lazy" alt="${item.eraEn}" onerror="this.style.display='none'" />`;
        subText = `${item.eraTc}遺物`;
        metaText = item.statusTc;
      }

      card.innerHTML = `
        ${imgHtml}
        <div class="catalog-card-title">${item.nameTc}</div>
        <div class="catalog-card-sub">${subText}</div>
        <div class="catalog-card-meta">${metaText}</div>
      `;

      card.addEventListener('click', () => {
        this.closeCatalog();
        this.onSelectEntity?.(entityKey);
      });
      frag.appendChild(card);
    });

    if (filtered.length > limit) {
      const note = document.createElement('div');
      note.style.cssText = 'grid-column:1/-1;text-align:center;color:var(--text-muted);font-size:13px;padding:12px;';
      note.textContent = `目前顯示前 ${limit} 筆，請輸入關鍵字或套用分類篩選縮小範圍（共 ${filtered.length} 筆）`;
      frag.appendChild(note);
    }

    this.gridEl.appendChild(frag);
  }
}
