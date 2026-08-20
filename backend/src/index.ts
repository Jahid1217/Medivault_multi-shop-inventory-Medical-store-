// ============================================================
// MediVault — Backend Entry Point
// ============================================================
// This is the main Express server that handles:
//   - Middleware setup (CORS, Helmet, JSON parsing)
//   - API route mounting for all feature modules
//   - Swagger/OpenAPI documentation endpoint
//   - Public health-check and system-info endpoints
//   - 404 and global error handlers
//   - Database schema initialization on startup
//   - MinIO storage bucket initialization on startup
// ============================================================

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yamljs';
import path from 'path';
import { fileURLToPath } from 'url';
import { ensureDatabaseSchema } from './db/index.js';
import { ensureStorageBucket } from './lib/storage.js';

// Load environment variables from .env file into process.env
dotenv.config();

import authRoutes from './routes/auth.routes.js';
import medicineRoutes from './routes/medicine.routes.js';
import saleRoutes from './routes/sale.routes.js';
import customerRoutes from './routes/customer.routes.js';
import employeeRoutes from './routes/employee.routes.js';
import auditRoutes from './routes/audit.routes.js';
import purchaseRoutes from './routes/purchase.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import deliveryRoutes from './routes/delivery.routes.js';
import notificationRoutes from './routes/notification.routes.js';
import reportRoutes from './routes/report.routes.js';

const app = express();
const PORT = process.env.PORT || 5000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

// Resolve __dirname in ESM context (needed to locate openapi.yaml)
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const openApiPath = path.resolve(__dirname, '../openapi.yaml');

// --------------------------------------------------------------
// Global Middleware
// --------------------------------------------------------------
// Helmet: sets secure HTTP headers (X-Content-Type-Options, etc.)
// CORS: restricts cross-origin requests to the configured frontend URL
// JSON parser: parses request bodies with a 10 MB limit (for large CSV imports, file uploads)
app.use(helmet());
app.use(cors({
  origin: FRONTEND_URL,
  credentials: true,
}));
app.use(express.json({ limit: '10mb' }));

// --------------------------------------------------------------
// Public Endpoints (no auth required)
// --------------------------------------------------------------

/** Health check — used by Docker healthcheck and monitoring */
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', message: 'MediVault API is running' });
});

/** System info — returns server runtime metadata for debugging */
app.get('/api/system-info', (_req, res) => {
  res.json({
    platform: process.platform,
    nodeVersion: process.version,
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
  });
});

// --------------------------------------------------------------
// API Documentation (Swagger UI)
// --------------------------------------------------------------
// Loads the OpenAPI spec from openapi.yaml and serves it at /api-docs
const swaggerDocument = YAML.load(openApiPath);
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// --------------------------------------------------------------
// Feature Route Mounting
// --------------------------------------------------------------
// Each route module maps to a domain (auth, medicines, sales, etc.)
// All routes are prefixed with /api
app.use('/api/auth', authRoutes);           // Login, register, profile, profile pictures
app.use('/api/medicines', medicineRoutes); // CRUD, search, CSV import, master catalog
app.use('/api/sales', saleRoutes);         // Checkout, sales history, receipt data
app.use('/api/customers', customerRoutes); // Customer directory, recurring medicines
app.use('/api/employees', employeeRoutes); // Employee CRUD, documents (admin only)
app.use('/api/audit-logs', auditRoutes);   // Audit trail (admin only)
app.use('/api/purchase-records', purchaseRoutes); // Purchase history
app.use('/api/dashboard', dashboardRoutes);       // Dashboard stats and aggregations
app.use('/api/deliveries', deliveryRoutes);       // Delivery scheduling
app.use('/api/notifications', notificationRoutes); // In-app notifications
app.use('/api/reports', reportRoutes);             // Business reports

// --------------------------------------------------------------
// Error Handling
// --------------------------------------------------------------

/** Catch-all 404 for undefined routes */
app.use((_req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

/** Global error handler — catches unhandled exceptions from any route */
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

// --------------------------------------------------------------
// Startup Initialization
// --------------------------------------------------------------
// Ensure the database schema exists before accepting requests
await ensureDatabaseSchema();
// Ensure the MinIO storage bucket exists for file uploads
await ensureStorageBucket();

app.listen(PORT, () => {
  console.log(`MediVault API server running on http://localhost:${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
  console.log(`Frontend URL: ${FRONTEND_URL}`);
});
