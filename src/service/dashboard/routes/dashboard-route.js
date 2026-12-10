import express from "express";
import { getAdminDashboard } from "../controller/dashboard-controller.js";
// import { authenticateAdmin } from '../../../middleware/auth-middleware.js'; // aktifkan jika memakai auth JWT

const router = express.Router();

router.get("/admin/dashboard", getAdminDashboard);

export default router;
