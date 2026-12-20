import response from "../utils/response.js";
import { ClientError } from "../exceptions/index.js";
const ErrorHandler = (err, req, res, next) => {
  if (err?.code === "LIMIT_FILE_SIZE") {
    return response(res, 400, "Ukuran setiap gambar maksimal 5MB", null);
  }
  if (err?.code === "LIMIT_FILE_COUNT") {
    return response(res, 400, "Maksimal 5 gambar referensi", null);
  }
  if (err instanceof ClientError) {
    return response(res, err.statusCode, err.message, null);
  }
  if (err.isJoi) {
    return response(res, 400, err.details[0].message, null);
  }
  const status = err.statusCode || err.status || 500;
  const message = err.message || "Internal Server Error";
  console.error("Unhandled error:", err);
  return response(res, status, message, null);
};
export default ErrorHandler;
