# Components Manager – MCP server for Claude Desktop

Lets Claude look up components, prepare a draft and insert them into the database
**only after your confirmation**. The server talks to the FastAPI backend (never directly to MariaDB).

## Requirements
- Components Manager backend with Phase 1 installed and running
- Python 3.10 or later (the `mcp` 2.x SDK does not support earlier versions)

## Installation

1. Copy the `mcp_server` folder to `C:\Database_app\components_webapp\mcp_server`.

2. In the Anaconda environment you want to use:
   ```
   pip install -r C:\Database_app\components_webapp\mcp_server\requirements.txt
   python -c "import sys; print(sys.executable)"
   ```
   The second command prints the path of `python.exe`: you need it in step 4.

3. Create a dedicated user from the frontend's Users page:
   username `mcp-agent`, role **readwrite** (not admin).

4. Open Claude Desktop's configuration, the `claude_desktop_config.json` file: with the
   Microsoft Store version it is in `%LOCALAPPDATA%\Claude-Data\claude_<id>\`, with the classic installer in
   `%APPDATA%\Claude\`. Add:
   ```json
   {
     "mcpServers": {
       "components-manager": {
         "command": "C:\\path\\to\\python.exe",
         "args": ["C:\\Database_app\\components_webapp\\mcp_server\\server.py"],
         "env": {
           "CM_API_URL": "http://127.0.0.1:8000/api",
           "CM_USERNAME": "mcp-agent",
           "CM_PASSWORD": "mcp-agent-password"
         }
       }
     }
   }
   ```
   - In JSON, backslashes must be doubled.
   - `CM_API_URL` must point to the backend's real port (check the proxy in `vite.config.js`).
   - If the file already contains other entries in `mcpServers`, add only the `components-manager` block.

5. Close Claude Desktop completely (also from the notification area) and reopen it.

## Recommended permissions in Claude Desktop
- **Always allow**: `list_categories`, `get_category_schema`, `suggest_kicad_refs`,
  `find_existing`, `get_draft` (read only) and `stage_components`, `discard_draft`
  (they do not write components).
- **Ask every time**: `commit_draft`, the only one that writes to the database.

## Usage
Example: *"Add an AMS1117-3.3 in SOT-223 and a 10µF 0805 X5R 25V capacitor to the database"*.

Claude looks up the data, suggests symbols and footprints already in use (or asks you which to use),
creates the draft and shows you the table. Reply with the rows to insert (e.g. "insert 0 and 1").

Symbol/footprint not confirmed → the component is saved as `TO BE DEFINED`:
it is in the database but **does not appear in KiCad** until you complete it.

## Tools
| Tool | Writes? | Purpose |
|---|---|---|
| `list_categories` | no | list of categories |
| `get_category_schema` | no | field names and example values of the category |
| `suggest_kicad_refs` | no | symbols/footprints already used in the category |
| `find_existing` | no | check whether an MPN is already present |
| `stage_components` | no (creates the draft) | preview with a status per row |
| `get_draft` | no | rereads the draft |
| `commit_draft` | **yes** | inserts the confirmed rows, all or none |
| `discard_draft` | no | discards the draft |

## Troubleshooting
- **"Backend non raggiungibile"** (backend unreachable): the backend is not running or `CM_API_URL` has the wrong port.
- **"Login fallito"** (login failed): wrong username/password in `env`, or the user is disabled.
- The server logs (stderr) are in `%LOCALAPPDATA%\Claude\logs\` (Store version) or `%APPDATA%\Claude\logs\`,
  file `mcp-server-components-manager.log`.
- If a configuration change has no effect, close all Claude processes
  (Quit is not enough) and reopen the app.
- The password is in plain text in the configuration file: this is why the `mcp-agent` user has the
  readwrite role and not admin.
