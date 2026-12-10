import { dataStore } from './core/data-store.js';
import { getFactionSvgMarkup } from './views/icons.js';
import { StarChart3DView } from './views/starchart-3d.js';
import { LinkGraphView } from './views/link-graph.js';
import { InspectorView } from './views/inspector.js';
import { CatalogAndOmniboxController } from './views/catalog.js';

let appMode = 'starchart'; // 'starchart' | 'graph'
let starChart = null;
let linkGraph = null;
let inspector = null;
let catalog = null;
let toastTimer = null;

function showToast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('visible'), 3200);
}

function setMode(nextMode, { autoDefault = false } = {}) {
  appMode = nextMode;
  const graphStage = document.getElementById('graph-stage');
  graphStage.classList.toggle('active', nextMode === 'graph');

  document.getElementById('btn-mode-starchart').classList.toggle('active', nextMode === 'starchart');
  document.getElementById('btn-mode-graph').classList.toggle('active', nextMode === 'graph');

  starChart?.setActive(nextMode === 'starchart');
  if (nextMode === 'graph') {
    linkGraph?.resize();
    if (autoDefault && !linkGraph.centerEntityId) {
      const defaultKey = dataStore.getEntity('wf:/Lotus/Powersuits/Volt/VoltPrime')
        ? 'wf:/Lotus/Powersuits/Volt/VoltPrime'
        : 'planet:earth';
      navigateToGraphEntity(defaultKey, false);
    }
  }
}

function navigateToGraphEntity(entityKey, preserveExisting = false) {
  const entity = dataStore.getEntity(entityKey);
  if (!entity) return;

  setMode('graph', { autoDefault: false });
  linkGraph.focusEntity(entityKey, { preserveExisting });
  inspector.showEntity(entityKey);
  history.replaceState(null, '', `#entity=${encodeURIComponent(entityKey)}`);
}

function flyToPlanetIn3D(planetId, switchTo3D = true) {
  const planet = dataStore.getPlanet(planetId);
  if (!planet) return;
  if (switchTo3D) setMode('starchart');

  starChart.focusPlanet(planetId);
  updateRegionLayerButton();
  inspector.showEntity(`planet:${planetId}`);
  history.replaceState(null, '', `#planet=${encodeURIComponent(planetId)}`);
}

function flyToNodeIn3D(nodeId, switchTo3D = false) {
  const node = dataStore.getNode(nodeId);
  if (!node) return;
  if (switchTo3D) setMode('starchart');

  starChart.focusNode(nodeId);
  updateRegionLayerButton();
  if (switchTo3D) {
    inspector.showEntity(`planet:${node.planetId}`, { activeNodeId: nodeId });
  }
}

function updateRegionLayerButton() {
  const label = document.getElementById('region-layer-label');
  const btn = document.getElementById('btn-region-layer');
  const isProxima = starChart?.regionLayer === 'proxima';
  if (label) label.textContent = isProxima ? '九重天 (銳捷號)' : '始源星系';
  if (btn) btn.classList.toggle('active', isProxima);
}

function applySteelPathVisuals() {
  const enabled = Boolean(dataStore.userState.steelPath);
  document.body.classList.toggle('steel-path', enabled);
  document.getElementById('steel-path-label').textContent = enabled ? '鋼韌之道 +100' : '一般星圖';
  starChart?.setSteelPath(enabled);
  if (inspector?.isOpen() && inspector.currentEntityKey) {
    inspector.showEntity(inspector.currentEntityKey);
  }
}

function bindTopBarAndModals() {
  document.getElementById('brand-lotus').innerHTML = getFactionSvgMarkup('FC_TENNO', 24);

  document.getElementById('btn-brand-home').addEventListener('click', () => {
    setMode('starchart');
    inspector.close();
    starChart.resetView();
    history.replaceState(null, '', '#');
  });

  document.getElementById('btn-mode-starchart').addEventListener('click', () => setMode('starchart'));
  document.getElementById('btn-mode-graph').addEventListener('click', () => setMode('graph', { autoDefault: true }));
  document.getElementById('btn-graph-to-3d').addEventListener('click', () => setMode('starchart'));
  document.getElementById('btn-graph-recenter').addEventListener('click', () => linkGraph.recenter());
  document.getElementById('btn-graph-collapse').addEventListener('click', () => {
    linkGraph.collapseAll();
    showToast('已收合所有延伸分支，僅保留當前中心');
  });

  // Region layer toggle (Origin System <-> Railjack Proxima)
  document.getElementById('btn-region-layer').addEventListener('click', () => {
    setMode('starchart');
    const nextLayer = starChart.regionLayer === 'origin' ? 'proxima' : 'origin';
    inspector.close();
    starChart.loadRegionLayer(nextLayer);
    starChart.resetView();
    updateRegionLayerButton();
    showToast(nextLayer === 'proxima' ? '已切換至「九重天（銳捷號毗鄰星）」' : '已切換回「始源星系」');
  });

  // Steel Path toggle
  document.getElementById('btn-steel-path').addEventListener('click', () => {
    dataStore.userState.steelPath = !dataStore.userState.steelPath;
    dataStore.saveUserState();
    applySteelPathVisuals();
    showToast(
      dataStore.userState.steelPath
        ? '已切換至「鋼韌之道」：全星圖敵人等級 +100'
        : '已切換回「一般星圖」模式'
    );
  });

  // Labels toggle
  const labelsBtn = document.getElementById('btn-toggle-labels');
  labelsBtn.addEventListener('click', () => {
    starChart.showPlanetLabels = !starChart.showPlanetLabels;
    labelsBtn.classList.toggle('active', starChart.showPlanetLabels);
    document.getElementById('labels-layer').classList.toggle('visible', appMode === 'starchart' && starChart.showPlanetLabels);
  });

  // Orbit pause/play
  const orbitBtn = document.getElementById('btn-toggle-orbit');
  orbitBtn.addEventListener('click', () => {
    starChart.isOrbiting = !starChart.isOrbiting;
    document.getElementById('orbit-btn-text').textContent = starChart.isOrbiting ? '公轉' : '暫停';
    orbitBtn.classList.toggle('active', !starChart.isOrbiting);
  });

  // Reset view
  document.getElementById('btn-reset-view').addEventListener('click', () => {
    if (appMode === 'graph') {
      linkGraph.recenter();
    } else {
      inspector.close();
      starChart.resetView();
    }
  });

  // Add Custom Node modal
  const modalBackdrop = document.getElementById('add-modal-backdrop');
  const planetSelect = document.getElementById('input-planet');
  dataStore.getAllPlanetsSorted().forEach((p) => {
    const opt = document.createElement('option');
    opt.value = p.id;
    opt.textContent = `${p.nameTc} (${p.nameEn})`;
    planetSelect.appendChild(opt);
  });

  const closeModal = () => {
    modalBackdrop.classList.remove('open');
    modalBackdrop.setAttribute('aria-hidden', 'true');
  };

  document.getElementById('btn-close-modal').addEventListener('click', closeModal);
  document.getElementById('btn-cancel-add').addEventListener('click', closeModal);
  modalBackdrop.addEventListener('click', (e) => {
    if (e.target === modalBackdrop) closeModal();
  });

  document.getElementById('add-node-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const planetId = planetSelect.value;
    const title = document.getElementById('input-title').value.trim();
    const selectEl = document.getElementById('input-mission-type');
    const missionTypeId = selectEl.value;
    const missionTypeTc = selectEl.options[selectEl.selectedIndex]?.textContent || missionTypeId;
    const levelStr = document.getElementById('input-level').value.trim();

    if (!title) {
      showToast('請輸入標記名稱');
      return;
    }

    const nums = levelStr.match(/\d+/g);
    const levelRange = nums ? [Number(nums[0]), Number(nums[1] || nums[0])] : [30, 40];
    const created = dataStore.addCustomNode({ planetId, title, missionTypeId, missionTypeTc, levelRange });
    closeModal();
    if (created) {
      flyToPlanetIn3D(planetId, true);
      starChart.focusNode(created.id);
      inspector.showEntity(`planet:${planetId}`, { activeNodeId: created.id });
      showToast(`已部署 3D 節點標記「${title}」`);
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (modalBackdrop.classList.contains('open')) closeModal();
      else if (catalog.isCatalogOpen()) catalog.closeCatalog();
      else if (inspector.isOpen() && appMode === 'starchart') {
        inspector.close();
        starChart.resetView();
      }
    }
  });
}

function handleInitialDeepLink() {
  const hash = window.location.hash.replace(/^#/, '');
  if (!hash) return;
  const params = new URLSearchParams(hash);
  const entityKey = params.get('entity');
  const planetId = params.get('planet');
  if (entityKey && dataStore.getEntity(entityKey)) {
    navigateToGraphEntity(entityKey, false);
  } else if (planetId && dataStore.getPlanet(planetId)) {
    flyToPlanetIn3D(planetId, true);
  }
}

async function bootstrap() {
  const bootOverlay = document.getElementById('boot-overlay');
  const bootText = document.getElementById('boot-text');

  try {
    const manifest = await dataStore.init();
    const s = manifest.stats || {};
    document.getElementById('galaxy-stats').textContent =
      `${s.planets || 0} 星域 · ${s.nodes || 0} 節點 · ${s.entities || 0} 物件 · ${s.directedEdges || 0} 條關聯線`;
    document.getElementById('data-version-badge').textContent = `純 ID 圖譜 v${manifest.version.slice(0, 7)}`;

    const isUiBlocking = () =>
      document.getElementById('add-modal-backdrop').classList.contains('open') ||
      (catalog && catalog.isCatalogOpen());

    starChart = new StarChart3DView({
      container: document.getElementById('canvas-container'),
      isUiBlocking,
      onSelectPlanet: (planetId) => {
        inspector.showEntity(`planet:${planetId}`);
        history.replaceState(null, '', `#planet=${encodeURIComponent(planetId)}`);
      },
      onSelectNode: (nodeId) => {
        const node = dataStore.getNode(nodeId);
        if (node) {
          inspector.showEntity(`planet:${node.planetId}`, { activeNodeId: nodeId });
        }
      },
    });

    linkGraph = new LinkGraphView({
      canvasEl: document.getElementById('graph-canvas'),
      trailEl: document.getElementById('trail-bar'),
      onFocusEntity: (entityKey) => {
        inspector.showEntity(entityKey);
        history.replaceState(null, '', `#entity=${encodeURIComponent(entityKey)}`);
      },
      onAutoPrune: () => {
        showToast('節點數達流暢上限，已自動收合較早的舊分支');
      },
    });

    inspector = new InspectorView({
      onNavigateEntity: (entityKey) => navigateToGraphEntity(entityKey, appMode === 'graph'),
      onFlyToPlanet: (planetId, switchTo3D = true) => flyToPlanetIn3D(planetId, switchTo3D),
      onFlyToNode: (nodeId, switchTo3D = false) => flyToNodeIn3D(nodeId, switchTo3D),
      onToggleNodeCleared: (planetId, nodeId) => {
        dataStore.toggleNodeCleared(nodeId);
        starChart.buildOnPlanetNodes(planetId);
        inspector.showEntity(`planet:${planetId}`, { activeNodeId: nodeId });
      },
      onDeleteCustomNode: (planetId, nodeId) => {
        dataStore.deleteCustomNode(planetId, nodeId);
        starChart.buildOnPlanetNodes(planetId);
        inspector.showEntity(`planet:${planetId}`);
        showToast('已移除自訂標記');
      },
      onOpenAddNodeModal: (planetId) => {
        const backdrop = document.getElementById('add-modal-backdrop');
        document.getElementById('add-node-form').reset();
        if (planetId) document.getElementById('input-planet').value = planetId;
        backdrop.classList.add('open');
        backdrop.setAttribute('aria-hidden', 'false');
        setTimeout(() => document.getElementById('input-title').focus(), 60);
      },
      onClose: () => {
        if (appMode === 'starchart') starChart.resetView();
      },
    });

    catalog = new CatalogAndOmniboxController({
      onSelectEntity: (entityKey) => {
        const entity = dataStore.getEntity(entityKey);
        if (!entity) return;
        if (entity.type === 'planet') {
          flyToPlanetIn3D(entity.rawId, true);
        } else {
          navigateToGraphEntity(entityKey, false);
        }
      },
    });

    bindTopBarAndModals();
    applySteelPathVisuals();
    handleInitialDeepLink();

    bootOverlay.classList.add('done');
    setTimeout(() => bootOverlay.remove(), 450);
  } catch (err) {
    console.error(err);
    bootText.textContent = `載入失敗：${err.message}`;
  }
}

bootstrap();
