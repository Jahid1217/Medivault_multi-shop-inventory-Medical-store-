# MediVault

MediVault is a two-part pharmacy inventory and POS application:

- `backend/`: Express API, database access, authentication, Swagger docs, and backend Docker image.
- `frontend/`: React/Vite client, Nginx config, and frontend Docker image.

The repository root is kept for project-wide files only: Docker Compose, Git ignores, and this README.

## Project Structure

```text
medivault/
|-- backend/
|   |-- src/
|   |-- Dockerfile
|   |-- openapi.yaml
|   |-- package.json
|   `-- tsconfig.json
|-- frontend/
|   |-- src/
|   |-- Dockerfile
|   |-- index.html
|   |-- nginx.conf
|   |-- package.json
|   `-- vite.config.ts
|-- .gitignore
|-- docker-compose.yml
`-- README.md
```

## Local Development

Install dependencies separately for each app:

```bash
cd backend
npm install
npm run db:init:sqlite
npm run dev
```

```bash
cd frontend
npm install
npm run dev
```

Local URLs:

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`
- API docs: `http://localhost:5000/api-docs`

The backend uses SQLite for local development when `DATABASE_URL` is not set. To use PostgreSQL locally, set `DATABASE_URL` in `backend/.env` and run:

```bash
cd backend
npm run db:init
```

## Docker Compose

Docker Compose starts PostgreSQL, the backend, and the frontend:

```bash
docker compose up --build
```

Services:

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- PostgreSQL: `localhost:5432`

Stop the stack:

```bash
docker compose down
```

## Environment Files

Environment files are app-specific and ignored by Git:

- `backend/.env`
- `frontend/.env`

Use the committed examples as templates:

- `backend/.env.example`
- `frontend/.env.example`

## Useful Commands

Backend:

```bash
cd backend
npm run dev
npm run build
npm run db:init:sqlite
```

Frontend:

```bash
cd frontend
npm run dev
npm run build
npm run lint
```
