from fastapi import APIRouter, Depends, Body
from fastapi.responses import Response
from sqlalchemy.orm import Session
from sqlalchemy import text
from app.database import get_db
from app.auth import get_current_user, require_write, require_admin
from app import settings_store
import time
import json

router = APIRouter(tags=["kicad"])


@router.post("/kicad/regenerate")
def regenerate_views(db: Session = Depends(get_db), user: dict = Depends(require_write)):
    start = time.time()
    db.execute(text("CALL sp_drop_kicad_views()"))
    db.execute(text("CALL sp_generate_kicad_views()"))
    db.commit()

    result = db.execute(text("""
        SELECT COUNT(*) FROM INFORMATION_SCHEMA.VIEWS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME LIKE 'v_kicad\\_%' ESCAPE '\\\\'
          AND TABLE_NAME <> 'v_kicad_components_base'
    """))
    count = result.scalar()
    elapsed = round(time.time() - start, 2)

    return {
        "message": f"Viste KiCad rigenerate con successo ({count} viste, {elapsed}s)",
        "views_count": count,
        "elapsed": elapsed,
    }


@router.get("/kicad/views")
def list_kicad_views(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    """List all generated KiCad views with their columns."""
    views = db.execute(text("""
        SELECT TABLE_NAME
        FROM INFORMATION_SCHEMA.VIEWS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME LIKE 'v_kicad\\_%' ESCAPE '\\\\'
          AND TABLE_NAME <> 'v_kicad_components_base'
        ORDER BY TABLE_NAME
    """)).all()

    result = []
    for (view_name,) in views:
        cols = db.execute(text("""
            SELECT COLUMN_NAME
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = :vn
            ORDER BY ORDINAL_POSITION
        """), {"vn": view_name}).all()
        result.append({
            "view_name": view_name,
            "columns": [c[0] for c in cols],
        })

    return result


@router.get("/kicad/generate-dbl")
def generate_kicad_dbl(db: Session = Depends(get_db), user: dict = Depends(get_current_user)):
    """Generate .kicad_dbl JSON configuration for KiCad Database Libraries."""

    # Get all kicad views and their columns
    views = db.execute(text("""
        SELECT TABLE_NAME
        FROM INFORMATION_SCHEMA.VIEWS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME LIKE 'v_kicad\\_%' ESCAPE '\\\\'
          AND TABLE_NAME <> 'v_kicad_components_base'
        ORDER BY TABLE_NAME
    """)).all()

    libraries = []
    for (view_name,) in views:
        cols = db.execute(text("""
            SELECT COLUMN_NAME
            FROM INFORMATION_SCHEMA.COLUMNS
            WHERE TABLE_SCHEMA = DATABASE()
              AND TABLE_NAME = :vn
            ORDER BY ORDINAL_POSITION
        """), {"vn": view_name}).all()
        col_names = [c[0] for c in cols]

        # Build human-readable name from view name
        nice_name = view_name.replace("v_kicad_", "").replace("_", " ").title()

        # Standard KiCad properties mapping
        properties = {}
        if "Description" in col_names:
            properties["ki_description"] = "Description"
            # KiCad 9+: 'description' popola il campo Description del simbolo,
            # 'ki_description' resta per compatibilità con le versioni precedenti
            properties["description"] = "Description"
        if "Keywords" in col_names:
            properties["ki_keywords"] = "Keywords"
        if "Datasheet" in col_names:
            properties["datasheet"] = "Datasheet"

        # Columns to skip in extra fields
        skip_cols = {
            "component_id", "category_id", "Description", "Description_Long",
            "Keywords", "Value", "Symbols", "Footprint", "MPN",
            "Manufacturer", "Datasheet", "Model3D",
        }

        # Build fields list
        # ONLY Value has visible_on_add=true so only it shows on the schematic
        fields_list = [
            {
                "column": "Value",
                "name": "Value",
                "visible_on_add": True,
                "visible_in_chooser": True,
            },
            {
                "column": "MPN",
                "name": "MPN",
                "visible_on_add": False,
                "visible_in_chooser": True,
            },
            {
                "column": "Manufacturer",
                "name": "Manufacturer",
                "visible_on_add": False,
                "visible_in_chooser": True,
            },
            {
                "column": "Description",
                "name": "Description",
                "visible_on_add": False,
                "visible_in_chooser": True,
            },
        ]

        # Add Datasheet field if present
        if "Datasheet" in col_names:
            fields_list.append({
                "column": "Datasheet",
                "name": "Datasheet",
                "visible_on_add": False,
                "visible_in_chooser": False,
            })

        # Add extra columns as fields (all not visible on add)
        for col in col_names:
            if col not in skip_cols:
                fields_list.append({
                    "column": col,
                    "name": col,
                    "visible_on_add": False,
                    "visible_in_chooser": False,
                })

        # Add 3D model if present
        if "Model3D" in col_names:
            fields_list.append({
                "column": "Model3D",
                "name": "3D Model",
                "visible_on_add": False,
                "visible_in_chooser": False,
            })

        lib_entry = {
            "name": nice_name,
            "table": view_name,
            "key": "component_id",
            "symbols": "Symbols",
            "footprints": "Footprint",
            "fields": fields_list,
            "properties": properties,
        }

        libraries.append(lib_entry)

    # Build the complete .kicad_dbl structure
    cfg = settings_store.get_dbl_settings()
    dbl = {
        "meta": {
            "version": 0,
        },
        "name": cfg["name"],
        "description": cfg["description"],
        "source": cfg["source"],
        "libraries": libraries,
    }

    return Response(
        content=json.dumps(dbl, indent=2, ensure_ascii=False),
        media_type="application/json",
        headers={
            "Content-Disposition": 'attachment; filename="components_manager.kicad_dbl"',
        },
    )


@router.post("/kicad/update-stored-procedures")
def update_stored_procedures(db: Session = Depends(get_db), user: dict = Depends(require_write)):
    """
    Recreate the stored procedures sp_drop_kicad_views and sp_generate_kicad_views.
    The new version generates views for ALL categories that have components,
    not only leaf categories.
    """
    # Drop and recreate sp_drop_kicad_views (unchanged)
    db.execute(text("DROP PROCEDURE IF EXISTS sp_drop_kicad_views"))
    db.execute(text("""
        CREATE PROCEDURE sp_drop_kicad_views()
        BEGIN
            DECLARE done INT DEFAULT 0;
            DECLARE v_name VARCHAR(255);
            DECLARE cur CURSOR FOR
                SELECT TABLE_NAME FROM INFORMATION_SCHEMA.VIEWS
                WHERE TABLE_SCHEMA = DATABASE()
                  AND TABLE_NAME LIKE 'v_kicad\\_%' ESCAPE '\\\\'
                  AND TABLE_NAME <> 'v_kicad_components_base';
            DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;
            OPEN cur;
            read_loop: LOOP
                FETCH cur INTO v_name;
                IF done THEN LEAVE read_loop; END IF;
                SET @s = CONCAT('DROP VIEW IF EXISTS `', v_name, '`');
                PREPARE stmt FROM @s;
                EXECUTE stmt;
                DEALLOCATE PREPARE stmt;
            END LOOP;
            CLOSE cur;
        END
    """))

    # Drop and recreate sp_generate_kicad_views
    # NEW: generates views for ALL categories that have components (not only leaf)
    db.execute(text("DROP PROCEDURE IF EXISTS sp_generate_kicad_views"))
    db.execute(text("""
        CREATE PROCEDURE sp_generate_kicad_views()
        BEGIN
            DECLARE done INT DEFAULT 0;
            DECLARE v_id INT;
            DECLARE v_path VARCHAR(1024);
            DECLARE v_view_name VARCHAR(255);
            DECLARE v_pivot_cols TEXT;
            DECLARE v_sql TEXT;
            -- Componenti senza symbol o footprint (da definire) esclusi da KiCad
            DECLARE v_complete VARCHAR(255) DEFAULT
                ' AND CHAR_LENGTH(b.Symbols) > 0 AND CHAR_LENGTH(b.Footprint) > 0 ';

            -- Solo categorie con almeno un componente completo (symbol + footprint)
            DECLARE cur CURSOR FOR
                SELECT DISTINCT c.id, c.path
                FROM categories c
                JOIN v_kicad_components_base b ON b.category_id = c.id
                WHERE c.path <> ''
                  AND CHAR_LENGTH(b.Symbols) > 0
                  AND CHAR_LENGTH(b.Footprint) > 0;

            DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;

            SET SESSION group_concat_max_len = 1000000;

            OPEN cur;
            read_loop: LOOP
                FETCH cur INTO v_id, v_path;
                IF done THEN LEAVE read_loop; END IF;

                SET v_view_name = CONCAT(
                    'v_kicad_',
                    LOWER(REPLACE(REPLACE(REPLACE(REPLACE(v_path,
                        '/', '_'), ' ', '_'), '-', '_'), '.', '_'))
                );

                SELECT GROUP_CONCAT(
                           CONCAT(
                               'MAX(CASE WHEN fl.field_name=',
                               QUOTE(field_name),
                               ' THEN fl.field_value END) AS `',
                               REPLACE(field_name, '`', ''),
                               '`'
                           )
                           SEPARATOR ', '
                       )
                  INTO v_pivot_cols
                FROM (
                    SELECT DISTINCT fl.field_name
                    FROM fields fl
                    JOIN components co ON co.id = fl.component_id
                    WHERE co.category_id = v_id
                      AND fl.field_name NOT IN ('Kicad_symbol_value', 'Value')
                ) t;

                IF v_pivot_cols IS NULL OR v_pivot_cols = '' THEN
                    SET v_sql = CONCAT(
                        'CREATE OR REPLACE VIEW `', v_view_name, '` AS ',
                        'SELECT b.* FROM v_kicad_components_base b ',
                        'WHERE b.category_id = ', v_id,
                        v_complete,
                        ' GROUP BY b.component_id'
                    );
                ELSE
                    SET v_sql = CONCAT(
                        'CREATE OR REPLACE VIEW `', v_view_name, '` AS ',
                        'SELECT b.*, ', v_pivot_cols, ' ',
                        'FROM v_kicad_components_base b ',
                        'LEFT JOIN fields fl ON fl.component_id = b.component_id ',
                        'WHERE b.category_id = ', v_id,
                        v_complete,
                        ' GROUP BY b.component_id'
                    );
                END IF;

                SET @s = v_sql;
                PREPARE stmt FROM @s;
                EXECUTE stmt;
                DEALLOCATE PREPARE stmt;

            END LOOP;
            CLOSE cur;
        END
    """))

    db.commit()

    return {"message": "Stored procedures aggiornate. Ora rigenera le viste."}


@router.get("/kicad/dbl-settings")
def get_dbl_settings(user: dict = Depends(get_current_user)):
    """Impostazioni salvate usate per generare il .kicad_dbl."""
    cfg = settings_store.get_dbl_settings()
    if user["role"] != "admin":
        cfg["source"] = {**cfg["source"], "password": ""}
    return cfg


@router.put("/kicad/dbl-settings")
def update_dbl_settings(
    payload: dict = Body(...),
    user: dict = Depends(require_admin),
):
    """Salva su file le impostazioni della sorgente ODBC (persistono ai riavvii)."""
    return settings_store.save_dbl_settings(
        source=payload.get("source") or {},
        name=payload.get("name"),
        description=payload.get("description"),
    )
