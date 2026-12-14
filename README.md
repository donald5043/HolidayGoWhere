# 假日去哪兒 HolidayGoWhere

手機優先的親子假日旅遊地圖 MVP。家長可依地區、孩子年齡、室內／室外與可用時段篩選景點，查看地圖、導航、部落格及 Instagram 延伸資訊。

## 開發

```bash
npm install
npm run sync:places
npm run dev
```

互動地圖使用 Leaflet + OpenStreetMap，不需要 API Key、不需要綁信用卡。Google Maps 僅作為外部導航連結。

## 網站部署

正式網站在 Cloudflare Workers：

https://holidaygowhere.donald5043.workers.dev/

推送到 repository 預設分支後，Cloudflare Workers Builds 會自動建置（`npm run build`）及部署。

舊的 GitHub Pages 網址 https://donald5043.github.io/HolidayGoWhere/ 只剩轉址頁（`pages-redirect/`，由 `.github/workflows/deploy-pages.yml` 發布）。同一份 `index.html` 也當 `404.html`，舊連結會帶著路徑、查詢字串和 `#` 後面的部分跳到 Cloudflare；`sw.js` 會清掉舊站的快取、註銷舊的 service worker，裝過 PWA 的人下次打開也會被帶過去。使用者存在舊網址 localStorage 的收藏、行李清單等（`holiday-go-where:` 開頭）會打包放在新網址的 `#ghp-import=` 後面帶過去，由 `src/lib/githubPagesImport.ts` 在開站前合併進來（這邊已有的優先，收藏取聯集，只搬一次）。舊網址的資料不刪。

本機模擬舊的 GitHub Pages 子路徑（目前沒有 workflow 使用）：

```powershell
$env:GITHUB_PAGES='true'
npm run build
npm run preview
```

## 自動增加景點

景點資料來自交通部觀光署「觀光資訊資料庫 V2.1」，目前每日更新且免費授權使用。

```bash
npm run sync:places
```

同步流程會：

1. 下載觀光署完整景點壓縮檔。
2. 過濾停業、座標錯誤與重複資料。
3. 依名稱、介紹和標籤判斷親子相關程度。
4. 自動分類年齡、室內外、遊玩時間與景點類型。
5. 依圖片、地址、介紹、官網等欄位計算品質分數。
6. 將全部親子候選依北部、中部、南部、東部、離島分檔。
7. 首頁只載入全台精選 300 筆，選擇地區時才下載該區完整資料。

可用環境變數調整首頁精選數量：

```powershell
$env:FEATURED_PLACES=300
npm run sync:places
```

`.github/workflows/sync-places.yml` 每天臺灣時間約早上 06:15 自動同步；資料有變更時才會提交。

分類是規則推估結果，不代表官方提供的建議年齡。正式營運時，建議再建立管理後台處理人工覆寫與下架。

## 目前功能

- 手機優先 Responsive UI
- 地區、年齡、室內外、時段篩選
- OpenStreetMap 互動地圖、景點圖釘與篩選同步
- Google Maps 外部路線
- 1,200 筆官方景點與每日同步
- 自動推估親子分類、年齡、室內外與遊玩時間
- 結構化顯示無障礙、坡道、育嬰、尿布台、親子廁所與停車資訊
- 景點詳情、親子設施與官方來源標示
- 部落格及 Instagram 延伸閱讀
- 本機收藏
- PWA 安裝與離線殼層
- 純本機規則搜尋與隨行管家，不呼叫 AI 或外部文字服務
- 資料新鮮度提示、來源連結與匿名裝置端互動紀錄
- 行程距離排序、道路繞行車程估算與轉場緩衝

## 下一階段

- 建立自己的景點資料審核與更新流程
- 後台 CMS 與景點審核流程
- 會員、雲端收藏、家庭成員年齡設定
- 天氣與雨天推薦
- Capacitor 封裝 iOS / Android

## 地圖使用注意

OpenStreetMap 資料可免費使用，目前底圖使用 OSM 公共圖磚，適合開發與一般流量的互動瀏覽。必須保留畫面右下角的 OpenStreetMap attribution，不可批次下載或預抓離線圖磚。若未來流量大幅成長，可改用自架圖磚，不需重做 Leaflet 介面。
