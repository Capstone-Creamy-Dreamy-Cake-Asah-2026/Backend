import { v4 as uuidv4 } from "uuid";
import { pool } from "../../../config/db.js";

class PaymentRepositories {
  constructor() {
    this.pool = pool;
  }

  async createPayment({
    orderId,
    paymentGateway = "midtrans",
    paymentUrl = null,
    amount,
    paymentStatus = "pending",
  }) {
    const id = uuidv4();
    const createdAt = new Date().toISOString();
    const updatedAt = createdAt;

    const query = {
      text: `
        INSERT INTO payments (
          id, order_id, payment_gateway, payment_url, amount, 
          payment_status, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
        RETURNING id, order_id, payment_gateway, payment_url, amount, payment_status, created_at
      `,
      values: [
        id,
        orderId,
        paymentGateway,
        paymentUrl,
        amount,
        paymentStatus,
        createdAt,
        updatedAt,
      ],
    };

    const result = await this.pool.query(query);
    return result.rows[0];
  }

  // 2. UPDATE STATUS PEMBAYARAN DARI MIDTRANS WEBHOOK / NOTIFICATION
  async updatePaymentStatusByOrderCode({
    orderCode,
    gatewayTransactionId,
    paymentMethod,
    paymentStatus,
    paidAt = null,
  }) {
    const query = {
      text: `
        UPDATE payments p
        SET 
          gateway_transaction_id = $1,
          payment_method = $2,
          payment_status = $3,
          paid_at = $4,
          updated_at = NOW()
        FROM orders o
        WHERE p.order_id = o.id AND o.order_code = $5
        RETURNING p.id, p.order_id, p.payment_status, p.payment_method, p.paid_at
      `,
      values: [
        gatewayTransactionId,
        paymentMethod,
        paymentStatus,
        paidAt,
        orderCode,
      ],
    };

    const result = await this.pool.query(query);
    return result.rows[0];
  }

  // 3. MENGAMBIL RIWAYAT PEMBAYARAN BERDASARKAN ORDER ID
  async getPaymentByOrderId(orderId) {
    const query = {
      text: `
        SELECT 
          id, 
          order_id, 
          payment_gateway, 
          gateway_transaction_id, 
          payment_url, 
          payment_method, 
          amount, 
          payment_status, 
          paid_at, 
          created_at, 
          updated_at
        FROM payments
        WHERE order_id = $1
        ORDER BY created_at DESC
        LIMIT 1
      `,
      values: [orderId],
    };

    const result = await this.pool.query(query);
    return result.rows[0];
  }
}

export default new PaymentRepositories();
