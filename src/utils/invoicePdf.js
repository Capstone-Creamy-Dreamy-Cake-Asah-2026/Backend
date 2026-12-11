import PDFDocument from "pdfkit";

function formatRupiah(amount) {
  return `Rp${Number(amount || 0).toLocaleString("id-ID")}`;
}

export function generateInvoicePdfBuffer({
  orderCode,
  orderDate,
  deliveryDate,
  deliveryTime,
  deliveryMethod,
  customerName,
  customerEmail,
  customerPhone,
  items = [],
  subtotalAmount = 0,
  optionsAmount = 0,
  shippingFee = 0,
  additionalFee = 0,
  additionalFeeReason = "",
  totalAmount = 0,
  paymentStatus = "Menunggu Pembayaran",
  isPaid = false,
}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 48 });
    const chunks = [];

    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const primary = "#6B1D2F";
    const accent = "#9E3B50";
    const muted = "#6B7280";

    // Header Studio
    doc
      .fillColor(primary)
      .font("Helvetica-Bold")
      .fontSize(22)
      .text("CREAMY DREAMY CAKE", 48, 48);

    doc
      .fillColor(accent)
      .font("Helvetica")
      .fontSize(10)
      .text("Custom Cake Studio & Artisan Bakery", 48, 74);

    doc
      .fillColor(primary)
      .font("Helvetica-Bold")
      .fontSize(18)
      .text(isPaid ? "INVOICE LUNAS" : "INVOICE TAGIHAN", 340, 48, {
        align: "right",
      });

    doc
      .fillColor(muted)
      .font("Helvetica")
      .fontSize(10)
      .text(`No. Pesanan: ${orderCode}`, 340, 72, { align: "right" })
      .text(`Tanggal Pesan: ${orderDate || "-"}`, 340, 86, { align: "right" })
      .text(
        `Jadwal: ${deliveryDate || "-"} ${deliveryTime ? `(${deliveryTime})` : ""}`,
        340,
        100,
        { align: "right" },
      );

    // Garis Pemisah
    doc
      .moveTo(48, 124)
      .lineTo(547, 124)
      .strokeColor("#E5B8C2")
      .lineWidth(1.2)
      .stroke();

    // Info Pelanggan & Status
    doc
      .fillColor(primary)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text("Ditagihkan Kepada:", 48, 140);

    doc
      .fillColor("#1F2937")
      .font("Helvetica")
      .fontSize(10)
      .text(customerName || "Pelanggan", 48, 157)
      .text(customerEmail || "-", 48, 171)
      .text(customerPhone || "-", 48, 185);

    doc
      .fillColor(primary)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text("Status Pembayaran:", 340, 140, { align: "right" });

    doc
      .fillColor(isPaid ? "#15803D" : accent)
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(paymentStatus, 340, 157, { align: "right" });

    if (deliveryMethod) {
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9.5)
        .text(`Metode: ${deliveryMethod}`, 340, 174, { align: "right" });
    }

    // Tabel Rincian Item
    const tableTop = 220;
    doc.rect(48, tableTop, 499, 26).fill("#FCECEF");

    doc
      .fillColor(primary)
      .font("Helvetica-Bold")
      .fontSize(10)
      .text("Deskripsi Pesanan", 58, tableTop + 8)
      .text("Qty", 355, tableTop + 8, { width: 40, align: "center" })
      .text("Harga", 405, tableTop + 8, { width: 65, align: "right" })
      .text("Subtotal", 475, tableTop + 8, { width: 65, align: "right" });

    let y = tableTop + 36;
    const safeItems =
      items.length > 0
        ? items
        : [
            {
              name: "Custom Cake Order",
              detail: "Sesuai detail pesanan custom",
              qty: 1,
              price: subtotalAmount || totalAmount,
            },
          ];

    safeItems.forEach((item) => {
      const qty = Number(item.qty || item.quantity || 1);
      const unitPrice = Number(item.price || item.unitPrice || 0);
      const lineTotal = Number(item.subtotal || qty * unitPrice);

      doc
        .fillColor("#111827")
        .font("Helvetica-Bold")
        .fontSize(10)
        .text(item.name || "Custom Cake", 58, y, { width: 285 });

      let rowHeight = 16;
      if (item.detail) {
        doc
          .fillColor(muted)
          .font("Helvetica")
          .fontSize(9)
          .text(item.detail, 58, y + 14, { width: 285 });
        rowHeight = 32;
      }

      doc
        .fillColor("#111827")
        .font("Helvetica")
        .fontSize(10)
        .text(String(qty), 355, y, { width: 40, align: "center" })
        .text(formatRupiah(unitPrice), 405, y, { width: 65, align: "right" })
        .text(formatRupiah(lineTotal), 475, y, { width: 65, align: "right" });

      y += rowHeight + 8;
      doc
        .moveTo(48, y - 4)
        .lineTo(547, y - 4)
        .strokeColor("#F3E5E8")
        .lineWidth(0.8)
        .stroke();
    });

    // Rincian Biaya
    y += 10;
    const addSummaryRow = (label, value) => {
      doc
        .fillColor(muted)
        .font("Helvetica")
        .fontSize(9.5)
        .text(label, 280, y, { width: 185, align: "right" })
        .fillColor("#111827")
        .text(formatRupiah(value), 475, y, { width: 65, align: "right" });
      y += 17;
    };

    if (Number(optionsAmount) > 0) {
      addSummaryRow("Opsi Kustomisasi:", optionsAmount);
    }
    if (Number(shippingFee) > 0) {
      addSummaryRow("Biaya Pengiriman:", shippingFee);
    }
    if (Number(additionalFee) > 0) {
      addSummaryRow(
        additionalFeeReason
          ? `Biaya Dekorasi (${additionalFeeReason}):`
          : "Biaya Dekorasi / Tambahan:",
        additionalFee,
      );
    }

    y += 6;
    doc.rect(320, y - 5, 227, 28).fill(primary);
    doc
      .fillColor("#FFFFFF")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(isPaid ? "TOTAL DIBAYAR:" : "TOTAL TAGIHAN:", 330, y + 3)
      .text(formatRupiah(totalAmount), 430, y + 3, {
        width: 107,
        align: "right",
      });

    doc
      .fillColor(muted)
      .font("Helvetica")
      .fontSize(9)
      .text(
        isPaid
          ? "Terima kasih! Pembayaran telah kami terima dan pesanan kamu telah masuk jadwal produksi Creamy Dreamy Cake."
          : "Silakan selesaikan pembayaran melalui halaman Lacak Pesanan agar pesanan segera diproses oleh tim studio.",
        48,
        y + 52,
        { width: 499 },
      );

    doc.end();
  });
}