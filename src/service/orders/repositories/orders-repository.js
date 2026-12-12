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
    additionalFeeReason = null,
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
          created_at, updated_at, additional_fee, additional_fee_reason
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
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
          additionalFeeReason,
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
        o.customer_id,
        o.order_code,
        o.order_status,
        o.occasion_type,
        TO_CHAR(o.delivery_date, 'YYYY-MM-DD') AS delivery_date_iso,
        TO_CHAR(o.delivery_date, 'DD Month YYYY') AS delivery_date,
        o.delivery_time,
        o.delivery_method,
        o.delivery_address,
        o.occasion_type,
        o.shipping_fee,
        o.additional_fee,
        o.additional_fee_reason,
        o.cancellation_reason,
        o.customer_notes,
        o.subtotal_amount,
        o.total_amount,
        o.created_at,
        COALESCE(o.customer_name, c.full_name, 'Pelanggan') AS customer_name,
        c.email AS customer_email,
        c.phone AS customer_phone,
        (
          EXISTS (
            SELECT 1
            FROM payments pay
            WHERE pay.order_id = o.id
              AND pay.payment_status = 'paid'
          )
          OR o.order_status IN ('in_production', 'ready', 'shipped', 'completed')
        ) AS payment_confirmed,
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'id', oi.id,
              'product_id', oi.product_id,
              'product_name', p.name,
              'variant_id', oi.variant_id,
              'quantity', oi.quantity,
              'variant_name', pv.variant_name,
              'size_spec', pv.size_spec,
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
            ORDER BY oi.created_at ASC
          )
          FROM order_items oi
          LEFT JOIN products p ON p.id = oi.product_id
          LEFT JOIN product_variants pv ON pv.id = oi.variant_id
          WHERE oi.order_id = o.id
        ), '[]'::json) AS items
      FROM orders o
      LEFT JOIN customers c ON c.id = o.customer_id
      WHERE o.id::text = $1 OR UPPER(o.order_code) = UPPER($1)
    `,
      values: [String(orderId || "").trim()],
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
        o.cancellation_reason,
        o.customer_notes,
        o.subtotal_amount,
        o.total_amount,
        COALESCE(o.customer_name, c.full_name, 'Pelanggan') AS customer_name,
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

  async updateOrderTransaction(id, payload = {}) {
    const normalizedPayload =
      typeof payload === "number" ? { additionalFee: payload } : payload || {};

    const client = await this.pool.connect();

    try {
      await client.query("BEGIN");

      const orderRes = await client.query({
        text: `
          SELECT *
          FROM orders
          WHERE id::text = $1 OR UPPER(order_code) = UPPER($1)
          FOR UPDATE
        `,
        values: [String(id || "").trim()],
      });

      const order = orderRes.rows[0];
      if (!order) {
        await client.query("ROLLBACK");
        return null;
      }

      const itemsRes = await client.query({
        text: `
          SELECT id, quantity, unit_price, subtotal
          FROM order_items
          WHERE order_id = $1
          ORDER BY created_at ASC
        `,
        values: [order.id],
      });
      const items = itemsRes.rows;

      const optionsRes = await client.query({
        text: `
          SELECT COALESCE(SUM(oio.price_at_order * oi.quantity), 0)::numeric AS options_total
          FROM order_item_options oio
          JOIN order_items oi ON oi.id = oio.order_item_id
          WHERE oi.order_id = $1
        `,
        values: [order.id],
      });
      const optionsTotal = Number(optionsRes.rows[0]?.options_total || 0);

      const itemsUnitSum = items.reduce(
        (sum, it) =>
          sum + Number(it.unit_price || 0) * Number(it.quantity || 1),
        0,
      );
      const currentBaseWithOptions = itemsUnitSum + optionsTotal;

      let newSubtotalAmount = itemsUnitSum;
      let newShippingFee = Number(order.shipping_fee || 0);
      let newAdditionalFee = Number(order.additional_fee || 0);

      if (
        normalizedPayload.basePrice !== undefined ||
        normalizedPayload.additionalFee !== undefined
      ) {
        const extraInput =
          normalizedPayload.additionalFee !== undefined
            ? Number(normalizedPayload.additionalFee)
            : newAdditionalFee + newShippingFee;
        const desiredBase =
          normalizedPayload.basePrice !== undefined
            ? Number(normalizedPayload.basePrice)
            : currentBaseWithOptions;

        newShippingFee = 0;

        if (
          normalizedPayload.basePrice !== undefined &&
          desiredBase !== currentBaseWithOptions &&
          items.length > 0
        ) {
          const first = items[0];
          const firstQty = Math.max(1, Number(first.quantity) || 1);
          const otherItemsUnitSum =
            itemsUnitSum - Number(first.unit_price || 0) * firstQty;
          const neededFirstSubtotal = Math.max(
            0,
            desiredBase - optionsTotal - otherItemsUnitSum,
          );
          const newFirstUnitPrice = Math.floor(neededFirstSubtotal / firstQty);
          const newFirstSubtotal = newFirstUnitPrice * firstQty;

          await client.query({
            text: `
              UPDATE order_items
              SET unit_price = $1, subtotal = $2
              WHERE id = $3
            `,
            values: [newFirstUnitPrice, newFirstSubtotal, first.id],
          });

          newSubtotalAmount = otherItemsUnitSum + newFirstSubtotal;
          const remainder = Math.max(
            0,
            desiredBase - (newSubtotalAmount + optionsTotal),
          );
          newAdditionalFee = extraInput + remainder;
        } else {
          newAdditionalFee = extraInput;
        }
      }

      const newTotalAmount =
        newSubtotalAmount + optionsTotal + newShippingFee + newAdditionalFee;
      const newStatus = normalizedPayload.orderStatus || order.order_status;
      const cancellationReason =
        normalizedPayload.cancellationReason !== undefined
          ? normalizedPayload.cancellationReason.trim()
          : null;

      await client.query({
        text: `
          UPDATE orders
          SET
            subtotal_amount = $1::numeric,
            shipping_fee = $2::numeric,
            additional_fee = $3::numeric,
            total_amount = $4::numeric,
            order_status = $5,
            cancellation_reason = CASE
              WHEN $7::boolean THEN $8
              ELSE cancellation_reason
            END,
            updated_at = NOW()
          WHERE id = $6
        `,
        values: [
          newSubtotalAmount,
          newShippingFee,
          newAdditionalFee,
          newTotalAmount,
          newStatus,
          order.id,
          normalizedPayload.cancellationReason !== undefined,
          cancellationReason,
        ],
      });

      await client.query("COMMIT");
      return await this.getOrderTransactionById(order.id);
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  }

  async updateOrderStatusByCode(orderCode, orderStatus) {
    const result = await this.pool.query({
      text: `UPDATE orders SET order_status = $1 WHERE order_code = $2
             RETURNING id, order_code, order_status`,
      values: [orderStatus, orderCode],
    });
    return result.rows[0];
  }

  async cancelOrderByCode(orderCode, cancellationReason = null) {
    const result = await this.pool.query({
      text: `
        UPDATE orders
        SET order_status = 'cancelled',
            cancellation_reason = $2,
            updated_at = NOW()
        WHERE UPPER(order_code) = UPPER($1)
          AND order_status = 'pending_confirmation'
        RETURNING id, order_code, order_status, cancellation_reason
      `,
      values: [orderCode, cancellationReason],
    });
    return result.rows[0];
  }
}
export default new OrderRepositories();
