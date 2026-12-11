import { pool } from "../../../config/db.js";
import { v4 as uuidv4 } from "uuid";
import { nanoid } from "nanoid";

class OrderRepositories {
  constructor() {
    this.pool = pool;
  }

  async getOrder() {
    const query = {
      text: `
        SELECT
          a.id,
          a.order_code,
          a.delivery_date,
          a.delivery_time,
          a.order_status,
          a.total_amount,
          a.created_at,
          COALESCE(a.customer_name, b.full_name, 'Pelanggan') AS full_name,
          COALESCE(
            (
              SELECT STRING_AGG(
                DISTINCT pv.variant_name,
                ', '
              )
              FROM order_items oi
              JOIN product_variants pv ON pv.id = oi.variant_id
              WHERE oi.order_id = a.id
            ),
            'Custom Cake'
          ) AS cake_type
        FROM orders a
        LEFT JOIN customers b ON a.customer_id = b.id
        ORDER BY a.created_at DESC
      `,
    };
    const results = await this.pool.query(query);
    return results.rows;
  }

  async addOrderTransaction({
    customerId,
    customerName,
    deliveryDate,
    deliveryTime,
    deliveryMethod,
    deliveryAddress,
    occasionType,
    orderStatus = "pending_confirmation",
    subtotalAmount,
    shippingFee,
    totalAmount,
    customerNotes,
    additionalFee = 0,
    items = [],
  }) {
    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");

      const orderId = uuidv4();
      const orderCode = `CDC-${nanoid(8).toUpperCase()}`;
      const createdAt = new Date().toISOString();
      const updatedAt = createdAt;

      // 1. QUERY PERTAMA: Insert Induk Order
      const orderQuery = {
        text: `
        INSERT INTO orders (
          id, order_code, customer_id, customer_name, delivery_date, delivery_time, 
          delivery_method, delivery_address, occasion_type, order_status, 
          subtotal_amount, shipping_fee, total_amount, customer_notes, 
          created_at, updated_at, additional_fee
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        RETURNING id, order_code, order_status, subtotal_amount, shipping_fee, total_amount, created_at
      `,
        values: [
          orderId,
          orderCode,
          customerId,
          customerName, // <-- $4
          deliveryDate,
          deliveryTime,
          deliveryMethod,
          deliveryAddress,
          occasionType,
          orderStatus,
          subtotalAmount,
          shippingFee,
          totalAmount,
          customerNotes,
          createdAt,
          updatedAt,
          additionalFee,
        ],
      };

      const orderResult = await client.query(orderQuery);
      const createdOrder = orderResult.rows[0];

      if (!items || items.length === 0) {
        await client.query("COMMIT");
        return createdOrder;
      }

      // Prepare data untuk BATCH INSERT order_items dan order_item_options
      const itemValues = [];
      const itemParams = [];
      const optionValues = [];
      const optionParams = [];

      let itemParamIndex = 1;
      let optionParamIndex = 1;

      items.forEach((item) => {
        const orderItemId = uuidv4();

        // 2. QUERY KEDUA (order_items): 11 parameter per item
        const itemPlaceholders = Array.from(
          { length: 11 },
          (_, i) => `$${itemParamIndex + i}`,
        );
        itemValues.push(`(${itemPlaceholders.join(", ")})`);

        const validVariantId =
          item.variantId &&
          item.variantId.trim() !== "" &&
          item.variantId !== "null"
            ? item.variantId
            : null;

        itemParams.push(
          orderItemId,
          orderId,
          item.productId,
          validVariantId,
          item.quantity,
          item.dominantColor || null,
          item.cakeText || null,
          item.referenceImageUrl || null,
          item.unitPrice,
          item.subtotal,
          createdAt,
        );

        itemParamIndex += 11;

        // 3. QUERY KETIGA (order_item_options): Menyesuaikan kolom option_id & price_at_order
        if (item.options && item.options.length > 0) {
          item.options.forEach((opt) => {
            const orderItemOptionId = uuidv4();
            const optionCreatedAt = createdAt;

            optionValues.push(
              `($${optionParamIndex}, $${optionParamIndex + 1}, $${optionParamIndex + 2}, $${optionParamIndex + 3}, $${optionParamIndex + 4})`,
            );

            optionParams.push(
              orderItemOptionId,
              orderItemId,
              opt.optionId,
              opt.priceAtOrder || 0,
              optionCreatedAt,
            );

            optionParamIndex += 5;
          });
        }
      });

      // EKSEKUSI BATCH INSERT QUERY KEDUA (order_items)
      const batchItemsQuery = {
        text: `
              INSERT INTO order_items (
                id, order_id, product_id, variant_id,
                quantity, dominant_color, cake_text, reference_image_url,
                unit_price, subtotal, created_at
              ) VALUES ${itemValues.join(", ")}
            `,
        values: itemParams,
      };
      await client.query(batchItemsQuery);

      // EKSEKUSI BATCH INSERT QUERY KETIGA (order_item_options)
      if (optionValues.length > 0) {
        const batchOptionsQuery = {
          text: `
          INSERT INTO order_item_options (
            id, order_item_id, option_id, price_at_order, created_at
          ) VALUES ${optionValues.join(", ")}
        `,
          values: optionParams,
        };
        await client.query(batchOptionsQuery);
      }

      await client.query("COMMIT");
      return createdOrder;
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async getOrderTransactionById(orderId) {
    const query = {
      text: `
      SELECT
        o.id,
        o.order_code,
        o.order_status,
        TO_CHAR(o.delivery_date, 'DD Month YYYY') AS delivery_date,
        o.delivery_time,
        o.delivery_method,
        o.delivery_address,
        o.created_at,
        o.shipping_fee,
        o.additional_fee,
        o.additional_fee_reason,
        o.customer_notes,
        o.subtotal_amount,
        o.total_amount,
        c.full_name AS customer_name,
        c.email AS customer_email,
        c.phone AS customer_phone,
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'variant_id', oi.variant_id,
              'quantity', oi.quantity,
              'variant_name', pv.variant_name,
              'unit_price', oi.unit_price,
              'dominant_color', oi.dominant_color,
              'cake_text', oi.cake_text,
              'reference_image_url', oi.reference_image_url,
              'options', COALESCE((
                SELECT json_agg(
                  json_build_object(
                    'option_group', co.option_group,
                    'name', co.name,
                    'price_at_order', oio.price_at_order
                  )
                )
                FROM order_item_options oio
                JOIN customization_options co ON co.id = oio.option_id
                WHERE oio.order_item_id = oi.id
              ), '[]'::json)
            )
          )
          FROM order_items oi
          LEFT JOIN product_variants pv ON pv.id = oi.variant_id
          WHERE oi.order_id = o.id
        ), '[]'::json) AS items
      FROM orders o
      LEFT JOIN customers c ON c.id = o.customer_id
      WHERE o.id = $1
    `,
      values: [orderId],
    };

    const results = await this.pool.query(query);
    return results.rows[0];
  }

  async getOrderTransactionByCode(orderCode) {
    const query = {
      text: `
      SELECT
        o.id,
        o.order_code,
        o.order_status,
        TO_CHAR(o.delivery_date, 'YYYY-MM-DD') AS delivery_date_iso,
        TO_CHAR(o.delivery_date, 'DD Month YYYY') AS delivery_date,
        o.delivery_time,
        o.delivery_method,
        o.delivery_address,
        o.created_at,
        o.occasion_type,
        o.shipping_fee,
        o.additional_fee,
        o.additional_fee_reason,
        o.customer_notes,
        o.subtotal_amount,
        o.total_amount,
        c.full_name AS customer_name,
        c.email AS customer_email,
        c.phone AS customer_phone,
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'id', oi.id,
              'product_id', oi.product_id,
              'product_name', p.name,
              'variant_id', oi.variant_id,
              'quantity', oi.quantity,
              'variant_name', pv.variant_name,
              'unit_price', oi.unit_price,
              'subtotal', oi.subtotal,
              'dominant_color', oi.dominant_color,
              'cake_text', oi.cake_text,
              'reference_image_url', oi.reference_image_url,
              'options', COALESCE((
                SELECT json_agg(
                  json_build_object(
                    'option_group', co.option_group,
                    'name', co.name,
                    'price_at_order', oio.price_at_order
                  )
                )
                FROM order_item_options oio
                JOIN customization_options co ON co.id = oio.option_id
                WHERE oio.order_item_id = oi.id
              ), '[]'::json)
            )
          )
          FROM order_items oi
          LEFT JOIN products p ON p.id = oi.product_id
          LEFT JOIN product_variants pv ON pv.id = oi.variant_id
          WHERE oi.order_id = o.id
        ), '[]'::json) AS items
      FROM orders o
      LEFT JOIN customers c ON c.id = o.customer_id
      WHERE UPPER(o.order_code) = UPPER($1)
    `,
      values: [orderCode],
    };

    const results = await this.pool.query(query);
    return results.rows[0];
  }

  async getOrderStatusCounts() {
    const query = {
      text: `
      SELECT
        COUNT(*)::INT AS total_all,
        COUNT(*) FILTER (WHERE order_status = 'pending_confirmation')              ::INT AS need_confirmation,
        COUNT(*) FILTER (WHERE order_status = 'pending_payment')      ::INT AS waiting_payment,
        COUNT(*) FILTER (WHERE order_status = 'in_production')        ::INT AS in_production,
        COUNT(*) FILTER (WHERE order_status IN ('ready', 'completed'))::INT AS ready
      FROM orders
    `,
    };

    const result = await this.pool.query(query);
    return result.rows[0];
  }

  async updateOrderTransaction(id, additionalFee) {
    const query = {
      text: `
      UPDATE orders
      SET
        total_amount   = total_amount - COALESCE(additional_fee, 0) + $1::numeric,
        additional_fee = $1::numeric
      WHERE id = $2
      RETURNING id, additional_fee, total_amount
    `,
      values: [additionalFee, id],
    };

    const result = await this.pool.query(query);
    return result.rows[0];
  }

  async updateOrderStatusByCode(orderCode, orderStatus) {
    const result = await this.pool.query({
      text: `UPDATE orders SET order_status = $1 WHERE order_code = $2
             RETURNING id, order_code, order_status`,
      values: [orderStatus, orderCode],
    });
    return result.rows[0];
  }
}
export default new OrderRepositories();
