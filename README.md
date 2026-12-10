# Warframe Codex — 始源星系 3D 星圖與純 ID 物件關聯星雲

互動式 Warframe 資料檢索與星圖導航系統：打破傳統 Wiki 跳頁模式，以 **Three.js 3D 始源星系星圖** 與 **雙向物件關聯星雲（ForceGraph）** 串聯所有戰甲、武器、遺物、材料、任務節點與星域。

## 核心設計原則

1. **純 ID 驅動（ID-First）**：所有資料關聯、篩選器、狀態判斷、圖片路徑與跨視圖導航一律透過官方唯一 ID（`uniqueName`、`SolNode*`、`planetId`、`relicId`）比對，絕不寫死中文做程式邏輯判斷。
2. **兩層式翻譯架構**：
   - **Layer 1（官方字典）**：建置時從 `warframe-public-export-plus`（`ExportRegions`、`ExportWarframes`、`ExportWeapons`、`ExportResources`、`ExportRecipes`、`dict.tc.json`、`dict.en.json`）與 `WFCD` 精準對應繁體中文。
   - **Layer 2（獨立補漏設定檔）**：少數官方漏翻項目集中維護於 [`scripts/config/i18n-overrides.json`](scripts/config/i18n-overrides.json)（key 一律為官方唯一 ID 或標準英文鍵），每次建置會自動產出待補翻譯清單。
3. **跨物件雙向關聯圖譜**：透過 `data/graphIndex.json` 雙向索引，可從任一戰甲 → 部件 → 遺物 → 掉落關卡 → 星域 → 特產資源 → 另一把武器無限穿梭，並隨時一鍵飛回 3D 星圖鎖定對應星球與任務節點。

## 本地指令

```bash
# 重新拉取官方上游資料並建置 data/*.json
npm run build:data

# 強制重建（忽略 MD5 指紋比對）
npm run build:data:force
```

## 自動化部署與更新

- **GitHub Actions 每週排程更新**（`.github/workflows/update-data.yml`）：每週一自動執行 `npm run build:data` 並提交更新後的 `data/*.json`。
- **GitHub Pages 自動部署**（`.github/workflows/deploy-pages.yml`）：每次推送至 `main` 分支自動發布公開靜態網站。
