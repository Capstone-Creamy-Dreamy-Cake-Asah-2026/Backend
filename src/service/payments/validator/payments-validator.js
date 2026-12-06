import Joi from "joi";

// 1. Skema untuk Notifikasi / Webhook dari Midtrans
export const MidtransNotificationPayloadSchema = Joi.object({
  order_id: Joi.string().required().messages({
    "any.required": "order_id wajib diisi",
  }),
  transaction_status: Joi.string()
    .valid(
      "capture",
      "settlement",
      "pending",
      "deny",
      "cancel",
      "expire",
      "refund",
      "partial_refund",
      "authorize",
    )
    .required()
    .messages({
      "any.only":
        "transaction_status tidak valid (harus salah satu dari status resmi Midtrans)",
      "any.required": "transaction_status wajib diisi",
    }),
  payment_type: Joi.string().required().messages({
    "any.required": "payment_type wajib diisi",
  }),
  transaction_id: Joi.string().required().messages({
    "any.required": "transaction_id wajib diisi",
  }),
  gross_amount: Joi.string().required().messages({
    "any.required": "gross_amount wajib diisi",
  }),
  fraud_status: Joi.string().allow("", null),
  settlement_time: Joi.string().allow("", null),
  status_code: Joi.string().optional(),
  signature_key: Joi.string().optional(),
}).unknown(true); // .unknown(true) mengizinkan field tambahan dari payload Midtrans tanpa throw error

// 2. Skema untuk Pembuatan Record Payment Baru (Manual / Internal)
export const CreatePaymentPayloadSchema = Joi.object({
  orderId: Joi.string().uuid().required().messages({
    "string.uuid": "orderId harus berformat UUID yang valid",
    "any.required": "orderId wajib diisi",
  }),
  paymentGateway: Joi.string().default("midtrans"),
  paymentUrl: Joi.string().uri().allow("", null).messages({
    "string.uri": "paymentUrl harus berformat URL yang valid",
  }),
  amount: Joi.number().precision(2).positive().required().messages({
    "number.positive": "amount harus berupa angka positif",
    "any.required": "amount wajib diisi",
  }),
  paymentStatus: Joi.string()
    .valid("pending", "settlement", "expire", "cancel")
    .default("pending")
    .messages({
      "any.only":
        "paymentStatus harus salah satu dari: pending, settlement, expire, atau cancel",
    }),
});
