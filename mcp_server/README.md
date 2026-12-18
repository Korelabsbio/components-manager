# Components Manager – server MCP per Claude Desktop

Permette a Claude di cercare componenti, preparare una bozza e inserirli nel database
**solo dopo la tua conferma**. Il server parla con il backend FastAPI (mai direttamente con MariaDB).

## Requisiti
- Backend Components Manager con la Fase 1 installata e in esecuzione
- Python 3.10 o superiore (l'SDK `mcp` 2.x non supporta versioni precedenti)

## Installazione

1. Copia la cartella `mcp_server` in `C:\Database_app\components_webapp\mcp_server`.

2. Nell'ambiente Anaconda che vuoi usare:
   ```
   pip install -r C:\Database_app\components_webapp\mcp_server\requirements.txt
   python -c "import sys; print(sys.executable)"
   ```
   Il secondo comando stampa il percorso di `python.exe`: serve al punto 4.

3. Crea un utente dedicato dalla pagina Utenti del frontend:
   username `mcp-agent`, ruolo **readwrite** (non admin).

4. Apri la configurazione di Claude Desktop, il file `claude_desktop_config.json`: con la versione
   del Microsoft Store è in `%LOCALAPPDATA%\Claude-Data\claude_<id>\`, con l'installer classico in
   `%APPDATA%\Claude\`. Aggiungi:
   ```json
   {
     "mcpServers": {
       "components-manager": {
         "command": "C:\\percorso\\di\\python.exe",
         "args": ["C:\\Database_app\\components_webapp\\mcp_server\\server.py"],
         "env": {
           "CM_API_URL": "http://127.0.0.1:8000/api",
           "CM_USERNAME": "mcp-agent",
           "CM_PASSWORD": "la-password-di-mcp-agent"
         }
       }
     }
   }
   ```
   - Nel JSON le barre rovesciate vanno raddoppiate.
   - `CM_API_URL` deve puntare alla porta reale del backend (verifica il proxy in `vite.config.js`).
   - Se il file contiene già altre voci in `mcpServers`, aggiungi solo il blocco `components-manager`.

5. Chiudi completamente Claude Desktop (anche dall'area di notifica) e riaprilo.

## Permessi consigliati in Claude Desktop
- **Consenti sempre**: `list_categories`, `get_category_schema`, `suggest_kicad_refs`,
  `find_existing`, `get_draft` (sola lettura) e `stage_components`, `discard_draft`
  (non scrivono componenti).
- **Chiedi ogni volta**: `commit_draft`, l'unico che scrive nel database.

## Uso
Esempio: *"Aggiungi al database un AMS1117-3.3 in SOT-223 e un condensatore 10µF 0805 X5R 25V"*.

Claude cerca i dati, ti propone symbol e footprint già usati (o ti chiede quali usare),
crea la bozza e ti mostra la tabella. Rispondi con le righe da inserire (es. "inserisci 0 e 1").

Symbol/footprint non confermati → il componente viene salvato come `TO BE DEFINED`:
è nel database ma **non compare in KiCad** finché non lo completi.

## Strumenti
| Tool | Scrive? | Scopo |
|---|---|---|
| `list_categories` | no | elenco categorie |
| `get_category_schema` | no | nomi campo ed esempi di valori della categoria |
| `suggest_kicad_refs` | no | symbol/footprint già usati nella categoria |
| `find_existing` | no | controllo MPN già presente |
| `stage_components` | no (crea la bozza) | anteprima con stato per riga |
| `get_draft` | no | rilegge la bozza |
| `commit_draft` | **sì** | inserisce le righe confermate, tutte o nessuna |
| `discard_draft` | no | scarta la bozza |

## Problemi
- **"Backend non raggiungibile"**: il backend non è avviato o `CM_API_URL` ha la porta sbagliata.
- **"Login fallito"**: username/password in `env` errati, o utente disattivato.
- I log del server (stderr) sono in `%LOCALAPPDATA%\Claude\logs\` (versione Store) o `%APPDATA%\Claude\logs\`,
  file `mcp-server-components-manager.log`.
- Se una modifica alla configurazione non ha effetto, chiudi tutti i processi di Claude
  (non basta Esci) e riapri l'app.
- La password è in chiaro nel file di configurazione: per questo l'utente `mcp-agent` ha ruolo
  readwrite e non admin.
