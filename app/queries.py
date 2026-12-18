from sqlalchemy import text, bindparam
from sqlalchemy.orm import Session


# ── Components ──

def list_components(db: Session, category_id: int | None = None, search: str | None = None):
    sql = """
        SELECT
            c.id,
            c.description,
            cat.path          AS category_path,
            m.mpn_code        AS mpn,
            mf.name           AS manufacturer,
            (SELECT CONCAT(s.lib, ':', s.name)
               FROM symbols s
              WHERE s.component_id = c.id AND s.is_preferred = 1
              LIMIT 1)        AS symbol,
            (SELECT CONCAT(f.lib, ':', f.name)
               FROM footprints f
              WHERE f.component_id = c.id AND f.is_preferred = 1
              LIMIT 1)        AS footprint
        FROM components c
        JOIN categories cat        ON cat.id = c.category_id
        LEFT JOIN mpn m            ON m.component_id = c.id AND m.preferred = 1
        LEFT JOIN manufacturers mf ON mf.id = m.manufacturer_id
        WHERE 1=1
    """
    params = {}
    if category_id is not None:
        sql += """
          AND (cat.id = :cat_id OR cat.path LIKE (
                SELECT CONCAT(path, '/%') FROM categories WHERE id = :cat_id
              ))
        """
        params["cat_id"] = category_id
    if search:
        sql += """
          AND (c.description LIKE :q OR c.keywords LIKE :q OR m.mpn_code LIKE :q)
        """
        params["q"] = f"%{search}%"
    sql += " ORDER BY cat.path, c.description"
    return db.execute(text(sql), params).mappings().all()


def get_component(db: Session, component_id: int):
    sql = """
        SELECT c.id, c.description, c.description_long, c.keywords,
               c.category_id, cat.path AS category_path,
               (SELECT CONCAT(s.lib, ':', s.name) FROM symbols s
                WHERE s.component_id = c.id AND s.is_preferred = 1 LIMIT 1) AS symbol,
               (SELECT CONCAT(f.lib, ':', f.name) FROM footprints f
                WHERE f.component_id = c.id AND f.is_preferred = 1 LIMIT 1) AS footprint
        FROM components c
        JOIN categories cat ON cat.id = c.category_id
        WHERE c.id = :id
    """
    row = db.execute(text(sql), {"id": component_id}).mappings().first()
    if not row:
        return None
    comp = dict(row)

    comp["fields"] = [dict(r) for r in db.execute(text(
        "SELECT id, field_name, field_value FROM fields WHERE component_id = :id ORDER BY id"
    ), {"id": component_id}).mappings().all()]

    comp["mpns"] = [dict(r) for r in db.execute(text("""
        SELECT m.id, m.mpn_code, m.datasheet, m.preferred,
               mf.id AS manufacturer_id, mf.name AS manufacturer_name
        FROM mpn m
        JOIN manufacturers mf ON mf.id = m.manufacturer_id
        WHERE m.component_id = :id
        ORDER BY m.preferred DESC, m.id
    """), {"id": component_id}).mappings().all()]

    comp["suppliers"] = [dict(r) for r in db.execute(text("""
        SELECT sp.id, sp.supplier_code, sp.price, sp.stock, sp.currency, sp.last_update,
               s.name AS supplier_name, m.mpn_code
        FROM supplier_parts sp
        JOIN suppliers s ON s.id = sp.supplier_id
        JOIN mpn m ON m.id = sp.mpn_id
        WHERE m.component_id = :id
        ORDER BY m.mpn_code, s.name
    """), {"id": component_id}).mappings().all()]

    return comp


def create_component(db: Session, data: dict, commit: bool = True):
    # Insert component
    result = db.execute(text("""
        INSERT INTO components (description, description_long, keywords, category_id)
        VALUES (:description, :description_long, :keywords, :category_id)
    """), {
        "description": data["description"],
        "description_long": data.get("description_long", ""),
        "keywords": data.get("keywords", ""),
        "category_id": data["category_id"],
    })
    comp_id = result.lastrowid

    # Manufacturer (get or create)
    mfr_name = data.get("manufacturer", "").strip()
    if mfr_name:
        row = db.execute(text("SELECT id FROM manufacturers WHERE name = :n"), {"n": mfr_name}).first()
        if row:
            mfr_id = row[0]
        else:
            r = db.execute(text("INSERT INTO manufacturers (name) VALUES (:n)"), {"n": mfr_name})
            mfr_id = r.lastrowid

        # MPN preferred
        mpn_code = data.get("mpn", "").strip()
        if mpn_code:
            db.execute(text("""
                INSERT INTO mpn (component_id, manufacturer_id, mpn_code, datasheet, preferred)
                VALUES (:cid, :mid, :mpn, :ds, 1)
            """), {"cid": comp_id, "mid": mfr_id, "mpn": mpn_code, "ds": data.get("datasheet", "")})

    # Symbol
    symbol = data.get("symbol", "").strip()
    if symbol and ":" in symbol:
        lib, name = symbol.split(":", 1)
        db.execute(text("""
            INSERT INTO symbols (component_id, lib, name, is_preferred)
            VALUES (:cid, :lib, :name, 1)
        """), {"cid": comp_id, "lib": lib, "name": name})

    # Footprint
    footprint = data.get("footprint", "").strip()
    if footprint and ":" in footprint:
        lib, name = footprint.split(":", 1)
        db.execute(text("""
            INSERT INTO footprints (component_id, lib, name, is_preferred)
            VALUES (:cid, :lib, :name, 1)
        """), {"cid": comp_id, "lib": lib, "name": name})

    # Fields (including Kicad_symbol_value)
    fields = data.get("fields", [])
    for f in fields:
        fname = f.get("field_name", "").strip()
        fval = f.get("field_value", "").strip()
        if fname and fval:
            db.execute(text("""
                INSERT INTO fields (component_id, field_name, field_value)
                VALUES (:cid, :fn, :fv)
            """), {"cid": comp_id, "fn": fname, "fv": fval})

    if commit:
        db.commit()
    return comp_id


def update_component(db: Session, component_id: int, data: dict):
    db.execute(text("""
        UPDATE components
        SET description = :desc, description_long = :desc_long,
            keywords = :kw
        WHERE id = :id
    """), {
        "id": component_id,
        "desc": data["description"],
        "desc_long": data.get("description_long", ""),
        "kw": data.get("keywords", ""),
    })

    # Update preferred MPN
    mpn_code = data.get("mpn", "").strip()
    mfr_name = data.get("manufacturer", "").strip()
    datasheet = data.get("datasheet", "")
    if mpn_code and mfr_name:
        # Get or create manufacturer
        row = db.execute(text("SELECT id FROM manufacturers WHERE name = :n"), {"n": mfr_name}).first()
        if row:
            mfr_id = row[0]
        else:
            r = db.execute(text("INSERT INTO manufacturers (name) VALUES (:n)"), {"n": mfr_name})
            mfr_id = r.lastrowid

        # Update existing preferred or insert
        existing = db.execute(text(
            "SELECT id FROM mpn WHERE component_id = :cid AND preferred = 1"
        ), {"cid": component_id}).first()
        if existing:
            db.execute(text("""
                UPDATE mpn SET mpn_code = :mpn, manufacturer_id = :mid, datasheet = :ds
                WHERE id = :id
            """), {"id": existing[0], "mpn": mpn_code, "mid": mfr_id, "ds": datasheet})
        else:
            db.execute(text("""
                INSERT INTO mpn (component_id, manufacturer_id, mpn_code, datasheet, preferred)
                VALUES (:cid, :mid, :mpn, :ds, 1)
            """), {"cid": component_id, "mid": mfr_id, "mpn": mpn_code, "ds": datasheet})

    # Update symbol
    symbol = data.get("symbol", "").strip()
    if symbol and ":" in symbol:
        lib, name = symbol.split(":", 1)
        existing = db.execute(text(
            "SELECT id FROM symbols WHERE component_id = :cid AND is_preferred = 1"
        ), {"cid": component_id}).first()
        if existing:
            db.execute(text("UPDATE symbols SET lib = :lib, name = :name WHERE id = :id"),
                       {"id": existing[0], "lib": lib, "name": name})
        else:
            db.execute(text("""
                INSERT INTO symbols (component_id, lib, name, is_preferred)
                VALUES (:cid, :lib, :name, 1)
            """), {"cid": component_id, "lib": lib, "name": name})

    # Update footprint
    footprint = data.get("footprint", "").strip()
    if footprint and ":" in footprint:
        lib, name = footprint.split(":", 1)
        existing = db.execute(text(
            "SELECT id FROM footprints WHERE component_id = :cid AND is_preferred = 1"
        ), {"cid": component_id}).first()
        if existing:
            db.execute(text("UPDATE footprints SET lib = :lib, name = :name WHERE id = :id"),
                       {"id": existing[0], "lib": lib, "name": name})
        else:
            db.execute(text("""
                INSERT INTO footprints (component_id, lib, name, is_preferred)
                VALUES (:cid, :lib, :name, 1)
            """), {"cid": component_id, "lib": lib, "name": name})

    db.commit()


def delete_component(db: Session, component_id: int):
    db.execute(text("DELETE FROM components WHERE id = :id"), {"id": component_id})
    db.commit()


# ── Fields ──

def get_fields(db: Session, component_id: int):
    return [dict(r) for r in db.execute(text(
        "SELECT id, field_name, field_value FROM fields WHERE component_id = :id ORDER BY id"
    ), {"id": component_id}).mappings().all()]


def save_fields(db: Session, component_id: int, fields: list):
    db.execute(text("DELETE FROM fields WHERE component_id = :id"), {"id": component_id})
    for f in fields:
        fname = f.get("field_name", "").strip()
        fval = f.get("field_value", "").strip()
        if fname and fval:
            db.execute(text("""
                INSERT INTO fields (component_id, field_name, field_value)
                VALUES (:cid, :fn, :fv)
            """), {"cid": component_id, "fn": fname, "fv": fval})
    db.commit()


def get_description_suggestions(db: Session, category_id: int):
    """Descrizioni già usate nella categoria, dalla più frequente alla meno."""
    rows = db.execute(text("""
        SELECT description, COUNT(*) AS n
        FROM components
        WHERE category_id = :cat_id
          AND description IS NOT NULL AND description <> ''
        GROUP BY description
        ORDER BY n DESC, description
        LIMIT 300
    """), {"cat_id": category_id}).all()
    return [r[0] for r in rows]


def _distinct_column(db: Session, sql: str, category_id: int, limit: int = 200):
    rows = db.execute(text(sql + f" LIMIT {int(limit)}"), {"cat_id": category_id}).all()
    return [r[0] for r in rows]


def get_value_suggestions(db: Session, category_id: int):
    """
    Valori già inseriti nella categoria per ogni campo del form, usati come
    proposte in inserimento. Ordinati per frequenza: i valori più comuni
    nella categoria compaiono per primi.
    """
    def col(expr, table_sql):
        return _distinct_column(db, f"""
            SELECT {expr} AS v, COUNT(*) AS n
            {table_sql}
            GROUP BY v ORDER BY n DESC, v
        """, category_id)

    out = {
        "description": get_description_suggestions(db, category_id),
        "description_long": col("co.description_long", """
            FROM components co
            WHERE co.category_id = :cat_id
              AND co.description_long IS NOT NULL AND co.description_long <> ''"""),
        "keywords": col("co.keywords", """
            FROM components co
            WHERE co.category_id = :cat_id
              AND co.keywords IS NOT NULL AND co.keywords <> ''"""),
        "manufacturer": col("mf.name", """
            FROM mpn m
            JOIN components co ON co.id = m.component_id
            JOIN manufacturers mf ON mf.id = m.manufacturer_id
            WHERE co.category_id = :cat_id"""),
        "datasheet": col("m.datasheet", """
            FROM mpn m
            JOIN components co ON co.id = m.component_id
            WHERE co.category_id = :cat_id
              AND m.datasheet IS NOT NULL AND m.datasheet <> ''"""),
        "symbol": col("CONCAT(sy.lib, ':', sy.name)", """
            FROM symbols sy
            JOIN components co ON co.id = sy.component_id
            WHERE co.category_id = :cat_id"""),
        "footprint": col("CONCAT(fp.lib, ':', fp.name)", """
            FROM footprints fp
            JOIN components co ON co.id = fp.component_id
            WHERE co.category_id = :cat_id"""),
        "kicad_value": col("fl.field_value", """
            FROM fields fl
            JOIN components co ON co.id = fl.component_id
            WHERE co.category_id = :cat_id
              AND fl.field_name = 'Kicad_symbol_value'
              AND fl.field_value <> ''"""),
    }

    # Campi personalizzati: { nome_campo: [valori usati] }
    rows = db.execute(text("""
        SELECT fl.field_name, fl.field_value, COUNT(*) AS n
        FROM fields fl
        JOIN components co ON co.id = fl.component_id
        WHERE co.category_id = :cat_id
          AND fl.field_name <> 'Kicad_symbol_value'
          AND fl.field_value IS NOT NULL AND fl.field_value <> ''
        GROUP BY fl.field_name, fl.field_value
        ORDER BY fl.field_name, n DESC, fl.field_value
    """), {"cat_id": category_id}).all()
    fields = {}
    for name, value, _n in rows:
        fields.setdefault(name, []).append(value)
    out["fields"] = fields
    out["field_names"] = get_field_suggestions(db, category_id)
    return out


def get_field_suggestions(db: Session, category_id: int):
    rows = db.execute(text("""
        SELECT DISTINCT fl.field_name
        FROM fields fl
        JOIN components co ON co.id = fl.component_id
        WHERE co.category_id = :cat_id
          AND fl.field_name <> 'Kicad_symbol_value'
        ORDER BY fl.field_name
    """), {"cat_id": category_id}).all()
    return [r[0] for r in rows]


# ── MPN ──

def get_mpns(db: Session, component_id: int):
    return [dict(r) for r in db.execute(text("""
        SELECT m.id, m.mpn_code, m.datasheet, m.preferred,
               mf.id AS manufacturer_id, mf.name AS manufacturer_name
        FROM mpn m
        JOIN manufacturers mf ON mf.id = m.manufacturer_id
        WHERE m.component_id = :id
        ORDER BY m.preferred DESC, m.id
    """), {"id": component_id}).mappings().all()]


def add_mpn(db: Session, component_id: int, data: dict):
    mfr_name = data["manufacturer"].strip()
    row = db.execute(text("SELECT id FROM manufacturers WHERE name = :n"), {"n": mfr_name}).first()
    if row:
        mfr_id = row[0]
    else:
        r = db.execute(text("INSERT INTO manufacturers (name) VALUES (:n)"), {"n": mfr_name})
        mfr_id = r.lastrowid

    r = db.execute(text("""
        INSERT INTO mpn (component_id, manufacturer_id, mpn_code, datasheet, preferred)
        VALUES (:cid, :mid, :mpn, :ds, 0)
    """), {"cid": component_id, "mid": mfr_id, "mpn": data["mpn_code"], "ds": data.get("datasheet", "")})
    db.commit()
    return r.lastrowid


def update_mpn(db: Session, mpn_id: int, data: dict):
    mfr_name = data["manufacturer"].strip()
    row = db.execute(text("SELECT id FROM manufacturers WHERE name = :n"), {"n": mfr_name}).first()
    if row:
        mfr_id = row[0]
    else:
        r = db.execute(text("INSERT INTO manufacturers (name) VALUES (:n)"), {"n": mfr_name})
        mfr_id = r.lastrowid

    db.execute(text("""
        UPDATE mpn SET manufacturer_id = :mid, mpn_code = :mpn, datasheet = :ds
        WHERE id = :id
    """), {"id": mpn_id, "mid": mfr_id, "mpn": data["mpn_code"], "ds": data.get("datasheet", "")})
    db.commit()


def delete_mpn(db: Session, mpn_id: int):
    db.execute(text("DELETE FROM mpn WHERE id = :id"), {"id": mpn_id})
    db.commit()


def set_preferred_mpn(db: Session, component_id: int, mpn_id: int):
    db.execute(text("UPDATE mpn SET preferred = 0 WHERE component_id = :cid AND preferred = 1"),
               {"cid": component_id})
    db.execute(text("UPDATE mpn SET preferred = 1 WHERE id = :id"), {"id": mpn_id})
    db.commit()


# ── Suppliers ──

def get_suppliers(db: Session, component_id: int):
    return [dict(r) for r in db.execute(text("""
        SELECT sp.id, sp.supplier_code, sp.price, sp.stock, sp.currency, sp.last_update,
               s.id AS supplier_id, s.name AS supplier_name, m.mpn_code, m.id AS mpn_id
        FROM supplier_parts sp
        JOIN suppliers s ON s.id = sp.supplier_id
        JOIN mpn m ON m.id = sp.mpn_id
        WHERE m.component_id = :id
        ORDER BY m.mpn_code, s.name
    """), {"id": component_id}).mappings().all()]


def add_supplier_part(db: Session, data: dict):
    sup_name = data["supplier_name"].strip()
    row = db.execute(text("SELECT id FROM suppliers WHERE name = :n"), {"n": sup_name}).first()
    if row:
        sup_id = row[0]
    else:
        r = db.execute(text("INSERT INTO suppliers (name) VALUES (:n)"), {"n": sup_name})
        sup_id = r.lastrowid

    r = db.execute(text("""
        INSERT INTO supplier_parts (mpn_id, supplier_id, supplier_code, price, stock, currency, last_update)
        VALUES (:mpn_id, :sid, :code, :price, :stock, :cur, NOW())
    """), {
        "mpn_id": data["mpn_id"],
        "sid": sup_id,
        "code": data.get("supplier_code", ""),
        "price": data.get("price"),
        "stock": data.get("stock"),
        "cur": data.get("currency", "EUR"),
    })
    db.commit()
    return r.lastrowid


def update_supplier_part(db: Session, part_id: int, data: dict):
    sup_name = data["supplier_name"].strip()
    row = db.execute(text("SELECT id FROM suppliers WHERE name = :n"), {"n": sup_name}).first()
    if row:
        sup_id = row[0]
    else:
        r = db.execute(text("INSERT INTO suppliers (name) VALUES (:n)"), {"n": sup_name})
        sup_id = r.lastrowid

    db.execute(text("""
        UPDATE supplier_parts
        SET supplier_id = :sid, supplier_code = :code, price = :price,
            stock = :stock, currency = :cur, last_update = NOW()
        WHERE id = :id
    """), {
        "id": part_id, "sid": sup_id,
        "code": data.get("supplier_code", ""),
        "price": data.get("price"),
        "stock": data.get("stock"),
        "cur": data.get("currency", "EUR"),
    })
    db.commit()


def delete_supplier_part(db: Session, part_id: int):
    db.execute(text("DELETE FROM supplier_parts WHERE id = :id"), {"id": part_id})
    db.commit()


# ── Categories ──

def list_categories(db: Session):
    sql = """
        SELECT id, name, path, depth, parent_id
        FROM categories
        ORDER BY path
    """
    return db.execute(text(sql)).mappings().all()


def get_category_subtree(db: Session, category_id: int):
    """Categoria + tutte le sue discendenti (match sul path, come nei filtri)."""
    return db.execute(text("""
        SELECT c.id, c.name, c.path, c.depth
        FROM categories c
        JOIN categories root ON root.id = :id
        WHERE c.id = root.id
           OR c.path LIKE CONCAT(root.path, '/%')
        ORDER BY c.depth DESC, c.path DESC
    """), {"id": category_id}).mappings().all()


def preview_category_delete(db: Session, category_id: int):
    """Cosa verrebbe eliminato: sottocategorie e componenti coinvolti."""
    subtree = [dict(r) for r in get_category_subtree(db, category_id)]
    if not subtree:
        return None
    root = next(c for c in subtree if c["id"] == category_id)
    ids = [c["id"] for c in subtree]

    comps = db.execute(text("""
        SELECT c.id, c.description, cat.path AS category_path
        FROM components c
        JOIN categories cat ON cat.id = c.category_id
        WHERE c.category_id IN :ids
        ORDER BY cat.path, c.description
    """).bindparams(bindparam("ids", expanding=True)), {"ids": ids}).mappings().all()

    return {
        "category": root,
        "subcategories": [c for c in subtree if c["id"] != category_id],
        "component_count": len(comps),
        "components": [dict(r) for r in comps][:50],   # anteprima limitata
    }


def delete_category_cascade(db: Session, category_id: int):
    """
    Elimina la categoria, tutte le sue sottocategorie e tutti i componenti
    che vi appartengono (con i relativi dati collegati). Operazione atomica.
    """
    subtree = get_category_subtree(db, category_id)
    if not subtree:
        return None
    cat_ids = [r["id"] for r in subtree]          # già ordinate foglia → radice
    root_path = next(r["path"] for r in subtree if r["id"] == category_id)

    exp = bindparam("ids", expanding=True)
    comp_rows = db.execute(text(
        "SELECT id FROM components WHERE category_id IN :ids"
    ).bindparams(exp), {"ids": cat_ids}).all()
    comp_ids = [r[0] for r in comp_rows]

    if comp_ids:
        cexp = bindparam("cids", expanding=True)
        # Figli dei componenti: eliminati esplicitamente, senza dipendere
        # dalla configurazione ON DELETE delle foreign key.
        db.execute(text("""
            DELETE sp FROM supplier_parts sp
            JOIN mpn m ON m.id = sp.mpn_id
            WHERE m.component_id IN :cids
        """).bindparams(cexp), {"cids": comp_ids})
        for tbl in ("fields", "mpn", "symbols", "footprints"):
            db.execute(text(
                f"DELETE FROM {tbl} WHERE component_id IN :cids"
            ).bindparams(bindparam("cids", expanding=True)), {"cids": comp_ids})
        db.execute(text(
            "DELETE FROM components WHERE id IN :cids"
        ).bindparams(bindparam("cids", expanding=True)), {"cids": comp_ids})

    # Categorie: dalla più profonda alla radice, così nessun parent_id resta orfano
    db.execute(text(
        "DELETE FROM categories WHERE id IN :ids"
    ).bindparams(bindparam("ids", expanding=True)), {"ids": cat_ids})
    db.commit()

    return {
        "path": root_path,
        "deleted_categories": len(cat_ids),
        "deleted_components": len(comp_ids),
    }


def create_category_from_path(db: Session, full_path: str, commit: bool = True):
    parts = [p.strip() for p in full_path.split("/") if p.strip()]
    parent_id = None
    current_path = ""

    for i, part in enumerate(parts):
        current_path = "/".join(parts[:i+1])
        existing = db.execute(text(
            "SELECT id FROM categories WHERE path = :p"
        ), {"p": current_path}).first()

        if existing:
            parent_id = existing[0]
        else:
            r = db.execute(text("""
                INSERT INTO categories (name, parent_id, path, depth)
                VALUES (:name, :pid, :path, :depth)
            """), {"name": part, "pid": parent_id, "path": current_path, "depth": i})
            parent_id = r.lastrowid

    if commit:
        db.commit()
    return parent_id


# ── Manufacturers ──

def list_manufacturers(db: Session):
    return [dict(r) for r in db.execute(text(
        "SELECT id, name, website FROM manufacturers ORDER BY name"
    )).mappings().all()]


# ── Currencies ──

def list_currencies(db: Session):
    return [dict(r) for r in db.execute(text(
        "SELECT code, name, symbol FROM currencies ORDER BY code"
    )).mappings().all()]


# ── Componenti incompleti (symbol / footprint da definire) ──

_HAS_SYMBOL = "EXISTS (SELECT 1 FROM symbols s WHERE s.component_id = c.id AND s.is_preferred = 1)"
_HAS_FOOTPRINT = "EXISTS (SELECT 1 FROM footprints f WHERE f.component_id = c.id AND f.is_preferred = 1)"


def _pending_condition(missing: str) -> str:
    if missing == "symbol":
        return f"NOT {_HAS_SYMBOL}"
    if missing == "footprint":
        return f"NOT {_HAS_FOOTPRINT}"
    return f"(NOT {_HAS_SYMBOL} OR NOT {_HAS_FOOTPRINT})"


def list_pending_components(db: Session, missing: str = "any", category_id: int | None = None):
    """Componenti senza symbol e/o footprint preferito."""
    sql = f"""
        SELECT
            c.id,
            c.description,
            c.category_id,
            cat.path          AS category_path,
            m.mpn_code        AS mpn,
            mf.name           AS manufacturer,
            (SELECT CONCAT(s.lib, ':', s.name)
               FROM symbols s
              WHERE s.component_id = c.id AND s.is_preferred = 1
              LIMIT 1)        AS symbol,
            (SELECT CONCAT(f.lib, ':', f.name)
               FROM footprints f
              WHERE f.component_id = c.id AND f.is_preferred = 1
              LIMIT 1)        AS footprint
        FROM components c
        JOIN categories cat        ON cat.id = c.category_id
        LEFT JOIN mpn m            ON m.component_id = c.id AND m.preferred = 1
        LEFT JOIN manufacturers mf ON mf.id = m.manufacturer_id
        WHERE {_pending_condition(missing)}
    """
    params = {}
    if category_id is not None:
        sql += """
          AND (cat.id = :cat_id OR cat.path LIKE (
                SELECT CONCAT(path, '/%') FROM categories WHERE id = :cat_id
              ))
        """
        params["cat_id"] = category_id
    sql += " ORDER BY cat.path, c.description"
    return [dict(r) for r in db.execute(text(sql), params).mappings().all()]


def count_pending_components(db: Session) -> dict:
    row = db.execute(text(f"""
        SELECT
            COALESCE(SUM(CASE WHEN NOT {_HAS_SYMBOL} THEN 1 ELSE 0 END), 0)    AS symbol,
            COALESCE(SUM(CASE WHEN NOT {_HAS_FOOTPRINT} THEN 1 ELSE 0 END), 0) AS footprint,
            COALESCE(SUM(CASE WHEN NOT {_HAS_SYMBOL} OR NOT {_HAS_FOOTPRINT}
                              THEN 1 ELSE 0 END), 0)                           AS any_missing
        FROM components c
    """)).mappings().first()
    return {"symbol": int(row["symbol"]), "footprint": int(row["footprint"]), "any": int(row["any_missing"])}


def set_kicad_ref(db: Session, component_id: int, table: str, lib: str, name: str):
    """Imposta (o aggiorna) il symbol/footprint preferito di un componente. Non fa commit."""
    assert table in ("symbols", "footprints")
    existing = db.execute(text(
        f"SELECT id FROM {table} WHERE component_id = :cid AND is_preferred = 1"
    ), {"cid": component_id}).first()
    if existing:
        db.execute(text(f"UPDATE {table} SET lib = :lib, name = :name WHERE id = :id"),
                   {"id": existing[0], "lib": lib, "name": name})
    else:
        db.execute(text(f"""
            INSERT INTO {table} (component_id, lib, name, is_preferred)
            VALUES (:cid, :lib, :name, 1)
        """), {"cid": component_id, "lib": lib, "name": name})


def kicad_ref_exists(db: Session, table: str, lib: str, name: str) -> bool:
    """True se il riferimento lib:name è già usato da almeno un componente."""
    assert table in ("symbols", "footprints")
    return db.execute(text(
        f"SELECT 1 FROM {table} WHERE lib = :lib AND name = :name LIMIT 1"
    ), {"lib": lib, "name": name}).first() is not None
