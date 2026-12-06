import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  getRetentionStats,
  getUpcomingReminders,
  getRetentionSettings,
  updateRetentionSettings,
  updateAdminFollowupStatus,
} from "../controller/retention-controller.js";
import {
  RetentionSettingsPayloadSchema,
  AdminFollowupStatusPayloadSchema,
} from "../validator/retention-validator.js";
import authenticateToken from "../../../middlewares/auth.js";

const router = express.Router();

router.get("/admin/retention/stats", authenticateToken, getRetentionStats);
router.get(
  "/admin/retention/reminders",
  authenticateToken,
  getUpcomingReminders,
);
router.get(
  "/admin/retention/settings",
  authenticateToken,
  getRetentionSettings,
);

router.put(
  "/admin/retention/settings",
  authenticateToken,
  validate(RetentionSettingsPayloadSchema),
  updateRetentionSettings,
);

router.patch(
  "/admin/retention/reminders/:id/followup",
  authenticateToken,
  validate(AdminFollowupStatusPayloadSchema),
  updateAdminFollowupStatus,
);

export default router;
