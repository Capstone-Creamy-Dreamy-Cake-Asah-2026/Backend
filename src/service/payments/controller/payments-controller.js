import { snap } from "../../../service/payments/service/payments-service.js";
import paymentRepositories from "../repositories/payments-repository.js";
import orderRepositories from "../../orders/repositories/orders-repository.js";
import response from "../../../utils/response.js";
import NotFoundError from "../../../exceptions/not-found-error.js";
import { sendOrderLifecycleEmail } from "../../../utils/mailer.js";
import { customAlphabet } from "nanoid";

const createPaymentAttemptId = customAlphabet(
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  10,
);
const paymentAttemptSuffix = /-P[0-9A-Z]{10}$/;

const getOrderCodeFromGatewayOrderId = (gatewayOrderId) =>
  gatewayOrderId.replace(paymentAttemptSuffix, "");

const sendPaymentReceipt = (order) => {
  const recipientEmail = order?.customer_email || order?.email;
  if (!recipientEmail) {
    console.error(
      `Gagal mengirim email invoice lunas untuk ${order?.order_code || "pesanan"}: email pelanggan tidak tersedia`,
    );
    return;
  }

  const formattedItems = (order.items || []).map((item) => ({
    name: item.variant_name || item.product_name || "Custom Cake",
    detail: (item.options || [])
      .map((option) => option.name)
      .filter(Boolean)
      .join(", "),
    qty: Number(item.quantity || 1),
    price: Number(item.unit_price || 0),
    subtotal: Number(item.unit_price || 0) * Number(item.quantity || 1),
  }));
  const optionsAmount = (order.items || []).reduce(
    (sum, item) =>
      sum +
      (item.options || []).reduce(
        (optionSum, option) =>
          optionSum +
          Number(option.price_at_order || 0) * Number(item.quantity || 1),
        0,
      ),
    0,
  );

  sendOrderLifecycleEmail({
    stage: "PAYMENT_PAID",
    to: recipientEmail,
    customerName: order.customer_name || order.full_name,
    customerPhone: order.customer_phone || order.phone,
    orderCode: order.order_code,
    orderDate: order.created_at
      ? new Date(order.created_at).toLocaleDateString("id-ID")
      : "-",
    deliveryDate: order.delivery_date,
    deliveryTime: order.delivery_time,
    deliveryMethod: order.delivery_method,
    items: formattedItems,
    subtotalAmount: order.subtotal_amount,
    optionsAmount,
    shippingFee: order.shipping_fee,
    additionalFee: order.additional_fee,
    additionalFeeReason: order.additional_fee_reason,
    totalAmount: order.total_amount,
  }).catch((error) => {
    console.error("Gagal mengirim email invoice lunas:", error.message);
  });
};

const buildItemDetails = (order) => {
  const itemDetails = order.items.flatMap((item, i) => [
    {
      id: String(item.variant_id || `ITEM-${i}`).slice(0, 50),
      price: Number(item.unit_price),
      quantity: Number(item.quantity),
      name: String(item.variant_name || "Custom Cake").slice(0, 50),
    },
    ...(item.options ?? [])
      .filter((opt) => Number(opt.price_at_order) > 0)
      .map((opt, j) => ({
        id: `OPT-${i}-${j}`,
        price: Number(opt.price_at_order),
        quantity: Number(item.quantity),
        name: String(opt.name).slice(0, 50),
      })),
  ]);

  if (Number(order.shipping_fee) > 0) {
    itemDetails.push({
      id: "SHIPPING-FEE",
      price: Number(order.shipping_fee),
      quantity: 1,
      name: "Ongkos Kirim",
    });
  }

  if (Number(order.additional_fee) > 0) {
    itemDetails.push({
      id: "ADDITIONAL-FEE",
      price: Number(order.additional_fee),
      quantity: 1,
      name: "Biaya Tambahan Desain",
    });
  }

  return itemDetails;
};

const mapStatus = (transactionStatus, fraudStatus) => {
  if (
    transactionStatus === "settlement" ||
    (transactionStatus === "capture" && fraudStatus === "accept")
  ) {
    return { paymentStatus: "paid", orderStatus: "in_production" };
  }

  if (["pending", "capture"].includes(transactionStatus)) {
    return { paymentStatus: "pending", orderStatus: "pending_payment" };
  }

  if (["deny", "cancel", "failure"].includes(transactionStatus)) {
    return { paymentStatus: "failed", orderStatus: "cancelled" };
  }

  if (transactionStatus === "expire") {
    return { paymentStatus: "expired", orderStatus: "cancelled" };
  }

  return null;
};

export const createOrderPayment = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await orderRepositories.getOrderTransactionById(orderId);

    if (!order) {
      throw new NotFoundError("Pesanan tidak ditemukan");
    }

    const itemDetails = buildItemDetails(order);
    const grossAmount = Number(order.total_amount);
    const itemsTotal = itemDetails.reduce(
      (sum, item) => sum + item.price * item.quantity,
      0,
    );

    if (itemsTotal !== grossAmount) {
      console.error({ itemDetails, itemsTotal, grossAmount });
      return response(res, 400, "Total item tidak sesuai dengan total pesanan");
    }

    const frontendUrl = process.env.FRONTEND_URL || "http://localhost:5173";
    const gatewayOrderId = `${order.order_code}-P${createPaymentAttemptId()}`;

    const transaction = await snap.createTransaction({
      transaction_details: {
        order_id: gatewayOrderId,
        gross_amount: grossAmount,
      },
      customer_details: {
        first_name: order.customer_name || "Pelanggan",
        email: order.customer_email || "customer@example.com",
        phone: order.customer_phone || "081234567890",
      },
      item_details: itemDetails,
      callbacks: {
        finish: `${frontendUrl}/pesan/${encodeURIComponent(order.order_code)}`,
      },
    });

    await paymentRepositories.createPayment({
      orderId: order.id,
      paymentGateway: "midtrans",
      gatewayTransactionId: gatewayOrderId,
      paymentUrl: transaction.redirect_url,
      amount: grossAmount,
      paymentStatus: "pending",
    });

    return response(res, 201, "Snap token berhasil dibuat", {
      snapToken: transaction.token,
      redirectUrl: transaction.redirect_url,
    });
  } catch (error) {
    next(error);
  }
};

export const refreshOrderPaymentStatus = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await orderRepositories.getOrderTransactionById(orderId);

    if (!order) {
      throw new NotFoundError("Pesanan tidak ditemukan");
    }

    if (!["confirmed", "pending_payment"].includes(order.order_status)) {
      return response(res, 200, "Status pesanan tidak memerlukan pembayaran", order);
    }

    const payment = await paymentRepositories.getPaymentByOrderId(order.id);
    if (!payment?.gateway_transaction_id) {
      return response(res, 200, "Status pembayaran berhasil diperiksa", order);
    }

    if (payment.payment_status === "paid") {
      if (order.order_status !== "in_production") {
        await orderRepositories.updateOrderStatusByCode(
          order.order_code,
          "in_production",
        );
        const refreshedOrder =
          await orderRepositories.getOrderTransactionByCode(order.order_code);
        sendPaymentReceipt(refreshedOrder);
        return response(
          res,
          200,
          "Status pembayaran berhasil diperbarui",
          refreshedOrder,
        );
      }
      return response(res, 200, "Status pembayaran berhasil diperiksa", order);
    }

    const status = await snap.transaction.status(
      payment.gateway_transaction_id,
    );
    const mapped = mapStatus(status.transaction_status, status.fraud_status);

    if (!mapped) {
      return response(res, 200, "Status pembayaran belum berubah", order);
    }

    const orderCode = getOrderCodeFromGatewayOrderId(status.order_id);
    if (orderCode !== order.order_code) {
      throw new Error("ID pesanan pada transaksi Midtrans tidak cocok");
    }
    const alreadyPaid = order.order_status === "in_production";

    await paymentRepositories.updatePaymentStatus({
      paymentId: payment.id,
      gatewayOrderId: status.order_id,
      orderCode,
      gatewayTransactionId: status.transaction_id,
      paymentMethod: status.payment_type,
      paymentStatus: mapped.paymentStatus,
      paidAt:
        mapped.paymentStatus === "paid"
          ? status.settlement_time || new Date()
          : null,
    });

    await orderRepositories.updateOrderStatusByCode(
      orderCode,
      mapped.orderStatus,
    );

    const refreshedOrder =
      await orderRepositories.getOrderTransactionByCode(orderCode);
    if (mapped.paymentStatus === "paid" && !alreadyPaid) {
      sendPaymentReceipt(refreshedOrder);
    }
    return response(
      res,
      200,
      "Status pembayaran berhasil diperbarui",
      refreshedOrder,
    );
  } catch (error) {
    next(error);
  }
};

export const handleMidtransNotification = async (req, res, next) => {
  try {
    const status = await snap.transaction.notification(req.body);
    const mapped = mapStatus(status.transaction_status, status.fraud_status);

    if (!mapped) {
      return response(res, 200, "Status notifikasi diabaikan");
    }

    const orderCode = getOrderCodeFromGatewayOrderId(status.order_id);
    const existingOrder = await orderRepositories.getOrderTransactionByCode(
      orderCode,
    );
    const alreadyPaid = existingOrder?.order_status === "in_production";

    await paymentRepositories.updatePaymentStatus({
      gatewayOrderId: status.order_id,
      orderCode,
      gatewayTransactionId: status.transaction_id,
      paymentMethod: status.payment_type,
      paymentStatus: mapped.paymentStatus,
      paidAt:
        mapped.paymentStatus === "paid"
          ? status.settlement_time || new Date()
          : null,
    });

    await orderRepositories.updateOrderStatusByCode(
      orderCode,
      mapped.orderStatus,
    );

    if (mapped.paymentStatus === "paid" && !alreadyPaid && existingOrder) {
      sendPaymentReceipt(existingOrder);
    }

    return response(res, 200, "Notification processed successfully");
  } catch (error) {
    if (error.httpStatusCode == 404) {
      return response(res, 200, "Transaksi tidak ditemukan, diabaikan");
    }
    next(error);
  }
};