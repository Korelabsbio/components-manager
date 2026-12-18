-- Creata automaticamente all'avvio del backend; script solo per creazione manuale
CREATE TABLE IF NOT EXISTS component_drafts (
    id            CHAR(32)     NOT NULL PRIMARY KEY,
    created_by    INT          NOT NULL,
    created_at    DATETIME     NOT NULL,
    expires_at    DATETIME     NOT NULL,
    status        VARCHAR(16)  NOT NULL DEFAULT 'open',
    note          VARCHAR(500) NOT NULL DEFAULT '',
    rows_json     LONGTEXT     NOT NULL,
    result_json   LONGTEXT     NULL,
    committed_at  DATETIME     NULL,
    INDEX idx_drafts_status (status, expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
