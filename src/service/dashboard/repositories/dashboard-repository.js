const CAKE_VARIANT_KEYWORDS = {
  bento: ["%bento%"],
  boucake: ["%boucake%", "%buket%"],
  cupcake: ["%cupcake%"],
  midi_large: ["%midi%", "%large%"],
  whole: ["%whole%"],
  tier: ["%mini 10 + 7%", "%15 + 10%", "%18 + 12%", "%20 + 14%"],
  custom: ["%custom%"],
  dessert_cake: ["%jar cake%", "%cheese cake%"],
  pcs: ["%isi 8 pcs%", "%isi 20 pcs%"],
};

function getCakeVariantPatterns(cakeType) {
  if (!cakeType) return null;
  const normalized = String(cakeType).trim().toLowerCase();
  if (normalized === "all" || normalized.includes("semua")) return null;
  return CAKE_VARIANT_KEYWORDS[normalized] || [`%${normalized}%`];
}

class DashboardRepository {
  constructor(pool) {
    this.pool = pool;
  }

  // 1. Single-Pass Aggregation untuk 4 Kartu KPI Atas
  async getSummaryStats() {
    const query = {
      text: `
        WITH bounds AS (
          SELECT
            CURRENT_DATE::timestamptz AS today_start,
            (CURRENT_DATE + INTERVAL '1 day')::timestamptz AS today_end,
            DATE_TRUNC('month', CURRENT_DATE) AS month_start,
            (DATE_TRUNC('month', CURRENT_DATE) + INTERVAL '1 month') AS month_end
        ),
        order_metrics AS (
          SELECT
            -- 1. Pesanan Hari Ini
            COUNT(*) FILTER (
              WHERE o.created_at >= b.today_start AND o.created_at < b.today_end
            )::INT AS orders_today,

            COUNT(*) FILTER (
              WHERE o.created_at >= b.today_start AND o.created_at < b.today_end
                AND o.order_status = 'pending_confirmation'
            )::INT AS waiting_confirmation_today,

            -- 2. Perlu Disiapkan Hari Ini
            COUNT(*) FILTER (
              WHERE o.delivery_date = CURRENT_DATE
                AND o.order_status IN ('confirmed', 'in_production', 'ready')
            )::INT AS need_preparation_today,

            -- 3. Pelanggan Unik Bulan Ini
            COUNT(DISTINCT o.customer_id) FILTER (
              WHERE o.created_at >= b.month_start AND o.created_at < b.month_end
            )::INT AS total_customers_this_month
          FROM orders o
          CROSS JOIN bounds b
          WHERE o.created_at >= b.month_start
             OR o.delivery_date = CURRENT_DATE
        ),
        payment_metrics AS (
          -- 4. Pembayaran Masuk Bulan Ini (diambil dari tabel payments)
          SELECT
            COALESCE(SUM(p.amount), 0)::BIGINT AS total_revenue,
            COUNT(DISTINCT p.order_id)::INT AS paid_orders_count
          FROM payments p
          CROSS JOIN bounds b
          WHERE p.payment_status = 'paid'
            AND COALESCE(p.paid_at, p.created_at) >= b.month_start
            AND COALESCE(p.paid_at, p.created_at) < b.month_end
        ),
        repeat_metrics AS (
          -- 5. Pelanggan Kembali (Repeat Customer Bulan Ini)
          SELECT COUNT(*)::INT AS repeat_customers_this_month
          FROM (
            SELECT o.customer_id
            FROM orders o
            CROSS JOIN bounds b
            WHERE EXISTS (
              SELECT 1
              FROM orders o_curr
              WHERE o_curr.customer_id = o.customer_id
                AND o_curr.created_at >= b.month_start
                AND o_curr.created_at < b.month_end
            )
            GROUP BY o.customer_id
            HAVING COUNT(*) > 1
          ) rc
        )
        SELECT
          om.*,
          pm.total_revenue,
          pm.paid_orders_count,
          rm.repeat_customers_this_month
        FROM order_metrics om
        CROSS JOIN payment_metrics pm
        CROSS JOIN repeat_metrics rm
      `,
    };

    const result = await this.pool.query(query);
    const row = result.rows[0];

    const repeatRate =
      row.total_customers_this_month > 0
        ? Math.round(
            (row.repeat_customers_this_month / row.total_customers_this_month) *
              100,
          )
        : 0;

    return {
      ordersToday: {
        total: row.orders_today,
        waitingConfirmation: row.waiting_confirmation_today,
      },
      needPreparation: {
        total: row.need_preparation_today,
      },
      incomingPayments: {
        totalAmount: Number(row.total_revenue),
        paidOrdersCount: row.paid_orders_count,
      },
      returningCustomers: {
        percentage: repeatRate,
        totalCustomersThisMonth: row.total_customers_this_month,
      },
    };
  }

  // 2. Grafik Tren Pesanan (Filter periode hari & variant_name)
  async getOrderTrends({ days = 7, cakeType = "all" }) {
    const offsetDays = Math.max(days - 1, 0);
    const values = [offsetDays];
    const patterns = getCakeVariantPatterns(cakeType);
    let cakeFilter = "";

    if (patterns) {
      values.push(patterns);
      cakeFilter = `
        AND EXISTS (
          SELECT 1
          FROM order_items oi
          JOIN product_variants pv ON pv.id = oi.variant_id
          WHERE oi.order_id = o.id
            AND pv.variant_name ILIKE ANY($2::text[])
        )
      `;
    }

    const query = {
      text: `
        WITH date_series AS (
          SELECT generate_series(
            CURRENT_DATE - ($1 * INTERVAL '1 day'),
            CURRENT_DATE,
            '1 day'::interval
          )::DATE AS day_date
        ),
        daily_counts AS (
          SELECT
            DATE_TRUNC('day', o.created_at)::DATE AS order_day,
            COUNT(*)::INT AS order_count
          FROM orders o
          WHERE o.created_at >= (CURRENT_DATE - ($1 * INTERVAL '1 day'))::timestamptz
            AND o.created_at < (CURRENT_DATE + INTERVAL '1 day')::timestamptz
            ${cakeFilter}
          GROUP BY 1
        )
        SELECT
          ds.day_date AS date,
          TO_CHAR(ds.day_date, 'Dy') AS day_label,
          COALESCE(dc.order_count, 0)::INT AS order_count
        FROM date_series ds
        LEFT JOIN daily_counts dc ON dc.order_day = ds.day_date
        ORDER BY ds.day_date ASC
      `,
      values,
    };

    const result = await this.pool.query(query);
    return result.rows;
  }

  // 3. Pie Chart Custom Favorit (Berdasarkan product_variants.variant_name)
  async getFavoriteCakes({ days = 7, cakeType = "all" }) {
    const values = [days];
    const patterns = getCakeVariantPatterns(cakeType);
    let cakeFilter = "";

    if (patterns) {
      values.push(patterns);
      cakeFilter = `AND pv.variant_name ILIKE ANY($2::text[])`;
    }

    const query = {
      text: `
        SELECT
          COALESCE(pv.variant_name, 'Custom Cake') AS label,
          COUNT(DISTINCT oi.order_id)::INT AS order_count
        FROM orders o
        JOIN order_items oi ON oi.order_id = o.id
        LEFT JOIN product_variants pv ON pv.id = oi.variant_id
        WHERE o.created_at >= (CURRENT_DATE - ($1 * INTERVAL '1 day'))::timestamptz
          ${cakeFilter}
        GROUP BY pv.id, pv.variant_name
        ORDER BY order_count DESC
        LIMIT 3
      `,
      values,
    };

    const result = await this.pool.query(query);
    const totalOrders = result.rows.reduce(
      (sum, item) => sum + item.order_count,
      0,
    );

    return result.rows.map((item) => ({
      label: item.label,
      orderCount: item.order_count,
      percentage:
        totalOrders > 0
          ? Math.round((item.order_count / totalOrders) * 100)
          : 0,
    }));
  }

  // 4. Tabel Pesanan Terbaru (Ambil variant_name langsung dari order_items.variant_id)
  async getRecentOrders() {
    const query = {
      text: `
        SELECT
          o.id,
          o.order_code,
          COALESCE(o.customer_name, c.full_name, 'Pelanggan') AS customer_name,
          COALESCE(
            (
              SELECT STRING_AGG(
                COALESCE(NULLIF(TRIM(pv.variant_name), ''), 'Custom Cake') ||
                CASE WHEN oi.quantity > 1 THEN ' ×' || oi.quantity ELSE '' END,
                ', '
                ORDER BY oi.created_at ASC
              )
              FROM order_items oi
              LEFT JOIN product_variants pv ON pv.id = oi.variant_id
              WHERE oi.order_id = o.id
            ),
            'Custom Cake'
          ) AS cake_type,
          o.delivery_date,
          o.order_status
        FROM orders o
        LEFT JOIN customers c ON c.id = o.customer_id
        ORDER BY o.created_at DESC
      `,
    };

    const result = await this.pool.query(query);
    return result.rows;
  }

  // 5. Kartu Pengingat (Menggunakan kolom total_amount)
  async getDashboardAlerts() {
    const query = {
      text: `
        SELECT
          (
            SELECT COUNT(*)::INT
            FROM orders
            WHERE order_status = 'pending_confirmation'
               OR total_amount = 0
          ) AS unconfirmed_prices_count,
          (
            SELECT COUNT(*)::INT
            FROM retention_reminders
            WHERE scheduled_date = (CURRENT_DATE + INTERVAL '1 day')::DATE
              AND email_status = 'pending'
          ) AS tomorrow_reminders_count
      `,
    };

    const result = await this.pool.query(query);
    return {
      unconfirmedPricesCount: result.rows[0].unconfirmed_prices_count,
      tomorrowRemindersCount: result.rows[0].tomorrow_reminders_count,
    };
  }
}

export default DashboardRepository;
