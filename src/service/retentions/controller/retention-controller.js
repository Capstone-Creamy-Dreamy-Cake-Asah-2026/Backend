import retentionRepository from "../repositories/retention-repository.js";
import response from "../../../utils/response.js";
import { NotFoundError } from "../../../exceptions/index.js";

// 1. Dapatkan Statistik Ringkasan untuk Card Widget UI Admin
export const getRetentionStats = async (req, res, next) => {
  try {
    const stats = await retentionRepository.getRetentionStats();
    return response(
      res,
      200,
      "Berhasil mendapatkan statistik pengingat",
      stats,
    );
  } catch (error) {
    next(error);
  }
};

// 2. Dapatkan Daftar Momen yang Akan Datang (Tabel UI Admin)
export const getUpcomingReminders = async (req, res, next) => {
  try {
    const { page = 1, limit = 6, status, days } = req.query;
    const parsedDays = days !== undefined ? parseInt(days, 10) : undefined;

    const reminders = await retentionRepository.getUpcomingRemindersList({
      page: parseInt(page, 10) || 1,
      limit: parseInt(limit, 10) || 6,
      status,
      days: Number.isNaN(parsedDays) ? undefined : parsedDays,
    });

    return response(
      res,
      200,
      "Berhasil mendapatkan daftar pengingat momen",
      reminders,
    );
  } catch (error) {
    next(error);
  }
};

// 3. Dapatkan Pengaturan Otomatisasi Saat Ini (Populate Form UI)
export const getRetentionSettings = async (req, res, next) => {
  try {
    const settings = await retentionRepository.getRetentionSettings();

    if (!settings) {
      throw new NotFoundError("Pengaturan pengingat belum dikonfigurasi");
    }

    return response(
      res,
      200,
      "Berhasil mendapatkan pengaturan pengingat",
      settings,
    );
  } catch (error) {
    next(error);
  }
};

// 4. Perbarui Pengaturan Otomatisasi (Di-trigger tombol "Simpan pengaturan")
export const updateRetentionSettings = async (req, res, next) => {
  try {
    // Data payload dari req.body (yang sudah di-validate via Joi Middleware)
    const { sendBeforeDays, sendTime, channel, messageTemplate } = req.body;

    const updatedSettings = await retentionRepository.upsertRetentionSettings({
      sendBeforeDays,
      sendTime,
      channel,
      messageTemplate,
    });

    return response(
      res,
      200,
      "Pengaturan otomatisasi momen berhasil diperbarui",
      updatedSettings,
    );
  } catch (error) {
    console.log(error);
    next(error);
  }
};

// 5. Update Status Follow-up Admin (Jika Admin klik status di tabel)
export const updateAdminFollowupStatus = async (req, res, next) => {
  try {
    const { id } = req.params; // ID dari retention_reminders
    const { adminFollowupStatus } = req.body; // 'pending', 'contacted', 'completed'

    const updatedReminder = await retentionRepository.updateAdminFollowupStatus(
      id,
      adminFollowupStatus,
    );

    if (!updatedReminder) {
      throw new NotFoundError("Catatan pengingat tidak ditemukan");
    }

    return response(
      res,
      200,
      "Status tindak lanjut admin berhasil diperbarui",
      updatedReminder,
    );
  } catch (error) {
    next(error);
  }
};
