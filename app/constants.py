"""
Costanti condivise del backend.

Symbol e footprint "da definire" NON sono salvati nel DB: un componente è
incompleto quando non ha una riga preferita in `symbols` o in `footprints`.
TBD_LABEL è solo l'etichetta mostrata da API, anteprime bozze e frontend.
"""
import os

TBD_LABEL = "TO BE DEFINED"

# Durata di una bozza creata dall'agente MCP prima che scada (minuti)
DRAFT_TTL_MINUTES = int(os.getenv("DRAFT_TTL_MINUTES", "30"))

# Massimo numero di componenti in una singola bozza
DRAFT_MAX_ROWS = int(os.getenv("DRAFT_MAX_ROWS", "100"))
