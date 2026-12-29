# 腳本統整台

給影片拍攝用的腳本和前期統整工具。寫企劃、寫分鏡，自動整理場景、道具和 B-roll，一鍵輸出 PDF、Word 或 PPT。

- 打開使用：https://shupei05-boop.github.io/script-planner/
- 使用說明：https://shupei05-boop.github.io/script-planner/#help

![撰寫頁](images/write.jpg)

## 可以做什麼

- **企劃**：目的、大綱、演員、風格、品牌要求、交付，勾選需要的項目再填
- **撰寫**：分鏡表格，含景別、運鏡、收音、參考圖，一份企劃可以放好幾支影片
- **讀取檔案**：把 Word（.docx）、Excel（.xlsx）、CSV 拖進來，自動分成企劃、分鏡、流程和待確認，檔案只在瀏覽器裡讀取
- **貼上現有腳本**：讀得懂分鏡表和「0–3 秒／畫面：／字幕：」這種文字
- **閱讀**：排好的版面，直接給人看稿
- **統整**：場景、B-roll、道具、演出人員自動列出，加上通告、流程、器材、聯絡人
- **PDF**：給客戶、給劇組兩種內容，文字可以選取和搜尋

## 資料存在哪裡

平常只存在使用者自己的瀏覽器（IndexedDB），不會上傳。換裝置請用首頁的「匯出備份」和「匯入備份」。

## 共同編輯

把 `backend/Code.gs` 部署成自己的 Google Apps Script 網頁應用程式，在首頁的「共同編輯」貼上網址，腳本就會存進自己的 Google 試算表，再用邀請連結和別人一起改。步驟見[使用說明](https://shupei05-boop.github.io/script-planner/#help)。

網址和金鑰只存在使用者的瀏覽器和邀請連結裡，不在這個專案中。有邀請連結的人可以讀寫全部腳本，請不要公開。

## 在自己的電腦執行

不需要安裝或編譯，但要用網頁伺服器打開，直接點兩下 `index.html` 會讀不到 PDF 字型。

```
python3 -m http.server 8000
```

然後打開 http://localhost:8000

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `index.html` | 版面、樣式和使用說明 |
| `app.js` | 編輯、儲存、匯入、備份 |
| `sync.js`、`backend/Code.gs` | 共同編輯的網頁端和後台 |
| `read.js` | 讀 Word、Excel、CSV |
| `pdf.js` | PDF 排版 |
| `town.js` | 各鄉鎮市區座標，由 taiwan-atlas（MIT，內政部界線資料）算出 |
| `office.js`、`vendor/` | 輸出 Word 和 PPT（docx、PptxGenJS，MIT 授權） |
| `tour.js`、`images/` | 使用說明的步驟動畫 |
| `fonts/` | PDF 用的中文字型 |

## 使用的字型和套件

- `fonts/` 由 [Noto Sans TC](https://github.com/google/fonts/tree/main/ofl/notosanstc) 裁切並改名，採用 SIL Open Font License 1.1，見 `fonts/OFL.txt`
- [pdfmake](https://github.com/bpampuch/pdfmake)（MIT），從 cdnjs 載入

## 天氣預報

來自 [MET Norway](https://api.met.no/)（CC BY 4.0）。只會送出鄉鎮市區的座標，不會送出地址。
