# MediVault Setup Guide

This guide will help you set up and run MediVault locally.

## Prerequisites

- **Node.js** (v20+)
- **npm** (v9+)
- **PostgreSQL** (v14+) - for local development
- **Docker & Docker Compose** (optional, for containerized setup)

## Quick Start (Local Development)

### 1. Clone and Install Dependencies

```bash
# Clone the repository
git clone <repository-url>
cd medivault

# Install root dependencies
npm install

# Install backend dependencies
cd backend
npm install
cd ..

# Install frontend dependencies
cd frontend
npm install
cd ..
```

### 2. Setup PostgreSQL Database

You have two options:

**Option A: Local PostgreSQL Installation**
```bash
# Create a new database
createdb medivault

# Set your PostgreSQL user and password
# Then update backend/.env with your credentials
```

**Option B: PostgreSQL Docker Container**
```bash
docker run --name medivault_db \
  -e POSTGRES_USER=medivault_admin \
  -e POSTGRES_PASSWORD=securepassword123 \
  -e POSTGRES_DB=medivault \
  -p 5432:5432 \
  -d postgres:16-alpine
```

### 3. Configure Environment Variables

#### Root Level (`.env`)
```bash
# Copy template and edit
cp .env.example .env

# Edit .env with your settings
# GEMINI_API_KEY=your_gemini_api_key_here
# VITE_API_URL=http://localhost:5000
# NODE_ENV=development
```

#### Backend (Backend/.env`)
```bash
cd backend

# Copy template
cp .env.example .env

# Edit .env with your settings:
# - DATABASE_URL (if using local PostgreSQL)
# - JWT_SECRET (generate a random string)
# - PORT (default: 5000)
# - FRONTEND_URL (default: http://localhost:5173)

cd ..
```

#### Frontend (`frontend/.env`)
```bash
cd frontend

# Copy template
cp .env.example .env

# Default settings should work for local development
# VITE_API_URL=http://localhost:5000

cd ..
```

### 4. Initialize Database Schema

```bash
cd backend
npm run db:init
cd ..
```

This will:
- Connect to your PostgreSQL database
- Create all required tables
- Create indexes for performance
- Set up relationships between tables

### 5. Start the Application

You need to run three servers in separate terminal windows:

**Terminal 1: Backend API Server**
```bash
cd backend
npm run dev
```
- Backend available at: `http://localhost:5000`
- Health check: `http://localhost:5000/api/health`
- API Documentation: `http://localhost:5000/api-docs`

**Terminal 2: Frontend Development Server**
```bash
cd frontend
npm run dev
```
- Frontend available at: `http://localhost:5173`
- The frontend proxies `/api` requests to the backend

**Terminal 3 (Optional): Root Development Server**
```bash
npm run dev
```
- Available at: `http://localhost:3000`
- This serves the frontend with Vite middleware

## Using Docker Compose (Recommended for Production-like Environment)

### Build and Start All Services

```bash
docker-compose up --build
```

This will start:
- **PostgreSQL Database**: Port 5432 (internal)
- **Backend API**: Port 5000
- **Frontend**: Port 5173 (or 80 in production mode)

### Access the Application

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000`
- API Docs: `http://localhost:5000/api-docs`
- Health Check: `http://localhost:5000/api/health`

### View Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f backend
docker-compose logs -f frontend
docker-compose logs -f db
```

### Stop Services

```bash
docker-compose down
```

### Stop and Remove All Data

```bash
docker-compose down -v
```

## Troubleshooting

### Port Already in Use

If ports 5000 or 5173 are already in use:

```bash
# Backend: Change PORT in backend/.env
# Example: PORT=5001

# Frontend: Use Vite flag
cd frontend
npm run dev -- --port 5174
```

### Database Connection Error

1. **Check PostgreSQL is running:**
   ```bash
   # Local PostgreSQL
   psql -U medivault_admin -d medivault
   
   # Docker PostgreSQL
   docker ps | grep postgres
   ```

2. **Verify DATABASE_URL format:**
   ```
   postgresql://username:password@localhost:5432/medivault
   ```

3. **Reset database schema:**
   ```bash
   cd backend
   npm run db:init
   ```

### Module Not Found Error

```bash
# Clear all dependencies and reinstall
rm -rf node_modules backend/node_modules frontend/node_modules
npm install
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
```

### Frontend Cannot Connect to Backend

1. Check backend is running on port 5000
2. Verify `VITE_API_URL` in `frontend/.env` is correct
3. Clear browser cache and restart dev server
4. Check CORS settings in `backend/src/index.ts`

### Hot Reload Not Working

```bash
# Restart the development servers
# Clear browser cache (Ctrl+Shift+Delete)
# Check that file watchers are enabled in your IDE
```

## Project Structure

```
medivault/
├── backend/                    # Express.js API server
│   ├── src/
│   │   ├── controllers/        # Request handlers
│   │   ├── routes/             # API route definitions
│   │   ├── middleware/         # Auth & custom middleware
│   │   ├── db/                 # Database config & schema
│   │   ├── types/              # TypeScript definitions
│   │   └── index.ts            # Server entry point
│   ├── package.json
│   ├── tsconfig.json
│   ├── Dockerfile
│   └── .env.example
│
├── frontend/                   # React/Vite frontend
│   ├── src/
│   │   ├── components/         # React components
│   │   ├── pages/              # Page components
│   │   ├── lib/                # Utilities & API client
│   │   ├── App.tsx             # Root component
│   │   └── main.tsx            # Entry point
│   ├── package.json
│   ├── vite.config.ts
│   ├── Dockerfile
│   └── .env.example
│
├── docker-compose.yml          # Docker Compose configuration
├── package.json                # Root scripts
├── README.md                   # Project documentation
└── SETUP.md                    # This file
```

## API Documentation

Once the backend is running, access the Swagger API documentation at:
```
http://localhost:5000/api-docs
```

This interactive documentation allows you to:
- View all available endpoints
- Test API calls directly
- See request/response schemas

## Environment Variables Reference

### Frontend Variables (`frontend/.env`)
| Variable | Description | Default |
|----------|-------------|---------|
| `VITE_API_URL` | Backend API base URL | `http://localhost:5000` |
| `VITE_GEMINI_API_KEY` | Gemini API key for AI features | (optional) |

### Backend Variables (`backend/.env`)
| Variable | Description | Default |
|----------|-------------|---------|
| `NODE_ENV` | Environment (development/production) | `development` |
| `PORT` | Server port | `5000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://...` |
| `JWT_SECRET` | Secret key for JWT tokens | (required) |
| `FRONTEND_URL` | Frontend URL for CORS | `http://localhost:5173` |

## Next Steps

1. Create your first user account via `/register` endpoint or UI
2. Log in and start using the POS system
3. Manage inventory, customers, and sales
4. View audit logs for all transactions

## Support

For issues or questions, please refer to the [README.md](README.md) file or create an issue on the repository.
