import dotenv from "dotenv";
import nodemailer from "nodemailer";

dotenv.config();

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || "smtp.gmail.com",
  port: Number(process.env.SMTP_PORT || 465),
  secure: Number(process.env.SMTP_PORT || 465) === 465,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

async function main() {
  console.log("Mencoba menghubungkan ke Gmail SMTP...");

  try {
    // 1. Verifikasi koneksi & autentikasi SMTP
    await transporter.verify();
    console.log("✅ Koneksi SMTP Berhasil!");

    // 2. Kirim email uji coba
    const info = await transporter.sendMail({
      from: `"Creamy Dreamy Test" <${process.env.SMTP_USER}>`,
      to: process.env.SMTP_USER,
      subject: "Test Email Nodemailer - CreamyDreamy",
      text: "Halo Adit! Integrasi Nodemailer dengan Gmail App Password berhasil.",
    });

    console.log("✅ Email Berhasil Terkirim!");
    console.log("Message ID:", info.messageId);
  } catch (error) {
    console.error("❌ Gagal Mengirim Email:", error.message);
  }
}

main();
