import cron from "node-cron";
import { v4 as uuidv4 } from "uuid";
import nodemailer from "nodemailer";
import RetentionRepository from "../repositories/retention-repository.js";

const retentionRepo = new RetentionRepository(pool);

// Setup transporter email (Nodemailer)
const transporter = nodemailer.createTransport({
  service: "gmail",
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASSWORD,
  },
});

// Jalankan cron job setiap jam pada menit 00 (00:00, 01:00, dst)
cron.schedule("0 * * * *", async () => {
  try {
    // 1. Ambil konfigurasi dari retention_settings
    const settings = await retentionRepo.getRetentionSettings();
    if (!settings) return;

    // 2. Cek apakah jam saat ini sesuai dengan send_time di settings (misal: "09:00:00")
    const currentHour = new Date().getHours();
    const targetHour = parseInt(settings.send_time.split(":")[0], 10);

    if (currentHour !== targetHour) return;

    // 3. Ambil target pelanggan yang jatuh pada H - send_before_days
    const targets = await retentionRepo.getUpcomingRetentionTargets(
      settings.send_before_days,
    );

    for (const target of targets) {
      const formattedDate = new Date(target.scheduled_date).toLocaleDateString(
        "id-ID",
        {
          day: "numeric",
          month: "long",
        },
      );

      // Format teks dari template pesan
      const customMessage = settings.message_template
        .replace("[Nama]", target.customer_name)
        .replace("[Tanggal]", formattedDate);

      let emailStatus = "failed";
      let sentAt = null;

      // 4. Kirim Email Otomatis
      try {
        await transporter.sendMail({
          from: `"Creamy Dreamy Cake" <${process.env.EMAIL_SENDER}>`,
          to: target.customer_email,
          subject: "Momen Spesial Kembali Hadir! 🎂",
          text: customMessage,
        });

        emailStatus = "sent";
        sentAt = new Date();
      } catch (err) {
        console.error(`Gagal mengirim email ke ${target.customer_email}:`, err);
      }

      // 5. Catat riwayat ke tabel retention_reminders
      await retentionRepo.createRetentionReminder({
        customerId: target.customer_id,
        sourceOrderId: target.source_order_id,
        occasionName: target.occasion_name || "Momen Spesial",
        scheduledDate: target.scheduled_date,
        channel: settings.channel,
        messageTemplate: customMessage,
        emailStatus,
        adminFollowupStatus: "pending",
        sentAt,
      });
    }
  } catch (error) {
    console.error("Error pada Retention Scheduler:", error);
  }
});
