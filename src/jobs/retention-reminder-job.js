import cron from "node-cron";
import retentionRepository from "../service/retentions/repositories/retention-repository.js";
import { sendRetentionReminderEmail } from "../utils/mailer.js";

function getJakartaNow() {
  const nowStr = new Date().toLocaleString("en-US", {
    timeZone: "Asia/Jakarta",
  });
  return new Date(nowStr);
}

function formatTanggalIndo(dateStr) {
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date(`${dateStr}T00:00:00+07:00`));
}

export function startRetentionReminderJob() {
  // Jalan setiap 5 menit dalam zona waktu WIB
  cron.schedule(
    "*/5 * * * *",
    async () => {
      try {
        const settings = await retentionRepository.getRetentionSettings();
        if (!settings) return;

        const sendTime = settings.send_time || "10:00";
        const channel = String(settings.channel || "").toLowerCase();
        const defaultTemplate = settings.message_template || "";

        if (!channel.includes("email")) return;

        const jakartaNow = getJakartaNow();
        const currentHHMM = `${String(jakartaNow.getHours()).padStart(2, "0")}:${String(
          jakartaNow.getMinutes(),
        ).padStart(2, "0")}`;
        const targetHHMM = String(sendTime).slice(0, 5);

        if (currentHHMM < targetHHMM) return;

        const todayIso = `${jakartaNow.getFullYear()}-${String(
          jakartaNow.getMonth() + 1,
        ).padStart(2, "0")}-${String(jakartaNow.getDate()).padStart(2, "0")}`;

        await retentionRepository.syncRemindersFromLatestCustomerOrders();

        const dueReminders =
          await retentionRepository.findDueReminders(todayIso);
        if (!dueReminders.length) return;

        const sendBeforeDays = Number(settings.send_before_days ?? 7);

        for (const item of dueReminders) {
          const template = item.message_template || defaultTemplate;
          const momentDateObj = new Date(`${item.scheduled_date}T00:00:00+07:00`);
          momentDateObj.setDate(momentDateObj.getDate() + sendBeforeDays);
          const momentIso = `${momentDateObj.getFullYear()}-${String(
            momentDateObj.getMonth() + 1,
          ).padStart(2, "0")}-${String(momentDateObj.getDate()).padStart(2, "0")}`;
          const formattedDate = formatTanggalIndo(momentIso);

          const renderedBody = template
            .replace(/\[Nama\]/gi, item.customer_name || "Kak")
            .replace(/\[Hari\]/gi, String(sendBeforeDays))
            .replace(/\[Tanggal\]/gi, formattedDate);

          await sendRetentionReminderEmail({
            to: item.customer_email,
            customerName: item.customer_name,
            occasionName: item.occasion_name,
            formattedDate,
            messageBody: renderedBody,
          });

          await retentionRepository.markReminderSentAndScheduleNextYear(
            item,
            defaultTemplate,
          );
        }
      } catch (error) {
        console.error("[RetentionReminderJob] Error:", error);
      }
    },
    { timezone: "Asia/Jakarta" },
  );
}