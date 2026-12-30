# 書板筆記

Windows 桌面版 Markdown 筆記工具，保留白板、筆記編輯器和終端機。第一次開啟時，白板上沒有預設筆記、教材或課程。

## 啟動

在 Windows x64 安裝 Node.js 24 與 npm，再於專案根目錄執行以下指令。第一次啟動需要連網下載 Electron。

```powershell
npm ci
npm start
```

## 基本操作

- 在白板空白處按右鍵，選「新增筆記」或「新增主題」。按兩下空白處可直接打字。
- 按兩下書本開啟 Markdown 筆記。筆記會自動儲存到本機。
- 點上方「終端機」可開啟 PowerShell、命令提示字元或已安裝的 WSL 發行版。

## 資料位置

筆記預設存放於 Windows「文件」下的 `BookBoard-Clean` 資料夾，設定存放於 `%APPDATA%\BookBoard-Clean`。這兩個位置與原版書板分開。可以在側欄切換筆記資料夾。

備份時請一起保留 Markdown 檔、`assets` 圖片資料夾和各層的 `.board.json` 白板配置。請將私人筆記放在 Git 倉庫之外。

## 專案檔案

`main.js` 負責視窗、檔案與終端機，`preload.js` 提供介面呼叫，`index.html` 載入介面。此版本沿用 Windows 版已打包的前端 JS、CSS 和字型，直接讀取 `dist/`，未包含打包前的前端原始碼。
