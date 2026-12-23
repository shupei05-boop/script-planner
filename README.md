# 腳本統整台

給影片拍攝用的腳本和前期統整工具。寫企劃、寫分鏡，自動整理場景、道具和 B-roll，一鍵輸出 PDF。

- 打開使用：https://shupei05-boop.github.io/script-planner/
- 使用說明：https://shupei05-boop.github.io/script-planner/manual.html

![撰寫頁](images/write.jpg)

## 可以做什麼

- **企劃**：目的、大綱、演員、風格、品牌要求、交付，勾選需要的項目再填
- **撰寫**：分鏡表格，含景別、運鏡、收音、參考圖，一份企劃可以放好幾支影片
- **貼上現有腳本**：讀得懂分鏡表和「0–3 秒／畫面：／字幕：」這種文字
- **閱讀**：排好的版面，直接給人看稿
- **統整**：場景、B-roll、道具、演出人員自動列出，加上通告、流程、器材、聯絡人
- **PDF**：給客戶、給劇組兩種內容，文字可以選取和搜尋

## 資料存在哪裡

腳本只存在使用者自己的瀏覽器（IndexedDB），不會上傳。換裝置請用首頁的「匯出備份」和「匯入備份」。

## 在自己的電腦執行

不需要安裝或編譯，但要用網頁伺服器打開，直接點兩下 `index.html` 會讀不到 PDF 字型。

```
python3 -m http.server 8000
```

然後打開 http://localhost:8000

## 檔案

| 檔案 | 內容 |
| --- | --- |
| `index.html` | 版面和樣式 |
| `app.js` | 編輯、儲存、匯入、備份 |
| `pdf.js` | PDF 排版 |
| `manual.html`、`tour.js` | 使用說明和步驟動畫 |
| `fonts/` | PDF 用的中文字型 |

## 使用的字型和套件

- `fonts/` 由 [Noto Sans TC](https://github.com/google/fonts/tree/main/ofl/notosanstc) 裁切並改名，採用 SIL Open Font License 1.1，見 `fonts/OFL.txt`
- [pdfmake](https://github.com/bpampuch/pdfmake)（MIT），從 cdnjs 載入
