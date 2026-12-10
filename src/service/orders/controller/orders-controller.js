import path from "path";
import { supabase } from "../../../config/supabase.js";
import orderRepositories from "../repositories/orders-repository.js";
import productRepositories from "../../products/repositories/products-repositories.js";
import customizationOptionRepositories from "../../customization-options/repositories/customization-option-repositories.js";
import customerRepositories from "../../customers/repositories/customer-repositories.js";
import {
  AuthorizationError,
  InvariantError,
  NotFoundError,
} from "../../../exceptions/index.js";
import response from "../../../utils/response.js";
import CacheService from "../../cache/redis-cache.js";
import { uploadMultipleImagesToSupabase } from "../../../utils/storage.js";

const cacheService = new CacheService();

export const getOrders = async (req, res, next) => {
  const order = await orderRepositories.getOrder();
  if (!order) {
    return next(new NotFoundError("Pesanan tidak ditemukan"));
  }
  return response(res, 200, "Pesanann berhasil ditampilkkan", order);
};

export const getOrdersStatus = async (req, res, next) => {
  const order = await orderRepositories.getOrderStatusCounts();
  if (!order) {
    return next(new NotFoundError("Pesanan tidak ditemukan"));
  }
  return response(res, 200, "Pesanann berhasil ditampilkkan", order);
};

export const getOrderTransactionById = async (req, res, next) => {
  const { orderId } = req.params;
  const order = await orderRepositories.getOrderTransactionById(orderId);
  if (!order) {
    return next(new NotFoundError("Pesanan tidak ditemukan"));
  }
  return response(res, 200, "Pesanann berhasil ditampilkkan", order);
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
        const itemIdx = Number.isInteger(targetIndexes[idx])
          ? targetIndexes[idx]
          : 0;
        if (items[itemIdx] && !items[itemIdx].referenceImageUrl) {
          items[itemIdx].referenceImageUrl = url;
        }
      });
    }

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

    return response(res, 201, "Orders berhasil ditambahkan", orders);
  } catch (error) {
    next(error);
  }
};

export const editOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { additionalFee } = req.validated;

    const updatedOrder = await orderRepositories.updateOrderTransaction(
      id,
      additionalFee,
    );

    if (!updatedOrder) {
      throw new InvariantError("Gagal memperbarui pesanan");
    }

    return response(res, 200, "Portofolio berhasil diperbarui", updatedOrder);
  } catch (error) {
    next(error);
  }
};
