# 書板筆記 BookBoard

這是 Windows 版的 Markdown 筆記工具。可以把書本放在白板上、連接想法、編輯數學式和程式碼，也能在筆記旁開啟 PowerShell、命令提示字元或 WSL。一般筆記功能不需要 AI 帳號或金鑰。

## 使用繁體中文

在 Windows x64 安裝 Git 及含 npm 的 Node.js 24，於 PowerShell 執行以下指令。

```powershell
git clone https://github.com/amesj900/note_tool.git
cd note_tool
npm ci
npm run start:zh
```

第一次啟動需要網路下載 Electron。下次在專案目錄執行 `npm run start:zh` 即可。若想使用英文介面，改用 `npm start`。

## 開始使用

- 在白板按右鍵新增筆記、主題或匯入 Markdown。按兩下書本即可編輯，內容會自動儲存。
- 在編輯器選取文字，點「AI 工具」挑選任務。確認預覽範圍後複製，貼給你選擇的 AI。未選取文字時會帶入整篇筆記。
- 在「帶入回覆」檢查 AI 的回答，再選擇取代編輯器選取文字或加到筆記末端。按 Ctrl+Z 可以復原。
- 按「匯入範本」載入 [JSON 範例](../examples/action-items.json)。自訂範本會保留到關閉程式為止。

## 讓 AI 搜尋多篇筆記

點「AI 工具 → 透過 MCP 連接」取得設定，確認最後一個路徑後，加入你信任的 MCP 用戶端。建議先建立只放願意分享內容的資料夾。用戶端可以讀取指定資料夾與子資料夾中符合條件的 Markdown，也可能將讀取結果交給遠端模型。

書板不會自行啟動 MCP。伺服器提供列出、搜尋和讀取筆記三個唯讀工具。詳見 [MCP 設定和介面文件](ai.md)。

## 備份

筆記預設放在「文件」下的 `BookBoard-Clean` 資料夾，設定放在 `%APPDATA%\BookBoard-Clean`。可在側欄切換筆記資料夾。備份時請保留所有 Markdown、`assets/` 圖片及各層的 `.board.json` 白板配置。建議將個人筆記放在公開 Git 倉庫外。
