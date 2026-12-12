import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mapWebProductToAiLabel } from "./aiLabelMapper.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Mengambil path folder dataset dari .env (misal: ../AI/labeling_data_gallery_test)
// Jika belum diset di .env, default ke folder uji coba ../AI/labeling_data_gallery_test
const AI_DATASET_DIR = process.env.AI_DATASET_DIR
  ? path.resolve(process.cwd(), process.env.AI_DATASET_DIR)
  : path.resolve(__dirname, "../../../AI/labeling_data_gallery_test");

/**
 * Menyalin foto yang baru diunggah dari Galeri Karya ke subfolder kategori dataset lokal AI.
 */
export async function syncPortfolioFilesToLocalAi({
  files = [],
  productName = "",
  cakeTypeSpec = "",
  portfolioId = "",
}) {
  if (!Array.isArray(files) || files.length === 0) {
    return { synced: false, reason: "no_files" };
  }

  const aiLabel = mapWebProductToAiLabel(productName, cakeTypeSpec);
  if (!aiLabel) {
    return { synced: false, reason: "non_cake_product" };
  }

  const targetDir = path.join(AI_DATASET_DIR, aiLabel);
  await fs.mkdir(targetDir, { recursive: true });

  const savedPaths = [];
  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    if (!file?.buffer) continue;

    const ext = path.extname(file.originalname || "").toLowerCase() || ".jpg";
    const safeBase = path
      .basename(file.originalname || "item", ext)
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 32);

    const prefix = portfolioId ? `pf_${portfolioId}` : `pf_${Date.now()}`;
    const fileName = `${prefix}_${i + 1}_${safeBase}${ext}`;
    const fullPath = path.join(targetDir, fileName);

    await fs.writeFile(fullPath, file.buffer);
    savedPaths.push(fullPath);
  }

  return {
    synced: true,
    aiLabel,
    count: savedPaths.length,
    savedPaths,
  };
}

/**
 * Menghapus salinan foto dari folder dataset lokal AI ketika portofolio diedit fotonya atau dihapus.
 */
export async function removePortfolioFilesFromLocalAi(portfolioId) {
  if (!portfolioId) return;

  try {
    const entries = await fs.readdir(AI_DATASET_DIR, { withFileTypes: true });
    const prefix = `pf_${portfolioId}_`;

    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const subDir = path.join(AI_DATASET_DIR, entry.name);
      const files = await fs.readdir(subDir);

      for (const fileName of files) {
        if (fileName.startsWith(prefix)) {
          await fs.unlink(path.join(subDir, fileName));
        }
      }
    }
  } catch {
    // Abaikan jika direktori dataset lokal belum tersedia
  }
}

/**
 * Mengekstrak ID portofolio dari nama file (misal "pf_42_1_cake.jpg" -> "42")
 * Berguna saat hasil /recommend AI mengembalikan nama file yang berasal dari Galeri Karya.
 */
export function extractPortfolioIdFromAiFile(fileNameOrPath = "") {
  const base = path.basename(String(fileNameOrPath));
  const match = base.match(/^pf_([^_]+)_/);
  return match ? match[1] : null;
}