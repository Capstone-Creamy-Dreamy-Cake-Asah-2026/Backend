import Joi from "joi";

// Schema internal untuk memvalidasi elemen individual di dalam array items
const itemSchema = Joi.object({
  productId: Joi.string().uuid().required(),
  variantId: Joi.string().uuid().allow(null, ""),
  designRecommendationId: Joi.string().uuid().allow(null, ""),
  quantity: Joi.number().integer().min(1).required(),
  dominantColor: Joi.string().allow(null, ""),
  cakeText: Joi.string().allow(null, ""),
  referenceImageUrl: Joi.string().allow(null, "").optional(),
  aiEstimatedPrice: Joi.number().allow(null),
  unitPrice: Joi.number().precision(2).required(),
  subtotal: Joi.number().precision(2).required(),
  options: Joi.array()
    .items(
      Joi.object({
        optionId: Joi.string().uuid().required(),
        priceAtOrder: Joi.number().precision(2).default(0),
      }),
    )
    .optional(),
});

// Helper kustom untuk parse JSON string dan validasi struktur array
const parseAndValidateItems = (value, helpers) => {
  let parsedValue = value;

  // 1. Jika bernilai string (dikirim via form-data Postman), coba parse ke JSON
  if (typeof value === "string") {
    try {
      parsedValue = JSON.parse(value);
    } catch (err) {
      return helpers.message("Format JSON pada field items tidak valid");
    }
  }

  // 2. Pastikan hasil parse adalah Array
  if (!Array.isArray(parsedValue)) {
    return helpers.message("items harus berupa array");
  }

  // 3. Pastikan array tidak kosong
  if (parsedValue.length === 0) {
    return helpers.message("items minimal harus berisi 1 item pesanan");
  }

  // 4. Validasi setiap objek di dalam array menggunakan itemSchema
  for (let i = 0; i < parsedValue.length; i++) {
    const { error, value: validatedItem } = itemSchema.validate(parsedValue[i]);
    if (error) {
      return helpers.message(
        `Item pada indeks ${i} tidak valid: ${error.message}`,
      );
    }
    // Ganti elemen dengan hasil yang sudah di-validate (termasuk default value-nya)
    parsedValue[i] = validatedItem;
  }

  // Kembalikan array object yang sudah ter-parse dan ter-validate
  return parsedValue;
};

export const AddOrderPayloadSchema = Joi.object({
  name: Joi.string().max(100).required(),
  email: Joi.string().email().required(),
  phone: Joi.string().min(10).max(15).required(),

  deliveryDate: Joi.string().isoDate().required().messages({
    "string.isoDate": "deliveryDate harus berformat tanggal YYYY-MM-DD",
  }),

  deliveryTime: Joi.string()
    .pattern(/^([0-1][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/)
    .required()
    .messages({
      "string.pattern.base":
        "deliveryTime harus berformat waktu HH:mm atau HH:mm:ss (contoh: 14:00 atau 14:00:00)",
    }),

  // Di dalam orders-validator.js
  deliveryMethod: Joi.string()
    .valid("self_pickup", "driver_toko", "kurir_lain")
    .required()
    .messages({
      "any.only":
        "deliveryMethod harus salah satu dari: self_pickup, driver_toko, atau kurir_lain",
    }),
  deliveryAddress: Joi.string().allow("", null),
  occasionType: Joi.string().allow("", null),
  // Di dalam orders-validator.js
  orderStatus: Joi.string()
    .valid(
      "pending_confirmation",
      "confirmed",
      "pending_payment",
      "in_production",
      "ready",
      "shipped",
      "completed",
      "cancelled",
    )
    .default("pending_confirmation")
    .messages({
      "any.only":
        "orderStatus harus salah satu dari: pending_confirmation, confirmed, pending_payment, in_production, ready, shipped, completed, cancelled",
    }),
  shippingFee: Joi.number().precision(2).default(0),
  additionalFee: Joi.number().precision(2).default(0),
  additionalFeeReason: Joi.string().allow("", null),
  customerNotes: Joi.string().allow("", null),

  // Menggunakan Joi.any().custom() tanpa metode .pipe()
  items: Joi.any().custom(parseAndValidateItems).required(),
});

export const EditOrderPayloadSchema = Joi.object({
  basePrice: Joi.number().min(0).optional(),
  additionalFee: Joi.number().min(0).optional(),
  orderStatus: Joi.string()
    .valid(
      "pending_confirmation",
      "confirmed",
      "pending_payment",
      "in_production",
      "ready",
      "shipped",
      "completed",
      "cancelled",
    )
    .optional(),
  cancellationReason: Joi.string().trim().min(3).max(500).optional(),
}).min(1);

export const CancelOrderPayloadSchema = Joi.object({
  reason: Joi.string().trim().max(500).allow("", null).optional(),
});
