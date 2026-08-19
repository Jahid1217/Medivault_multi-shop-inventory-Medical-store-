# MediVault — Pharmacy Inventory & POS Management System

MediVault is a full-stack web application designed for **pharmacy owners, pharmacists, and employees** to manage medicine inventory, process sales at a point-of-sale (POS) terminal, track customer deliveries, manage staff, and monitor business performance — all from a single dashboard.

**Target users:** Independent pharmacies, small-to-medium retail medicine shops, and pharmacy chains that need a lightweight, self-hosted management solution.

---

## Table of Contents

- [Features](#features)
- [System Workflow](#system-workflow)
- [Module Documentation](#module-documentation)
- [Installation & Setup](#installation--setup)
- [Database & Data Structure](#database--data-structure)
- [User Interface Guide](#user-interface-guide)
- [Permissions & Roles](#permissions--roles)
- [Development Guide](#development-guide)
- [Future Improvements](#future-improvements)

---

## Features

### Core Modules

| Module | Description |
|---|---|
| **Dashboard** | Real-time overview of inventory stats, sales metrics, profit, delivery alerts, and recent activity. |
| **POS (Point of Sale)** | Full checkout interface with medicine search, barcode scanning, cart management, and payment processing. |
| **Inventory Management** | View, add, edit, delete, and search medicines. Filter by status (In Stock, Low Stock, Expiring, Expired, Out of Stock). Import medicines via CSV. |
| **Sales History** | Browse past transactions with date filtering, receipt reprinting, and profit visibility. |
| **Customer Management** | Maintain a customer directory with phone lookup, recurring medicine tracking, and delivery scheduling. |
| **Delivery Scheduling** | Schedule, prepare, complete, or cancel medicine deliveries for customers. Stock availability is checked automatically. |
| **Employee Management** | Admin-only employee directory with profiles, salary, NID documents, and status management. |
| **Audit Logs** | Admin-only activity trail recording every significant action across the system. |
| **Notifications** | Real-time in-app notifications for low stock, expiring medicines, delivery updates, and system events. |
| **User Profile** | Manage personal profile, upload profile pictures, and view account details. |

### Additional Capabilities

- **Barcode Scanner** — Integrated camera-based barcode/QR scanning (Html5Qrcode) for quick medicine lookup at POS and inventory.
- **Master Medicine Catalog** — CSV-importable medicine database with Elasticsearch-powered fuzzy search for auto-filling medicine details when adding new stock.
- **Dual Database Support** — Runs on **PostgreSQL** in production (Docker) and **SQLite** for zero-config local development.
- **File Storage** — Private file storage via MinIO (S3-compatible) for profile pictures and NID documents.
- **API Documentation** — Auto-generated Swagger/OpenAPI docs available at `/api-docs`.
- **Responsive Design** — Fully responsive UI with a dedicated mobile bottom navigation bar.
- **Receipt Generation** — PDF receipt generation (jsPDF + html2canvas) for completed orders.
- **Dark-mode-ready** — Tailwind CSS 4 utility-first styling with a consistent design system.

---

## System Workflow

### 1. Setup & Registration

1. An **admin** registers the first account (creates a shop and owner).
2. The admin logs in and is taken to the **Dashboard**.
3. The admin can then invite employees via the **Employees** page.

### 2. Stocking Inventory

1. Admin navigates to **Inventory** → clicks **"Add New Medicine"**.
2. The form auto-suggests from the **Master Medicine Catalog** (Elasticsearch-powered) as the user types the medicine name.
3. The user fills in batch number, supplier, purchase/selling price, expiry date, quantity, storage location, etc.
4. Alternatively, the admin can **Import CSV** to bulk-add master medicine data.
5. Medicines appear in the inventory list with auto-calculated status (In Stock, Low Stock, Expiring Soon, Expired, Out of Stock).

### 3. Processing a Sale (POS)

1. Staff navigates to **POS (Sales)**.
2. Medicines are displayed in **Grid** or **Row** view. The user can **search** by name/barcode or **scan a barcode** using the camera.
3. Clicking a medicine adds it to the **Order Summary (cart)**.
4. In the cart, the user can:
   - **Increase** quantity with the "+" button.
   - **Decrease** quantity with the "–" button.
   - **Type** a quantity directly in the input field.
   - **Remove** an item with the "×" button.
5. Optionally, the user enters a **customer name** and **phone number** (auto-looks up existing customers).
6. A **payment method** is selected (Cash, bKash, Nagad, or Card).
7. Clicking **"Complete Checkout"** processes the transaction, deducts stock, and offers to **print a PDF receipt**.

### 4. Managing Deliveries

1. Admin/staff navigates to **Deliveries**.
2. Creates a delivery schedule linking a customer to a specific medicine with a required quantity and delivery date.
3. The system checks **stock availability** and flags shortages.
4. Deliveries progress through statuses: Scheduled → Prepared → Completed (or Cancelled).

### 5. Monitoring & Reporting

- **Dashboard** shows total medicines, low stock count, expired count, monthly sales, monthly profit, recent sales, top medicines, inventory alerts, and upcoming/overdue deliveries.
- **Sales History** provides a filterable log of all transactions.
- **Audit Records** (admin-only) logs every create, update, and delete action with user attribution and timestamps.

---

## Module Documentation

### Dashboard (`/`)

**Purpose:** Central overview of pharmacy health.

**Displays:**
- Total medicines in inventory
- Low stock count
- Out of stock count
- Expired medicines count
- Expiring soon count
- Today's deliveries / Upcoming / Overdue
- Monthly sales total and profit
- Total purchase cost and lifetime purchase cost
- Recent sales table
- Top selling medicines
- Inventory alerts
- Upcoming delivery schedules

**No direct actions** — purely informational; links to relevant modules.

---

### POS / Sales (`/pos`)

**Purpose:** Process customer transactions at the counter.

**Available Actions:**
| Action | Description |
|---|---|
| Search medicine | Type name or barcode in the search field. |
| Scan barcode | Opens camera scanner; decoded barcode is matched against inventory. |
| Add to cart | Click any medicine card/row to add 1 unit (or increment if already in cart). |
| Adjust quantity | Use +/- buttons or type directly in the quantity input. |
| Remove from cart | Click the "×" button on a cart item. |
| Clear cart | Click the trash icon in the Order Summary header. |
| Enter customer info | Optional name and phone; phone auto-looks up existing customers. |
| Select payment method | Cash, bKash, Nagad, or Card (required before checkout). |
| Complete checkout | Processes sale, deducts stock, records profit. |
| Print receipt | Generates and downloads a PDF receipt after successful checkout. |
| Switch view mode | Toggle between Grid view and Row view for the medicine catalog. |

**Validations:**
- Cannot add expired or out-of-stock medicines.
- Quantity cannot exceed available stock.
- Quantity cannot be 0 or negative.
- Payment method must be selected before checkout.

---

### Inventory Management (`/inventory`)

**Purpose:** Full CRUD for medicine stock with status-based filtering.

**Available Tabs:**
| Tab | Shows medicines with status |
|---|---|
| Active | In Stock, Low Stock, Expiring Soon |
| Low Stock | Below reorder level |
| Expiring | Expiring within the configured warning period |
| Expired | Past expiry date |
| Out of Stock | Quantity is 0 |

**Available Actions:**
| Action | Who | Description |
|---|---|---|
| Add New Medicine | Admin | Opens form with master catalog autocomplete. |
| Edit | Admin | Opens pre-filled form to update medicine details. |
| Show | All | Opens a read-only details modal with all medicine info. |
| Delete | Admin | Removes medicine from inventory (with confirmation). |
| Import CSV | Admin | Bulk-imports master medicine catalog data. |
| Export CSV | All | Downloads filtered inventory as CSV. |
| Search | All | Filter by name, generic name, category, manufacturer, batch number, or barcode. |

**Medicine Form Fields:**
- Medicine Name (with master catalog autocomplete)
- Generic Name
- Brand / Manufacturer
- Category (Analgesic, Antibiotic, Antihistamine, etc.)
- Strength (e.g., 500mg)
- Dosage Form (Tablet, Capsule, Syrup, Injection, etc.)
- Batch / Lot Number
- Barcode / SKU (with camera scan option)
- Supplier
- Purchase Date
- Purchase Price (£)
- Selling Price (£)
- Quantity
- Unit / Pack Size
- Expiry Date
- Reorder Level
- Storage Location
- Notes

**Validations:**
- Name, Category, Strength, Dosage Form, Supplier, Purchase Date, Purchase/Selling Price, Quantity, Unit/Pack Size, and Expiry Date are required.
- Quantity, prices, and reorder level must be non-negative.
- Expiry date cannot be in the past or before the purchase date.
- Warning shown if selling price is below purchase price.

---

### Sales History (`/sales`)

**Purpose:** Review all completed transactions.

**Features:**
- Date range filtering (start/end date).
- Each record shows: date, customer, items count, total, profit, and payment method.
- Click "View Receipt" to see itemized receipt with option to reprint as PDF.

---

### Customer Management (`/customers`)

**Purpose:** Maintain a directory of regular customers.

**Available Actions:**
| Action | Description |
|---|---|
| Add Customer | Name, phone (required), address (optional). |
| Edit Customer | Update customer details. |
| Delete Customer | Remove customer record. |
| Search | Filter by name or phone number. |
| View Recurring | See which medicines a customer regularly purchases. |

**Notes:**
- Phone numbers are used for auto-lookup at POS.
- Recurring medicines are tracked automatically from sales history.

---

### Delivery Scheduling (`/deliveries`)

**Purpose:** Schedule and track medicine deliveries to customers.

**Available Statuses:** Scheduled → Prepared → Completed | Cancelled

**Features:**
- Create delivery by selecting customer, medicine, quantity, and delivery date.
- Stock availability is checked automatically (flags shortages).
- Timing status: Overdue, Due Today, Due Soon, Upcoming.
- Filter by status tabs.
- Add notes to each delivery.

---

### Employee Management (`/employees`) — Admin Only

**Purpose:** Manage pharmacy staff.

**Available Actions:**
| Action | Description |
|---|---|
| Add Employee | Create account with name, email, phone, salary, role. |
| Edit Employee | Update profile, salary, status. |
| View Details | Full profile modal with photo, NID, employment info. |
| Upload Profile Picture | JPG/PNG, max 2 MB. |
| Upload NID Document | JPG/PNG/PDF, max 5 MB. |
| Deactivate | Toggle employee status (active/inactive). |

---

### Audit Logs (`/audit-logs`) — Admin Only

**Purpose:** Immutable record of all significant system actions.

**Each entry includes:**
- Timestamp
- User who performed the action
- Action type (e.g., Medicine Created, Sale Completed, Employee Updated)
- Details (descriptive text)
- Filterable by date range and searchable by user name or action type.

---

### Notifications

**Purpose:** Real-time alerts for important events.

**Notification Types:**
- Low stock alerts
- Expiring medicine warnings
- Out of stock alerts
- Delivery updates
- System events

**Features:**
- Bell icon in header shows unread count.
- Click to view notification list; click a notification to navigate to the related page.
- "Mark all read" button.
- Auto-refreshes every 60 seconds.

---

### User Profile (`/profile`)

**Purpose:** Manage your own account.

**Features:**
- View and edit name, phone, address.
- Upload/change profile picture.
- View email (read-only), role, and shop information.

---

## Installation & Setup

### Prerequisites

- **Node.js** ≥ 20.x
- **npm** ≥ 10.x
- **Docker & Docker Compose** (for production/full stack)
- **PostgreSQL 16** (production) or no database needed (SQLite for local dev)

### Option A: Local Development (SQLite — Zero Config)

#### Backend

```bash
cd backend
npm install
npm run db:init:sqlite   # Creates and populates SQLite database
npm run dev              # Starts backend on http://localhost:5000
```

#### Frontend

```bash
cd frontend
npm install
npm run dev              # Starts dev server on http://localhost:5173
```

The Vite dev server proxies `/api` requests to `http://localhost:5000`, so no CORS issues in development.

### Option B: Local Development (PostgreSQL)

1. Create a PostgreSQL database.
2. Create `backend/.env`:

```env
DATABASE_URL=postgresql://user:password@localhost:5432/medivault
JWT_SECRET=your-secure-random-secret
FRONTEND_URL=http://localhost:5173
```

3. Initialize the database:

```bash
cd backend
npm install
npm run db:init          # Runs schema.sql against PostgreSQL
npm run dev
```

4. Start the frontend as in Option A.

### Option C: Docker Compose (Production)

```bash
docker compose up --build
```

This starts 5 services:

| Service | Container | Port | Description |
|---|---|---|---|
| Frontend | medivault_frontend | 5173 → 80 | React app served via Nginx |
| Backend | medivault_backend | 5000 | Express API server |
| PostgreSQL | medivault_db | 5432 | Primary database |
| Elasticsearch | medivault_elasticsearch | 9200 | Medicine catalog search |
| MinIO | medivault_minio | 9000 (API), 9001 (Console) | Private file storage |

**Stop the stack:**

```bash
docker compose down
```

**View logs:**

```bash
docker compose logs -f backend
docker compose logs -f frontend
```

### Environment Variables

Environment files are app-specific and git-ignored. Use these as reference:

#### `backend/.env`

```env
# Database (leave empty for SQLite local dev)
DATABASE_URL=postgresql://medivault_admin:securepassword123@localhost:5432/medivault

# Authentication
JWT_SECRET=supersecretkey12345

# Server
PORT=5000
FRONTEND_URL=http://localhost:5173

# MinIO / S3 File Storage (optional — profile pictures, NID docs)
MINIO_ENDPOINT=http://localhost:9000
MINIO_ACCESS_KEY=medivault_minio
MINIO_SECRET_KEY=medivault_minio_secret_123
MINIO_BUCKET=medivault-private

# Elasticsearch (optional — powers master medicine search)
ELASTICSEARCH_URL=http://localhost:9200
ELASTICSEARCH_MEDICINES_INDEX=medicines-index

# Business Rules
EXPIRY_WARNING_DAYS=30
DELIVERY_WARNING_DAYS=14
```

#### `frontend/.env`

```env
VITE_API_URL=/api
```

### Useful Commands

**Backend:**

```bash
cd backend
npm run dev              # Development with hot-reload
npm run build            # Compile TypeScript to dist/
npm run start            # Run compiled output
npm run db:init          # Initialize PostgreSQL schema
npm run db:init:sqlite   # Initialize SQLite database
npm run lint             # Type-check with tsc --noEmit
```

**Frontend:**

```bash
cd frontend
npm run dev              # Vite dev server with HMR
npm run build            # Production build to dist/
npm run preview          # Preview production build locally
npm run lint             # Type-check with tsc --noEmit
```

### Local URLs

| Service | URL |
|---|---|
| Frontend (dev) | http://localhost:5173 |
| Backend API | http://localhost:5000 |
| Health Check | http://localhost:5000/api/health |
| API Docs (Swagger) | http://localhost:5000/api-docs |
| MinIO Console | http://localhost:9001 |

---

## Database & Data Structure

MediVault uses **PostgreSQL** in production and **SQLite** for local development. Both share the same schema logic with minor dialect differences.

### Entity Relationship Overview

```
shops ──< users
shops ──< medicines ──< sale_items >── sales ──< sale_items
shops ──< customers ──< customer_deliveries
shops ──< purchase_records
shops ──< audit_logs
users ──< notifications
medicines_master_data (imported catalog, referenced by medicines)
```

### Tables

#### `shops`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique shop identifier |
| name | VARCHAR(255) | Pharmacy name |
| owner_id | UUID (FK → users) | Shop owner (admin) |
| address | TEXT | Physical address |
| created_at | TIMESTAMPTZ | Creation timestamp |

#### `users`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique user identifier |
| email | VARCHAR(255) (UNIQUE) | Login email |
| password_hash | VARCHAR(255) | Bcrypt-hashed password |
| name | VARCHAR(255) | Display name |
| role | VARCHAR(20) | `admin` or `employee` |
| shop_id | UUID (FK → shops) | Associated pharmacy |
| phone | VARCHAR(50) | Contact number |
| address | TEXT | Physical address |
| status | VARCHAR(20) | `active` or `inactive` |
| nid_number | VARCHAR(50) | National ID number |
| profile_picture_key | TEXT | MinIO object key |
| nid_document_key | TEXT | MinIO object key |
| salary | DECIMAL(12,2) | Monthly salary |
| created_at | TIMESTAMPTZ | Account creation |
| updated_at | TIMESTAMPTZ | Last update |

#### `medicines_master_data`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique identifier |
| brand_name | VARCHAR(255) | Commercial medicine name |
| generic_name | VARCHAR(255) | Generic/chemical name |
| type | VARCHAR(100) | Category (e.g., Antibiotic) |
| dosage_form | VARCHAR(100) | Form (Tablet, Syrup, etc.) |
| strength | VARCHAR(100) | Strength (e.g., 500mg) |
| manufacturer | VARCHAR(255) | Manufacturing company |

**Unique constraint:** `(LOWER(brand_name), LOWER(generic_name), LOWER(strength), LOWER(manufacturer))`

#### `medicines`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique inventory item ID |
| shop_id | UUID (FK → shops) | Owning pharmacy |
| master_medicine_id | UUID (FK → medicines_master_data) | Linked catalog entry |
| name | VARCHAR(255) | Medicine name |
| generic_name | VARCHAR(255) | Generic name |
| brand_manufacturer | VARCHAR(255) | Brand or manufacturer |
| category | VARCHAR(100) | Medicine category |
| strength | VARCHAR(100) | Dosage strength |
| dosage_form | VARCHAR(100) | Form type |
| batch_lot_number | VARCHAR(100) | Batch/lot identifier |
| quantity | INTEGER | Current stock count |
| purchase_date | DATE | Date of purchase |
| purchase_price | DECIMAL(12,2) | Cost price per unit |
| selling_price | DECIMAL(12,2) | Retail price per unit |
| expiry_date | DATE | Expiration date |
| supplier | VARCHAR(255) | Supplier name |
| barcode | VARCHAR(255) | Barcode/SKU value |
| unit_pack_size | VARCHAR(100) | Packaging unit |
| reorder_level | INTEGER | Low-stock threshold |
| storage_location | VARCHAR(255) | Where it's stored |
| notes | TEXT | Additional notes |
| created_at | TIMESTAMPTZ | Record creation |

**Status is computed at runtime:** `in_stock`, `low_stock`, `out_of_stock`, `expiring_soon`, `expired`.

#### `customers`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique customer ID |
| shop_id | UUID (FK → shops) | Owning pharmacy |
| name | VARCHAR(255) | Customer name |
| phone | VARCHAR(50) | Phone number (used for POS lookup) |
| address | TEXT | Physical address |
| recurring_medicines | TEXT[] | Array of frequently purchased medicine names |

#### `sales`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique sale ID |
| shop_id | UUID (FK → shops) | Owning pharmacy |
| customer_id | UUID (FK → customers) | Linked customer (optional) |
| customer_name | VARCHAR(255) | Customer name snapshot |
| customer_phone | VARCHAR(50) | Customer phone snapshot |
| employee_id | UUID (FK → users) | Cashier who processed the sale |
| employee_name | VARCHAR(255) | Cashier name snapshot |
| payment_method | VARCHAR(20) | Cash, bKash, Nagad, or Card |
| total | DECIMAL(12,2) | Total sale amount |
| profit | DECIMAL(12,2) | Calculated profit |
| created_at | TIMESTAMPTZ | Transaction timestamp |

#### `sale_items`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique item ID |
| sale_id | UUID (FK → sales) | Parent sale |
| medicine_id | UUID | Medicine reference |
| name | VARCHAR(255) | Medicine name snapshot |
| quantity | INTEGER | Quantity sold |
| price | DECIMAL(12,2) | Unit price at time of sale |

#### `purchase_records`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique record ID |
| shop_id | UUID (FK → shops) | Owning pharmacy |
| medicine_id | UUID | Medicine reference |
| medicine_name | VARCHAR(255) | Medicine name snapshot |
| quantity | INTEGER | Quantity purchased |
| purchase_price | DECIMAL(12,2) | Unit cost |
| total_cost | DECIMAL(12,2) | Total purchase cost |

#### `customer_deliveries`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique delivery ID |
| shop_id | UUID (FK → shops) | Owning pharmacy |
| customer_id | UUID (FK → customers) | Customer receiving delivery |
| medicine_id | UUID (FK → medicines) | Medicine to deliver |
| required_quantity | INTEGER | Quantity requested |
| delivery_date | DATE | Scheduled delivery date |
| status | VARCHAR(20) | `scheduled`, `prepared`, `completed`, `cancelled` |
| notes | TEXT | Delivery notes |

#### `notifications`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique notification ID |
| shop_id | UUID (FK → shops) | Owning pharmacy |
| user_id | UUID (FK → users) | Recipient |
| title | VARCHAR(255) | Notification title |
| message | TEXT | Notification body |
| type | VARCHAR(50) | Category of notification |
| link_path | VARCHAR(255) | Deep link to related page |
| dedup_key | VARCHAR(255) | Prevents duplicate notifications |
| read_at | TIMESTAMPTZ | Read timestamp (null = unread) |

#### `audit_logs`
| Column | Type | Description |
|---|---|---|
| id | UUID (PK) | Unique log ID |
| shop_id | UUID (FK → shops) | Owning pharmacy |
| user_id | UUID | User who performed action |
| user_name | VARCHAR(255) | User name snapshot |
| action | VARCHAR(100) | Action type |
| details | TEXT | Human-readable description |
| created_at | TIMESTAMPTZ | When the action occurred |

---

## User Interface Guide

### Navigation

**Desktop:** Persistent left sidebar with navigation links, shop info card, user profile section, and logout button.

**Mobile:** Hamburger menu for full navigation; persistent bottom navigation bar with Home, Inventory, POS, and Profile shortcuts.

### Pages Overview

| Route | Page | Description |
|---|---|---|
| `/` | Dashboard | Stats cards, charts, alerts, recent activity |
| `/inventory` | Inventory | Medicine table with tabs, search, CSV import |
| `/pos` | POS | Medicine catalog + cart sidebar for checkout |
| `/sales` | Sales History | Transaction log with date filters |
| `/customers` | Customers | Customer directory with CRUD |
| `/deliveries` | Deliveries | Delivery schedule management |
| `/employees` | Employees | Staff directory (admin only) |
| `/audit-logs` | Audit Records | System activity log (admin only) |
| `/profile` | Profile | Personal account settings |
| `/login` | Login | Email/password authentication |
| `/register` | Register | New shop/account creation |

### Key UI Patterns

- **Modals** — Used for create/edit/view forms; close via X button, clicking backdrop, or pressing Escape.
- **Toast Notifications** — Success/error/info messages appear at the top of the screen and auto-dismiss.
- **Loading Screens** — Shown during initial data fetches with contextual messages.
- **Status Badges** — Color-coded pills: green (In Stock), orange (Low Stock/Expiring), red (Expired/Out of Stock).
- **Hover Actions** — Edit/Delete buttons appear on row hover in tables to reduce visual clutter.
- **Grid/Row Toggle** — POS allows switching between card grid and compact row layout for the medicine catalog.

### Currency

All prices are displayed in **Bangladeshi Taka (৳)** formatted with the `en-BD` locale.

---

## Permissions & Roles

MediVault has two roles: **Admin** and **Employee**.

### Admin

Full access to all modules and actions:

| Capability | Access |
|---|---|
| Dashboard | ✅ View |
| Inventory — Add/Edit/Delete medicines | ✅ Full CRUD |
| Inventory — Import CSV | ✅ |
| Inventory — View/Show details | ✅ |
| POS — Process sales | ✅ |
| Sales History | ✅ View |
| Customers — Add/Edit/Delete | ✅ Full CRUD |
| Deliveries — Create/Manage | ✅ |
| Employees — Add/Edit/Deactivate | ✅ Full CRUD |
| Audit Logs | ✅ View |
| Profile — Edit own profile | ✅ |

### Employee

Restricted to operational tasks:

| Capability | Access |
|---|---|
| Dashboard | ✅ View |
| Inventory — View/Search | ✅ Read-only |
| Inventory — Show details | ✅ |
| POS — Process sales | ✅ |
| Sales History | ✅ View |
| Customers — Add/Edit | ✅ |
| Deliveries — View/Manage | ✅ |
| Employees | ❌ No access |
| Audit Logs | ❌ No access |
| Profile — Edit own profile | ✅ |

### Authentication

- JWT-based authentication with **7-day token expiry**.
- Tokens stored in `localStorage` under the key `medivault_token`.
- Auto-redirect to `/login` on 401 responses.
- Passwords hashed with **bcryptjs**.
- Admin role is checked server-side via `adminOnly` middleware on protected routes.

---

## Development Guide

### Project Structure

```
medivault/
├── backend/
│   ├── src/
│   │   ├── controllers/        # Route handlers (auth, medicine, sale, etc.)
│   │   ├── db/                 # Database init scripts, schema, connection
│   │   │   ├── schema.sql      # PostgreSQL schema
│   │   │   ├── schema-sqlite.sql  # SQLite schema
│   │   │   ├── init.ts         # PostgreSQL initializer
│   │   │   └── init-sqlite.ts  # SQLite initializer
│   │   ├── lib/
│   │   │   ├── elasticsearch.ts  # ES client for medicine search
│   │   │   └── storage.ts      # MinIO/S3 file storage (signed requests)
│   │   ├── middleware/
│   │   │   └── auth.ts         # JWT verification, admin guard
│   │   ├── routes/             # Express route definitions
│   │   ├── types/              # TypeScript interfaces
│   │   └── index.ts            # Express app entry point
│   ├── Dockerfile
│   ├── openapi.yaml            # Swagger/OpenAPI specification
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/         # Shared UI components
│   │   │   ├── AuthContext.tsx  # Authentication state management
│   │   │   ├── ErrorBoundary.tsx
│   │   │   ├── Layout.tsx      # Sidebar, header, mobile nav
│   │   │   ├── LoadingScreen.tsx
│   │   │   └── ToastContext.tsx # Toast notification system
│   │   ├── lib/
│   │   │   ├── apiClient.ts    # HTTP client with JWT auth
│   │   │   └── utils.ts        # cn() helper, formatCurrency()
│   │   ├── pages/              # Route-level page components
│   │   ├── types.ts            # TypeScript interfaces
│   │   ├── App.tsx             # Router and route definitions
│   │   ├── index.css           # Global styles (Tailwind)
│   │   └── main.tsx            # React entry point
│   ├── Dockerfile
│   ├── nginx.conf              # Production Nginx config (SPA + API proxy)
│   ├── package.json
│   ├── vite.config.ts
│   └── index.html
├── docker-compose.yml          # Full stack orchestration
├── .gitignore
└── README.md
```

### Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 6, Tailwind CSS 4, React Router 7 |
| Animation | Motion (Framer Motion successor) |
| Charts | Recharts |
| PDF Generation | jsPDF + html2canvas |
| Barcode Scanning | html5-qrcode |
| Icons | Lucide React |
| Backend | Node.js, Express 4, TypeScript |
| Authentication | JWT (jsonwebtoken), bcryptjs |
| Database | PostgreSQL 16 (prod), SQLite (dev) |
| Search | Elasticsearch 8.15 (optional, for medicine catalog) |
| File Storage | MinIO (S3-compatible, optional) |
| API Docs | Swagger UI + OpenAPI 3 |
| Containerization | Docker, Docker Compose |
| Web Server | Nginx (reverse proxy + SPA routing) |

### Coding Conventions

- **TypeScript** is used throughout; strict type-checking via `tsc --noEmit`.
- **Tailwind CSS** for all styling; no CSS modules or styled-components.
- **Functional components** with hooks (no class components).
- **API client** — All HTTP requests go through `frontend/src/lib/apiClient.ts` which handles JWT injection and 401 redirects.
- **Backend routes** — One route file per domain; controllers contain business logic.
- **Database** — SQL schema files are the source of truth; no ORM.
- **UUIDs** — All primary keys are UUIDs generated via `uuid-ossp` (PostgreSQL) or app-level generation (SQLite).
- **Naming** — snake_case for database columns and backend; camelCase for frontend TypeScript.
- **File uploads** — Handled via data URLs sent as JSON; stored in MinIO with signed S3 requests (no AWS SDK dependency).

### Running Tests / Linting

```bash
# Backend type-check
cd backend && npm run lint

# Frontend type-check
cd frontend && npm run lint
```

---

## Future Improvements

- **Role-based permissions UI** — Visual role editor for custom permission sets.
- **Batch stock adjustment** — Bulk update quantities via CSV upload.
- **Advanced reporting** — Date-range sales analytics, profit margins per medicine, supplier performance.
- **Multi-shop support** — Centralized management for pharmacy chains.
- **Prescription management** — Link sales to prescriptions with doctor information.
- **Expiry batch alerts** — Automated email/SMS notifications for expiring stock.
- **Purchase order management** — Full procurement workflow with supplier ordering.
- **Barcode label printing** — Generate and print barcode labels for inventory items.
- **Offline POS mode** — Service worker for processing sales without internet.
- **Two-factor authentication** — Enhanced security for admin accounts.
- **Dark mode** — Theme toggle for low-light environments.
- **Internationalization (i18n)** — Multi-language support beyond English.
- **Unit tests** — Comprehensive test coverage for backend controllers and frontend components.
