import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  addOrders,
  editOrder,
  getOrders,
  getOrdersStatus,
  getOrderTransactionById,
} from "../controller/orders-controller.js";
import AuthenticateToken from "../../../middlewares/auth.js";
import {
  AddOrderPayloadSchema,
  EditOrderPayloadSchema,
} from "../validator/orders-validator.js";
import { uploadMultipleImages } from "../../../middlewares/upload.js";

const router = express.Router();

router.get("/admin/orders", getOrders);
router.get("/admin/orders/status", AuthenticateToken, getOrdersStatus);
router.get(
  "/admin/orders/:orderId",
  AuthenticateToken,
  getOrderTransactionById,
);
router.post(
  "/orders",
  AuthenticateToken,
  uploadMultipleImages,
  validate(AddOrderPayloadSchema),
  addOrders,
);
router.put(
  "/admin/orders/:id",
  AuthenticateToken,
  validate(EditOrderPayloadSchema),
  editOrder,
);

export default router;
