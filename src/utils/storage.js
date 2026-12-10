import { supabase } from "../config/supabase.js";
import { v4 as uuidv4 } from "uuid";
import sharp from "sharp";
import path from "path";

export const uploadImageToSupabase = async (
  file,
  bucketName = "portfolios",
) => {
  const fileExtension = path.extname(file.originalname);
  const fileName = `${uuidv4()}${fileExtension}`;
  const filePath = `images/${fileName}`;

  const { data, error } = await supabase.storage
    .from(bucketName)
    .upload(filePath, file.buffer, {
      contentType: file.mimetype,
      upsert: false,
    });

  if (error) {
    throw new Error(`Gagal upload ke Supabase Storage: ${error.message}`);
  }

  const { data: publicUrlData } = supabase.storage
    .from(bucketName)
    .getPublicUrl(filePath);

  return publicUrlData.publicUrl;
};

export const uploadMultipleImagesToSupabase = async (
  files,
  bucketName = "portfolios",
  isPrivate = false,
) => {
  const baseUrl = process.env.APP_URL || "http://localhost:3000";

  const uploadPromises = files.map(async (file) => {
    // 1. Konversi gambar ke format WebP & kompres kualitasnya
    const convertedBuffer = await sharp(file.buffer)
      .webp({ quality: 90 })
      .toBuffer();

    // 2. Buat nama file unik dengan ekstensi .webp
    const fileName = `${uuidv4()}.webp`;
    const filePath = `images/${fileName}`;

    // 3. Upload buffer ke Supabase Storage
    const { error } = await supabase.storage
      .from(bucketName)
      .upload(filePath, convertedBuffer, {
        contentType: "image/webp",
        upsert: false,
      });

    if (error) {
      throw new Error(`Gagal upload ke Supabase: ${error.message}`);
    }

    // 4. Jika bucket private (untuk order), kembalikan URL endpoint proxy backend
    if (isPrivate) {
      return `${baseUrl}/orders/attachments/${fileName}`;
    }

    // 5. Jika bucket public (untuk portfolios), kembalikan Public URL Supabase langsung
    const { data: publicUrlData } = supabase.storage
      .from(bucketName)
      .getPublicUrl(filePath);

    return publicUrlData.publicUrl;
  });

  return await Promise.all(uploadPromises);
};

export const deleteImagesFromSupabase = async (
  imageUrls,
  bucketName = "portfolios",
) => {
  if (!imageUrls) return;

  let urls = [];

  // 1. Parsing aman untuk berbagai format input
  if (Array.isArray(imageUrls)) {
    urls = imageUrls;
  } else if (typeof imageUrls === "string") {
    const trimmed = imageUrls.trim();
    if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
      try {
        // Coba parse jika berupa JSON string atau Postgres Array format
        const parsed = JSON.parse(
          trimmed.replace(/^{/, "[").replace(/}$/, "]"),
        );
        urls = Array.isArray(parsed) ? parsed : [parsed];
      } catch (e) {
        urls = [trimmed];
      }
    } else {
      // Jika string URL biasa
      urls = [trimmed];
    }
  }

  // 2. Ekstrak path file relatif dari Supabase Storage
  const filePaths = urls
    .map((url) => {
      if (typeof url !== "string") return null;
      const parts = url.split(`${bucketName}/`);
      return parts.length > 1 ? parts[1] : null;
    })
    .filter(Boolean);

  if (filePaths.length === 0) return;

  // 3. Hapus file dari Supabase Storage
  const { error } = await supabase.storage.from(bucketName).remove(filePaths);

  if (error) {
    console.error("Gagal menghapus foto dari Supabase Storage:", error.message);
  }
};
