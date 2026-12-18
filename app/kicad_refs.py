"""
Parsing dei riferimenti KiCad nel formato "Libreria:Nome".

Un valore vuoto, None o uguale (senza distinzione maiuscole) a TBD_LABEL
significa "da definire": nel DB non viene scritta nessuna riga.
"""
from app.constants import TBD_LABEL


class KicadRefError(ValueError):
    pass


def is_tbd(value: str | None) -> bool:
    return value is None or value.strip() == "" or value.strip().upper() == TBD_LABEL


def parse_kicad_ref(value: str | None) -> tuple[str, str] | None:
    """
    Ritorna (lib, name), oppure None se il riferimento è da definire.
    Solleva KicadRefError se il formato non è "Libreria:Nome".
    """
    if is_tbd(value):
        return None
    v = value.strip()
    if ":" not in v:
        raise KicadRefError(f"'{v}' non è nel formato Libreria:Nome")
    lib, name = (p.strip() for p in v.split(":", 1))
    if not lib or not name:
        raise KicadRefError(f"'{v}': libreria o nome vuoti")
    return lib, name
