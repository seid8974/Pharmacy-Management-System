import "dotenv/config";
import express from "express";
import cors from "cors";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./lib/auth";
import prisma from "./config/prisma";
import {
  startAuditOutboxWorker,
  stopAuditOutboxWorker,
} from "./services/audit-outbox.worker";

import { errorHandler } from "./middlewares/error.middleware";
import { authenticate } from "./middlewares/auth.middleware";
import { requireRoles } from "./middlewares/role.middleware";
import { requirePermissions } from "./middlewares/permission.middleware";

import corporationRoutes from "./routes/corporation.routes";
import userRoutes from "./routes/user.routes";
import roleRoutes from "./routes/role.routes";
import medicineCategoryRoutes from "./routes/medicineCategory.routes";
import medicineRoutes from "./routes/medicine.routes";
import supplierRoutes from "./routes/supplier.routes";
import purchaseRoutes from "./routes/purchase.routes";
import inventoryRoutes from "./routes/inventory.routes";
import stockMovementRoutes from "./routes/stockMovement.routes";
import stockAdjustmentRoutes from "./routes/stockAdjustment.routes";
import stockTransferRoutes from "./routes/stockTransfer.routes";
import branchRoutes from "./routes/branch.routes";
import customerRoutes from "./routes/customer.routes";
import saleRoutes from "./routes/sale.routes";
import paymentRoutes from "./routes/payment.routes";
import invoiceRoutes from "./routes/invoice.routes";
import cashRegisterRoutes from "./routes/cash-register.routes";
import taxRateRoutes from "./routes/tax-rate.routes";
import saleReturnRoutes from "./routes/sale-return.routes";
import notificationRoutes from "./routes/notification.routes";
import auditLogRoutes from "./routes/audit-log.routes";
import reportRoutes from "./routes/report.routes";
import membershipPermissionRoutes from "./routes/membership-permission.routes";

const app = express();
const PORT = process.env.PORT || 5000;

// CORS Configuration
app.use(
  cors({
    origin: process.env.BASE_URL || "http://localhost:5174",
    credentials: true,
  }),
);

// Better Auth middleware for authentication (handles routes)
app.all("/api/auth/*any", toNodeHandler(auth));

// body parser middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API Routes
app.use("/api/corporations", corporationRoutes);
app.use("/api/users", userRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/medicine-categories", medicineCategoryRoutes);
app.use("/api/medicines", medicineRoutes);
app.use("/api/suppliers", supplierRoutes);
app.use("/api/purchases", purchaseRoutes);
app.use("/api/inventory", inventoryRoutes);
app.use("/api/stock-movements", stockMovementRoutes);
app.use("/api/stock-adjustments", stockAdjustmentRoutes);
app.use("/api/stock-transfers", stockTransferRoutes);
app.use("/api/branches", branchRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/sales", saleRoutes);
app.use("/api/sale-returns", saleReturnRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/invoices", invoiceRoutes);
app.use("/api/cash-registers", cashRegisterRoutes);
app.use("/api/tax-rates", taxRateRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/audit-logs", auditLogRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api", membershipPermissionRoutes);

// test route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to the Pharmacy Management System API",
  });
});


// Authentication test
app.get("/api/protected", authenticate, (req, res) => {
  res.json({
    message: "Authenticated successfully!",
    user: req.authSession?.user,
  });
});

// Role authorization test
app.get(
  "/api/test-admin",
  authenticate,
  requireRoles("HQ_ADMIN"),
  (req, res) => {
    res.json({
      message: "HQ_ADMIN access granted!",
    });
  },
);

// Permission authorization test
app.get(
  "/api/test-medicine",
  authenticate,
  requirePermissions("VIEW_MEDICINES"),
  (req, res) => {
    res.json({
      message: "Medicine read permission granted!",
    });
  },
);

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handler (must be last)
app.use(errorHandler);

// Start the HTTP server and one non-overlapping outbox worker per process.
const server = app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  startAuditOutboxWorker();
});

let shuttingDown = false;
const shutdown = () => {
  if (shuttingDown) return;
  shuttingDown = true;

  server.close((error) => {
    void (async () => {
      await stopAuditOutboxWorker();
      await prisma.$disconnect();

      if (error) {
        console.error("HTTP server shutdown failed.");
        process.exitCode = 1;
      }
    })().catch(() => {
      console.error("Application shutdown failed.");
      process.exitCode = 1;
    });
  });
};

process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
