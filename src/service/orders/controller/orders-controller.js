import path from "path";
import { matchesCakeTypeFilter } from "../../../utils/cakeType.js";
import { supabase } from "../../../config/supabase.js";
import orderRepositories from "../repositories/orders-repository.js";
import productRepositories from "../../products/repositories/products-repositories.js";
import customizationOptionRepositories from "../../customization-options/repositories/customization-option-repositories.js";
import customerRepositories from "../../customers/repositories/customer-repositories.js";
import retentionRepository from "../../retentions/repositories/retention-repository.js";
import {
  AuthorizationError,
  InvariantError,
  NotFoundError,
} from "../../../exceptions/index.js";
import response from "../../../utils/response.js";
import { uploadMultipleImagesToSupabase } from "../../../utils/storage.js";
import { sendOrderLifecycleEmail } from "../../../utils/mailer.js";

const MONTH_NAME_MAP = {
  january: 0,
  januari: 0,
  february: 1,
  februari: 1,
  march: 2,
  maret: 2,
  april: 3,
  may: 4,
  mei: 4,
  june: 5,
  juni: 5,
  july: 6,
  juli: 6,
  august: 7,
  agustus: 7,
  september: 8,
  october: 9,
  oktober: 9,
  november: 10,
  december: 11,
  desember: 11,
};

function parseOrderDeliveryDate(rawDate) {
  if (!rawDate) return null;
  if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
    return rawDate;
  }

  const direct = new Date(rawDate);
  if (!Number.isNaN(direct.getTime())) return direct;

  // Fallback jika format berasal dari TO_CHAR('DD Month YYYY')
  const match = String(rawDate)
    .trim()
    .match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (match) {
    const day = Number(match[1]);
    const monthIndex = MONTH_NAME_MAP[match[2].toLowerCase()];
    const year = Number(match[3]);
    if (monthIndex !== undefined) {
      return new Date(year, monthIndex, day);
    }
  }

  return null;
}

export const getOrders = async (req, res, next) => {
  try {
    const { rentangWaktu, jenisKue, search } = req.query;
    let orders = await orderRepositories.getOrder();

    if (!orders) {
      return next(new NotFoundError("Pesanan tidak ditemukan"));
    }

    // 1. Filter Rentang Waktu (misal: "7", "7d", "30", "7 hari", dst.)
    if (rentangWaktu && String(rentangWaktu).toLowerCase() !== "all") {
      const days = parseInt(String(rentangWaktu).replace(/\D/g, ""), 10);

      if (!Number.isNaN(days) && days > 0) {
        const cutoffTime = Date.now() - days * 24 * 60 * 60 * 1000;
        orders = orders.filter((order) => {
          if (!order.created_at) return false;
          return new Date(order.created_at).getTime() >= cutoffTime;
        });
      }
    }

    // 2. Filter Jenis Kue / Varian (misal: "Bento", "Midi", "Large", dll.)
    // Ganti bagian filter jenisKue di getOrders dengan logika yang sama:
    if (jenisKue && String(jenisKue).toLowerCase() !== "all") {
      orders = orders.filter((order) =>
        matchesCakeTypeFilter(order.cake_type, jenisKue),
      );
    }

    // 3. Filter Pencarian Opsional (nomor pesanan, nama pelanggan, atau jenis kue)
    if (search && String(search).trim() !== "") {
      const q = String(search).trim().toLowerCase();
      orders = orders.filter(
        (order) =>
          String(order.order_code || "")
            .toLowerCase()
            .includes(q) ||
          String(order.full_name || "")
            .toLowerCase()
            .includes(q) ||
          String(order.cake_type || "")
            .toLowerCase()
            .includes(q),
      );
    }

    return response(res, 200, "Pesanan berhasil ditampilkan", orders);
  } catch (error) {
    next(error);
  }
};

export const getOrdersStatus = async (req, res, next) => {
  try {
    const order = await orderRepositories.getOrderStatusCounts();
    if (!order) {
      return next(new NotFoundError("Pesanan tidak ditemukan"));
    }
    return response(res, 200, "Pesanann berhasil ditampilkkan", order);
  } catch (error) {
    next(error);
  }
};

export const getOrderTransactionById = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const order = await orderRepositories.getOrderTransactionById(orderId);
    if (!order) {
      return next(new NotFoundError("Pesanan tidak ditemukan"));
    }
    return response(res, 200, "Pesanann berhasil ditampilkkan", order);
  } catch (error) {
    next(error);
  }
};

export const getOrderTransactionByCode = async (req, res, next) => {
  try {
    const { orderCode } = req.params;
    const order = await orderRepositories.getOrderTransactionByCode(orderCode);
    if (!order) {
      return next(new NotFoundError("Pesanan tidak ditemukan"));
    }
    return response(res, 200, "Pesanan berhasil ditampilkan", order);
  } catch (error) {
    next(error);
  }
};

export const getOrderAttachment = async (req, res, next) => {
  try {
    const { fileName } = req.params;
    const safeFileName = path.basename(fileName);
    const filePath = `images/${safeFileName}`;

    // Unduh file langsung di sisi server (bucket tetap PRIVATE)
    const { data, error } = await supabase.storage
      .from("order-uploads")
      .download(filePath);

    if (error || !data) {
      return res
        .status(404)
        .json({ status: "fail", message: "Gambar tidak ditemukan" });
    }

    // Ubah Blob menjadi Buffer lalu kirim langsung ke browser
    const buffer = Buffer.from(await data.arrayBuffer());

    res.setHeader("Content-Type", data.type || "image/webp");
    res.setHeader("Content-Disposition", `inline; filename="${safeFileName}"`);
    res.setHeader("Cache-Control", "private, max-age=3600");
    return res.send(buffer);
  } catch (error) {
    next(error);
  }
};

export const addOrders = async (req, res, next) => {
  try {
    const {
      name,
      email,
      phone,
      deliveryDate,
      deliveryTime,
      deliveryMethod,
      deliveryAddress,
      occasionType,
      orderStatus,
      shippingFee = 0,
      additionalFee = 0,
      additionalFeeReason,
      customerNotes,
      items,
    } = req.validated;

    // 1-3. Hitung harga dari database, bukan dari input client
    let calculatedSubtotal = 0;
    let calculatedOptionsTotal = 0;

    for (const item of items) {
      const variant = await productRepositories.getProductVariantsById(
        item.variantId,
      );
      if (!variant) {
        throw new InvariantError("Varian produk tidak ditemukan");
      }
      if (variant.product_id !== item.productId) {
        throw new InvariantError("Varian tidak sesuai dengan produk");
      }

      const quantity = Number(item.quantity);
      item.unitPrice = Number(variant.base_price);
      item.subtotal = item.unitPrice * quantity;

      let optionsPerUnit = 0;
      for (const opt of item.options ?? []) {
        const optionData =
          await customizationOptionRepositories.getCustomizeOptionById(
            opt.optionId,
          );
        if (!optionData) {
          throw new InvariantError("Opsi kustomisasi tidak ditemukan");
        }
        opt.priceAtOrder = Number(optionData.additional_price);
        optionsPerUnit += opt.priceAtOrder;
      }

      calculatedSubtotal += item.subtotal;
      calculatedOptionsTotal += optionsPerUnit * quantity;
    }

    // 4. Total akhir
    const calculatedTotalAmount =
      calculatedSubtotal +
      calculatedOptionsTotal +
      Number(shippingFee) +
      Number(additionalFee);

    if (!Number.isFinite(calculatedTotalAmount)) {
      throw new InvariantError("Perhitungan harga tidak valid");
    }

    const newCustomer = await customerRepositories.addCustomer(
      name,
      email,
      phone,
    );
    const customerId = newCustomer.id;

    const urlsByItem = new Map();
    items.forEach((it, idx) => {
      if (it.referenceImageUrl && String(it.referenceImageUrl).trim()) {
        urlsByItem.set(idx, [String(it.referenceImageUrl).trim()]);
      }
    });

    if (req.files && req.files.length > 0) {
      const referenceImageUrls = await uploadMultipleImagesToSupabase(
        req.files,
        "order-uploads",
        true,
      );

      let targetIndexes = [];
      if (req.body?.imageItemIndexes) {
        try {
          targetIndexes = JSON.parse(req.body.imageItemIndexes);
        } catch {
          targetIndexes = [];
        }
      }

      referenceImageUrls.forEach((url, idx) => {
        const itemIdx =
          Number.isInteger(targetIndexes[idx]) && items[targetIndexes[idx]]
            ? targetIndexes[idx]
            : 0;
        const list = urlsByItem.get(itemIdx) || [];
        list.push(url);
        urlsByItem.set(itemIdx, list);
      });
    }

    urlsByItem.forEach((list, itemIdx) => {
      if (items[itemIdx]) {
        items[itemIdx].referenceImageUrl = list.join(", ");
      }
    });

    // 6. Jalankan Transaksi Database
    const orders = await orderRepositories.addOrderTransaction({
      customerId,
      customerName: name,
      deliveryDate,
      deliveryTime,
      deliveryMethod,
      deliveryAddress,
      occasionType,
      orderStatus,
      subtotalAmount: calculatedSubtotal,
      shippingFee: Number(shippingFee),
      additionalFee: Number(additionalFee),
      additionalFeeReason,
      totalAmount: calculatedTotalAmount,
      customerNotes,
      items,
    });

    const orderCode = orders?.order_code || orders?.id;
    if (email && orderCode) {
      try {
        await sendOrderLifecycleEmail({
          stage: "ORDER_CREATED",
          to: email,
          customerName: name,
          customerPhone: phone,
          orderCode,
          deliveryDate,
          deliveryTime,
          deliveryMethod,
          totalAmount: calculatedTotalAmount,
        });
      } catch (err) {
        console.error("Gagal mengirim email ID pesanan:", err.message);
      }
    }

    return response(res, 201, "Orders berhasil ditambahkan", orders);
  } catch (error) {
    next(error);
  }
};

export const editOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { basePrice, additionalFee, orderStatus, cancellationReason } =
      req.validated;

    const existingOrder = await orderRepositories.getOrderTransactionById(id);
    if (!existingOrder) {
      throw new NotFoundError("Pesanan tidak ditemukan");
    }

    if (orderStatus === "cancelled") {
      if (existingOrder.order_status !== "pending_confirmation") {
        throw new InvariantError(
          "Pesanan hanya dapat dibatalkan sebelum dikonfirmasi admin.",
        );
      }

      if (!cancellationReason || cancellationReason.trim().length < 3) {
        throw new InvariantError(
          "Alasan pembatalan wajib diisi saat menolak pesanan.",
        );
      }
    }

    const updatedOrder = await orderRepositories.updateOrderTransaction(id, {
      basePrice,
      additionalFee,
      orderStatus,
      cancellationReason,
    });

    if (!updatedOrder) {
      throw new NotFoundError("Pesanan tidak ditemukan");
    }

    const isPriceConfirmation =
      orderStatus === "pending_payment" &&
      (basePrice !== undefined || additionalFee !== undefined);

    const isOrderReady =
      orderStatus === "ready" && existingOrder.order_status !== "ready";

    const isOrderShipped =
      orderStatus === "shipped" && existingOrder.order_status !== "shipped";

    const isOrderCompleted =
      orderStatus === "completed" && existingOrder.order_status !== "completed";

    const emailStage = isPriceConfirmation
      ? "PRICE_CONFIRMED"
      : isOrderReady
        ? "ORDER_READY"
        : isOrderShipped
          ? "ORDER_SHIPPED"
          : null;

    // 1. Kirim email notifikasi (Konfirmasi Harga / Pesanan Siap Diambil / Pesanan Dikirim)
    if (emailStage) {
      const detail = updatedOrder;
      const recipientEmail = detail?.customer_email;
      const orderCode = detail?.order_code || id;

      if (recipientEmail && orderCode) {
        try {
          await sendOrderLifecycleEmail({
            stage: emailStage,
            to: recipientEmail,
            customerName: detail?.customer_name,
            customerPhone: detail?.customer_phone,
            orderCode,
            orderDate: detail?.created_at
              ? new Date(detail.created_at).toLocaleDateString("id-ID")
              : "-",
            deliveryDate: detail?.delivery_date,
            deliveryTime: detail?.delivery_time,
            deliveryMethod: detail?.delivery_method,
            items: detail?.items || [],
            subtotalAmount: detail?.subtotal_amount,
            shippingFee: detail?.shipping_fee,
            additionalFee: detail?.additional_fee ?? additionalFee,
            additionalFeeReason: detail?.additional_fee_reason,
            totalAmount: detail?.total_amount,
          });
        } catch (err) {
          console.error(`Gagal mengirim email (${emailStage}):`, err.message);
        }
      }
    }

    if (isOrderCompleted) {
      try {
        const customerId =
          updatedOrder?.customer_id || existingOrder?.customer_id;
        const baseDeliveryDate = parseOrderDeliveryDate(
          updatedOrder?.delivery_date || existingOrder?.delivery_date,
        );

        if (!customerId || !baseDeliveryDate) {
          console.warn(
            "Retention reminder dilewati karena data tidak lengkap:",
            {
              orderId: id,
              customerId,
              deliveryDate:
                updatedOrder?.delivery_date || existingOrder?.delivery_date,
            },
          );
        } else {
          const settings = await retentionRepository.getRetentionSettings();
          const sendBeforeDays = Number(settings?.send_before_days ?? 7);

          const scheduledDateObj = new Date(baseDeliveryDate);
          scheduledDateObj.setFullYear(scheduledDateObj.getFullYear() + 1);
          scheduledDateObj.setDate(scheduledDateObj.getDate() - sendBeforeDays);

          const yyyy = scheduledDateObj.getFullYear();
          const mm = String(scheduledDateObj.getMonth() + 1).padStart(2, "0");
          const dd = String(scheduledDateObj.getDate()).padStart(2, "0");

          await retentionRepository.createRetentionReminder({
            customerId,
            sourceOrderId: id,
            occasionName:
              updatedOrder?.occasion_type ||
              existingOrder?.occasion_type ||
              "Momen Spesial",
            scheduledDate: `${yyyy}-${mm}-${dd}`,
            channel: settings?.channel || "email",
            messageTemplate: settings?.message_template || "",
            emailStatus: "pending",
            adminFollowupStatus: "pending",
            sentAt: null,
          });
        }
      } catch (retentionErr) {
        console.error(
          "Gagal menjadwalkan retention reminder:",
          retentionErr.message,
        );
      }
    }

    return response(res, 200, "Pesanan berhasil diperbarui", updatedOrder);
  } catch (error) {
    next(error);
  }
};

export const cancelOrder = async (req, res, next) => {
  try {
    const { orderCode } = req.params;
    const existingOrder =
      await orderRepositories.getOrderTransactionByCode(orderCode);

    if (!existingOrder) {
      throw new NotFoundError("Pesanan tidak ditemukan");
    }

    if (existingOrder.order_status !== "pending_confirmation") {
      throw new InvariantError(
        "Pesanan hanya dapat dibatalkan sebelum dikonfirmasi admin.",
      );
    }

    const reason =
      typeof req.validated?.reason === "string"
        ? req.validated.reason.trim() || null
        : null;
    const updatedOrder = await orderRepositories.cancelOrderByCode(
      orderCode,
      reason,
    );

    if (!updatedOrder) {
      throw new InvariantError(
        "Pesanan tidak dapat dibatalkan pada status saat ini.",
      );
    }

    return response(res, 200, "Pesanan berhasil dibatalkan", updatedOrder);
  } catch (error) {
    next(error);
  }
};
