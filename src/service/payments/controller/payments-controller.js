import { snap } from "../../../service/payments/service/payments-service.js"; // Inisialisasi snap client Midtrans
import paymentRepositories from "../repositories/payments-repository.js";
import orderRepositories from "../../orders/repositories/orders-repository.js";
import response from "../../../utils/response.js";
import NotFoundError from "../../../exceptions/not-found-error.js";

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

  return null; // status lain diabaikan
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

    const transaction = await snap.createTransaction({
      transaction_details: {
        order_id: order.order_code,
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

export const handleMidtransNotification = async (req, res, next) => {
  try {
    const status = await snap.transaction.notification(req.body);
    const mapped = mapStatus(status.transaction_status, status.fraud_status);

    if (!mapped) {
      return response(res, 200, "Status notifikasi diabaikan");
    }

    await paymentRepositories.updatePaymentStatusByOrderCode({
      orderCode: status.order_id,
      gatewayTransactionId: status.transaction_id,
      paymentMethod: status.payment_type,
      paymentStatus: mapped.paymentStatus,
      paidAt:
        mapped.paymentStatus === "paid"
          ? status.settlement_time || new Date()
          : null,
    });

    await orderRepositories.updateOrderStatusByCode(
      status.order_id,
      mapped.orderStatus,
    );

    return response(res, 200, "Notification processed successfully");
  } catch (error) {
    if (error.httpStatusCode == 404) {
      return response(res, 200, "Transaksi tidak ditemukan, diabaikan");
    }
    next(error);
  }
};
