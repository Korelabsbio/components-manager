-- ═══════════════════════════════════════════════════════════════
-- Components Manager - Database Schema
-- MariaDB / MySQL
-- ═══════════════════════════════════════════════════════════════

CREATE DATABASE IF NOT EXISTS components_kicad
  CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;

USE components_kicad;

-- ── Currencies ──
CREATE TABLE IF NOT EXISTS currencies (
    code VARCHAR(3) PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    symbol VARCHAR(5) DEFAULT ''
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO currencies (code, name, symbol) VALUES
    ('EUR', 'Euro', '€'),
    ('USD', 'US Dollar', '$'),
    ('GBP', 'British Pound', '£'),
    ('CHF', 'Swiss Franc', 'CHF'),
    ('JPY', 'Japanese Yen', '¥'),
    ('CNY', 'Chinese Yuan', '¥');

-- ── Categories (tree with path) ──
CREATE TABLE IF NOT EXISTS categories (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    parent_id INT DEFAULT NULL,
    path VARCHAR(500) NOT NULL DEFAULT '',
    depth INT NOT NULL DEFAULT 0,
    FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE,
    UNIQUE KEY uq_path (path)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Components ──
CREATE TABLE IF NOT EXISTS components (
    id INT AUTO_INCREMENT PRIMARY KEY,
    description VARCHAR(255) NOT NULL,
    description_long TEXT DEFAULT '',
    keywords VARCHAR(500) DEFAULT '',
    category_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Symbols (KiCad schematic symbols) ──
CREATE TABLE IF NOT EXISTS symbols (
    id INT AUTO_INCREMENT PRIMARY KEY,
    component_id INT NOT NULL,
    lib VARCHAR(100) NOT NULL,
    name VARCHAR(100) NOT NULL,
    is_preferred TINYINT(1) DEFAULT 0,
    FOREIGN KEY (component_id) REFERENCES components(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Footprints (KiCad PCB footprints) ──
CREATE TABLE IF NOT EXISTS footprints (
    id INT AUTO_INCREMENT PRIMARY KEY,
    component_id INT NOT NULL,
    lib VARCHAR(100) NOT NULL,
    name VARCHAR(100) NOT NULL,
    is_preferred TINYINT(1) DEFAULT 0,
    FOREIGN KEY (component_id) REFERENCES components(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Fields (EAV - dynamic component properties) ──
CREATE TABLE IF NOT EXISTS fields (
    id INT AUTO_INCREMENT PRIMARY KEY,
    component_id INT NOT NULL,
    field_name VARCHAR(100) NOT NULL,
    field_value VARCHAR(500) NOT NULL,
    FOREIGN KEY (component_id) REFERENCES components(id) ON DELETE CASCADE,
    INDEX idx_fields_comp (component_id),
    INDEX idx_fields_name (field_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Manufacturers ──
CREATE TABLE IF NOT EXISTS manufacturers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── MPN (Manufacturer Part Numbers) ──
CREATE TABLE IF NOT EXISTS mpn (
    id INT AUTO_INCREMENT PRIMARY KEY,
    component_id INT NOT NULL,
    manufacturer_id INT NOT NULL,
    mpn_code VARCHAR(100) NOT NULL,
    datasheet VARCHAR(500) DEFAULT '',
    preferred TINYINT(1) DEFAULT 0,
    preferred_flag TINYINT(1) AS (IF(preferred = 1, 1, NULL)) STORED,
    FOREIGN KEY (component_id) REFERENCES components(id) ON DELETE CASCADE,
    FOREIGN KEY (manufacturer_id) REFERENCES manufacturers(id) ON DELETE RESTRICT,
    UNIQUE KEY uq_preferred (component_id, preferred_flag)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Suppliers ──
CREATE TABLE IF NOT EXISTS suppliers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Supplier Parts ──
CREATE TABLE IF NOT EXISTS supplier_parts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    mpn_id INT NOT NULL,
    supplier_id INT NOT NULL,
    supplier_code VARCHAR(100) DEFAULT '',
    price DECIMAL(12, 4) DEFAULT NULL,
    currency VARCHAR(3) DEFAULT 'EUR',
    stock INT DEFAULT NULL,
    url VARCHAR(500) DEFAULT '',
    FOREIGN KEY (mpn_id) REFERENCES mpn(id) ON DELETE CASCADE,
    FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Aliases ──
CREATE TABLE IF NOT EXISTS aliases (
    id INT AUTO_INCREMENT PRIMARY KEY,
    component_id INT NOT NULL,
    alias_name VARCHAR(255) NOT NULL,
    FOREIGN KEY (component_id) REFERENCES components(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── 3D Models (STEP files) ──
CREATE TABLE IF NOT EXISTS component_3d_step (
    id INT AUTO_INCREMENT PRIMARY KEY,
    component_id INT NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    is_preferred TINYINT(1) DEFAULT 0,
    FOREIGN KEY (component_id) REFERENCES components(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ── Users (authentication) ──
CREATE TABLE IF NOT EXISTS users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('readonly', 'readwrite', 'admin') NOT NULL DEFAULT 'readonly',
    full_name VARCHAR(100) DEFAULT '',
    email VARCHAR(100) DEFAULT '',
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;


-- ═══════════════════════════════════════════════════════════════
-- KiCad Base View
-- ═══════════════════════════════════════════════════════════════

CREATE OR REPLACE VIEW v_kicad_components_base AS
SELECT
    c.id                       AS component_id,
    c.category_id,
    c.description              AS Description,
    c.description_long         AS Description_Long,
    c.keywords                 AS Keywords,
    (SELECT fl.field_value FROM fields fl
     WHERE fl.component_id = c.id
       AND fl.field_name = 'Kicad_symbol_value'
     LIMIT 1)                  AS `Value`,
    CONCAT(s.lib, ':', s.name) AS Symbols,
    CONCAT(f.lib, ':', f.name) AS Footprint,
    m.mpn_code                 AS MPN,
    mf.name                    AS Manufacturer,
    m.datasheet                AS Datasheet,
    step.file_path             AS Model3D
FROM components c
LEFT JOIN symbols s              ON s.component_id = c.id AND s.is_preferred = 1
LEFT JOIN footprints f           ON f.component_id = c.id AND f.is_preferred = 1
LEFT JOIN mpn m                  ON m.component_id = c.id AND m.preferred = 1
LEFT JOIN manufacturers mf       ON mf.id = m.manufacturer_id
LEFT JOIN component_3d_step step ON step.component_id = c.id AND step.is_preferred = 1;


-- ═══════════════════════════════════════════════════════════════
-- Stored Procedures for KiCad View Generation
-- ═══════════════════════════════════════════════════════════════

DELIMITER $$

CREATE PROCEDURE IF NOT EXISTS sp_drop_kicad_views()
BEGIN
    DECLARE done INT DEFAULT 0;
    DECLARE v_name VARCHAR(255);
    DECLARE cur CURSOR FOR
        SELECT TABLE_NAME FROM INFORMATION_SCHEMA.VIEWS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME LIKE 'v_kicad\_%' ESCAPE '\\'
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
END$$

CREATE PROCEDURE IF NOT EXISTS sp_generate_kicad_views()
BEGIN
    DECLARE done INT DEFAULT 0;
    DECLARE v_id INT;
    DECLARE v_path VARCHAR(1024);
    DECLARE v_view_name VARCHAR(255);
    DECLARE v_pivot_cols TEXT;
    DECLARE v_sql TEXT;

    DECLARE cur CURSOR FOR
        SELECT DISTINCT c.id, c.path
        FROM categories c
        JOIN components co ON co.category_id = c.id
        WHERE c.path <> '';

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
                ' GROUP BY b.component_id'
            );
        ELSE
            SET v_sql = CONCAT(
                'CREATE OR REPLACE VIEW `', v_view_name, '` AS ',
                'SELECT b.*, ', v_pivot_cols, ' ',
                'FROM v_kicad_components_base b ',
                'LEFT JOIN fields fl ON fl.component_id = b.component_id ',
                'WHERE b.category_id = ', v_id,
                ' GROUP BY b.component_id'
            );
        END IF;

        SET @s = v_sql;
        PREPARE stmt FROM @s;
        EXECUTE stmt;
        DEALLOCATE PREPARE stmt;

    END LOOP;
    CLOSE cur;
END$$

DELIMITER ;
