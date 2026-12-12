// src/service/ai/controller/ai-controller.js
import { aiService } from "../service/ai-service.js";
import response from "../../../utils/response.js";
import portfolioRepositories from "../../../service/portfolio/repositories/portfolio-repositories.js";
import { getPortfolioImageUrls } from "../../../utils/storage.js";
import {
  VALID_AI_LABELS,
  mapWebProductToAiLabel,
  translateAiResultsForCustomer,
} from "../../../utils/aiLabelMapper.js";

const COLOR_AND_THEME_SYNONYMS = {
  kuning: ["yellow", "gold", "emas"],
  yellow: ["kuning", "gold"],
  merah: ["red", "maroon"],
  biru: ["blue", "navy", "pastel blue"],
  pink: ["merah muda", "peach", "rose"],
  ungu: ["purple", "lilac", "lavender"],
  hijau: ["green", "mint", "sage"],
  putih: ["white", "ivory"],
  hitam: ["black"],
  coklat: ["chocolate", "brown"],
  harimau: ["tiger", "macan"],
  tiger: ["harimau", "macan"],
  beruang: ["bear", "teddy"],
  kelinci: ["bunny", "rabbit"],
  bunga: ["flower", "floral", "boucake"],
};

function expandKeywordsWithSynonyms(text = "") {
  const stopWords = new Set([
    "yang", "untuk", "dengan", "kue", "cake", "warna", "tema",
    "mau", "cari", "ada", "gak", "nggak", "tidak", "rekomendasi",
    "selain", "jenis", "buat", "ulang", "tahun", "birthday", "lain",
  ]);

  const rawTokens = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/gi, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !stopWords.has(w));

  const expanded = new Set(rawTokens);
  for (const token of rawTokens) {
    const syns = COLOR_AND_THEME_SYNONYMS[token];
    if (syns) {
      syns.forEach((s) => expanded.add(s));
    }
  }
  return [...expanded];
}

function normalizeInputLabelsToAi(rawLabel) {
  if (!rawLabel) return [];
  const list = Array.isArray(rawLabel) ? rawLabel : [rawLabel];

  const mapped = list
    .map((item) => {
      const clean = String(item || "").toLowerCase().trim();
      if (!clean || clean === "string") return null;
      if (VALID_AI_LABELS.includes(clean)) return clean;
      return mapWebProductToAiLabel(clean);
    })
    .filter(Boolean);

  return [...new Set(mapped)];
}

/**
 * Mengubah kategori mentah (misal "Cake") + spesifikasi ukuran (misal "Large 18 cm")
 * menjadi nama menu resmi web ("Whole & Large", "Midi & Large", "Bento", dll.)
 */
function resolveWebMenuFromPortfolio(categoryName = "", cakeTypeSpec = "", itemName = "") {
  const spec = `${categoryName} ${cakeTypeSpec} ${itemName}`.toLowerCase();

  if (spec.includes("double bento")) return "Bento";
  if (spec.includes("bento") && spec.includes("cupcake")) return "Bento + Cupcake";
  if (spec.includes("boucake") && spec.includes("cupcake")) return "Boucake + Cupcake";
  if (spec.includes("bento")) return "Bento";
  if (spec.includes("boucupcake")) return "BouCupcake";
  if (spec.includes("boucake") && spec.includes("buah")) return "Boucake Buah";
  if (spec.includes("boucake")) return "Boucake";
  if (spec.includes("2 tier") || spec.includes("two tier")) return "2 Tier Cake";
  if (spec.includes("cupcake")) return "Cupcake";
  if (spec.includes("cheese")) return "Cheese Cake";
  if (spec.includes("jar")) return "Jar Cake";

  // Whole & Large (18 cm / 20 cm / Large) vs Midi & Large (15 cm / Midi)
  if (
    spec.includes("whole") ||
    spec.includes("large 18") ||
    spec.includes("large 20") ||
    spec.includes("18 cm") ||
    spec.includes("20 cm")
  ) {
    return "Whole & Large";
  }
  if (spec.includes("midi") || spec.includes("15 cm")) {
    return "Midi & Large";
  }

  // Fallback lewat mapper umum jika kategori hanya tertulis "Cake"
  const aiLabel = mapWebProductToAiLabel(categoryName || itemName, cakeTypeSpec);
  const [translated] = translateAiResultsForCustomer([
    { label: aiLabel, varian_cocok: { nama: cakeTypeSpec } },
  ]);
  return translated?.primaryMenu?.name || "Custom Cake";
}

/**
 * Mengekstrak URL gambar yang valid dari `getPortfolioImageUrls` maupun field `image_url`
 */
async function extractFirstValidPortfolioImage(rawImageField) {
  const unwrapUrl = (val) => {
    if (!val) return "";
    if (typeof val === "string") {
      const s = val.trim();
      if (s.startsWith("[")) {
        try {
          const arr = JSON.parse(s);
          return unwrapUrl(arr[0]);
        } catch {
          return "";
        }
      }
      return s;
    }
    if (Array.isArray(val)) return unwrapUrl(val[0]);
    if (typeof val === "object") {
      return unwrapUrl(val.url || val.signedUrl || val.publicUrl || val.image_url);
    }
    return "";
  };

  try {
    const resolved = await getPortfolioImageUrls(rawImageField);
    const urlFromHelper = unwrapUrl(resolved);
    if (urlFromHelper) return urlFromHelper;
  } catch {
    // lanjut ke fallback rawImageField
  }

  return unwrapUrl(rawImageField);
}

async function getMatchingGalleryCakesForChat({
  userText = "",
  aiLabels = [],
  limit = 1,
}) {
  try {
    const [allPortfolios, allCategories] = await Promise.all([
      portfolioRepositories.getPortfolios(),
      portfolioRepositories.getCategories(),
    ]);
    if (!Array.isArray(allPortfolios) || allPortfolios.length === 0) return [];

    const categoryMap = new Map(
      (allCategories || []).map((c) => [c.id, c.name]),
    );
    const keywords = expandKeywordsWithSynonyms(userText);

    if (keywords.length === 0 && aiLabels.length === 0) {
      return [];
    }

    const scored = allPortfolios
      .filter((item) => {
        if (item.visibility_status && item.visibility_status !== "published") {
          return false;
        }
        const categoryName = categoryMap.get(item.category_id) || "";
        if (aiLabels.length > 0) {
          const itemAiLabel = mapWebProductToAiLabel(
            categoryName || item.name || "",
            item.cake_type_spec || "",
          );
          if (!itemAiLabel || !aiLabels.includes(itemAiLabel)) return false;
        }
        return true;
      })
      .map((item) => {
        const categoryName = categoryMap.get(item.category_id) || "";
        const searchable =
          `${item.name || ""} ${categoryName} ${item.cake_type_spec || ""} ${item.base_cake || ""} ${item.flavor || ""}`.toLowerCase();
        const matchCount = keywords.filter((kw) => searchable.includes(kw)).length;
        return { item, categoryName, matchCount };
      })
      .filter((entry) => (keywords.length > 0 ? entry.matchCount > 0 : true))
      .sort((a, b) => b.matchCount - a.matchCount);

    const selected = scored.slice(0, limit);

    return Promise.all(
      selected.map(async ({ item, categoryName }) => {
        const firstImage = await extractFirstValidPortfolioImage(item.image_url);

        // Terjemahkan ke nama menu resmi web ("Whole & Large", "Midi & Large", "Bento", dll.)
        const webMenuName = resolveWebMenuFromPortfolio(
          categoryName,
          item.cake_type_spec || "",
          item.name || "",
        );
        const aiLabel =
          mapWebProductToAiLabel(webMenuName, item.cake_type_spec || "") ||
          "custom cake";

        const [translatedMenu] = translateAiResultsForCustomer([
          {
            label: aiLabel,
            varian_cocok: { nama: item.cake_type_spec || "" },
          },
        ]);

        const price =
          Number(item.realized_price) ||
          translatedMenu?.primaryMenu?.startingPrice ||
          0;

        return {
          portfolioId: item.id,
          gambar: firstImage,
          image_url: firstImage,
          label: webMenuName,
          aiLabel,
          title: item.name,
          deskripsi: [
            item.name,
            item.cake_type_spec,
            item.base_cake ? `Base: ${item.base_cake}` : null,
            item.flavor ? `Rasa: ${item.flavor}` : null,
          ]
            .filter(Boolean)
            .join(" • "),
          varian_cocok: {
            nama: `${item.name}${item.cake_type_spec ? ` (${item.cake_type_spec})` : ""}`,
            harga: price,
          },
          varian: [],
          source: "gallery_portfolio",
        };
      }),
    );
  } catch (err) {
    console.warn("Gagal mengambil karya Galeri untuk chat:", err.message);
    return [];
  }
}

/**
 * Mendeteksi kategori AI yang secara eksplisit ditolak/dikecualikan user (misal "selain 2 tier")
 */
function detectExcludedAiLabels(text = "") {
  const lower = String(text || "").toLowerCase();
  const excluded = new Set();

  if (!/\b(selain|kecuali|bukan|jangan)\b/.test(lower)) {
    return excluded;
  }

  if (lower.includes("2 tier") || lower.includes("two tier")) {
    excluded.add("2 tier cake");
  }
  if (lower.includes("double bento")) {
    excluded.add("double bento cake");
  } else if (lower.includes("bento")) {
    excluded.add("bento cake");
  }
  if (lower.includes("boucake")) excluded.add("boucake");
  if (lower.includes("cupcake")) excluded.add("cupcake");
  if (lower.includes("cheesecake") || lower.includes("cheese cake")) {
    excluded.add("cheesecake");
  }
  if (lower.includes("combo")) excluded.add("combo");
  if (lower.includes("custom")) excluded.add("custom cake");

  return excluded;
}

/**
 * Mengonversi kartu `cakes` dari AI ke menu web sekaligus mendiversifikasi ukuran/varian
 * agar tidak semua kartu tampil seragam sebagai "Midi & Large (15 cm)".
 */
function convertAiChatCakesToWebMenu(rawCakes = [], excludedLabels = new Set()) {
  if (!Array.isArray(rawCakes)) return [];

  const filtered = rawCakes.filter((cake) => {
    const lbl = String(cake?.label || "").toLowerCase().trim();
    if (!lbl || lbl === "ragu" || lbl === "dimsum") return false;
    if (excludedLabels.has(lbl)) return false;
    return true;
  });

  return filtered.map((cake, idx) => {
    const rawLabel = String(cake?.label || "").toLowerCase().trim();
    const variantsList = Array.isArray(cake?.varian) ? cake.varian : [];

    // Jika labelnya "cake" dan punya banyak varian ukuran (midi 15 cm, whole 18 cm, large 18 cm, dll.),
    // variasikan varian yang ditampilkan antar-kartu supaya tidak semua kartu sama-sama "midi 15 cm"
    let chosenVariant = cake.varian_cocok || variantsList[0] || null;
    if (rawLabel === "cake" && variantsList.length > 1) {
      const preferredOrder = ["midi 15", "whole 18", "large 18", "whole 20"];
      const targetKeyword = preferredOrder[idx % preferredOrder.length];
      const matchedVar = variantsList.find((v) =>
        String(v?.nama || "").toLowerCase().includes(targetKeyword),
      );
      if (matchedVar) {
        chosenVariant = matchedVar;
      }
    }

    const cakeWithVariedOption = {
      ...cake,
      varian_cocok: chosenVariant,
    };

    const [translated] = translateAiResultsForCustomer([cakeWithVariedOption]);
    const webMenuName =
      translated?.primaryMenu?.name || cake.label || "Custom Cake";

    return {
      ...cakeWithVariedOption,
      aiLabel: rawLabel,
      label: webMenuName,
    };
  });
}

// 1. Chatbot AI (Hybrid: Katalog Drive AI + Galeri Karya Studio Supabase)
export const handleAiChat = async (req, res, next) => {
  try {
    const { messages = [], image = null } = req.body;

    const userMessages = messages.filter((m) => m.role === "user");
    const lastUserMessage =
      userMessages[userMessages.length - 1]?.content || "";
    const isAskingAlternative =
      /\b(yang lain|lainnya|selain|alternatif|beda)\b/i.test(lastUserMessage);
    const excludedLabels = detectExcludedAiLabels(lastUserMessage);

    // 1. Panggil FastAPI /chat
    const aiResult = await aiService.sendChat({
      messages,
      image,
    });

    let rawAiCakes = Array.isArray(aiResult?.cakes) ? aiResult.cakes : [];

    // Filter keluar label yang ditolak user (misal "selain 2 tier")
    rawAiCakes = rawAiCakes.filter((c) => {
      const lbl = String(c?.label || "").toLowerCase().trim();
      return lbl !== "ragu" && lbl !== "dimsum" && !excludedLabels.has(lbl);
    });

    // 2. Fallback: jika /chat tidak mengembalikan kartu yang tersisa, cari lintas kategori yang tidak dikecualikan
    if (rawAiCakes.length === 0 && lastUserMessage.trim()) {
      try {
        const searchQuery =
          isAskingAlternative && userMessages.length >= 2
            ? userMessages[userMessages.length - 2].content
            : lastUserMessage;

        const allowedLabels = VALID_AI_LABELS.filter(
          (lbl) => !excludedLabels.has(lbl),
        );

        const fallbackRecs = await aiService.getCakeRecommendation({
          query: searchQuery,
          label: allowedLabels,
          topK: 6,
        });

        const recList = Array.isArray(fallbackRecs) ? fallbackRecs : [];

        // Ambil beragam kategori (maksimal 2 kartu per kategori) agar tidak monoton satu jenis saja
        const perLabelCount = new Map();
        rawAiCakes = recList.filter((item) => {
          const lbl = String(item?.label || "").toLowerCase().trim();
          if (!lbl || excludedLabels.has(lbl)) return false;
          const count = perLabelCount.get(lbl) || 0;
          if (count >= 2) return false;
          perLabelCount.set(lbl, count + 1);
          return true;
        });
      } catch {
        // Abaikan jika fallback gagal
      }
    }

    const convertedAiCakes = convertAiChatCakesToWebMenu(
      rawAiCakes,
      excludedLabels,
    );

    // 3. Ambil karya Galeri Karya (Supabase) yang cocok (kecuali user minta "yang lain")
    const galleryCakes = isAskingAlternative
      ? []
      : await getMatchingGalleryCakesForChat({
          userText: lastUserMessage,
          limit: 1,
        });

    const mergedCakes = [...galleryCakes, ...convertedAiCakes].slice(0, 4);

    let finalReply = String(aiResult?.reply || "").trim();
    if (galleryCakes.length > 0) {
      const g = galleryCakes[0];
      // Hapus sapaan "Hai!" / "Halo!" atau kalimat negatif di awal balasan AI biar tidak double
      finalReply = finalReply
        .replace(/^(Hai|Halo)[!.,]?\s*[^\n]*\n*/i, "")
        .replace(/^Maaf,[^\n]+\n*/i, "")
        .trim();

      const studioHeader = `Hai! Kami punya portofolio karya studio yang sesuai dengan keinginanmu:\n\n• **${g.title}** — Kategori **${g.label}** (${g.deskripsi}, mulai dari **Rp${Number(g.varian_cocok?.harga || 0).toLocaleString("id-ID")}**)\n\nSelain karya studio di atas, berikut detail pilihan dan estimasi lainnya:`;
      finalReply = finalReply ? `${studioHeader}\n\n${finalReply}` : studioHeader;
    }

    let finalClassification = aiResult?.classification || null;
    if (finalClassification) {
      const rawClassLabel =
        typeof finalClassification === "string"
          ? finalClassification
          : finalClassification.label || finalClassification.class || "";
      const [translatedClass] = rawClassLabel
        ? translateAiResultsForCustomer([{ label: rawClassLabel }])
        : [null];

      if (translatedClass?.primaryMenu?.name) {
        finalClassification =
          typeof finalClassification === "string"
            ? translatedClass.primaryMenu.name
            : {
                ...finalClassification,
                aiLabel: rawClassLabel,
                label: translatedClass.primaryMenu.name,
              };
      }
    }

    return response(res, 200, "Berhasil mendapatkan respon AI", {
      ...aiResult,
      reply: finalReply,
      cakes: mergedCakes,
      classification: finalClassification,
    });
  } catch (error) {
    next(error);
  }
};

// 2. Rekomendasi Kue
export const handleCakeRecommendation = async (req, res, next) => {
  try {
    const { query, label, budget, budgetStrict, people, topK = 5 } = req.body;

    const normalizedAiLabels = normalizeInputLabelsToAi(label);
    const rawAiRecommendation = await aiService.getCakeRecommendation({
      query,
      label: normalizedAiLabels,
      budget,
      budgetStrict,
      people,
      topK,
    });

    const rawList = Array.isArray(rawAiRecommendation)
      ? rawAiRecommendation
      : rawAiRecommendation?.recommendations || rawAiRecommendation?.results || [];

    const translatedAiItems = translateAiResultsForCustomer(rawList);

    const galleryItems = await getMatchingGalleryCakesForChat({
      userText: query,
      aiLabels: normalizedAiLabels,
      limit: Math.min(2, Number(topK) || 5),
    });

    const combined = [...galleryItems, ...translatedAiItems].slice(
      0,
      Number(topK) || 5,
    );

    return response(res, 200, "Rekomendasi kue berhasil diambil", combined);
  } catch (error) {
    next(error);
  }
};

// 3. Daftar Label
export const handleGetLabels = async (req, res, next) => {
  try {
    const labels = await aiService.getLabels();
    const cleanLabels = (Array.isArray(labels) ? labels : []).filter(
      (lbl) =>
        String(lbl).toLowerCase() !== "ragu" &&
        String(lbl).toLowerCase() !== "dimsum",
    );
    return response(res, 200, "Berhasil mengambil daftar label", cleanLabels);
  } catch (error) {
    next(error);
  }
};

// 4. Klasifikasi Gambar (Base64)
export const handleImageClassification = async (req, res, next) => {
  try {
    const { image } = req.body;
    const classificationResult = await aiService.classifyImage(image);

    const detectedAiLabel =
      classificationResult?.label ||
      classificationResult?.predicted_label ||
      "";
    const [translated] = detectedAiLabel
      ? translateAiResultsForCustomer([{ label: detectedAiLabel }])
      : [null];

    return response(res, 200, "Klasifikasi gambar berhasil", {
      ...classificationResult,
      mappedWebMenu: translated?.primaryMenu || null,
      availableWebMenus: translated?.availableMenus || [],
    });
  } catch (error) {
    next(error);
  }
};