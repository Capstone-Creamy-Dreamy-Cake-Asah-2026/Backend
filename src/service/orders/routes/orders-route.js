import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  addOrders,
  cancelOrder,
  editOrder,
  getOrderAttachment,
  getOrders,
  getOrdersStatus,
  getOrderTransactionByCode,
  getOrderTransactionById,
} from "../controller/orders-controller.js";
import AuthenticateToken from "../../../middlewares/auth.js";
import {
  AddOrderPayloadSchema,
  CancelOrderPayloadSchema,
  EditOrderPayloadSchema,
} from "../validator/orders-validator.js";
import { uploadMultipleImages } from "../../../middlewares/upload.js";

const router = express.Router();

router.get("/admin/orders", AuthenticateToken, getOrders);
router.get("/admin/orders/status/counts", AuthenticateToken, getOrdersStatus);
router.get(
  "/admin/orders/:orderId",
  AuthenticateToken,
  getOrderTransactionById,
);
router.get("/orders/attachments/:fileName", getOrderAttachment);
router.get("/orders/track/:orderCode", getOrderTransactionByCode);
router.put(
  "/orders/track/:orderCode/cancel",
  validate(CancelOrderPayloadSchema),
  cancelOrder,
);
router.post(
  "/orders",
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
