import nodemailer from "nodemailer";
import { generateInvoicePdfBuffer } from "./invoicePdf.js";

const smtpPort = Number(process.env.SMTP_PORT || 465);
const smtpUser = process.env.SMTP_USER;
const smtpPass = process.env.SMTP_PASS;

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: smtpUser,
    pass: smtpPass,
  },
});

function formatRupiah(amount) {
  return `Rp${Number(amount || 0).toLocaleString("id-ID")}`;
}

export async function sendOrderLifecycleEmail({
  stage = "ORDER_CREATED",
  to,
  customerName,
  customerPhone,
  orderCode,
  orderDate,
  deliveryDate,
  deliveryTime,
  deliveryMethod,
  items = [],
  subtotalAmount = 0,
  optionsAmount = 0,
  shippingFee = 0,
  additionalFee = 0,
  additionalFeeReason = "",
  totalAmount = 0,
}) {
  if (!to) {
    throw new Error(
      `Alamat penerima email tidak tersedia untuk tahap ${stage}`,
    );
  }
  if (!smtpUser || !smtpPass) {
    throw new Error(
      "Konfigurasi email belum lengkap: SMTP_USER dan SMTP_PASS wajib diisi",
    );
  }

  const baseUrl = (
    process.env.FRONTEND_URL || "https://creamydreamycake.vercel.app"
  ).replace(/\/+$/, "");
  const websiteUrl = `${baseUrl}/`;
  const trackUrl = `${baseUrl}/lacak?code=${encodeURIComponent(orderCode)}`;
  const isLocalhost = /localhost|127\.0\.0\.1/.test(baseUrl);

  const stageConfig = {
    ORDER_CREATED: {
      subject: `Konfirmasi Pesanan ${orderCode} - Creamy Dreamy Cake`,
      heading: `Halo, ${customerName || "Pelanggan"}`,
      intro:
        "Pesanan custom cake kamu sudah kami terima di sistem <strong>Creamy Dreamy Cake</strong>. Tunggu Admin meninjau detail desainmu untuk mengonfirmasi harga final.",
      badge: "Menunggu Konfirmasi Harga",
      ctaLabel: "Lacak Status Pesanan",
      attachPdf: false,
      isPaid: false,
    },
    PRICE_CONFIRMED: {
      subject: `Rincian Tagihan Pesanan ${orderCode} - Creamy Dreamy Cake`,
      heading: `Harga Pesananmu Sudah Dikonfirmasi`,
      intro:
        "Admin telah menyelesaikan peninjauan desain pesananmu. Berikut rincian harga final (dokumen PDF Tagihan terlampir) dan silakan lanjutkan ke proses pembayaran:",
      badge: "Menunggu Pembayaran",
      ctaLabel: "Bayar dan Lihat Detail Pesanan",
      attachPdf: true,
      isPaid: false,
    },
    PAYMENT_PAID: {
      subject: `Bukti Pembayaran Lunas ${orderCode} - Creamy Dreamy Cake`,
      heading: `Pembayaran Berhasil Diterima`,
      intro:
        "Terima kasih, pembayaran untuk pesananmu sudah lunas dan pesananmu kini masuk jadwal produksi. Bukti invoice lunas terlampir dalam format PDF.",
      badge: "LUNAS",
      ctaLabel: "Pantau Progres Pesanan",
      attachPdf: true,
      isPaid: true,
    },
    ORDER_READY: {
      subject: `Pesanan ${orderCode} Sudah Selesai & Siap Diambil - Creamy Dreamy Cake`,
      heading: `Kue Kamu Sudah Siap, ${customerName || "Pelanggan"}!`,
      intro:
        "Kabar gembira! Pesanan custom cake kamu dari <strong>Creamy Dreamy Cake</strong> sudah selesai dibuat dan siap untuk diambil atau dikirim sesuai jadwal berikut:",
      badge: "Siap Diambil / Dikirim",
      ctaLabel: "Lihat Detail Pengambilan",
      attachPdf: false,
      isPaid: true,
    },
    ORDER_SHIPPED: {
      subject: `Pesanan ${orderCode} Sedang Dikirim ke Tujuan - Creamy Dreamy Cake`,
      heading: `Kuemu Sedang Dalam Perjalanan, ${customerName || "Pelanggan"}!`,
      intro:
        "Pesanan custom cake kamu dari <strong>Creamy Dreamy Cake</strong> sudah diserahkan kepada kurir dan sedang menuju ke alamat tujuanmu. Pastikan nomor HP kamu aktif agar kurir mudah menghubungi saat tiba.",
      badge: "Sedang Dikirim",
      ctaLabel: "Lacak Pengiriman Pesanan",
      attachPdf: false,
      isPaid: true,
    },
  };

  const cfg = stageConfig[stage] || stageConfig.ORDER_CREATED;
  const attachments = [];

  if (cfg.attachPdf) {
    const pdfBuffer = await generateInvoicePdfBuffer({
      orderCode,
      orderDate,
      deliveryDate,
      deliveryTime,
      deliveryMethod,
      customerName,
      customerEmail: to,
      customerPhone,
      items,
      subtotalAmount,
      optionsAmount,
      shippingFee,
      additionalFee,
      additionalFeeReason,
      totalAmount,
      paymentStatus: cfg.badge,
      isPaid: cfg.isPaid,
    });

    attachments.push({
      filename: `${cfg.isPaid ? "Invoice-Lunas" : "Tagihan"}-${orderCode}.pdf`,
      content: pdfBuffer,
      contentType: "application/pdf",
    });
  }

  const scheduleText = `${deliveryDate || "-"}${deliveryTime ? ` (${deliveryTime})` : ""}`;
  const priceLabel =
    stage === "ORDER_CREATED"
      ? "Estimasi Awal"
      : ["ORDER_READY", "ORDER_SHIPPED", "PAYMENT_PAID"].includes(stage)
        ? "Total Pembayaran"
        : "Total Tagihan";

  const formattedPrice = formatRupiah(totalAmount);

  // Plain-text fallback agar tidak dianggap spam oleh Gmail
  const plainText = [
    cfg.heading,
    "",
    cfg.intro.replace(/<[^>]+>/g, ""),
    "",
    `ID / Kode Pesanan: ${orderCode}`,
    `Status: ${cfg.badge}`,
    `Jadwal Ambil / Kirim: ${scheduleText}`,
    `${priceLabel}: ${formattedPrice}`,
    "",
    `Lacak pesanan di halaman Lacak Pesanan website Creamy Dreamy Cake dengan kode: ${orderCode}`,
    ...(!isLocalhost ? [`Tautan langsung: ${trackUrl}`] : []),
    `Kunjungi website kami: ${websiteUrl}`,
    "",
    "Salam hangat,",
    "Creamy Dreamy Cake Studio",
  ].join("\n");

  await transporter.sendMail({
    from: `"Creamy Dreamy Cake" <${smtpUser}>`,
    replyTo: smtpUser,
    to,
    subject: cfg.subject,
    text: plainText,
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 540px; margin: 0 auto; color: #6B1D2F; background: #FFF7F8; padding: 24px; border-radius: 16px; border: 1px solid #F3C6CF;">
        <h2 style="margin-top: 0; font-size: 20px;">${cfg.heading}</h2>
        <p style="font-size: 14px; line-height: 1.6; margin-bottom: 16px;">${cfg.intro}</p>

        <div style="background: #FFFFFF; border: 1px dashed #6B1D2F; border-radius: 12px; padding: 16px; margin: 18px 0; text-align: center;">
          <p style="margin: 0; font-size: 12px; color: #9E3B50;">ID / Kode Pesanan</p>
          <p style="margin: 6px 0; font-size: 22px; font-weight: bold; letter-spacing: 1px;">${orderCode}</p>
          <span style="display: inline-block; background: #FCECEF; color: #6B1D2F; font-size: 12px; font-weight: bold; padding: 4px 12px; border-radius: 999px;">
            ${cfg.badge}
          </span>
        </div>

        <table style="width: 100%; border-collapse: collapse; font-size: 14px; margin-bottom: 18px;">
          <tr>
            <td style="padding: 6px 0; color: #9E3B50;">Jadwal Ambil / Kirim</td>
            <td style="padding: 6px 0; text-align: right; font-weight: bold;">${scheduleText}</td>
          </tr>
          <tr>
            <td style="padding: 6px 0; color: #9E3B50;">${priceLabel}</td>
            <td style="padding: 6px 0; text-align: right; font-weight: bold;">${formattedPrice}</td>
          </tr>
        </table>

        ${
          isLocalhost
            ? `<p style="font-size: 13px; color: #9E3B50; text-align: center; margin: 18px 0 8px;">
                Masukkan kode <strong>${orderCode}</strong> pada menu <strong>Lacak Pesanan</strong> untuk memantau status pesananmu.
              </p>`
            : `<p style="text-align: center; margin: 22px 0 8px;">
                <a href="${trackUrl}" style="background: #6B1D2F; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 999px; font-weight: bold; font-size: 14px; display: inline-block;">
                  ${cfg.ctaLabel}
                </a>
              </p>`
        }

        <hr style="border: none; border-top: 1px solid #F3C6CF; margin: 20px 0 12px;" />
        <p style="margin: 0 0 6px; font-size: 12px; color: #9E3B50; text-align: center;">
          <a href="${websiteUrl}" style="color: #6B1D2F; font-weight: bold; text-decoration: underline;">Kunjungi Website Creamy Dreamy Cake</a>
        </p>
        <p style="margin: 0; font-size: 12px; color: #9E3B50; text-align: center;">
          Creamy Dreamy Cake &bull; Custom Korean Cake
        </p>
      </div>
    `,
    attachments,
  });
}

export async function sendRetentionReminderEmail({
  to,
  customerName,
  occasionName,
  formattedDate,
  messageBody,
}) {
  if (!to) {
    throw new Error("Alamat penerima email pengingat tidak tersedia");
  }
  if (!smtpUser || !smtpPass) {
    throw new Error(
      "Konfigurasi email belum lengkap: SMTP_USER dan SMTP_PASS wajib diisi",
    );
  }

  const baseUrl = (
    process.env.FRONTEND_URL || "https://creamydreamycake.vercel.app"
  ).replace(/\/+$/, "");
  const websiteUrl = `${baseUrl}/`;
  const orderUrl = `${baseUrl}/pesan`;
  const isLocalhost = /localhost|127\.0\.0\.1/.test(baseUrl);

  const subject = occasionName
    ? `Pengingat Momen Spesial: ${occasionName} - Creamy Dreamy Cake`
    : "Pengingat Momen Spesialmu - Creamy Dreamy Cake";

  const plainText = [
    `Halo, ${customerName || "Pelanggan"}`,
    "",
    messageBody,
    "",
    occasionName ? `Momen: ${occasionName}` : null,
    formattedDate ? `Tanggal Pengingat: ${formattedDate}` : null,
    "",
    ...(isLocalhost
      ? [
          "Kunjungi website Creamy Dreamy Cake pada menu Custom Kue untuk memesan.",
        ]
      : [`Pesan kue custom sekarang: ${orderUrl}`]),
    `Kunjungi website kami: ${websiteUrl}`,
    "",
    "Salam hangat,",
    "Creamy Dreamy Cake Studio",
  ]
    .filter((line) => line !== null)
    .join("\n");

  await transporter.sendMail({
    from: `"Creamy Dreamy Cake" <${smtpUser}>`,
    replyTo: smtpUser,
    to,
    subject,
    text: plainText,
    html: `
      <div style="font-family: Arial, Helvetica, sans-serif; max-width: 540px; margin: 0 auto; color: #6B1D2F; background: #FFF7F8; padding: 24px; border-radius: 16px; border: 1px solid #F3C6CF;">
        <h2 style="margin-top: 0; font-size: 20px;">Halo, ${customerName || "Pelanggan"}</h2>
        <p style="font-size: 14px; line-height: 1.6; margin-bottom: 16px;">${messageBody}</p>

        ${
          occasionName || formattedDate
            ? `<div style="background: #FFFFFF; border: 1px dashed #6B1D2F; border-radius: 12px; padding: 14px 16px; margin: 18px 0; text-align: center;">
                ${occasionName ? `<p style="margin: 0 0 4px; font-size: 12px; color: #9E3B50;">Momen Spesial</p><p style="margin: 0; font-size: 18px; font-weight: bold;">${occasionName}</p>` : ""}
                ${formattedDate ? `<p style="margin: 6px 0 0; font-size: 13px; color: #9E3B50;">${formattedDate}</p>` : ""}
              </div>`
            : ""
        }

        ${
          isLocalhost
            ? `<p style="font-size: 13px; color: #9E3B50; text-align: center; margin: 18px 0 8px;">
                Kunjungi website <strong>Creamy Dreamy Cake</strong> untuk mulai custom kue spesialmu.
              </p>`
            : `<p style="text-align: center; margin: 22px 0 8px;">
                <a href="${orderUrl}" style="background: #6B1D2F; color: #FFFFFF; text-decoration: none; padding: 12px 24px; border-radius: 999px; font-weight: bold; font-size: 14px; display: inline-block;">
                  Custom Kue Sekarang
                </a>
              </p>`
        }

        <hr style="border: none; border-top: 1px solid #F3C6CF; margin: 20px 0 12px;" />
        <p style="margin: 0 0 6px; font-size: 12px; color: #9E3B50; text-align: center;">
          <a href="${websiteUrl}" style="color: #6B1D2F; font-weight: bold; text-decoration: underline;">Kunjungi Website Creamy Dreamy Cake</a>
        </p>
        <p style="margin: 0; font-size: 12px; color: #9E3B50; text-align: center;">
          Creamy Dreamy Cake &bull; Custom Korean Cake
        </p>
      </div>
    `,
  });
}
