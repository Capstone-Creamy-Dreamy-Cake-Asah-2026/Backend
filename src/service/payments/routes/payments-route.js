import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  handleMidtransNotification,
  createOrderPayment,
  refreshOrderPaymentStatus,
} from "../controller/payments-controller.js";
import {
  CreatePaymentPayloadSchema,
  MidtransNotificationPayloadSchema,
} from "../validator/payments-validator.js";

const router = express.Router();

// Endpoint webhook/notification dari Midtrans
router.post("/orders/:orderId/payments", createOrderPayment);
router.post(
  "/orders/:orderId/payments/refresh",
  refreshOrderPaymentStatus,
);
router.post("/payments/notification", handleMidtransNotification);

export default router;
