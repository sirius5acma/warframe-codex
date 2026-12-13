import { dataStore, ENTITY_TYPE_LABELS } from '../core/data-store.js?v=20261213-p2';
import { InspectorView } from './inspector.js?v=20261213-p3';

const TYPE_COLORS = {
  warframe: 'var(--type-warframe)',
  weapon: 'var(--type-weapon)',
  mod: 'var(--type-mod)',
  arcane: 'var(--type-arcane)',
  enemy: 'var(--type-enemy)',
  relic: 'var(--type-relic)',
  component: 'var(--type-component)',
  resource: 'var(--type-resource)',
  node: 'var(--type-node)',
  planet: 'var(--type-planet)',
  builder: 'var(--wf-gold-bright)',
};

/**
 * Unified Floating HUD Multi-Window Manager + Bottom Capsule Dock
 * - Supports multiple parallel Entity Inspector windows (each with its own history stack & InspectorView)
 * - Supports a floating, draggable, resizable, minimizable Build Simulator window (#09)
 * - Strictly decouples Titlebar Drag/Resize/Minimize/Close/Dock-Restore from Background Stage Switching
 * - Responsive Two-Tier Smart Window Cap (MAX_VISIBLE auto-minimizes to capsule; MAX_TOTAL prunes oldest capsule)
 */
export class FloatingWindowManager {
  constructor({
    windowsLayerEl,
    dockEl,
    dockItemsEl,
    dockCapBadgeEl,
    btnRestoreRecentEl,
    btnCascadeEl,
    btnCollapseAllDockEl,
    builderContentEl,
    isDrawerOpen,
    onSyncStage,
    onFlyToPlanet,
    onFlyToNode,
    onToggleNodeCleared,
    onDeleteCustomNode,
    onOpenAddNodeModal,
    onOpenBuilder,
    onBuilderClose,
    onToast,
  }) {
    this.windowsLayerEl = windowsLayerEl;
    this.dockEl = dockEl;
    this.dockItemsEl = dockItemsEl;
    this.dockCapBadgeEl = dockCapBadgeEl;
    this.btnRestoreRecentEl = btnRestoreRecentEl;
    this.btnCascadeEl = btnCascadeEl;
    this.btnCollapseAllDockEl = btnCollapseAllDockEl;
    this.builderContentEl = builderContentEl;

    this.isDrawerOpen = isDrawerOpen || (() => false);
    this.onSyncStage = onSyncStage;
    this.onFlyToPlanet = onFlyToPlanet;
    this.onFlyToNode = onFlyToNode;
    this.onToggleNodeCleared = onToggleNodeCleared;
    this.onDeleteCustomNode = onDeleteCustomNode;
    this.onOpenAddNodeModal = onOpenAddNodeModal;
    this.onOpenBuilder = onOpenBuilder;
    this.onBuilderClose = onBuilderClose;
    this.onToast = onToast;

    this.windows = new Map(); // winId -> winRecord
    this.activeWinId = null;
    this.zCounter = 60;
    this.seq = 1;
    this.builderWinId = null;

    this.bindDockControls();
    window.addEventListener('resize', () => this.handleViewportResize());
    this.renderDock();
  }

  getLimits() {
    const w = window.innerWidth;
    if (w >= 2000) return { maxVisible: 5, maxTotal: 12 };
    if (w >= 1200) return { maxVisible: 4, maxTotal: 10 };
    if (w >= 768) return { maxVisible: 2, maxTotal: 8 };
    return { maxVisible: 1, maxTotal: 6 };
  }

  getWorkspaceInsets() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const railW = vw < 768 ? 0 : Math.min(70, Math.max(58, vw * 0.042));
    const drawerW = vw >= 960 && this.isDrawerOpen() ? Math.min(430, Math.max(336, vw * 0.24)) : 0;
    const topSafe = vw < 768 ? 112 : 74;
    const bottomSafe = 60;
    return {
      left: railW + drawerW + 14,
      right: vw - 14,
      top: topSafe,
      bottom: vh - bottomSafe,
      vw,
      vh,
      railW,
    };
  }

  getDefaultEntitySize() {
    const { vw, vh } = this.getWorkspaceInsets();
    if (vw < 768) {
      return {
        w: Math.max(290, vw - 20),
        h: Math.max(340, vh - 178),
      };
    }
    return {
      w: Math.round(Math.min(460, Math.max(376, vw * 0.285))),
      h: Math.round(Math.min(680, Math.max(460, vh * 0.69))),
    };
  }

  getDefaultBuilderSize() {
    const { vw, vh, railW } = this.getWorkspaceInsets();
    if (vw < 768) {
      return {
        w: Math.max(300, vw - 16),
        h: Math.max(420, vh - 168),
      };
    }
    const maxAvailW = vw - railW - 36;
    return {
      w: Math.round(Math.min(1200, maxAvailW * 0.9, vw * 0.84)),
      h: Math.round(Math.min(820, Math.max(540, vh * 0.8))),
    };
  }

  computeStaggeredPosition(w, h, { preferCenter = false } = {}) {
    const insets = this.getWorkspaceInsets();
    if (insets.vw < 768) {
      return {
        x: Math.max(8, Math.round((insets.vw - w) / 2)),
        y: Math.max(insets.top, 108),
      };
    }

    if (preferCenter) {
      const availW = insets.vw - insets.railW - 28;
      const x = Math.max(insets.railW + 14, Math.round(insets.railW + 14 + (availW - w) / 2));
      const y = Math.max(insets.top, Math.round(insets.top + (insets.bottom - insets.top - h) / 2));
      return { x, y };
    }

    const visibleCount = Array.from(this.windows.values()).filter((x) => !x.minimized).length;
    const stepX = 34;
    const stepY = 28;
    const maxLeft = Math.max(insets.left, insets.right - w);
    const maxTop = Math.max(insets.top, insets.bottom - h);

    // Anchor first window cleanly toward right side so center 3D/Graph stays unobstructed!
    let baseX = Math.max(insets.left, insets.right - w - 12);
    if (visibleCount > 0) {
      baseX = Math.max(insets.left, Math.min(maxLeft, baseX - (visibleCount % 4) * stepX));
    }
    const y = Math.min(maxTop, insets.top + 8 + (visibleCount % 4) * stepY);
    return { x: Math.round(baseX), y: Math.round(y) };
  }

  getWindowLabel(win) {
    if (win.kind === 'builder') {
      return win.customTitle || '浮動配卡模擬器';
    }
    const ent = dataStore.getEntity(win.entityKey);
    return ent?.nameTc || '星系物件';
  }

  enforceVisibleLimit(keepWinId = null) {
    const { maxVisible } = this.getLimits();
    const visible = Array.from(this.windows.values())
      .filter((w) => !w.minimized && w.winId !== keepWinId)
      .sort((a, b) => (a.lastUsedAt || 0) - (b.lastUsedAt || 0));

    while (visible.length >= maxVisible) {
      const oldest = visible.shift();
      if (!oldest) break;
      oldest.minimized = true;
      oldest.el.classList.add('is-minimized');
      oldest.el.classList.remove('active');
      if (this.activeWinId === oldest.winId) this.activeWinId = null;
      this.onToast?.(`已達同時展開上限 (${maxVisible})：自動將「${this.getWindowLabel(oldest)}」收合至下方膠囊`);
    }
  }

  enforceTotalLimit() {
    const { maxTotal } = this.getLimits();
    while (this.windows.size >= maxTotal) {
      const candidates = Array.from(this.windows.values())
        .filter((w) => w.kind !== 'builder') // never auto-prune user's active build work if entity windows exist
        .sort((a, b) => {
          if (a.minimized !== b.minimized) return a.minimized ? -1 : 1;
          return (a.lastUsedAt || 0) - (b.lastUsedAt || 0);
        });
      const victim = candidates[0];
      if (!victim) break;
      this.closeWindow(victim.winId, { silentDock: true });
      this.onToast?.(`已達視窗上限 (${maxTotal})：自動釋放最久未用的「${this.getWindowLabel(victim)}」`);
    }
  }

  /**
   * Open an entity in a floating HUD window.
   * - If a window already shows this exact entityKey, restore/focus & pulse it!
   * - Otherwise create a new staggered floating window with its own InspectorView & history stack.
   */
  async openEntityWindow(entityKey, { activeNodeId = null, syncStage = true } = {}) {
    const entity = dataStore.getEntity(entityKey);
    if (!entity) return null;

    // Check if an existing window already displays this entity
    for (const win of this.windows.values()) {
      if (win.kind === 'entity' && win.entityKey === entityKey) {
        this.focusWindow(win.winId, { syncStage });
        if (activeNodeId) {
          await win.inspector.showEntity(entityKey, { activeNodeId });
        }
        this._pulseWindow(win);
        return win;
      }
    }

    this.enforceTotalLimit();
    this.enforceVisibleLimit(null);

    const { w, h } = this.getDefaultEntitySize();
    const pos = this.computeStaggeredPosition(w, h);
    const winId = `win-${this.seq++}`;

    const el = document.createElement('section');
    el.className = 'hud-window hud-window-entity';
    el.dataset.winId = winId;
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;

    el.innerHTML = `
      <div class="hud-win-header" title="按住拖曳移動視窗（拖曳／收合／關閉不會切換背景關聯圖）">
        <div class="hud-win-heading">
          <button type="button" class="win-ctrl-btn win-back hidden" title="返回此視窗上一個物件" aria-label="返回上一物件">←</button>
          <div class="inspector-emblem win-emblem"></div>
          <div class="hud-win-titles">
            <div class="inspector-kicker win-kicker">ENTITY</div>
            <h2 class="inspector-title win-title">載入中...</h2>
          </div>
        </div>
        <div class="hud-win-actions">
          <button type="button" class="win-ctrl-btn win-min" title="縮小成下方膠囊（保留進度，不切換背景）" aria-label="最小化視窗">−</button>
          <button type="button" class="win-ctrl-btn win-close" title="關閉視窗（不切換背景）" aria-label="關閉視窗">✕</button>
        </div>
      </div>
      <div class="hud-win-body inspector-body"></div>
      <div class="hud-win-footer inspector-footer"></div>
      <div class="hud-resize-handle" title="拖曳右下角調整視窗大小"></div>
    `;

    const win = {
      winId,
      kind: 'entity',
      entityKey,
      history: [],
      minimized: false,
      lastUsedAt: Date.now(),
      x: pos.x,
      y: pos.y,
      w,
      h,
      z: ++this.zCounter,
      el,
      inspector: null,
    };

    const inspector = new InspectorView({
      panelEl: el,
      emblemEl: el.querySelector('.win-emblem'),
      kickerEl: el.querySelector('.win-kicker'),
      titleEl: el.querySelector('.win-title'),
      bodyEl: el.querySelector('.hud-win-body'),
      footerEl: el.querySelector('.hud-win-footer'),
      onNavigateEntity: (nextKey) => {
        this.navigateInsideWindow(winId, nextKey);
      },
      onSplitEntity: (splitKey) => {
        this.openEntityWindow(splitKey, { syncStage: true });
      },
      onFlyToPlanet: (planetId, switchTo3D = true) => {
        this.onFlyToPlanet?.(planetId, switchTo3D);
      },
      onFlyToNode: (nodeId, switchTo3D = false) => {
        this.onFlyToNode?.(nodeId, switchTo3D);
      },
      onToggleNodeCleared: (planetId, nodeId) => {
        this.onToggleNodeCleared?.(planetId, nodeId);
      },
      onDeleteCustomNode: (planetId, nodeId) => {
        this.onDeleteCustomNode?.(planetId, nodeId);
      },
      onOpenAddNodeModal: (planetId) => {
        this.onOpenAddNodeModal?.(planetId);
      },
      onOpenBuilder: (targetType, targetId) => {
        this.onOpenBuilder?.(targetType, targetId);
      },
      onRendered: () => {
        this.renderDock();
      },
    });
    win.inspector = inspector;

    this.windows.set(winId, win);
    this.windowsLayerEl.appendChild(el);
    this._wireWindowChrome(win);

    await inspector.showEntity(entityKey, { activeNodeId });
    this.focusWindow(winId, { syncStage });
    return win;
  }

  /**
   * Navigate to another entity in-place inside an existing window (pushes history for ← Back button).
   */
  async navigateInsideWindow(winId, nextKey, { pushHistory = true, activeNodeId = null } = {}) {
    const win = this.windows.get(winId);
    if (!win || win.kind !== 'entity') return;
    const entity = dataStore.getEntity(nextKey);
    if (!entity) return;

    if (pushHistory && win.entityKey && win.entityKey !== nextKey) {
      win.history.push(win.entityKey);
      if (win.history.length > 25) win.history.shift();
    }
    win.entityKey = nextKey;
    win.el.querySelector('.win-back')?.classList.toggle('hidden', win.history.length === 0);

    await win.inspector.showEntity(nextKey, { activeNodeId });
    this.focusWindow(winId, { syncStage: true });
  }

  /**
   * Open or restore the floating, resizable, minimizable Build Simulator window (#09).
   */
  openBuilderWindow({ title = '浮動配卡模擬器' } = {}) {
    if (this.builderWinId && this.windows.has(this.builderWinId)) {
      const existing = this.windows.get(this.builderWinId);
      if (title) this.updateBuilderTitle(title);
      this.focusWindow(this.builderWinId, { syncStage: false });
      this._pulseWindow(existing);
      return existing;
    }

    this.enforceVisibleLimit(null);

    const { w, h } = this.getDefaultBuilderSize();
    const pos = this.computeStaggeredPosition(w, h, { preferCenter: true });
    const winId = `win-builder-${this.seq++}`;
    this.builderWinId = winId;

    const el = document.createElement('section');
    el.className = 'hud-window hud-window-builder';
    el.dataset.winId = winId;
    el.style.left = `${pos.x}px`;
    el.style.top = `${pos.y}px`;
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;

    el.innerHTML = `
      <div class="hud-win-header builder-win-header" title="按住拖曳移動配卡模擬器 · 點 − 縮小成膠囊去查出處">
        <div class="hud-win-heading">
          <div class="inspector-emblem win-emblem" style="color:var(--wf-gold-bright);">🛠️</div>
          <div class="hud-win-titles">
            <div class="inspector-kicker">INTERACTIVE BUILD SIMULATOR // PURE-ID</div>
            <h2 class="inspector-title win-title">${title}</h2>
          </div>
        </div>
        <div class="hud-win-actions">
          <button type="button" class="win-ctrl-btn win-min" title="縮小成下方膠囊（保留目前配卡進度！）" aria-label="最小化配卡模擬器">−</button>
          <button type="button" class="win-ctrl-btn win-close" title="關閉配卡模擬器" aria-label="關閉配卡模擬器">✕</button>
        </div>
      </div>
      <div class="hud-win-body builder-win-body"></div>
      <div class="hud-resize-handle" title="拖曳右下角調整配卡視窗大小"></div>
    `;

    // Mount the live BuildSimulator DOM container cleanly inside this floating window
    const bodyHost = el.querySelector('.builder-win-body');
    if (this.builderContentEl) {
      this.builderContentEl.classList.remove('hidden');
      bodyHost.appendChild(this.builderContentEl);
    }

    const win = {
      winId,
      kind: 'builder',
      customTitle: title,
      minimized: false,
      lastUsedAt: Date.now(),
      x: pos.x,
      y: pos.y,
      w,
      h,
      z: ++this.zCounter,
      el,
    };

    this.windows.set(winId, win);
    this.windowsLayerEl.appendChild(el);
    this._wireWindowChrome(win);
    this.focusWindow(winId, { syncStage: false });
    return win;
  }

  updateBuilderTitle(title) {
    if (!this.builderWinId || !this.windows.has(this.builderWinId)) return;
    const win = this.windows.get(this.builderWinId);
    win.customTitle = title;
    const titleEl = win.el.querySelector('.win-title');
    if (titleEl) titleEl.textContent = title;
    this.renderDock();
  }

  isBuilderOpen() {
    if (!this.builderWinId || !this.windows.has(this.builderWinId)) return false;
    const win = this.windows.get(this.builderWinId);
    return !win.minimized;
  }

  /**
   * Brings a window to front (and restores it if minimized).
   * CRITICAL: syncStage defaults to FALSE so dragging titlebar, resizing, or restoring from dock
   * NEVER hijacks the background Link Graph or 3D Star Chart!
   */
  focusWindow(winId, { syncStage = false } = {}) {
    const win = this.windows.get(winId);
    if (!win) return;

    if (win.minimized) {
      this.enforceVisibleLimit(winId);
    }

    win.minimized = false;
    win.lastUsedAt = Date.now();
    win.z = ++this.zCounter;
    win.el.style.zIndex = String(win.z);
    win.el.classList.remove('is-minimized');
    this.activeWinId = winId;

    this.windows.forEach((other) => {
      other.el.classList.toggle('active', other.winId === winId);
    });

    if (syncStage && win.kind === 'entity' && win.entityKey) {
      this.onSyncStage?.(win.entityKey);
    }

    this.renderDock();
  }

  minimizeWindow(winId) {
    const win = this.windows.get(winId);
    if (!win) return;
    win.minimized = true;
    win.el.classList.add('is-minimized');
    win.el.classList.remove('active');
    if (this.activeWinId === winId) this.activeWinId = null;
    this.renderDock();
  }

  closeWindow(winId, { silentDock = false } = {}) {
    const win = this.windows.get(winId);
    if (!win) return;

    if (win.kind === 'builder') {
      // Detach & stash builder DOM safely so state & listeners stay intact for next reopen!
      const stash = document.getElementById('builder-stash');
      if (this.builderContentEl && stash) {
        this.builderContentEl.classList.add('hidden');
        stash.appendChild(this.builderContentEl);
      }
      this.builderWinId = null;
      this.onBuilderClose?.();
    }

    win.el.remove();
    this.windows.delete(winId);
    if (this.activeWinId === winId) this.activeWinId = null;
    if (!silentDock) this.renderDock();
  }

  collapseAll() {
    let changed = 0;
    this.windows.forEach((w) => {
      if (!w.minimized) {
        w.minimized = true;
        w.el.classList.add('is-minimized');
        w.el.classList.remove('active');
        changed++;
      }
    });
    this.activeWinId = null;
    this.renderDock();
    return changed;
  }

  restoreRecent() {
    const { maxVisible } = this.getLimits();
    const sorted = Array.from(this.windows.values()).sort((a, b) => (b.lastUsedAt || 0) - (a.lastUsedAt || 0));
    sorted.forEach((w, idx) => {
      const show = idx < maxVisible;
      w.minimized = !show;
      w.el.classList.toggle('is-minimized', !show);
      if (show) {
        w.z = ++this.zCounter;
        w.el.style.zIndex = String(w.z);
      }
    });
    if (sorted[0]) {
      this.activeWinId = sorted[0].winId;
      sorted.forEach((w) => w.el.classList.toggle('active', w.winId === this.activeWinId));
    }
    this.renderDock();
  }

  cascadeWindows() {
    const insets = this.getWorkspaceInsets();
    const visible = Array.from(this.windows.values())
      .filter((w) => !w.minimized)
      .sort((a, b) => a.z - b.z);
    visible.forEach((w, idx) => {
      const maxX = Math.max(insets.left, insets.right - w.w);
      const maxY = Math.max(insets.top, insets.bottom - w.h);
      const nextX = Math.min(maxX, insets.left + idx * 36);
      const nextY = Math.min(maxY, insets.top + 8 + idx * 30);
      w.x = Math.round(nextX);
      w.y = Math.round(nextY);
      w.el.style.left = `${w.x}px`;
      w.el.style.top = `${w.y}px`;
    });
  }

  async refreshEntityWindows(filterFn = null) {
    const tasks = [];
    for (const win of this.windows.values()) {
      if (win.kind !== 'entity' || !win.entityKey) continue;
      if (filterFn && !filterFn(win)) continue;
      tasks.push(win.inspector.showEntity(win.entityKey, { activeNodeId: win.inspector.activeNodeId }));
    }
    await Promise.all(tasks);
  }

  handleViewportResize() {
    const insets = this.getWorkspaceInsets();
    const { maxVisible } = this.getLimits();

    // Enforce responsive maxVisible when shrinking window width
    const visible = Array.from(this.windows.values())
      .filter((w) => !w.minimized)
      .sort((a, b) => (a.lastUsedAt || 0) - (b.lastUsedAt || 0));
    while (visible.length > maxVisible) {
      const oldest = visible.shift();
      if (!oldest) break;
      oldest.minimized = true;
      oldest.el.classList.add('is-minimized');
      oldest.el.classList.remove('active');
    }

    // Clamp all windows so none get stranded off-screen
    this.windows.forEach((w) => {
      const minW = w.kind === 'builder' ? Math.min(620, insets.vw - 16) : Math.min(310, insets.vw - 16);
      const maxW = Math.max(minW, insets.vw - insets.railW - 20);
      const maxH = Math.max(260, insets.vh - insets.top - 58);

      w.w = Math.min(w.w, maxW);
      w.h = Math.min(w.h, maxH);
      w.x = Math.max(insets.railW + 8, Math.min(insets.vw - Math.min(w.w, 160) - 8, w.x));
      w.y = Math.max(insets.top, Math.min(insets.vh - 90, w.y));

      w.el.style.width = `${Math.round(w.w)}px`;
      w.el.style.height = `${Math.round(w.h)}px`;
      w.el.style.left = `${Math.round(w.x)}px`;
      w.el.style.top = `${Math.round(w.y)}px`;
    });

    this.renderDock();
  }

  _pulseWindow(win) {
    win.el.classList.remove('hud-win-pulse');
    void win.el.offsetWidth;
    win.el.classList.add('hud-win-pulse');
  }

  _wireWindowChrome(win) {
    const header = win.el.querySelector('.hud-win-header');
    const body = win.el.querySelector('.hud-win-body');
    const footer = win.el.querySelector('.hud-win-footer');
    const grip = win.el.querySelector('.hud-resize-handle');
    const btnBack = win.el.querySelector('.win-back');
    const btnMin = win.el.querySelector('.win-min');
    const btnClose = win.el.querySelector('.win-close');

    // ONLY clicking the lower content body / footer syncs the background stage (for entity windows)!
    const onBodyFocus = () => {
      this.focusWindow(win.winId, { syncStage: win.kind === 'entity' });
    };
    body?.addEventListener('pointerdown', onBodyFocus);
    footer?.addEventListener('pointerdown', onBodyFocus);

    // Header buttons: strictly isolated from drag AND strictly never hijack background stage
    [btnBack, btnMin, btnClose].forEach((btn) => {
      btn?.addEventListener('pointerdown', (e) => e.stopPropagation());
    });

    btnBack?.addEventListener('click', (e) => {
      e.stopPropagation();
      const prevKey = win.history.pop();
      if (prevKey) {
        this.navigateInsideWindow(win.winId, prevKey, { pushHistory: false });
      }
    });

    btnMin?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.minimizeWindow(win.winId);
    });

    btnClose?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.closeWindow(win.winId);
    });

    // Drag ONLY by top header -> brings to front ONLY (syncStage: false)
    header?.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      e.preventDefault();
      this.focusWindow(win.winId, { syncStage: false });

      const startX = e.clientX;
      const startY = e.clientY;
      const origX = win.x;
      const origY = win.y;
      const insets = this.getWorkspaceInsets();

      const onMove = (ev) => {
        const nextX = Math.max(insets.railW + 6, Math.min(insets.vw - 120, origX + (ev.clientX - startX)));
        const nextY = Math.max(8, Math.min(insets.vh - 80, origY + (ev.clientY - startY)));
        win.x = nextX;
        win.y = nextY;
        win.el.style.left = `${Math.round(nextX)}px`;
        win.el.style.top = `${Math.round(nextY)}px`;
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });

    // Resize by bottom-right grip -> brings to front ONLY (syncStage: false)
    grip?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.focusWindow(win.winId, { syncStage: false });

      const startX = e.clientX;
      const startY = e.clientY;
      const origW = win.w;
      const origH = win.h;
      const minW = win.kind === 'builder' ? 620 : 320;
      const minH = win.kind === 'builder' ? 420 : 280;

      const onMove = (ev) => {
        const nextW = Math.max(minW, Math.min(window.innerWidth - win.x - 10, origW + (ev.clientX - startX)));
        const nextH = Math.max(minH, Math.min(window.innerHeight - win.y - 54, origH + (ev.clientY - startY)));
        win.w = nextW;
        win.h = nextH;
        win.el.style.width = `${Math.round(nextW)}px`;
        win.el.style.height = `${Math.round(nextH)}px`;
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  bindDockControls() {
    this.btnRestoreRecentEl?.addEventListener('click', () => this.restoreRecent());
    this.btnCascadeEl?.addEventListener('click', () => this.cascadeWindows());
    this.btnCollapseAllDockEl?.addEventListener('click', () => this.collapseAll());
  }

  renderDock() {
    if (!this.dockEl || !this.dockItemsEl) return;
    const all = Array.from(this.windows.values());
    const { maxVisible, maxTotal } = this.getLimits();
    const visibleCount = all.filter((w) => !w.minimized).length;
    const hasMinimized = all.some((w) => w.minimized);

    this.dockEl.classList.toggle('is-empty', all.length === 0);

    if (this.dockCapBadgeEl) {
      this.dockCapBadgeEl.textContent = `展開 ${visibleCount}/${maxVisible} · 總計 ${all.length}/${maxTotal}`;
    }
    this.btnRestoreRecentEl?.classList.toggle('hidden', !hasMinimized);
    this.btnCascadeEl?.classList.toggle('hidden', visibleCount < 2);
    this.btnCollapseAllDockEl?.classList.toggle('hidden', visibleCount === 0);

    this.dockItemsEl.innerHTML = '';
    if (all.length === 0) {
      this.dockItemsEl.innerHTML = `<span class="dock-empty-hint">點擊左側分類條列、全域搜尋或畫布節點開啟浮動資訊卡</span>`;
      return;
    }

    all.forEach((win) => {
      const isBuilder = win.kind === 'builder';
      const ent = isBuilder ? null : dataStore.getEntity(win.entityKey);
      const color = isBuilder ? TYPE_COLORS.builder : TYPE_COLORS[ent?.type] || 'var(--wf-cyan)';
      const label = this.getWindowLabel(win);
      const isActive = !win.minimized && this.activeWinId === win.winId;

      const chip = document.createElement('div');
      chip.className = `dock-capsule${isActive ? ' active' : ''}${win.minimized ? ' minimized' : ''}${isBuilder ? ' builder-capsule' : ''}`;
      chip.title = win.minimized
        ? `點擊還原「${label}」（不切換背景關聯圖）`
        : isActive
        ? `點擊縮小「${label}」至膠囊`
        : `點擊置頂「${label}」（不切換背景關聯圖）`;

      chip.innerHTML = `
        <span class="dock-dot" style="background:${color};box-shadow:0 0 6px ${color};"></span>
        <span class="dock-label">${label}${win.minimized ? '（已收合）' : ''}</span>
        <button type="button" class="dock-close" aria-label="關閉 ${label}" title="關閉視窗">✕</button>
      `;

      chip.addEventListener('click', (e) => {
        if (e.target.closest('.dock-close')) {
          e.stopPropagation();
          this.closeWindow(win.winId);
          return;
        }
        if (!win.minimized && this.activeWinId === win.winId) {
          this.minimizeWindow(win.winId);
        } else {
          // Restoring/focusing from dock strictly does NOT hijack the background stage!
          this.focusWindow(win.winId, { syncStage: false });
        }
      });

      this.dockItemsEl.appendChild(chip);
    });
  }
}
