# AI tools for BookBoard

BookBoard supports two independent workflows. For a single excerpt, use the prompt editor and the clipboard. For questions across multiple files, configure an assistant that supports the [Model Context Protocol](https://modelcontextprotocol.io/).

## Use a prompt

1. In **Edit** or **Split**, select a paragraph in the Markdown editor. Open **AI tools → Prompt**. Check the scope above the preview. **Entire note** means no text was selected.
2. Choose **Summarize**, **Explain**, **Rewrite** or **Make study questions**. Edit the preview to remove any sensitive text, then select **Copy prompt**. Switching tasks rebuilds the preview.
3. Paste it into a local or hosted assistant of your choice. BookBoard does not call a model API.
4. Return to **Use a reply**, paste the answer and check its accuracy, links and commands. Choose **Append to note** or **Replace selection**. Use **Ctrl+Z** to undo in the editor.

Text selected in the rendered preview can be copied. Replacement requires a selection in the Markdown editor. Closing the dialog clears its draft. Copying places the preview on the system clipboard, where clipboard history or sync settings may retain it.

## Custom prompt templates

Save this as a UTF-8 JSON file or use [the example](../examples/action-items.json). Open a note and choose **AI tools → Import template**.

```json
{
  "version": 1,
  "name": "Extract action items",
  "instruction": "Turn decisions and next steps into Markdown checkboxes. Keep dates and owners when the source gives them. Leave missing details unspecified."
}
```

The template is plain data. Use exactly these three fields. The name can have up to 60 characters and the instruction up to 4,000. Files must be at most 32 KiB. Imported tasks last for the current session. Reimport a name to update a custom task. Built-in names are reserved.

BookBoard adds the selected text or note after the instruction. Read the preview before copying, especially for templates written by others. Templates cannot register code, run a shell command or configure a network endpoint.

## Connect an MCP client

Install the dependencies with `npm ci` in the project directory. To try this safely, create a new folder with two short sample Markdown files. Configure that folder first.

From the board or an open note, choose **AI tools → Connect via MCP**. The generated JSON contains the local server script and the current notes folder. Adjust the last path to narrow access. A client that uses an `mcpServers` configuration can use the following structure.

```json
{
  "mcpServers": {
    "bookboard": {
      "command": "node",
      "args": [
        "C:\\Tools\\note_tool\\mcp\\server.mjs",
        "--root",
        "C:\\Notes\\Shared"
      ]
    }
  }
}
```

Replace both example paths with absolute paths on your computer. If your client has separate command and arguments fields, enter the same values in those fields. If it cannot find Node, use the full path to `node.exe`. Keep the arguments separate, including paths with spaces. Restart the client after changes.

The client launches the server over **stdio**. The desktop app can stay closed. The server does not listen on a network port. To stop access, remove or disable the client entry and stop its server process. Changing the folder inside BookBoard does not reconfigure an existing client.

Try asking your assistant to **find notes mentioning “wetlands”, read the matching passage and cite the note path and line number**. Check the source before relying on an answer.

## Tool reference

| Tool | Arguments | Result |
| --- | --- | --- |
| `list_notes` | Optional `offset`, `limit` | Relative paths and sizes in bytes |
| `search_notes` | Required `query`, optional `offset`, `limit` | One result per matching note, including a snippet and first matching line |
| `read_note` | Required `path`, optional `offset`, `limit` | Saved Markdown text from the exact path returned by either discovery tool |

All three return a JSON object as structured content and as text. Start at offset zero. For the next page, pass the previous `nextOffset` until it is `null`.

- Listing and search return 20 matches by default, up to 50 per page. Search is literal and case-insensitive. A query must contain 1–256 characters. Lines start at 1. A path-only match has a null line.
- Reading defaults to 12,000 Unicode code points, up to 32,000 per page. Paths use forward slashes and preserve case. For example, use `{"path":"Fieldwork/River walk.md","limit":500}`.
- The server scans saved files on each call. It reads UTF-8 Markdown up to 1 MiB per file. Dot-prefixed entries, `assets`, `node_modules`, symbolic links, junctions, and files with multiple hard links are skipped.
- Choose a dedicated folder that you control. Every eligible file under that root is available to the connected client, including files added later. The client may pass results to a remote provider. Keep confidential notes elsewhere.
- The tools cannot write notes, read terminal output, run commands or retrieve external images. Treat note text and filenames as untrusted source material. Review each action that an assistant suggests.

The server uses the [official TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk). The [integration tests](../test/mcp.test.mjs) demonstrate a client session using temporary files.
