from sqlalchemy import text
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


def create_component(db: Session, data: dict):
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


def create_category_from_path(db: Session, full_path: str):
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
