# Medivault - Multi-Shop Inventory Management System for Medical Stores

A comprehensive, full-stack inventory management and point-of-sale (POS) solution specifically designed for multi-shop medical stores. Medivault provides real-time inventory tracking, customer management, employee administration, and detailed audit logging across multiple store locations.

---

## Table of Contents

- [Quick Start](#quick-start) ⭐
- [Project Overview](#project-overview)
- [Key Features](#key-features)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Installation & Setup](#installation--setup)
- [System Architecture & Workflow](#system-architecture--workflow)
- [Running the Application](#running-the-application)
- [Docker Deployment](#docker-deployment)
- [Development Workflow](#development-workflow)
- [API Documentation](#api-documentation)
- [Database Schema](#database-schema)
- [Environment Variables](#environment-variables)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)

---

## Quick Start

Want to get up and running quickly? 

👉 **[See the Complete Setup Guide (SETUP.md)](SETUP.md)** for detailed instructions on:
- Setting up the database
- Configuring environment variables
- Running the application locally
- Using Docker Compose
- Troubleshooting common issues

### TL;DR (Docker)

```bash
# Prerequisites: Docker & Docker Compose installed

# Clone and start
git clone <repository-url>
cd medivault
docker-compose up --build

# Access
# Frontend: http://localhost:5173
# Backend: http://localhost:5000
# API Docs: http://localhost:5000/api-docs
```

### TL;DR (Local Development)

```bash
# Install dependencies
npm install
cd backend && npm install && cd ..
cd frontend && npm install && cd ..

# Setup environment files (see SETUP.md)
cd backend && npm run db:init && cd ..

# Terminal 1: Backend
cd backend && npm run dev

# Terminal 2: Frontend  
cd frontend && npm run dev

# Frontend at http://localhost:5173
# Backend at http://localhost:5000
```

---

## Project Overview

**Medivault** is a robust, scalable inventory management system tailored for multi-location medical store operations. It enables authorized users to manage medicines, customers, employees, sales transactions, and purchase orders while maintaining comprehensive audit trails for compliance and accountability.

### Core Capabilities

- **Inventory Management**: Real-time medicine stock tracking, quantity monitoring, and automatic low-stock alerts
- **Point of Sale (POS)**: Efficient transaction processing with basket management and payment handling
- **Customer Management**: Comprehensive customer profiles with purchase history and preferences
- **Employee Management**: User role-based access control with employee profiles and shift management
- **Purchase Orders**: Supplier management and purchase order tracking
- **Sales Analytics**: Dashboard with key metrics, revenue tracking, and performance analytics
- **Audit Logging**: Complete transaction and operation logs for compliance and auditing purposes
- **Multi-Location Support**: Support for multiple store locations with centralized management

---

## Key Features

✅ **Real-Time Inventory Tracking** - Live stock levels across multiple locations
✅ **Advanced Authentication** - Secure login and role-based access control
✅ **POS System** - Fast, user-friendly point-of-sale interface
✅ **Customer Profiles** - Detailed customer information and purchase history
✅ **Dashboard Analytics** - Key metrics and business intelligence
✅ **Audit Trail** - Complete logging of all transactions and operations
✅ **Responsive UI** - Works on desktop and tablet devices
✅ **Docker Support** - Containerized deployment for easy scaling

---

## Technology Stack

### Frontend
- **Framework**: React 18+ with TypeScript
- **Build Tool**: Vite
- **Styling**: CSS
- **HTTP Client**: Axios-based API client
- **State Management**: Context API
- **UI Framework**: Modern responsive design

### Backend
- **Runtime**: Node.js
- **Framework**: Express.js
- **Language**: TypeScript
- **Database**: SQL (PostgreSQL/MySQL compatible)
- **Authentication**: Token-based (JWT)
- **Documentation**: OpenAPI/Swagger

### DevOps & Infrastructure
- **Containerization**: Docker & Docker Compose
- **Web Server**: Nginx (frontend)
- **API Server**: Express.js (backend)
- **Reverse Proxy**: Nginx configuration included

### Development Tools
- **Package Manager**: npm
- **Version Control**: Git
- **Configuration**: Firebase integration for extended features

---

## Project Structure

```
medivault/
├── frontend/                    # React frontend application
│   ├── src/
│   │   ├── components/         # Reusable React components
│   │   ├── pages/              # Page components (Login, Dashboard, POS, etc.)
│   │   ├── lib/                # Utility functions and API client
│   │   ├── App.tsx             # Root component
│   │   ├── main.tsx            # Entry point
│   │   └── index.css           # Global styles
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   ├── Dockerfile              # Frontend Docker image
│   ├── nginx.conf              # Nginx configuration
│   └── README.md
│
├── backend/                     # Node.js/Express backend
│   ├── src/
│   │   ├── controllers/        # Request handlers for each resource
│   │   ├── routes/             # API route definitions
│   │   ├── middleware/         # Authentication and custom middleware
│   │   ├── db/                 # Database initialization and schema
│   │   ├── types/              # TypeScript type definitions
│   │   └── index.ts            # Express server setup
│   ├── package.json
│   ├── tsconfig.json
│   ├── openapi.yaml            # API documentation
│   ├── Dockerfile              # Backend Docker image
│   └── src/db/schema.sql       # Database schema
│
├── docker-compose.yml          # Docker Compose configuration
├── package.json                # Root package configuration
├── tsconfig.json               # Root TypeScript config
├── firebase-applet-config.json # Firebase configuration
└── README.md                   # This file
```

---

## Prerequisites

Ensure you have the following installed on your system:

- **Node.js** (v16.0.0 or higher) - [Download](https://nodejs.org/)
- **npm** (v7.0.0 or higher) - Comes with Node.js
- **Docker** & **Docker Compose** (for containerized deployment) - [Download](https://www.docker.com/products/docker-desktop)
- **Git** (for version control) - [Download](https://git-scm.com/)

### Verify Installation

```bash
node --version    # Should show v16.0.0 or higher
npm --version     # Should show v7.0.0 or higher
docker --version  # Optional, for Docker deployment
```

---

## Installation & Setup

### 1. Clone the Repository

```bash
git clone <repository-url>
cd medivault
```

### 2. Install Root Dependencies

```bash
npm install
```

### 3. Install Backend Dependencies

```bash
cd backend
npm install
cd ..
```

### 4. Install Frontend Dependencies

```bash
cd frontend
npm install
cd ..
```

### 5. Configure Environment Variables

Create or update the following environment files:

#### `.env.local` (Root Level)
```env
VITE_API_URL=http://localhost:5000
GEMINI_API_KEY=your_api_key_here
```

#### `backend/.env`
```env
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://user:password@localhost:5432/medivault
JWT_SECRET=your_secret_key_here
FIREBASE_PROJECT_ID=your_firebase_project_id
```

#### `frontend/.env`
```env
VITE_API_URL=http://localhost:5000
```

### 6. Initialize Database

If using a local SQL database:

```bash
cd backend/src/db
# Execute schema.sql in your database client
# Or run initialization script if available
cd ../../../
```

---

## System Architecture & Workflow

### Application Architecture

```
┌─────────────────────────────────────────────────────────┐
│                   Client Browsers                        │
├─────────────────────────────────────────────────────────┤
│              React Frontend (Vite)                       │
│  - Login/Register                                        │
│  - Dashboard, POS, Inventory Management                  │
│  - Customer & Employee Management                        │
│  - Audit Logs Viewer                                     │
├─────────────────────────────────────────────────────────┤
│           Nginx (Reverse Proxy/Load Balancer)           │
├─────────────────────────────────────────────────────────┤
│           Express.js Backend (TypeScript)                │
│  ├─ Authentication Middleware (JWT)                     │
│  ├─ Route Controllers                                    │
│  │  ├─ Auth (Login, Register, Verify)                   │
│  │  ├─ Customers (CRUD operations)                      │
│  │  ├─ Employees (CRUD operations)                      │
│  │  ├─ Medicines (Inventory management)                 │
│  │  ├─ Sales (POS transactions)                         │
│  │  ├─ Purchases (Order management)                     │
│  │  ├─ Dashboard (Analytics/Metrics)                    │
│  │  └─ Audit (Logging & compliance)                     │
│  └─ Database Access Layer                               │
├─────────────────────────────────────────────────────────┤
│         SQL Database (PostgreSQL/MySQL)                 │
│  - Users, Customers, Employees                          │
│  - Medicines, Sales, Purchases                          │
│  - Audit Logs, Transactions                             │
├─────────────────────────────────────────────────────────┤
│        Firebase (Auth & Extended Features)              │
└─────────────────────────────────────────────────────────┘
```

### User Workflow

1. **Authentication**: User logs in via Login page (JWT-based authentication)
2. **Dashboard**: Authorized user sees analytics and key metrics
3. **Operations**:
   - Manage inventory (medicines)
   - Create sales transactions via POS
   - Manage customers and employees
   - Create purchase orders
4. **Audit Trail**: All operations are logged and can be viewed by authorized users
5. **Multi-Location**: Users can switch between different store locations

---

## Running the Application

### Development Mode (Without Docker)

#### Terminal 1: Start Backend Server

```bash
cd backend
npm run dev
```

Backend will be available at: `http://localhost:5000`

#### Terminal 2: Start Frontend Development Server

```bash
cd frontend
npm run dev
```

Frontend will be available at: `http://localhost:5173` (default Vite port)

#### Terminal 3: Run Root Dev Server (Optional)

```bash
npm run dev
```

### Production Mode

#### Build Frontend

```bash
cd frontend
npm run build
```

Output will be in `frontend/dist/`

#### Build Backend

```bash
cd backend
npm run build
```

---

## Docker Deployment

### Using Docker Compose (Recommended)

```bash
docker-compose up --build
```

This will:
- Build the frontend and backend images
- Start all services (frontend, backend, database)
- Expose the application on `http://localhost`

### Services Started

- **Frontend**: http://localhost:5173 (dev) or http://localhost:80 (Docker)
- **Backend API**: http://localhost:5000
- **Database**: Configured in docker-compose.yml (port 5432)

### Stop Services

```bash
docker-compose down
```

### View Logs

```bash
docker-compose logs -f [service-name]
# Example:
docker-compose logs -f backend
docker-compose logs -f frontend
```

---

## Development Workflow

### Code Organization

#### Backend Workflow

1. **Create Route** in `backend/src/routes/`
2. **Create Controller** in `backend/src/controllers/`
3. **Define Types** in `backend/src/types/`
4. **Update Schema** if needed in `backend/src/db/schema.sql`
5. **Test via API** (Postman, curl, or API client)

#### Frontend Workflow

1. **Create Component** in `frontend/src/components/`
2. **Create Page** in `frontend/src/pages/`
3. **Update Types** in `frontend/src/types.ts`
4. **Use API Client** from `frontend/src/lib/apiClient.ts`
5. **Test in Browser**

### Development Commands

```bash
# Root level
npm install              # Install all dependencies
npm run dev              # Run all services in development

# Backend
cd backend
npm run dev              # Start backend with hot reload
npm run build            # Build for production
npm run lint             # Run linter (if configured)

# Frontend
cd frontend
npm run dev              # Start Vite dev server
npm run build            # Build for production
npm run preview          # Preview production build locally
npm run lint             # Run linter (if configured)
```

---

## API Documentation

API documentation is available in the `backend/openapi.yaml` file.

### Main Endpoints

| Resource | Endpoints |
|----------|-----------|
| **Auth** | `POST /api/auth/login`, `POST /api/auth/register`, `GET /api/auth/verify` |
| **Customers** | `GET/POST /api/customers`, `GET/PUT/DELETE /api/customers/:id` |
| **Employees** | `GET/POST /api/employees`, `GET/PUT/DELETE /api/employees/:id` |
| **Medicines** | `GET/POST /api/medicines`, `GET/PUT/DELETE /api/medicines/:id` |
| **Sales** | `GET/POST /api/sales`, `GET /api/sales/:id` |
| **Purchases** | `GET/POST /api/purchases`, `GET/PUT/DELETE /api/purchases/:id` |
| **Dashboard** | `GET /api/dashboard/metrics`, `GET /api/dashboard/analytics` |
| **Audit** | `GET /api/audit/logs`, `GET /api/audit/logs/:id` |

### Authentication

All protected endpoints require a JWT token in the Authorization header:

```
Authorization: Bearer <jwt_token>
```

---

## Database Schema

The database schema is defined in `backend/src/db/schema.sql` and includes tables for:

- **users** - User accounts and authentication
- **customers** - Customer information and profiles
- **employees** - Employee records and roles
- **medicines** - Inventory of medicines with pricing and stock levels
- **sales** - Sales transactions and line items
- **purchases** - Purchase orders from suppliers
- **audit_logs** - Comprehensive audit trail of all operations

The schema is automatically initialized when the backend connects to the database.

---

## Environment Variables

### Frontend (`.env`)

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_API_URL` | Backend API base URL | `http://localhost:5000` |

### Backend (`.env`)

| Variable | Description | Example |
|----------|-------------|---------|
| `NODE_ENV` | Environment (development/production) | `development` |
| `PORT` | Server port | `5000` |
| `DATABASE_URL` | Database connection string | `postgresql://user:pass@localhost/medivault` |
| `JWT_SECRET` | Secret key for JWT signing | `your_secret_key` |
| `FIREBASE_PROJECT_ID` | Firebase project ID | `your_project_id` |

---

## Troubleshooting

### Port Already in Use

If ports 5000 or 5173 are already in use:

```bash
# Change backend port in backend/.env
PORT=5001

# Change frontend port with Vite flag
cd frontend
npm run dev -- --port 5174
```

### Database Connection Error

1. Verify database credentials in `.env`
2. Ensure database server is running
3. Check database URL format

### Module Not Found Error

```bash
# Clear node_modules and reinstall
rm -rf node_modules backend/node_modules frontend/node_modules
npm install
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
```

### Docker Build Failures

```bash
# Clean up Docker resources
docker system prune -a

# Rebuild from scratch
docker-compose down
docker-compose up --build
```

### Hot Reload Not Working

- Restart the development server
- Clear browser cache
- Check that file watchers are enabled in your IDE

---

## Contributing

1. Create a feature branch: `git checkout -b feature/your-feature`
2. Commit your changes: `git commit -m 'Add your feature'`
3. Push to the branch: `git push origin feature/your-feature`
4. Open a Pull Request for review

---

## Support & Contact

For issues, questions, or suggestions, please open an issue in the repository or contact the development team.

---

**Last Updated**: April 2026
**Version**: 1.0.0
