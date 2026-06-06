# Components Manager — KiCad Database Library Manager

A full-stack web application for managing electronic component libraries for **KiCad 10** via ODBC Database Libraries.

## Features

- **Component Database** — Full CRUD for electronic components with categories, MPN, manufacturers, suppliers, fields
- **KiCad Integration** — ODBC connection via `.kicad_dbl` with auto-generated SQL views
- **Category Tree** — Expandable sidebar with component counts and search
- **Parametric Filters** — Filter components by field values (tolerance, voltage, package, etc.)
- **CSV Import/Export** — Bulk import with preview, duplicate detection, skip/overwrite modes
- **Component Photos** — Display component images in detail view
- **JWT Authentication** — Login with role-based access (admin, read/write, read-only)
- **User Management** — Admin panel for creating users and managing permissions
- **KiCad Plugin** — Python plugin for KiCad 10 PCB editor (regenerate views, update .kicad_dbl, open webapp)

## Architecture

```
Frontend (React + MUI)  ←→  Backend (FastAPI)  ←→  MariaDB
                                                      ↕
KiCad 10  ←→  ODBC Driver  ←→  SQL Views  ←→  MariaDB
```

## Tech Stack

- **Backend**: Python, FastAPI, SQLAlchemy, PyJWT, bcrypt
- **Frontend**: React 18, Vite, Material UI 9
- **Database**: MariaDB (MySQL compatible)
- **KiCad**: ODBC Database Libraries, Python Action Plugin

## Quick Start

See the included **Installation Guide** (Word document) for detailed setup instructions.

### 1. Database
```sql
-- Execute database/schema.sql in MariaDB
source database/schema.sql;
```

### 2. Backend
```bash
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your database credentials
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

### 4. First Login
Open http://localhost:5173, click "Primo accesso? Crea l'account admin", create your admin account.

## Project Structure

```
components_webapp/
├── .env.example              # Environment template
├── requirements.txt          # Python dependencies
├── database/
│   └── schema.sql            # Complete database schema
├── app/
│   ├── main.py               # FastAPI application
│   ├── config.py             # Configuration
│   ├── database.py           # DB connection
│   ├── auth.py               # JWT authentication
│   ├── queries.py            # SQL queries
│   └── routers/
│       ├── auth.py           # Login, register, user management
│       ├── components.py     # Components CRUD + filtered search
│       ├── categories.py     # Categories, manufacturers, currencies
│       ├── kicad.py          # View generation, .kicad_dbl
│       └── csv_io.py         # CSV import/export with preview
├── frontend/
│   ├── package.json
│   ├── vite.config.js
│   └── src/
│       ├── App.jsx
│       ├── api.js
│       ├── components/
│       │   └── Navbar.jsx
│       └── pages/
│           ├── LoginPage.jsx
│           ├── ListPage.jsx
│           ├── DetailPage.jsx
│           ├── NewPage.jsx
│           ├── EditPage.jsx
│           └── UsersPage.jsx
└── kicad_plugin/
    ├── __init__.py           # KiCad 10 Action Plugin
    ├── config.json           # Plugin configuration
    └── icon_*.png            # Toolbar icons
```

## License

MIT

## Contributing

Contributions welcome! Please open an issue or pull request.
