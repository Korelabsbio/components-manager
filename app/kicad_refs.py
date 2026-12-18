"""
Parsing of KiCad references in the "Library:Name" format.

An empty value, None, or one equal (case-insensitive) to TBD_LABEL
means "to be defined": no row is written to the DB.
"""
from app.constants import TBD_LABEL


class KicadRefError(ValueError):
    pass


def is_tbd(value: str | None) -> bool:
    return value is None or value.strip() == "" or value.strip().upper() == TBD_LABEL


def parse_kicad_ref(value: str | None) -> tuple[str, str] | None:
    """
    Returns (lib, name), or None if the reference is to be defined.
    Raises KicadRefError if the format is not "Library:Name".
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
