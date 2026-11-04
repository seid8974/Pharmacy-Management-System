import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import corporationRoutes from "./routes/corporation.routes";
import userRoutes from "./routes/user.routes";
import roleRoutes from "./routes/role.routes";
import medicineCategoryRoutes from "./routes/medicineCategory.routes";

dotenv.config();

const app = express();

// Middleware
app.use(cors());

// body parser middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));


// API Routes
app.use("/api/corporations", corporationRoutes);
app.use("/api/users", userRoutes);
app.use("/api/roles", roleRoutes);
app.use("/api/medicine-categories", medicineCategoryRoutes);

// test route
app.get("/", (req, res) => {
  res.json({
    message: "Welcome to the Pharmacy Management System API",
  });
});

const PORT = process.env.PORT || 5000;


// Start the server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
