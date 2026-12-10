import { dataStore } from '../core/data-store.js';
import {
  POLARITY_CYCLE,
  POLARITY_LABELS,
  getPolaritySvg,
  computeEffectiveDrain,
  createModCardElement,
  createArcaneCardElement,
} from './mod-card.js';

/**
 * Interactive Warframe & Weapon Build Simulator (Step 1 — Pure-ID Architecture)
 * - Supports ALL Warframes (Aura + Exilus + 8 Main Slots + 2 Arcanes)
 *   and ALL Weapons (Stance for Melee + Exilus + 8 Main Slots + 1 Arcane)
 * - Live capacity math with Orokin Reactor/Catalyst (x2), Aura/Stance bonus, and per-slot Forma polarities
 * - 100% Traditional Chinese dynamic MOD cards
 * - Exports Pure-ID shareable URL (#build=<base64>) — ready for Step 2 Firebase public build sharing!
 */
export class BuildSimulatorView {
  constructor({ onInspectEntity, onToast }) {
    this.onInspectEntity = onInspectEntity;
    this.onToast = onToast;

    this.backdropEl = document.getElementById('builder-backdrop');
    this.targetSelectEl = document.getElementById('builder-target-select');
    this.targetTypeTabs = document.querySelectorAll('#builder-type-tabs .filter-tab');
    this.capacityTextEl = document.getElementById('builder-capacity-text');
    this.capacityFillEl = document.getElementById('builder-capacity-fill');
    this.potatoBtn = document.getElementById('btn-builder-potato');
    this.topSlotsEl = document.getElementById('builder-top-slots');
    this.mainSlotsEl = document.getElementById('builder-main-slots');
    this.pickerTitleEl = document.getElementById('builder-picker-title');
    this.pickerSearchEl = document.getElementById('builder-picker-search');
    this.pickerGridEl = document.getElementById('builder-picker-grid');
    this.titleInputEl = document.getElementById('builder-build-title');
    this.notesInputEl = document.getElementById('builder-build-notes');

    this.loaded = false;
    this.warframes = {};
    this.weapons = {};
    this.mods = {};
    this.arcanes = {};

    // Current pure-ID build state
    this.state = {
      targetType: 'warframe', // 'warframe' | 'weapon'
      targetId: null,
      potato: true, // Orokin Reactor / Catalyst installed (60 base capacity)
      slotPolarities: {
        special: 'none', // aura or stance
        exilus: 'none',
        main: Array(8).fill('none'),
      },
      slots: {
        special: null, // { modId, rank }
        exilus: null,
        main: Array(8).fill(null),
      },
      arcanes: [null, null], // { arcaneId, rank }
      title: '',
      notes: '',
    };

    // Active slot selected for picking a Mod/Arcane
    this.activePicker = { kind: 'main', index: 0 };

    this.bindEvents();
  }

  bindEvents() {
    document.getElementById('btn-close-builder')?.addEventListener('click', () => this.close());
    this.backdropEl?.addEventListener('click', (e) => {
      if (e.target === this.backdropEl) this.close();
    });

    this.targetTypeTabs.forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextType = btn.dataset.btype;
        if (nextType === this.state.targetType) return;
        this.state.targetType = nextType;
        this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b === btn));
        this.populateTargetSelect();
        this.selectTarget(this.targetSelectEl.value);
      });
    });

    this.targetSelectEl?.addEventListener('change', () => {
      this.selectTarget(this.targetSelectEl.value);
    });

    this.potatoBtn?.addEventListener('click', () => {
      this.state.potato = !this.state.potato;
      this.renderAll();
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

    this.pickerSearchEl?.addEventListener('input', () => this.renderPickerGrid());
    this.titleInputEl?.addEventListener('input', () => { this.state.title = this.titleInputEl.value; });
    this.notesInputEl?.addEventListener('input', () => { this.state.notes = this.notesInputEl.value; });
  }

  isOpen() {
    return Boolean(this.backdropEl?.classList.contains('open'));
  }

  close() {
    this.backdropEl?.classList.remove('open');
    this.backdropEl?.setAttribute('aria-hidden', 'true');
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
    this.backdropEl.classList.add('open');
    this.backdropEl.setAttribute('aria-hidden', 'false');
    this.pickerGridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--wf-cyan);padding:32px;">載入 MOD 與賦能資料庫中...</div>`;

    await this.ensureLoaded();

    if (importedBuild) {
      this.applyImportedBuild(importedBuild);
    } else if (targetType && targetId) {
      this.state.targetType = targetType;
      this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b.dataset.btype === targetType));
      this.populateTargetSelect();
      this.targetSelectEl.value = targetId;
      this.selectTarget(targetId);
    } else if (targetType && targetType !== this.state.targetType) {
      this.state.targetType = targetType;
      this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b.dataset.btype === targetType));
      this.populateTargetSelect();
      const firstId = this.targetSelectEl.value;
      if (firstId) this.selectTarget(firstId);
    } else if (!this.state.targetId) {
      this.state.targetType = targetType || 'warframe';
      this.targetTypeTabs.forEach((b) => b.classList.toggle('active', b.dataset.btype === this.state.targetType));
      this.populateTargetSelect();
      const defaultId =
        this.state.targetType === 'warframe' && this.warframes['/Lotus/Powersuits/Volt/VoltPrime']
          ? '/Lotus/Powersuits/Volt/VoltPrime'
          : this.targetSelectEl.value;
      this.targetSelectEl.value = defaultId;
      this.selectTarget(defaultId);
    } else {
      this.renderAll();
    }
  }

  populateTargetSelect() {
    const map = this.state.targetType === 'warframe' ? this.warframes : this.weapons;
    const list = Object.values(map).sort((a, b) => (a.nameEn || '').localeCompare(b.nameEn || ''));
    this.targetSelectEl.innerHTML = list
      .map((item) => `<option value="${item.id}">${item.nameTc}${item.nameTc !== item.nameEn ? ` (${item.nameEn})` : ''}</option>`)
      .join('');
  }

  selectTarget(targetId) {
    this.state.targetId = targetId;
    this.state.slots = { special: null, exilus: null, main: Array(8).fill(null) };
    this.state.arcanes = [null, null];

    // Pre-populate built-in polarities from official Warframe data!
    const pols = Array(8).fill('none');
    let specialPol = 'none';
    if (this.state.targetType === 'warframe') {
      const wf = this.warframes[targetId];
      if (wf?.aura) specialPol = wf.aura.toLowerCase();
      if (Array.isArray(wf?.polarities)) {
        wf.polarities.slice(0, 8).forEach((p, idx) => {
          pols[idx] = (p || 'none').toLowerCase();
        });
      }
    }

    this.state.slotPolarities = { special: specialPol, exilus: 'none', main: pols };
    this.activePicker = { kind: 'main', index: 0 };
    this.renderAll();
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

  computeCapacitySummary() {
    const baseCap = this.state.potato ? 60 : 30;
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
    return { used, total, remaining: total - used, bonus };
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

    this.renderAll();
  }

  renderAll() {
    this.renderCapacityBar();
    this.renderSlots();
    this.renderPickerGrid();
  }

  renderCapacityBar() {
    const { used, total, remaining } = this.computeCapacitySummary();
    const isOver = remaining < 0;
    this.capacityTextEl.innerHTML = isOver
      ? `<span style="color:#f87171;font-weight:700;">容量超載 ${used} / ${total}（剩餘 ${remaining}）</span>`
      : `剩餘容量 <strong style="color:#6ee7f9;">${remaining}</strong>（已用 ${used} / ${total}）`;
    const pct = Math.min(100, Math.round((used / Math.max(total, 1)) * 100));
    this.capacityFillEl.style.width = `${pct}%`;
    this.capacityFillEl.classList.toggle('over-cap', isOver);

    this.potatoBtn.classList.toggle('active', this.state.potato);
    this.potatoBtn.textContent = this.state.potato ? '⚡ 已裝反應爐／催化劑 (60)' : '未裝反應爐／催化劑 (30)';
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
          this.close();
          this.onInspectEntity?.(`mod:${m.id}`);
        },
      });
      body.appendChild(card);
    } else {
      body.innerHTML = `<div class="builder-slot-empty"><span>＋</span><small>點此挑選 ${title}</small></div>`;
    }

    wrap.appendChild(body);
    wrap.addEventListener('click', () => {
      this.activePicker = { kind, index };
      this.renderSlots();
      this.renderPickerGrid();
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
          this.close();
          this.onInspectEntity?.(`arcane:${a.id}`);
        },
      });
      body.appendChild(card);
    } else {
      body.innerHTML = `<div class="builder-slot-empty"><span>✦</span><small>點此挑選賦能</small></div>`;
    }

    wrap.appendChild(body);
    wrap.addEventListener('click', () => {
      this.activePicker = { kind: 'arcane', index };
      this.renderSlots();
      this.renderPickerGrid();
    });
    return wrap;
  }

  renderSlots() {
    this.topSlotsEl.innerHTML = '';
    this.mainSlotsEl.innerHTML = '';

    const group = this.getCompatibleSlotGroup();

    // Top special slots: Aura (Warframe) or Stance (Melee), plus Exilus, plus Arcane(s)
    if (group === 'warframe') {
      this.topSlotsEl.appendChild(
        this._createSlotContainer({
          title: '光環 MOD',
          kind: 'special',
          polarity: this.state.slotPolarities.special,
          isBonus: true,
          installed: this.state.slots.special,
        })
      );
    } else if (group === 'melee') {
      this.topSlotsEl.appendChild(
        this._createSlotContainer({
          title: '架式 MOD',
          kind: 'special',
          polarity: this.state.slotPolarities.special,
          isBonus: true,
          installed: this.state.slots.special,
        })
      );
    }

    this.topSlotsEl.appendChild(
      this._createSlotContainer({
        title: '特殊功能槽',
        kind: 'exilus',
        polarity: this.state.slotPolarities.exilus,
        isBonus: false,
        installed: this.state.slots.exilus,
      })
    );

    this.topSlotsEl.appendChild(this._createArcaneSlot(0));
    if (group === 'warframe') {
      this.topSlotsEl.appendChild(this._createArcaneSlot(1));
    }

    // 8 Main Mod Slots (2x4 Grid)
    for (let i = 0; i < 8; i++) {
      this.mainSlotsEl.appendChild(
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
  }

  getInstalledModIds() {
    const ids = new Set();
    if (this.state.slots.special) ids.add(this.state.slots.special.modId);
    if (this.state.slots.exilus) ids.add(this.state.slots.exilus.modId);
    this.state.slots.main.forEach((s) => s && ids.add(s.modId));
    return ids;
  }

  renderPickerGrid() {
    const q = (this.pickerSearchEl?.value || '').trim().toLowerCase();
    const group = this.getCompatibleSlotGroup();
    const { kind, index } = this.activePicker;
    this.pickerGridEl.innerHTML = '';

    // Arcane Picker
    if (kind === 'arcane') {
      this.pickerTitleEl.textContent = `挑選賦能（槽位 ${index + 1}）`;
      const installedArcs = new Set(this.state.arcanes.filter(Boolean).map((a) => a.arcaneId));
      const list = Object.values(this.arcanes)
        .filter((a) => a.slotGroup === group)
        .filter((a) => !q || a.nameTc.toLowerCase().includes(q) || a.nameEn.toLowerCase().includes(q) || a.statsMaxTc.join(' ').toLowerCase().includes(q))
        .sort((a, b) => a.nameTc.localeCompare(b.nameTc, 'zh-Hant'));

      if (list.length === 0) {
        this.pickerGridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px;">無符合條件的相容賦能</div>`;
        return;
      }

      const frag = document.createDocumentFragment();
      list.slice(0, 80).forEach((arc) => {
        const card = createArcaneCardElement(arc, {
          onClick: () => {
            if (installedArcs.has(arc.id)) {
              this.onToast?.(`「${arc.nameTc}」已安裝於其他賦能槽`);
              return;
            }
            this.state.arcanes[index] = { arcaneId: arc.id, rank: arc.maxRank };
            this.renderAll();
          },
        });
        if (installedArcs.has(arc.id)) card.classList.add('already-installed');
        frag.appendChild(card);
      });
      this.pickerGridEl.appendChild(frag);
      return;
    }

    // MOD Picker
    const slotLabel =
      kind === 'special'
        ? group === 'warframe'
          ? '光環 MOD'
          : '架式 MOD'
        : kind === 'exilus'
        ? '特殊功能 MOD'
        : `一般 MOD（槽位 ${index + 1}）`;
    this.pickerTitleEl.textContent = `挑選相容 ${slotLabel}`;

    const installedIds = this.getInstalledModIds();
    const wpn = this.state.targetType === 'weapon' ? this.weapons[this.state.targetId] : null;
    const isShotgun = wpn?.typeEn?.toLowerCase().includes('shotgun');

    const filtered = Object.values(this.mods)
      .filter((m) => {
        if (m.slotGroup !== group) return false;
        if (kind === 'special') {
          return group === 'warframe' ? m.slotKind === 'aura' : m.slotKind === 'stance';
        }
        if (m.slotKind === 'aura' || m.slotKind === 'stance') return false;
        if (kind === 'exilus' && !m.isExilus) return false;
        if (group === 'primary') {
          if (isShotgun && m.compatTag === 'rifle') return false;
          if (!isShotgun && m.compatTag === 'shotgun') return false;
        }
        return true;
      })
      .filter((m) => {
        if (!q) return true;
        return (
          m.nameTc.toLowerCase().includes(q) ||
          m.nameEn.toLowerCase().includes(q) ||
          m.statsMaxTc.join(' ').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const rarityRank = { legendary: 1, rare: 2, uncommon: 3, common: 4 };
        const rr = (rarityRank[a.rarityId] || 5) - (rarityRank[b.rarityId] || 5);
        if (rr !== 0) return rr;
        return a.nameTc.localeCompare(b.nameTc, 'zh-Hant');
      });

    if (filtered.length === 0) {
      this.pickerGridEl.innerHTML = `<div style="grid-column:1/-1;text-align:center;color:var(--text-muted);padding:24px;">找不到符合條件的相容 MOD</div>`;
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.slice(0, 90).forEach((mod) => {
      const card = createModCardElement(mod, {
        rank: mod.maxRank,
        compact: true,
        onClick: () => {
          if (installedIds.has(mod.id)) {
            this.onToast?.(`「${mod.nameTc}」已安裝於配置中`);
            return;
          }
          const payload = { modId: mod.id, rank: mod.maxRank };
          if (kind === 'special') this.state.slots.special = payload;
          else if (kind === 'exilus') this.state.slots.exilus = payload;
          else {
            this.state.slots.main[index] = payload;
            // Auto-advance to next empty main slot for silky fast building!
            const nextEmpty = this.state.slots.main.findIndex((s) => !s);
            if (nextEmpty >= 0) this.activePicker = { kind: 'main', index: nextEmpty };
          }
          this.renderAll();
        },
      });
      if (installedIds.has(mod.id)) card.classList.add('already-installed');
      frag.appendChild(card);
    });
    this.pickerGridEl.appendChild(frag);
  }

  exportPureIdPayload() {
    return {
      v: 1,
      t: this.state.targetType,
      id: this.state.targetId,
      p: this.state.potato ? 1 : 0,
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
    this.targetSelectEl.value = payload.id;
    this.state.targetId = payload.id;
    this.state.potato = Boolean(payload.p);
    this.state.slotPolarities = payload.pol || { special: 'none', exilus: 'none', main: Array(8).fill('none') };
    this.state.slots = payload.s || { special: null, exilus: null, main: Array(8).fill(null) };
    this.state.arcanes = payload.a || [null, null];
    this.state.title = payload.title || '';
    this.state.notes = payload.notes || '';
    if (this.titleInputEl) this.titleInputEl.value = this.state.title;
    if (this.notesInputEl) this.notesInputEl.value = this.state.notes;
    this.renderAll();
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
