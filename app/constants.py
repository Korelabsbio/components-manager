"""
Shared backend constants.

"To be defined" symbols and footprints are NOT stored in the DB: a component is
incomplete when it has no preferred row in `symbols` or in `footprints`.
TBD_LABEL is only the label shown by the API, draft previews and the frontend.
"""
import os

TBD_LABEL = "TO BE DEFINED"

# Lifetime of a draft created by the MCP agent before it expires (minutes)
DRAFT_TTL_MINUTES = int(os.getenv("DRAFT_TTL_MINUTES", "30"))

# Maximum number of components in a single draft
DRAFT_MAX_ROWS = int(os.getenv("DRAFT_MAX_ROWS", "100"))
