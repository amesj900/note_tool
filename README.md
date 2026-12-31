# BookBoard

BookBoard is a **local-first Markdown notebook for Windows**. Arrange notes on a visual whiteboard, edit Markdown beside a live preview, and open PowerShell, Command Prompt or WSL without leaving the notebook.

Use any AI assistant through editable prompts, or let an MCP client search a folder of notes with the optional **read-only Model Context Protocol server**. BookBoard needs no account, model subscription or API key.

[繁體中文](docs/zh-Hant.md) · [AI and MCP setup](docs/ai.md) · [Example prompt template](examples/action-items.json) · [Documentation index](llms.txt)

## Run on Windows

Install [Node.js 24](https://nodejs.org/) with npm and Git. Run these commands in PowerShell on Windows x64.

```powershell
git clone https://github.com/amesj900/note_tool.git
cd note_tool
npm ci
npm start
```

The first launch downloads Electron. The interface opens in English. Use `npm run start:zh` for Traditional Chinese. Both languages share the same local notes.

## Make your first board

1. Choose **Create your first note** or right-click the board and choose **Import Markdown**.
2. Double-click a book to edit it. Switch between **Edit**, **Split** and **Read** for Markdown, code, equations and checklists. Changes save automatically.
3. Press **Esc** to return to the board. Drag between objects to connect them, group books by topic, or double-click a blank area to add text.
4. Choose **Terminal** to work in a shell beside a note. Review commands before running them.

## Work with an AI assistant

| Goal | How to start | What the assistant can see |
| --- | --- | --- |
| Discuss one paragraph | Select text, open **AI tools**, edit the prompt and copy it | Only what you paste into the assistant |
| Turn a reply into a note | Choose **Use a reply**, review the text and append it or replace a selection | No additional content is sent |
| Search a collection | Open **Connect via MCP** and configure a trusted client | Eligible Markdown files in the configured folder and its subfolders |

![BookBoard showing an editable summary prompt for a selected paragraph in a sample note](docs/prompt-preview.png)

A prompt with no selection starts with the entire open note. The preview shows exactly what will be copied. To build a reusable workflow, [import your own JSON template](docs/ai.md#custom-prompt-templates).

For automated retrieval, the [MCP server](mcp/server.mjs) exposes `list_notes`, `search_notes` and `read_note` over standard input and output. It starts only when launched separately. A client may forward results to its model provider. [Choose the folder and review the configuration](docs/ai.md#connect-an-mcp-client) before enabling it.

## Where your data lives

BookBoard starts with an empty board. Notes are ordinary UTF-8 `.md` files under `Documents\BookBoard-Clean` by default. Use **Notes folder → Change folder** to open an existing collection. Back up the entire notes folder, including `assets/` and the hidden `.board.json` files that store layouts and connections. Settings live in `%APPDATA%\BookBoard-Clean`.

Keep personal notes outside the repository. BookBoard does not automatically upload notes or start a model. Remote images embedded in Markdown can still contact their hosts when displayed.

## Develop and test

- `main.js` and `preload.js` manage the Electron window, local files and terminal.
- `ui/` contains the prompt dialog and interface translations. The editor and board ship as an existing bundle in `dist/`. This repository does not contain the original editor build sources.
- `mcp/` works independently of Electron. See the [tool reference](docs/ai.md#tool-reference) for limits, pagination and examples.

Run `npm test` for the MCP integration tests. Run `npm run test:desktop` on Windows to exercise both interface languages with disposable notes and a simulated clipboard.
