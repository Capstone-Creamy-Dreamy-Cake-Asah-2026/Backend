import { pool } from "../../../config/db.js";
import { v4 as uuidv4 } from "uuid";
import { nanoid } from "nanoid";

class OrderRepositories {
  constructor() {
    this.pool = pool;
  }

  async addOrderTransaction({
    customerId,
    deliveryDate,
    deliveryTime,
    deliveryMethod,
    deliveryAddress,
    occasionType,
    orderStatus = "pending",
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
          id, order_code, customer_id, delivery_date, delivery_time, 
          delivery_method, delivery_address, occasion_type, order_status, 
          subtotal_amount, shipping_fee, total_amount, customer_notes, 
          created_at, updated_at, additional_fee, additional_fee_reason
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        RETURNING id, order_code, order_status, subtotal_amount, shipping_fee, total_amount, created_at
      `,
        values: [
          orderId,
          orderCode,
          customerId,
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

        // 2. QUERY KEDUA (order_items): 13 parameter per item
        const itemPlaceholders = Array.from(
          { length: 13 },
          (_, i) => `$${itemParamIndex + i}`,
        );
        itemValues.push(`(${itemPlaceholders.join(", ")})`);

        const validVariantId =
          item.variantId &&
          item.variantId.trim() !== "" &&
          item.variantId !== "null"
            ? item.variantId
            : null;

        const validDesignRecommendationId =
          item.designRecommendationId &&
          item.designRecommendationId.trim() !== "" &&
          item.designRecommendationId !== "null"
            ? item.designRecommendationId
            : null;

        itemParams.push(
          orderItemId,
          orderId,
          item.productId,
          validVariantId,
          validDesignRecommendationId,
          item.quantity,
          item.dominantColor || null,
          item.cakeText || null,
          item.referenceImageUrl || null,
          item.aiEstimatedPrice || null,
          item.unitPrice,
          item.subtotal,
          createdAt,
        );

        itemParamIndex += 13;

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
                id, order_id, product_id, variant_id, design_recommendation_id,
                quantity, dominant_color, cake_text, reference_image_url,
                ai_estimated_price, unit_price, subtotal, created_at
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
        o.id, o.order_code, o.order_status,
        TO_CHAR(o.delivery_date, 'YYYY-MM-DD') AS delivery_date,
        o.delivery_time, o.delivery_method, o.delivery_address,
        o.shipping_fee, o.customer_notes,
        o.subtotal_amount, o.total_amount,
        COALESCE((
          SELECT json_agg(
            json_build_object(
              'variant_name', pv.variant_name,
              'unit_price', oi.unit_price,
              'quantity', oi.quantity,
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
            ) ORDER BY oi.created_at, oi.id
          )
          FROM order_items oi
          LEFT JOIN product_variants pv ON pv.id = oi.variant_id
          WHERE oi.order_id = o.id
        ), '[]'::json) AS items
      FROM orders o
      WHERE o.id = $1
    `,
      values: [orderId],
    };

    const results = await this.pool.query(query);
    return results.rows[0];
  }

  async updateOrderTransaction(id, additionalFee) {
    const query = {
      text: `
      UPDATE orders 
      SET 
        additional_fee  = $1,
      WHERE id = $2
      RETURNING id, additional_fee
    `,
      values: [additionalFee, id],
    };

    const result = await this.pool.query(query);
    return result.rows[0];
  }
}
export default new OrderRepositories();
