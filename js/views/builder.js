import { dataStore } from '../core/data-store.js?v=20261213-p2';
import {
  POLARITY_CYCLE,
  POLARITY_LABELS,
  getPolaritySvg,
  computeEffectiveDrain,
  createModCardElement,
  createArcaneCardElement,
} from './mod-card.js?v=20261213-p0b';

/**
 * Interactive Warframe & Weapon Build Simulator (Pure-ID Architecture)
 * - #01: Official 40-level weapon overlevel capacity (Kuva/Tenet/Coda/Paracesis) + built-in weapon polarities
 * - #02: Complete official DE Exilus (isUtility) coverage across Warframes, Primary, Secondary & Melee
 * - #03: Exact Pure-ID Melee Stance filtering via official compatibilityTags (*_STANCE / BAYONET)
 * - #11: Strict equippable-only picker (checks compatibilityTags, incompatibilityTags, compatibleItems,
 *        specificCompatEn, no-shield Warframes, and hides already-installed & mutually-exclusive conflictGroup mods!)
 * - #12: Zero scroll-jump rendering (preserves scrollTop on both left slots pane & right card picker!)
 */
// Pure-ID sets for Warframe mechanical incompatibilities (DE enforces these at runtime rather than via incompatibilityTags)
const SHIELD_ONLY_MOD_IDS = new Set([
  '/Lotus/Upgrades/Mods/Warframe/AvatarShieldMaxMod', // Redirection
  '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarShieldMaxModExpert', // Primed Redirection
  '/Lotus/Upgrades/Mods/Warframe/AvatarShieldRechargeRateMod', // Fast Deflection
  '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarShieldRechargeRateModExpert', // Primed Fast Deflection
  '/Lotus/Upgrades/Mods/Warframe/DualStat/FixedShieldAndShieldGatingDuration', // Catalyzing Shields
  '/Lotus/Upgrades/Mods/Sets/Augur/WarframeAugurAccordMod', // Augur Accord
  '/Lotus/Upgrades/Mods/Sets/Vigilante/WarframeVigilanteVigorMod', // Vigilante Vigor
  '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarRevengeDamageMeleeExpert', // Retribution
  '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarMissionSpecificResistanceIceExpert', // Warm Coat
]);

const ENERGY_ONLY_MOD_IDS = new Set([
  '/Lotus/Upgrades/Mods/Warframe/AvatarPowerMaxMod', // Flow
  '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarPowerMaxModExpert', // Primed Flow
  '/Lotus/Upgrades/Mods/Warframe/Kahl/KahlAvatarPowerMaxMod', // Archon Flow
  '/Lotus/Upgrades/Mods/Warframe/AvatarSpawnEnergyMod', // Preparation
  '/Lotus/Upgrades/Mods/Warframe/AvatarEnergyRegenMod', // Energy Nexus
]);

export class BuildSimulatorView {
  constructor({ onInspectEntity, onRequestOpenWindow, onRequestCloseWindow, onTitleChange, onToast }) {
    this.onInspectEntity = onInspectEntity;
    this.onRequestOpenWindow = onRequestOpenWindow;
    this.onRequestCloseWindow = onRequestCloseWindow;
    this.onTitleChange = onTitleChange;
    this.onToast = onToast;

    this.rootEl = document.getElementById('builder-window-content');
    this.leftPaneEl = this.rootEl?.querySelector('.builder-left');
    this.targetComboEl = document.getElementById('builder-target-combo');
    this.targetSearchEl = document.getElementById('builder-target-search');
    this.targetClearEl = document.getElementById('builder-target-clear');
    this.targetToggleEl = document.getElementById('builder-target-toggle');
    this.targetDropdownEl = document.getElementById('builder-target-dropdown');
    this.targetTypeTabs = document.querySelectorAll('#builder-type-tabs .filter-tab');
    this.capacityTextEl = document.getElementById('builder-capacity-text');
    this.capacityFillEl = document.getElementById('builder-capacity-fill');
    this.potatoBtn = document.getElementById('btn-builder-potato');
    this.overlevelWrapEl = document.getElementById('builder-overlevel-wrap');
    this.overlevelLabelEl = document.getElementById('builder-overlevel-label');
    this.topSlotsEl = document.getElementById('builder-top-slots');
    this.mainSlotsEl = document.getElementById('builder-main-slots');
    this.pickerTitleEl = document.getElementById('builder-picker-title');
    this.pickerSearchEl = document.getElementById('builder-picker-search');
    this.pickerClearEl = document.getElementById('builder-picker-clear');
    this.pickerGridEl = document.getElementById('builder-picker-grid');
    this.titleInputEl = document.getElementById('builder-build-title');
    this.notesInputEl = document.getElementById('builder-build-notes');

    this.loaded = false;
    this.warframes = {};
    this.weapons = {};
    this.mods = {};
    this.arcanes = {};

    // #05 Searchable Target Combobox state
    this.targetList = [];
    this.filteredTargets = [];
    this.targetDropdownOpen = false;
    this.targetHighlightIdx = -1;
    this.targetQueryDirty = false;

    this.builtInPolarities = {
      special: 'none',
      exilus: 'none',
      main: Array(8).fill('none'),
    };

    this.state = {
      targetType: 'warframe',
      targetId: null,
      potato: true,
      overlevelForma: 0,
      slotPolarities: {
        special: 'none',
        exilus: 'none',
        main: Array(8).fill('none'),
      },
      slots: {
        special: null,
        exilus: null,
        main: Array(8).fill(null),
      },
      arcanes: [null, null],
      title: '',
      notes: '',
    };

    this.activePicker = { kind: 'main', index: 0 };

    this.bindEvents();
  }

  bindEvents() {
    this.targetTypeTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextType = btn.dataset.btype;
        if (nextType === this.state.targetType) return;
        this.state.targetType = nextType;
        this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b === btn));
        this.populateTargetSelect();
        this.closeTargetDropdown({ restoreLabel: false });
        const firstId = this.targetList[0]?.id;
        if (firstId) this.selectTarget(firstId);
      });
    });

    // #05 Searchable Target Equipment Combobox events
    this.targetSearchEl?.addEventListener('focus', () => {
      if (!this.targetDropdownOpen) {
        this.targetQueryDirty = false;
        this.targetSearchEl.select();
        this.openTargetDropdown({ showAll: true });
      }
    });

    this.targetSearchEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.targetDropdownOpen) {
        this.targetQueryDirty = false;
        this.targetSearchEl.select();
        this.openTargetDropdown({ showAll: true });
      }
    });

    this.targetSearchEl?.addEventListener('input', () => {
      this.targetQueryDirty = true;
      this.targetClearEl?.classList.toggle('hidden', !this.targetSearchEl.value);
      this.openTargetDropdown({ showAll: false });
    });

    this.targetSearchEl?.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (!this.targetDropdownOpen) {
          this.openTargetDropdown({ showAll: !this.targetQueryDirty });
        } else if (this.filteredTargets.length > 0) {
          this.targetHighlightIdx = (this.targetHighlightIdx + 1) % this.filteredTargets.length;
          this._syncTargetHighlight();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (this.targetDropdownOpen && this.filteredTargets.length > 0) {
          this.targetHighlightIdx =
            (this.targetHighlightIdx - 1 + this.filteredTargets.length) % this.filteredTargets.length;
          this._syncTargetHighlight();
        }
      } else if (e.key === 'Enter') {
        if (this.targetDropdownOpen && this.filteredTargets.length > 0) {
          e.preventDefault();
          e.stopPropagation();
          const chosen = this.filteredTargets[Math.max(0, this.targetHighlightIdx)] || this.filteredTargets[0];
          if (chosen) {
            this.selectTarget(chosen.id);
            this.closeTargetDropdown({ restoreLabel: true });
            this.targetSearchEl.blur();
          }
        }
      } else if (e.key === 'Escape') {
        if (this.targetDropdownOpen) {
          e.preventDefault();
          e.stopPropagation();
          this.closeTargetDropdown({ restoreLabel: true });
          this.targetSearchEl.blur();
        }
      }
    });

    this.targetClearEl?.addEventListener('mousedown', (e) => e.preventDefault());
    this.targetClearEl?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.targetSearchEl.value = '';
      this.targetQueryDirty = true;
      this.targetClearEl.classList.add('hidden');
      this.openTargetDropdown({ showAll: true });
      this.targetSearchEl.focus();
    });

    this.targetToggleEl?.addEventListener('mousedown', (e) => e.preventDefault());
    this.targetToggleEl?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.targetDropdownOpen) {
        this.closeTargetDropdown({ restoreLabel: true });
      } else {
        this.targetQueryDirty = false;
        this.openTargetDropdown({ showAll: true });
        this.targetSearchEl.focus();
        this.targetSearchEl.select();
      }
    });

    document.addEventListener('click', (e) => {
      if (this.targetDropdownOpen && this.targetComboEl && !this.targetComboEl.contains(e.target)) {
        this.closeTargetDropdown({ restoreLabel: true });
      }
    });

    this.potatoBtn?.addEventListener('click', () => {
      this.state.potato = !this.state.potato;
      this.renderAll();
    });

    document.getElementById('btn-overlevel-dec')?.addEventListener('click', () => {
      if (this.state.overlevelForma > 0) {
        this.state.overlevelForma--;
        this.renderAll();
      }
    });

    document.getElementById('btn-overlevel-inc')?.addEventListener('click', () => {
      if (this.state.overlevelForma < 5) {
        this.state.overlevelForma++;
        this.renderAll();
      }
    });

    document.getElementById('btn-builder-clear')?.addEventListener('click', () => {
      this.state.slots = { special: null, exilus: null, main: Array(8).fill(null) };
      this.state.arcanes = [null, null];
      this.renderAll();
      this.onToast?.('已清空所有槽位');
    });

    document.getElementById('btn-builder-share')?.addEventListener('click', () => {
      this.copyShareLink();
    });

    // #04 Picker search + clear button
    this.pickerSearchEl?.addEventListener('input', () => {
      this.pickerClearEl?.classList.toggle('hidden', !this.pickerSearchEl.value);
      this.renderPickerGrid({ resetScroll: true });
    });

    this.pickerClearEl?.addEventListener('click', () => {
      this.pickerSearchEl.value = '';
      this.pickerClearEl.classList.add('hidden');
      this.renderPickerGrid({ resetScroll: true });
      this.pickerSearchEl.focus();
    });

    this.titleInputEl?.addEventListener('input', () => { this.state.title = this.titleInputEl.value; });
    this.notesInputEl?.addEventListener('input', () => { this.state.notes = this.notesInputEl.value; });
  }

  isOpen() {
    return Boolean(this.rootEl && !this.rootEl.classList.contains('hidden') && !this.rootEl.closest('.hud-window')?.classList.contains('is-minimized'));
  }

  close() {
    this.closeTargetDropdown({ restoreLabel: true });
    this.onRequestCloseWindow?.();
  }

  async ensureLoaded() {
    if (this.loaded) return;
    const [warframes, weapons, mods, arcanes] = await Promise.all([
      dataStore.loadCatalog('warframes'),
      dataStore.loadCatalog('weapons'),
      dataStore.loadCatalog('mods'),
      dataStore.loadCatalog('arcanes'),
    ]);
    this.warframes = warframes;
    this.weapons = weapons;
    this.mods = mods;
    this.arcanes = arcanes;
    this.loaded = true;
  }

  async open({ targetType = null, targetId = null, importedBuild = null } = {}) {
    this.onRequestOpenWindow?.(this._buildWindowTitle());
    if (!this.loaded) {
      this.pickerGridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--wf-cyan);padding:32px;">載入 MOD 與賦能資料庫中...</div>`;
    }

    await this.ensureLoaded();

    if (importedBuild) {
      this.applyImportedBuild(importedBuild);
    } else if (targetType && targetId) {
      this.state.targetType = targetType;
      this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b.dataset.btype === targetType));
      this.populateTargetSelect();
      this.selectTarget(targetId);
    } else if (targetType && targetType !== this.state.targetType) {
      this.state.targetType = targetType;
      this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b.dataset.btype === targetType));
      this.populateTargetSelect();
      const firstId = this.targetList[0]?.id;
      if (firstId) this.selectTarget(firstId);
    } else if (!this.state.targetId) {
      this.state.targetType = targetType || 'warframe';
      this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b.dataset.btype === this.state.targetType));
      this.populateTargetSelect();
      const defaultId =
        this.state.targetType === 'warframe' && this.warframes['/Lotus/Powersuits/Volt/VoltPrime']
          ? '/Lotus/Powersuits/Volt/VoltPrime'
          : this.targetList[0]?.id;
      if (defaultId) this.selectTarget(defaultId);
    } else {
      this.syncTargetInputLabel();
      this.renderAll();
    }
  }

  _buildWindowTitle() {
    const item = this.getTargetRecord();
    if (!item) return '浮動配卡模擬器';
    const { used, total } = this.computeCapacitySummary();
    return `配卡：${item.nameTc} (${used}/${total})`;
  }

  _formatTargetLabel(item) {
    if (!item) return '';
    const enPart = item.nameTc !== item.nameEn ? ` (${item.nameEn})` : '';
    const capPart = item.maxLevelCap > 30 ? ` [Lv.${item.maxLevelCap}]` : '';
    return `${item.nameTc}${enPart}${capPart}`;
  }

  syncTargetInputLabel() {
    if (!this.targetSearchEl) return;
    const item = this.getTargetRecord();
    const label = this._formatTargetLabel(item);
    this.targetSearchEl.value = label;
    this.targetSearchEl.placeholder =
      this.state.targetType === 'warframe'
        ? '搜尋戰甲中英文名稱（例：Volt、Kullervo）...'
        : '搜尋武器中英文名稱或類型（例：布拉瑪、侍刃、弓）...';
    this.targetClearEl?.classList.toggle('hidden', !label);
  }

  populateTargetSelect() {
    const map = this.state.targetType === 'warframe' ? this.warframes : this.weapons;
    this.targetList = Object.values(map).sort((a, b) => (a.nameEn || '').localeCompare(b.nameEn || ''));
    this.filteredTargets = this.targetList;
  }

  openTargetDropdown({ showAll = false } = {}) {
    if (!this.targetDropdownEl) return;
    this.targetDropdownOpen = true;
    this.targetComboEl?.classList.add('open');
    this.targetSearchEl?.setAttribute('aria-expanded', 'true');
    this.targetDropdownEl.classList.remove('hidden');
    const query = showAll ? '' : (this.targetSearchEl?.value || '').trim();
    this.renderTargetDropdown(query);
  }

  closeTargetDropdown({ restoreLabel = true } = {}) {
    this.targetDropdownOpen = false;
    this.targetQueryDirty = false;
    this.targetHighlightIdx = -1;
    this.targetComboEl?.classList.remove('open');
    this.targetSearchEl?.setAttribute('aria-expanded', 'false');
    this.targetDropdownEl?.classList.add('hidden');
    if (restoreLabel) this.syncTargetInputLabel();
  }

  renderTargetDropdown(rawQuery = '') {
    if (!this.targetDropdownEl) return;
    const q = rawQuery.trim().toLowerCase();
    const isWeapon = this.state.targetType === 'weapon';

    let matches = this.targetList;
    if (q) {
      matches = this.targetList
        .filter((item) => {
          const hay = `${item.nameTc || ''} ${item.nameEn || ''} ${item.categoryTc || ''} ${item.typeTc || ''} ${item.typeEn || ''}`.toLowerCase();
          return hay.includes(q);
        })
        .sort((a, b) => {
          const aTc = (a.nameTc || '').toLowerCase();
          const bTc = (b.nameTc || '').toLowerCase();
          const aEn = (a.nameEn || '').toLowerCase();
          const bEn = (b.nameEn || '').toLowerCase();
          const aStarts = aTc.startsWith(q) || aEn.startsWith(q) ? 0 : 1;
          const bStarts = bTc.startsWith(q) || bEn.startsWith(q) ? 0 : 1;
          if (aStarts !== bStarts) return aStarts - bStarts;
          return aEn.localeCompare(bEn);
        });
    }

    this.filteredTargets = matches;
    const selectedIdx = matches.findIndex((item) => item.id === this.state.targetId);
    this.targetHighlightIdx = q ? (matches.length > 0 ? 0 : -1) : selectedIdx;

    const frag = document.createDocumentFragment();
    const countRow = document.createElement('div');
    countRow.className = 'target-combo-count';
    countRow.innerHTML = `<span>${isWeapon ? '軍械庫武器' : '戰甲清單'}：共 ${matches.length} 項</span><span>↑↓ 選擇 · Enter 確認</span>`;
    frag.appendChild(countRow);

    if (matches.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'target-combo-empty';
      empty.textContent = `找不到符合「${rawQuery}」的${isWeapon ? '武器' : '戰甲'}`;
      frag.appendChild(empty);
      this.targetDropdownEl.replaceChildren(frag);
      return;
    }

    const renderLimit = q ? 120 : matches.length;
    matches.slice(0, renderLimit).forEach((item, idx) => {
      const row = document.createElement('div');
      row.className = 'target-combo-item';
      row.setAttribute('role', 'option');
      row.dataset.id = item.id;
      row.dataset.idx = String(idx);
      const isSelected = item.id === this.state.targetId;
      if (isSelected) row.classList.add('selected');
      if (idx === this.targetHighlightIdx) row.classList.add('highlighted');

      const showSub = item.nameTc !== item.nameEn;
      const typeBadge = isWeapon
        ? [item.categoryTc, item.typeTc].filter(Boolean).join(' · ')
        : item.variantId === 'prime'
        ? 'Prime'
        : item.variantId === 'umbra'
        ? 'Umbra'
        : '一般';

      row.innerHTML = `
        <div class="target-combo-item-main">
          <div class="target-combo-item-title">${item.nameTc}</div>
          ${showSub ? `<div class="target-combo-item-sub">${item.nameEn}</div>` : ''}
        </div>
        <div class="target-combo-badges">
          ${item.maxLevelCap > 30 ? `<span class="target-combo-badge lv40">Lv.${item.maxLevelCap}</span>` : ''}
          ${typeBadge ? `<span class="target-combo-badge">${typeBadge}</span>` : ''}
        </div>
      `;

      row.addEventListener('mousedown', (e) => {
        e.preventDefault();
      });

      row.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.selectTarget(item.id);
        this.closeTargetDropdown({ restoreLabel: true });
        this.targetSearchEl?.blur();
      });

      frag.appendChild(row);
    });

    this.targetDropdownEl.replaceChildren(frag);

    if (!q && selectedIdx >= 0) {
      const selEl = this.targetDropdownEl.querySelector('.target-combo-item.selected');
      selEl?.scrollIntoView({ block: 'nearest' });
    } else {
      this.targetDropdownEl.scrollTop = 0;
    }
  }

  _syncTargetHighlight() {
    if (!this.targetDropdownEl) return;
    const rows = this.targetDropdownEl.querySelectorAll('.target-combo-item');
    rows.forEach((row) => {
      const idx = Number(row.dataset.idx);
      const active = idx === this.targetHighlightIdx;
      row.classList.toggle('highlighted', active);
      if (active) row.scrollIntoView({ block: 'nearest' });
    });
  }

  _extractBuiltInPolarities(targetType, targetId) {
    const pols = Array(8).fill('none');
    let specialPol = 'none';
    if (targetType === 'warframe') {
      const wf = this.warframes[targetId];
      if (wf?.aura) specialPol = wf.aura.toLowerCase();
      if (Array.isArray(wf?.polarities)) {
        wf.polarities.slice(0, 8).forEach((p, idx) => {
          pols[idx] = (p || 'none').toLowerCase();
        });
      }
    } else {
      const wpn = this.weapons[targetId];
      if (wpn?.stancePolarity && wpn.stancePolarity !== 'none') {
        specialPol = wpn.stancePolarity.toLowerCase();
      }
      if (Array.isArray(wpn?.polarities)) {
        wpn.polarities.slice(0, 8).forEach((p, idx) => {
          pols[idx] = (p || 'none').toLowerCase();
        });
      }
    }
    return { special: specialPol, exilus: 'none', main: pols };
  }

  selectTarget(targetId) {
    this.state.targetId = targetId;
    this.state.slots = { special: null, exilus: null, main: Array(8).fill(null) };
    this.state.arcanes = [null, null];

    const builtIn = this._extractBuiltInPolarities(this.state.targetType, targetId);
    this.builtInPolarities = {
      special: builtIn.special,
      exilus: builtIn.exilus,
      main: [...builtIn.main],
    };
    this.state.slotPolarities = {
      special: builtIn.special,
      exilus: builtIn.exilus,
      main: [...builtIn.main],
    };

    const target = this.getTargetRecord();
    this.state.overlevelForma = target?.maxLevelCap > 30 ? 5 : 0;

    this.syncTargetInputLabel();
    this.activePicker = { kind: 'main', index: 0 };
    if (this.leftPaneEl) this.leftPaneEl.scrollTop = 0;
    this.renderAll({ resetPickerScroll: true });
  }

  getTargetRecord() {
    return this.state.targetType === 'warframe'
      ? this.warframes[this.state.targetId]
      : this.weapons[this.state.targetId];
  }

  getCompatibleSlotGroup() {
    if (this.state.targetType === 'warframe') return 'warframe';
    const wpn = this.weapons[this.state.targetId];
    if (!wpn) return 'primary';
    if (wpn.categoryId === 'secondary') return 'secondary';
    if (wpn.categoryId === 'melee' || wpn.categoryId === 'zaw') return 'melee';
    return 'primary';
  }

  countModifiedFormaSlots() {
    let count = 0;
    if (this.state.slotPolarities.special !== this.builtInPolarities.special) count++;
    if (this.state.slotPolarities.exilus !== this.builtInPolarities.exilus) count++;
    for (let i = 0; i < 8; i++) {
      if (this.state.slotPolarities.main[i] !== this.builtInPolarities.main[i]) count++;
    }
    return count;
  }

  getEffectiveMaxRank() {
    const target = this.getTargetRecord();
    const maxCap = Number(target?.maxLevelCap || 30);
    if (maxCap <= 30) {
      return { maxRank: 30, effectiveForma: 0, isOverlevel: false, maxCap: 30 };
    }
    const maxFormaSteps = Math.max(0, Math.floor((maxCap - 30) / 2));
    const effectiveForma = Math.min(maxFormaSteps, Math.max(0, Number(this.state.overlevelForma || 0)));
    return {
      maxRank: Math.min(maxCap, 30 + effectiveForma * 2),
      effectiveForma,
      maxFormaSteps,
      isOverlevel: true,
      maxCap,
    };
  }

  computeCapacitySummary() {
    const { maxRank } = this.getEffectiveMaxRank();
    const baseCap = this.state.potato ? maxRank * 2 : maxRank;
    let bonus = 0;
    let used = 0;

    if (this.state.slots.special) {
      const mod = this.mods[this.state.slots.special.modId];
      if (mod) {
        const res = computeEffectiveDrain(mod, this.state.slots.special.rank, this.state.slotPolarities.special, true);
        bonus += res.value;
      }
    }

    if (this.state.slots.exilus) {
      const mod = this.mods[this.state.slots.exilus.modId];
      if (mod) {
        const res = computeEffectiveDrain(mod, this.state.slots.exilus.rank, this.state.slotPolarities.exilus, false);
        used += res.value;
      }
    }

    this.state.slots.main.forEach((slot, idx) => {
      if (!slot) return;
      const mod = this.mods[slot.modId];
      if (!mod) return;
      const res = computeEffectiveDrain(mod, slot.rank, this.state.slotPolarities.main[idx], false);
      used += res.value;
    });

    const total = baseCap + bonus;
    return { used, total, remaining: total - used, bonus, maxRank };
  }

  cycleSlotPolarity(kind, index = 0) {
    const curr =
      kind === 'special'
        ? this.state.slotPolarities.special
        : kind === 'exilus'
        ? this.state.slotPolarities.exilus
        : this.state.slotPolarities.main[index];
    const nextIdx = (POLARITY_CYCLE.indexOf(curr) + 1) % POLARITY_CYCLE.length;
    const nextPol = POLARITY_CYCLE[nextIdx];

    if (kind === 'special') this.state.slotPolarities.special = nextPol;
    else if (kind === 'exilus') this.state.slotPolarities.exilus = nextPol;
    else this.state.slotPolarities.main[index] = nextPol;

    const target = this.getTargetRecord();
    if (target?.maxLevelCap > 30) {
      const modified = this.countModifiedFormaSlots();
      if (modified > this.state.overlevelForma) {
        this.state.overlevelForma = Math.min(5, modified);
      }
    }

    this.renderAll();
  }

  renderAll({ resetPickerScroll = false } = {}) {
    this.renderCapacityBar();
    this.renderSlots();
    this.renderPickerGrid({ resetScroll: resetPickerScroll });
  }

  renderCapacityBar() {
    const { used, total, remaining, maxRank } = this.computeCapacitySummary();
    const { isOverlevel, effectiveForma, maxFormaSteps } = this.getEffectiveMaxRank();
    const isOver = remaining < 0;
    this.capacityTextEl.innerHTML = isOver
      ? `<span style="color:#f87171;font-weight:700;">容量超載 ${used} / ${total}（剩餘 ${remaining}）</span>`
      : `剩餘容量 <strong style="color:#6ee7f9;">${remaining}</strong>（已用 ${used} / ${total}）`;
    const pct = Math.min(100, Math.round((used / Math.max(total, 1)) * 100));
    this.capacityFillEl.style.width = `${pct}%`;
    this.capacityFillEl.classList.toggle('over-cap', isOver);

    const potatoLabel = this.state.targetType === 'warframe' ? '反應爐' : '催化劑';
    this.potatoBtn.classList.toggle('active', this.state.potato);
    this.potatoBtn.textContent = this.state.potato
      ? `⚡ 已裝${potatoLabel} (${maxRank * 2})`
      : `未裝${potatoLabel} (${maxRank})`;

    if (this.overlevelWrapEl) {
      this.overlevelWrapEl.classList.toggle('hidden', !isOverlevel);
      if (isOverlevel && this.overlevelLabelEl) {
        this.overlevelLabelEl.textContent = `★ 40級上限 · Lv.${maxRank}（${effectiveForma}/${maxFormaSteps} Forma）`;
      }
    }

    this.onTitleChange?.(this._buildWindowTitle());
  }

  _createSlotContainer({ title, kind, index = 0, polarity = 'none', isBonus = false, installed = null }) {
    const isSelected = this.activePicker.kind === kind && this.activePicker.index === index;
    const wrap = document.createElement('div');
    wrap.className = `builder-slot${isSelected ? ' selected' : ''}${isBonus ? ' bonus-slot' : ''}`;

    const head = document.createElement('div');
    head.className = 'builder-slot-head';
    head.innerHTML = `
      <span class="builder-slot-label">${title}</span>
      <button type="button" class="slot-pol-btn" title="點擊模擬 Forma 切換極性 (${POLARITY_LABELS[polarity] || polarity})">
        ${polarity !== 'none' ? getPolaritySvg(polarity, 14) : '◇'}
      </button>
    `;
    head.querySelector('.slot-pol-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      this.cycleSlotPolarity(kind, index);
    });
    wrap.appendChild(head);

    const body = document.createElement('div');
    body.className = 'builder-slot-body';

    if (installed && this.mods[installed.modId]) {
      const mod = this.mods[installed.modId];
      const card = createModCardElement(mod, {
        rank: installed.rank,
        slotPolarity: polarity,
        isBonusSlot: isBonus,
        compact: true,
        interactiveRank: true,
        onRankChange: (newRank) => {
          installed.rank = newRank;
          this.renderAll();
        },
        onRemove: () => {
          if (kind === 'special') this.state.slots.special = null;
          else if (kind === 'exilus') this.state.slots.exilus = null;
          else this.state.slots.main[index] = null;
          this.renderAll();
        },
        onInspectSource: (m) => {
          // Opens MOD drop source as a parallel floating HUD window without closing the Build Simulator!
          this.onInspectEntity?.(`mod:${m.id}`);
        },
      });
      body.appendChild(card);
    } else {
      body.innerHTML = `<div class="builder-slot-empty"><span>＋</span><small>點此挑選 ${title}</small></div>`;
    }

    wrap.appendChild(body);
    wrap.addEventListener('click', () => {
      const kindChanged = this.activePicker.kind !== kind;
      this.activePicker = { kind, index };
      this.renderSlots();
      this.renderPickerGrid({ resetScroll: kindChanged });
    });
    return wrap;
  }

  _createArcaneSlot(index) {
    const isSelected = this.activePicker.kind === 'arcane' && this.activePicker.index === index;
    const wrap = document.createElement('div');
    wrap.className = `builder-slot arcane-slot${isSelected ? ' selected' : ''}`;
    wrap.innerHTML = `<div class="builder-slot-head"><span class="builder-slot-label">賦能槽 ${index + 1}</span></div>`;

    const body = document.createElement('div');
    body.className = 'builder-slot-body';
    const installed = this.state.arcanes[index];

    if (installed && this.arcanes[installed.arcaneId]) {
      const arc = this.arcanes[installed.arcaneId];
      const card = createArcaneCardElement(arc, {
        rank: installed.rank,
        onRemove: () => {
          this.state.arcanes[index] = null;
          this.renderAll();
        },
        onInspectSource: (a) => {
          this.onInspectEntity?.(`arcane:${a.id}`);
        },
      });
      body.appendChild(card);
    } else {
      body.innerHTML = `<div class="builder-slot-empty"><span>✦</span><small>點此挑選賦能</small></div>`;
    }

    wrap.appendChild(body);
    wrap.addEventListener('click', () => {
      const kindChanged = this.activePicker.kind !== 'arcane';
      this.activePicker = { kind: 'arcane', index };
      this.renderSlots();
      this.renderPickerGrid({ resetScroll: kindChanged });
    });
    return wrap;
  }

  /**
   * Preserves .builder-left scrollTop via atomic replaceChildren() so clicking a slot/card NEVER jumps (#12)!
   */
  renderSlots() {
    const savedScrollTop = this.leftPaneEl ? this.leftPaneEl.scrollTop : 0;
    const group = this.getCompatibleSlotGroup();

    const topFrag = document.createDocumentFragment();
    if (group === 'warframe') {
      topFrag.appendChild(
        this._createSlotContainer({
          title: '光環 MOD',
          kind: 'special',
          polarity: this.state.slotPolarities.special,
          isBonus: true,
          installed: this.state.slots.special,
        })
      );
    } else if (group === 'melee') {
      topFrag.appendChild(
        this._createSlotContainer({
          title: '架式 MOD',
          kind: 'special',
          polarity: this.state.slotPolarities.special,
          isBonus: true,
          installed: this.state.slots.special,
        })
      );
    }

    topFrag.appendChild(
      this._createSlotContainer({
        title: '特殊功能槽',
        kind: 'exilus',
        polarity: this.state.slotPolarities.exilus,
        isBonus: false,
        installed: this.state.slots.exilus,
      })
    );

    topFrag.appendChild(this._createArcaneSlot(0));
    if (group === 'warframe') {
      topFrag.appendChild(this._createArcaneSlot(1));
    }

    const mainFrag = document.createDocumentFragment();
    for (let i = 0; i < 8; i++) {
      mainFrag.appendChild(
        this._createSlotContainer({
          title: `MOD 槽 ${i + 1}`,
          kind: 'main',
          index: i,
          polarity: this.state.slotPolarities.main[i],
          isBonus: false,
          installed: this.state.slots.main[i],
        })
      );
    }

    this.topSlotsEl.replaceChildren(topFrag);
    this.mainSlotsEl.replaceChildren(mainFrag);

    if (this.leftPaneEl) {
      this.leftPaneEl.scrollTop = savedScrollTop;
    }
  }

  getInstalledModIdsAndConflicts() {
    const ids = new Set();
    const conflictGroups = new Set();
    const collect = (slot) => {
      if (!slot?.modId) return;
      ids.add(slot.modId);
      const m = this.mods[slot.modId];
      if (m?.conflictGroup) conflictGroups.add(m.conflictGroup);
    };
    collect(this.state.slots.special);
    collect(this.state.slots.exilus);
    this.state.slots.main.forEach(collect);
    return { ids, conflictGroups };
  }

  _matchesSpecificCompat(mod, target) {
    if (!mod.specificCompatEn) return true;
    if (!target?.nameEn) return false;
    const req = mod.specificCompatEn.toLowerCase().trim();
    const tgt = target.nameEn.toLowerCase().trim();
    if (tgt === req) return true;
    if (tgt.startsWith(`${req} `)) return true;
    if (tgt.endsWith(` ${req}`)) return true;
    return false;
  }

  /**
   * Strict #11 check: returns true ONLY if the mod is genuinely equippable on the current target & slot!
   */
  _isModEquippable(mod, { group, kind, target, wpn, wpnTags, installedIds, installedConflicts }) {
    if (mod.slotGroup !== group) return false;

    // Hide already-installed & mutually-exclusive conflictGroup mods completely ("不能裝備的不要出現")
    if (installedIds.has(mod.id)) return false;
    if (mod.conflictGroup && installedConflicts.has(mod.conflictGroup)) return false;

    // Special Aura / Stance slot rules
    if (kind === 'special') {
      if (group === 'warframe') return mod.slotKind === 'aura';
      if (mod.slotKind !== 'stance') return false;
      if (wpn?.stanceTag) {
        return Array.isArray(mod.compatibilityTags) && mod.compatibilityTags.includes(wpn.stanceTag);
      }
      return true;
    }

    if (mod.slotKind === 'aura' || mod.slotKind === 'stance') return false;

    // Exilus slot rule
    if (kind === 'exilus' && !mod.isExilus) return false;

    // Official compatibleItems exact uniqueName whitelist
    if (Array.isArray(mod.compatibleItems) && mod.compatibleItems.length > 0) {
      if (!target?.id || !mod.compatibleItems.includes(target.id)) return false;
    }

    // Specific Warframe / Weapon lock (e.g., Zephyr, Rubico, Ack & Brunt)
    if (!this._matchesSpecificCompat(mod, target)) return false;

    // Warframe no-shield incompatibility check (Inaros / Nidus / Kullervo)
    if (group === 'warframe' && target?.stats?.shield === 0) {
      if (Array.isArray(mod.incompatibilityTags) && mod.incompatibilityTags.includes('SANDMAN')) {
        return false;
      }
      if (SHIELD_ONLY_MOD_IDS.has(mod.id)) {
        return false;
      }
    }

    // Warframe no-energy incompatibility check (Hildryn / Lavos)
    if (group === 'warframe' && target?.stats?.power === 0) {
      if (ENERGY_ONLY_MOD_IDS.has(mod.id)) {
        return false;
      }
    }

    // Weapon official compatibilityTags & incompatibilityTags checks
    if (wpn) {
      if (Array.isArray(mod.incompatibilityTags) && mod.incompatibilityTags.length > 0 && wpnTags.size > 0) {
        for (const badTag of mod.incompatibilityTags) {
          if (wpnTags.has(badTag)) return false;
        }
      }

      if (Array.isArray(mod.compatibilityTags) && mod.compatibilityTags.length > 0) {
        // Mod requires at least one of its official compatibilityTags to be present on this weapon
        // (e.g., BEAM, SEMI_AUTO, PROJECTILE, THROWN, SNIPER_AMMO, LAUNCHER_AMMO, DUAL_DAGGERS_STANCE, etc.)
        const matched = mod.compatibilityTags.some((reqTag) => wpnTags.has(reqTag));
        if (!matched) return false;
      }

      const wpnTypeEn = (wpn.typeEn || '').toLowerCase();
      const isShotgun = wpnTypeEn.includes('shotgun');
      const isSniper = wpnTypeEn.includes('sniper');
      const isBow = wpnTypeEn === 'bow' || wpnTypeEn === 'crossbow';
      const isTome = wpnTypeEn === 'tome' || (wpn.id || '').includes('Grimoire');

      if (group === 'primary') {
        if (mod.compatTag === 'shotgun' && !isShotgun) return false;
        if (mod.compatTag === 'rifle' && isShotgun) return false;
        if (mod.compatTag === 'sniper' && !isSniper) return false;
        if (mod.compatTag === 'bow' && !isBow) return false;
      } else if (group === 'secondary') {
        if (mod.compatTag === 'tome' && !isTome) return false;
      } else if (group === 'melee') {
        if (mod.compatTag === 'glaive' && wpn.stanceTag !== 'GLAIVES_STANCE') return false;
        if (mod.compatTag === 'dagger' && wpn.stanceTag !== 'DAGGERS_STANCE') return false;
      }
    }

    return true;
  }

  /**
   * Preserves #builder-picker-grid scrollTop unless resetScroll=true so clicking a card NEVER jumps upward (#12)!
   */
  renderPickerGrid({ resetScroll = false } = {}) {
    const savedScrollTop = resetScroll ? 0 : this.pickerGridEl.scrollTop;
    const q = (this.pickerSearchEl?.value || '').trim().toLowerCase();
    const group = this.getCompatibleSlotGroup();
    const { kind, index } = this.activePicker;

    // Arcane Picker
    if (kind === 'arcane') {
      this.pickerTitleEl.textContent = `挑選相容賦能（槽位 ${index + 1}）`;
      const installedArcs = new Set(this.state.arcanes.filter(Boolean).map((a) => a.arcaneId));
      const list = Object.values(this.arcanes)
        .filter((a) => a.slotGroup === group && !installedArcs.has(a.id))
        .filter((a) => !q || a.nameTc.toLowerCase().includes(q) || a.nameEn.toLowerCase().includes(q) || a.statsMaxTc.join(' ').toLowerCase().includes(q))
        .sort((a, b) => a.nameTc.localeCompare(b.nameTc, 'zh-Hant'));

      if (list.length === 0) {
        this.pickerGridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px;">無符合條件的可裝備賦能</div>`;
        return;
      }

      const frag = document.createDocumentFragment();
      list.slice(0, 80).forEach((arc) => {
        const card = createArcaneCardElement(arc, {
          onClick: () => {
            this.state.arcanes[index] = { arcaneId: arc.id, rank: arc.maxRank };
            this.renderAll();
          },
        });
        frag.appendChild(card);
      });
      this.pickerGridEl.replaceChildren(frag);
      this.pickerGridEl.scrollTop = savedScrollTop;
      return;
    }

    // MOD Picker
    const target = this.getTargetRecord();
    const wpn = this.state.targetType === 'weapon' ? target : null;
    const wpnTags = new Set(wpn?.compatibilityTags || []);
    if (wpn?.stanceTag) wpnTags.add(wpn.stanceTag);

    const slotLabel =
      kind === 'special'
        ? group === 'warframe'
          ? '光環 MOD'
          : wpn?.typeTc
          ? `架式 MOD（${wpn.typeTc}）`
          : '架式 MOD'
        : kind === 'exilus'
        ? '特殊功能 MOD'
        : `一般 MOD（槽位 ${index + 1}）`;
    this.pickerTitleEl.textContent = `挑選可裝備 ${slotLabel}`;

    const { ids: installedIds, conflictGroups: installedConflicts } = this.getInstalledModIdsAndConflicts();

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

    const filtered = Object.values(this.mods)
      .filter((m) =>
        this._isModEquippable(m, { group, kind, target, wpn, wpnTags, installedIds, installedConflicts })
      )
      .filter((m) => {
        if (!q) return true;
        return (
          m.nameTc.toLowerCase().includes(q) ||
          m.nameEn.toLowerCase().includes(q) ||
          (m.compatNameTc || '').toLowerCase().includes(q) ||
          m.statsMaxTc.join(' ').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const sr = (styleOrder[a.cardStyle] || 99) - (styleOrder[b.cardStyle] || 99);
        if (sr !== 0) return sr;
        return a.nameTc.localeCompare(b.nameTc, 'zh-Hant');
      });

    if (filtered.length === 0) {
      this.pickerGridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px;">找不到符合條件的可裝備 MOD</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.slice(0, 120).forEach((mod) => {
      const card = createModCardElement(mod, {
        rank: mod.maxRank,
        compact: true,
        onClick: () => {
          const payload = { modId: mod.id, rank: mod.maxRank };
          if (kind === 'special') this.state.slots.special = payload;
          else if (kind === 'exilus') this.state.slots.exilus = payload;
          else {
            this.state.slots.main[index] = payload;
            const nextEmpty = this.state.slots.main.findIndex((s) => !s);
            if (nextEmpty >= 0) this.activePicker = { kind: 'main', index: nextEmpty };
          }
          this.renderAll();
        },
      });
      frag.appendChild(card);
    });

    this.pickerGridEl.replaceChildren(frag);
    this.pickerGridEl.scrollTop = savedScrollTop;
  }

  exportPureIdPayload() {
    return {
      v: 1,
      t: this.state.targetType,
      id: this.state.targetId,
      p: this.state.potato ? 1 : 0,
      f: this.state.overlevelForma || 0,
      pol: this.state.slotPolarities,
      s: this.state.slots,
      a: this.state.arcanes,
      title: this.state.title || '',
      notes: this.state.notes || '',
    };
  }

  applyImportedBuild(payload) {
    if (!payload?.id || !payload?.t) return;
    this.state.targetType = payload.t === 'weapon' ? 'weapon' : 'warframe';
    this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b.dataset.btype === this.state.targetType));
    this.populateTargetSelect();
    this.state.targetId = payload.id;
    this.syncTargetInputLabel();

    const builtIn = this._extractBuiltInPolarities(this.state.targetType, payload.id);
    this.builtInPolarities = {
      special: builtIn.special,
      exilus: builtIn.exilus,
      main: [...builtIn.main],
    };

    const target = this.getTargetRecord();
    this.state.potato = Boolean(payload.p);
    this.state.overlevelForma =
      typeof payload.f === 'number'
        ? Math.max(0, Math.min(5, payload.f))
        : target?.maxLevelCap > 30
        ? 5
        : 0;
    this.state.slotPolarities = payload.pol || { special: 'none', exilus: 'none', main: Array(8).fill('none') };
    this.state.slots = payload.s || { special: null, exilus: null, main: Array(8).fill(null) };
    this.state.arcanes = payload.a || [null, null];
    this.state.title = payload.title || '';
    this.state.notes = payload.notes || '';
    if (this.titleInputEl) this.titleInputEl.value = this.state.title;
    if (this.notesInputEl) this.notesInputEl.value = this.state.notes;
    this.renderAll({ resetPickerScroll: true });
  }

  copyShareLink() {
    try {
      const jsonStr = JSON.stringify(this.exportPureIdPayload());
      const bytes = new TextEncoder().encode(jsonStr);
      let bin = '';
      bytes.forEach((b) => (bin += String.fromCharCode(b)));
      const encoded = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      const url = `${window.location.origin}${window.location.pathname}#build=${encoded}`;
      history.replaceState(null, '', `#build=${encoded}`);
      navigator.clipboard?.writeText(url);
      this.onToast?.('已複製純 ID 配置分享連結！朋友打開網址即可還原完整配卡');
    } catch (err) {
      console.error(err);
      this.onToast?.('產生分享連結失敗');
    }
  }

  static decodeBuildHash(encoded) {
    try {
      const pad = encoded.replace(/-/g, '+').replace(/_/g, '/');
      const bin = atob(pad);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return null;
    }
  }
}
