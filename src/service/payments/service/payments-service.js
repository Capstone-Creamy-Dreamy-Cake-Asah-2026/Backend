import "dotenv/config";
import midtransClient from "midtrans-client";
const key = process.env.MIDTRANS_SERVER_KEY;
// Inisialisasi Snap client
export const snap = new midtransClient.Snap({
  isProduction: false, // Set 'true' jika sudah naik ke Production
  serverKey: process.env.MIDTRANS_SERVER_KEY,
  clientKey: process.env.MIDTRANS_CLIENT_KEY,
});
