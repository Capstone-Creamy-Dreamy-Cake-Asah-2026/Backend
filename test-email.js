import dotenv from "dotenv";
import nodemailer from "nodemailer";

dotenv.config();

const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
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
      from: `"Creamy Dreamy Test" <${process.env.EMAIL_USER}>`,
      to: process.env.EMAIL_USER, // Kirim ke diri sendiri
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
