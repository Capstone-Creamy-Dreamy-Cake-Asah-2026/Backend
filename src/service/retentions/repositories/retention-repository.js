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

  // 1b. Sinkronkan pengingat dari pembelian terakhir setiap pelanggan
  async syncRemindersFromLatestCustomerOrders() {
    const settings = await this.getRetentionSettings();
    const sendBeforeDays = Math.max(0, Number(settings?.send_before_days ?? 7));
    const channel = settings?.channel || "Email & aplikasi";
    const template = settings?.message_template || "";

    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        "SELECT pg_advisory_xact_lock(hashtext('retention_sync'))",
      );

      const momentsCte = `
        WITH latest_orders AS (
          SELECT DISTINCT ON (o.customer_id)
            o.customer_id,
            o.id AS source_order_id,
            COALESCE(NULLIF(TRIM(o.occasion_type), ''), 'Momen Spesial') AS occasion_name,
            COALESCE(o.delivery_date::DATE, o.created_at::DATE) AS base_date
          FROM orders o
          WHERE o.customer_id IS NOT NULL
            AND o.order_status IN ('in_production', 'ready', 'shipped', 'completed')
          ORDER BY o.customer_id, COALESCE(o.delivery_date::DATE, o.created_at::DATE) DESC, o.created_at DESC
        ),
        computed_moments AS (
          SELECT
            customer_id,
            source_order_id,
            occasion_name,
            (
              base_date + (
                GREATEST(
                  1,
                  EXTRACT(YEAR FROM AGE(CURRENT_DATE, base_date))::INT
                  + CASE
                      WHEN (base_date + (EXTRACT(YEAR FROM AGE(CURRENT_DATE, base_date))::INT * INTERVAL '1 year'))::DATE >= CURRENT_DATE
                        THEN 0
                      ELSE 1
                    END
                ) * INTERVAL '1 year'
              )
            )::DATE AS moment_date
          FROM latest_orders
        ),
        scheduled_moments AS (
          SELECT
            customer_id,
            source_order_id,
            occasion_name,
            moment_date,
            (moment_date - ($1::INT * INTERVAL '1 day'))::DATE AS target_scheduled_date
          FROM computed_moments
        )
      `;

      await client.query({
        text: `
          ${momentsCte}
          UPDATE retention_reminders rr
          SET
            source_order_id = sm.source_order_id,
            occasion_name = sm.occasion_name,
            scheduled_date = sm.target_scheduled_date,
            channel = $2,
            message_template = CASE
              WHEN rr.message_template IS NULL OR TRIM(rr.message_template) = '' THEN $3
              ELSE rr.message_template
            END,
            updated_at = NOW()
          FROM scheduled_moments sm
          WHERE rr.customer_id = sm.customer_id
            AND rr.email_status = 'pending'
            AND NOT EXISTS (
              SELECT 1
              FROM retention_reminders rs
              WHERE rs.customer_id = sm.customer_id
                AND rs.email_status = 'sent'
                AND ABS((rs.scheduled_date - sm.target_scheduled_date)) <= 60
            )
        `,
        values: [sendBeforeDays, channel, template],
      });

      await client.query({
        text: `
          ${momentsCte}
          INSERT INTO retention_reminders (
            id, customer_id, source_order_id, occasion_name,
            scheduled_date, channel, message_template,
            email_status, admin_followup_status, sent_at,
            created_at, updated_at
          )
          SELECT
            gen_random_uuid(),
            sm.customer_id,
            sm.source_order_id,
            sm.occasion_name,
            sm.target_scheduled_date,
            $2,
            $3,
            'pending',
            'pending',
            NULL,
            NOW(),
            NOW()
          FROM scheduled_moments sm
          WHERE NOT EXISTS (
            SELECT 1
            FROM retention_reminders rr
            WHERE rr.customer_id = sm.customer_id
              AND (
                rr.email_status = 'pending'
                OR (rr.email_status = 'sent' AND ABS((rr.scheduled_date - sm.target_scheduled_date)) <= 60)
              )
          )
        `,
        values: [sendBeforeDays, channel, template],
      });

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  // 2. Ambil Pesanan Pelanggan yang Memenuhi Syarat Momen Ulang (H-N Hari)
  async getUpcomingRemindersList({ page = 1, limit = 6, status, days }) {
    try {
      await this.syncRemindersFromLatestCustomerOrders();
    } catch (syncError) {
      console.error("Gagal menyinkronkan pengingat pelanggan:", syncError);
    }

    const settings = await this.getRetentionSettings();
    const sendBeforeDays = Math.max(0, Number(settings?.send_before_days ?? 7));

    const offset = (page - 1) * limit;
    const whereClauses = [];
    const filterValues = [];

    // Dynamic filter status jika dikirim dari req.query
    if (status && status !== "all") {
      if (status === "scheduled" || status === "pending") {
        whereClauses.push(`rr.email_status = 'pending'`);
      } else if (status === "sent") {
        whereClauses.push(`rr.email_status = 'sent'`);
      } else if (status === "contacted") {
        whereClauses.push(`rr.admin_followup_status = 'contacted'`);
      } else {
        filterValues.push(status);
        whereClauses.push(
          `(rr.admin_followup_status = $${filterValues.length} OR rr.email_status = $${filterValues.length})`,
        );
      }
    }

    const parsedDays = Number(days);
    if (Number.isFinite(parsedDays) && parsedDays > 0) {
      filterValues.push(parsedDays);
      const daysParamIdx = filterValues.length;
      filterValues.push(sendBeforeDays);
      const beforeParamIdx = filterValues.length;
      whereClauses.push(`(
        (rr.scheduled_date >= CURRENT_DATE AND rr.scheduled_date <= (CURRENT_DATE + ($${daysParamIdx}::INT * INTERVAL '1 day'))::DATE)
        OR (
          (rr.scheduled_date + ($${beforeParamIdx}::INT * INTERVAL '1 day'))::DATE >= CURRENT_DATE
          AND (rr.scheduled_date + ($${beforeParamIdx}::INT * INTERVAL '1 day'))::DATE <= (CURRENT_DATE + ($${daysParamIdx}::INT * INTERVAL '1 day'))::DATE
        )
      )`);
    }

    const whereSql =
      whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

    const dataValues = [...filterValues];
    dataValues.push(sendBeforeDays);
    const dataBeforeParamIdx = dataValues.length;
    dataValues.push(limit);
    const limitParamIdx = dataValues.length;
    dataValues.push(offset);
    const offsetParamIdx = dataValues.length;

    // 1. Query Data Tabel
    const dataQuery = {
      text: `
      SELECT 
        rr.id,
        c.full_name AS customer_name,
        c.email AS customer_email,
        c.phone AS customer_phone,
        rr.occasion_name,
        COALESCE(
          (
            SELECT STRING_AGG(
              CASE
                WHEN pv.variant_name IS NULL OR pv.variant_name = '' THEN COALESCE(p.name, 'Custom Cake')
                WHEN p.name IS NULL OR p.name = '' THEN pv.variant_name
                WHEN LOWER(pv.variant_name) LIKE '%' || LOWER(p.name) || '%' THEN pv.variant_name
                WHEN LOWER(pv.variant_name) = 'standar' THEN p.name
                ELSE p.name || ' (' || pv.variant_name || ')'
              END || CASE WHEN oi.quantity > 1 THEN ' ×' || oi.quantity ELSE '' END,
              ', '
              ORDER BY oi.created_at ASC
            )
            FROM order_items oi
            LEFT JOIN products p ON p.id = oi.product_id
            LEFT JOIN product_variants pv ON pv.id = oi.variant_id
            WHERE oi.order_id = o.id
          ),
          'Custom Cake'
        ) AS last_purchase,
        TO_CHAR(COALESCE(o.delivery_date::DATE, o.created_at::DATE), 'YYYY-MM-DD') AS last_purchase_date,
        TO_CHAR(rr.scheduled_date, 'YYYY-MM-DD') AS scheduled_date,
        TO_CHAR((rr.scheduled_date + ($${dataBeforeParamIdx}::INT * INTERVAL '1 day'))::DATE, 'YYYY-MM-DD') AS moment_date,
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
      ${whereSql}
      ORDER BY rr.scheduled_date ASC
      LIMIT $${limitParamIdx} OFFSET $${offsetParamIdx}
    `,
      values: dataValues,
    };

    // 2. Query Total Count untuk Paginasi
    const countQuery = {
      text: `SELECT COUNT(*)::INT AS total FROM retention_reminders rr ${whereSql}`,
      values: filterValues,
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

  // 4. Upsert (Update atau Insert) Pengaturan Otomatisasi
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
      try {
        await this.syncRemindersFromLatestCustomerOrders();
      } catch (syncError) {
        console.error(
          "Gagal menyinkronkan pengingat setelah update:",
          syncError,
        );
      }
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
    try {
      await this.syncRemindersFromLatestCustomerOrders();
    } catch (syncError) {
      console.error("Gagal menyinkronkan pengingat setelah insert:", syncError);
    }
    return res.rows[0];
  }

  // 5. Ambil Agregasi Statistik Card UI
  async getRetentionStats() {
    try {
      await this.syncRemindersFromLatestCustomerOrders();
    } catch (syncError) {
      console.error("Gagal menyinkronkan statistik pengingat:", syncError);
    }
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

  // 6. Update Admin Followup Status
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

  // 7. Ambil semua reminder yang jatuh tempo hari ini & belum terkirim (email_status = 'scheduled')
  async findDueReminders(todayIso) {
    const query = {
      text: `
        SELECT
          rr.id,
          rr.customer_id,
          rr.source_order_id,
          rr.occasion_name,
          rr.scheduled_date::TEXT AS scheduled_date,
          rr.channel,
          rr.message_template,
          c.full_name AS customer_name,
          c.email AS customer_email
        FROM retention_reminders rr
        JOIN customers c ON c.id = rr.customer_id
        WHERE rr.email_status = 'pending'
          AND rr.scheduled_date <= $1::DATE
          AND c.email IS NOT NULL
          AND TRIM(c.email) <> ''
        ORDER BY rr.scheduled_date ASC
      `,
      values: [todayIso],
    };
    const result = await this.pool.query(query);
    return result.rows;
  }

  // 8. Tandai sudah terkirim ('sent') & otomatis buat jadwal baru ('scheduled') untuk +1 tahun ke depan
  async markReminderSentAndScheduleNextYear(reminder, defaultTemplate) {
    const client = await this.pool.connect();
    try {
      await client.query("BEGIN");

      await client.query(
        `
          UPDATE retention_reminders
          SET
            email_status = 'sent',
            sent_at = NOW(),
            updated_at = NOW()
          WHERE id = $1
        `,
        [reminder.id],
      );

      const nextYearId = uuidv4();
      await client.query(
        `
          INSERT INTO retention_reminders (
            id, customer_id, source_order_id, occasion_name,
            scheduled_date, channel, message_template,
            email_status, admin_followup_status, sent_at,
            created_at, updated_at
          )
          VALUES (
            $1, $2, $3, $4,
            ($5::DATE + INTERVAL '1 year')::DATE, $6, $7,
            'pending', 'pending', NULL,
            NOW(), NOW()
          )
        `,
        [
          nextYearId,
          reminder.customer_id,
          reminder.source_order_id,
          reminder.occasion_name,
          reminder.scheduled_date,
          reminder.channel || "Email saja",
          defaultTemplate || reminder.message_template,
        ],
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }
}
export default new RetentionRepository();
