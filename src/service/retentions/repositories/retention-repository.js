import { pool } from "../../../config/db.js";
import { v4 as uuidv4 } from "uuid";

class RetentionRepository {
  constructor() {
    this.pool = pool;
  }

  // 1. Ambil Konfigurasi Pengaturan Pengingat yang Aktif
  async getRetentionSettings() {
    const query = {
      text: `
        SELECT 
          id, 
          send_before_days, 
          send_time, 
          channel, 
          message_template
        FROM retention_settings
        LIMIT 1
      `,
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }

  // 2. Ambil Pesanan Pelanggan yang Memenuhi Syarat Momen Ulang (H-N Hari)
  async getUpcomingRemindersList({ page = 1, limit = 6, status }) {
    const offset = (page - 1) * limit;
    const values = [];
    let statusCondition = "";

    // Dynamic filter status jika dikirim dari req.query
    if (status && status !== "all") {
      values.push(status);
      statusCondition = `WHERE rr.admin_followup_status = $${values.length} OR rr.email_status = $${values.length}`;
    }

    // 1. Query Data Tabel
    const dataQuery = {
      text: `
      SELECT 
        rr.id,
        c.full_name AS customer_name,
        c.email AS customer_email,
        c.phone AS customer_phone,
        rr.occasion_name,
        pv.variant_name AS last_purchase,
        rr.scheduled_date,
        rr.email_status,
        rr.admin_followup_status,
        -- Menghitung sisa hari (misal: "3 Hari lagi" atau "Terkirim")
        CASE 
          WHEN rr.email_status = 'sent' THEN 'Terkirim'
          WHEN (rr.scheduled_date - CURRENT_DATE) > 0 THEN CONCAT((rr.scheduled_date - CURRENT_DATE), ' Hari lagi')
          WHEN (rr.scheduled_date - CURRENT_DATE) = 0 THEN 'Hari ini'
          ELSE 'Lewat'
        END AS status_badge
      FROM retention_reminders rr
      JOIN customers c ON c.id = rr.customer_id
      LEFT JOIN orders o ON o.id = rr.source_order_id
      LEFT JOIN order_items oi ON oi.order_id = o.id
      LEFT JOIN product_variants pv ON pv.id = oi.variant_id
      ${statusCondition}
      ORDER BY rr.scheduled_date ASC
      LIMIT $${values.length + 1} OFFSET $${values.length + 2}
    `,
      values: [...values, limit, offset],
    };

    // 2. Query Total Count untuk Paginasi
    const countQuery = {
      text: `SELECT COUNT(*)::INT AS total FROM retention_reminders rr ${statusCondition}`,
      values,
    };

    const [dataResult, countResult] = await Promise.all([
      this.pool.query(dataQuery),
      this.pool.query(countQuery),
    ]);

    const total = countResult.rows[0]?.total || 0;

    return {
      data: dataResult.rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  // 3. Insert Log/Record ke Tabel retention_reminders
  async createRetentionReminder({
    customerId,
    sourceOrderId,
    occasionName,
    scheduledDate,
    channel,
    messageTemplate,
    emailStatus = "sent",
    adminFollowupStatus = "pending",
    sentAt = new Date(),
  }) {
    const id = uuidv4();
    const query = {
      text: `
        INSERT INTO retention_reminders (
          id, customer_id, source_order_id, occasion_name, 
          scheduled_date, channel, message_template, 
          email_status, admin_followup_status, sent_at, 
          created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW(), NOW())
        RETURNING *
      `,
      values: [
        id,
        customerId,
        sourceOrderId,
        occasionName,
        scheduledDate,
        channel,
        messageTemplate,
        emailStatus,
        adminFollowupStatus,
        sentAt,
      ],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }

  // Upsert (Update atau Insert) Pengaturan Otomatisasi
  async upsertRetentionSettings({
    sendBeforeDays,
    sendTime,
    channel,
    messageTemplate,
  }) {
    const existing = await this.getRetentionSettings();

    if (existing?.id) {
      const updateQuery = {
        text: `
          UPDATE retention_settings
          SET
            send_before_days = $1,
            send_time = $2,
            channel = $3,
            message_template = $4,
            updated_at = NOW()
          WHERE id = $5
          RETURNING *
        `,
        values: [
          sendBeforeDays,
          sendTime,
          channel,
          messageTemplate,
          existing.id,
        ],
      };
      const res = await this.pool.query(updateQuery);
      return res.rows[0];
    }

    const insertQuery = {
      text: `
        INSERT INTO retention_settings (
          id, send_before_days, send_time, channel, message_template, created_at, updated_at
        )
        VALUES (gen_random_uuid(), $1, $2, $3, $4, NOW(), NOW())
        RETURNING *
      `,
      values: [sendBeforeDays, sendTime, channel, messageTemplate],
    };
    const res = await this.pool.query(insertQuery);
    return res.rows[0];
  }

  // Ambil Agregasi Statistik Card UI
  async getRetentionStats() {
    const query = {
      text: `
      SELECT
        (
          SELECT COUNT(*)::INT 
          FROM retention_reminders 
          WHERE scheduled_date >= CURRENT_DATE 
            AND scheduled_date <= (CURRENT_DATE + INTERVAL '7 days')
        ) AS scheduled_7_days,
        
        (
          SELECT COUNT(*)::INT 
          FROM retention_reminders 
          WHERE email_status = 'sent' 
            AND EXTRACT(MONTH FROM sent_at) = EXTRACT(MONTH FROM CURRENT_DATE)
            AND EXTRACT(YEAR FROM sent_at) = EXTRACT(YEAR FROM CURRENT_DATE)
        ) AS sent_this_month,
        
        (
          SELECT COUNT(*)::INT 
          FROM customers
        ) AS agreed_customers
    `,
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }

  // Update Admin Followup Status
  async updateAdminFollowupStatus(id, status) {
    const query = {
      text: `
      UPDATE retention_reminders
      SET 
        admin_followup_status = $1,
        updated_at = NOW()
      WHERE id = $2
      RETURNING *
    `,
      values: [status, id],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }
}

export default new RetentionRepository();
