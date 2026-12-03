# 撲克島決策地圖

用台灣造型的 3D 小島學無限注德州撲克：12 個主題、49 個決策，每個都附可驗算的參考數字，另有完整的文字版手冊。

網站：https://pokerisland.tw（英文版：https://pokerisland.tw/en/）

## 檔案

- `poker-island.html`：主程式與全部內容，`DATA` 在檔案最上方
- `scripts/build-seo.mjs`：從 `DATA` 產生文字版、結構化資料與 `docs/`（不需安裝套件）
- `docs/`：GitHub Pages 發布的網站，中文在 `/`、英文在 `/en/`
- `poker-island-standalone.html`：可以直接雙擊開啟的單機版

## 更新網站

1. 修改 `poker-island.html` 裡的 `DATA`
2. 執行 `node scripts/build-seo.mjs`
3. commit 並 push 到 `main`，GitHub Pages 會自動更新

數字以 6 人桌、100 BB 現金局為準，是常見參考值，實戰會隨對手與結構變動。
