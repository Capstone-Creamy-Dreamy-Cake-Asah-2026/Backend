import Joi from "joi";
import { InvariantError } from "../../../exceptions/index.js";

// Helper kustom untuk parse waktu (HH:mm atau HH:mm:ss) ke format HH:mm:ss untuk PostgreSQL TIME field
const formatTimeValue = (value) => {
  if (typeof value === "string" && value.length === 5) {
    return `${value}:00`;
  }
  return value;
};

// 1. Skema Validasi Pengaturan Otomatisasi (Retention Settings)
export const RetentionSettingsPayloadSchema = Joi.object({
  sendBeforeDays: Joi.number().integer().min(1).max(365).required().messages({
    "number.base": "sendBeforeDays harus berupa angka",
    "number.min": "sendBeforeDays minimal 1 hari",
    "number.max": "sendBeforeDays maksimal 365 hari",
    "any.required": "sendBeforeDays wajib diisi",
  }),

  sendTime: Joi.string()
    .pattern(/^([0-1][0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$/)
    .required()
    .custom(formatTimeValue)
    .messages({
      "string.pattern.base":
        "sendTime harus berformat waktu HH:mm atau HH:mm:ss (contoh: 09:00 atau 09:00:00)",
      "any.required": "sendTime wajib diisi",
    }),

  channel: Joi.string()
    .valid("email", "wa", "both", "Email & aplikasi", "Email saja", "Aplikasi saja")
    .required()
    .messages({
      "any.only": "channel harus salah satu dari pilihan saluran yang tersedia",
      "any.required": "channel wajib diisi",
    }),

  messageTemplate: Joi.string().min(5).required().messages({
    "string.min": "messageTemplate minimal berisi 5 karakter",
    "any.required": "messageTemplate wajib diisi",
  }),
});

// 2. Skema Validasi Status Follow-up Admin (Admin Follow-up Status)
export const AdminFollowupStatusPayloadSchema = Joi.object({
  adminFollowupStatus: Joi.string()
    .valid("pending", "contacted", "completed", "cancelled")
    .required()
    .messages({
      "any.only":
        "adminFollowupStatus harus salah satu dari: pending, contacted, completed, atau cancelled",
      "any.required": "adminFollowupStatus wajib diisi",
    }),
});

// Object Validator Wrapper
const RetentionValidator = {
  validateSettingsPayload: (payload) => {
    const { error, value } = RetentionSettingsPayloadSchema.validate(payload);
    if (error) {
      throw new InvariantError(error.message);
    }
    return value;
  },

  validateAdminFollowupStatusPayload: (payload) => {
    const { error, value } = AdminFollowupStatusPayloadSchema.validate(payload);
    if (error) {
      throw new InvariantError(error.message);
    }
    return value;
  },
};

export default RetentionValidator;
