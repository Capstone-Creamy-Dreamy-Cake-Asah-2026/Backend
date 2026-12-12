// Daftar 9 label resmi yang dikenali Creemy AI API (GET /labels)
export const VALID_AI_LABELS = [
  "2 tier cake",
  "bento cake",
  "boucake",
  "cake",
  "cheesecake",
  "combo",
  "cupcake",
  "custom cake",
  "double bento cake",
];

// Pemetaan dari 1 label AI -> daftar kandidat menu asli di website
const AI_TO_WEB_MENU_MAP = {
  "bento cake": [
    { webName: "Bento", sizeHint: "10 cm", defaultPrice: 60000 },
  ],
  "double bento cake": [
    { webName: "Bento", sizeHint: "Double Bento (10 cm)", defaultPrice: 110000 },
  ],
  boucake: [
    { webName: "Boucake", sizeHint: "10 cm - 15 cm", defaultPrice: 100000 },
    { webName: "Boucake Buah", sizeHint: "15 cm", defaultPrice: 270000 },
    { webName: "BouCupcake", sizeHint: "7 pcs", defaultPrice: 150000 },
  ],
  cake: [
    { webName: "Midi & Large", sizeHint: "15 cm", defaultPrice: 160000 },
    { webName: "Whole & Large", sizeHint: "18 cm - 20 cm", defaultPrice: 250000 },
  ],
  cheesecake: [
    { webName: "Cheese Cake", sizeHint: "15 cm", defaultPrice: 200000 },
  ],
  combo: [
    {
      webName: "Bento + Cupcake",
      sizeHint: "1 Bento + 2–5 Cupcake",
      defaultPrice: 100000,
    },
    {
      webName: "Boucake + Cupcake",
      sizeHint: "10 cm - 15 cm",
      defaultPrice: 140000,
    },
  ],
  cupcake: [
    { webName: "Cupcake", sizeHint: "6 pcs - 9 pcs", defaultPrice: 110000 },
  ],
  "2 tier cake": [
    {
      webName: "2 Tier Cake",
      sizeHint: "10+7 cm - 20+14 cm",
      defaultPrice: 80000,
    },
  ],
  "custom cake": [
    { webName: "Custom Cake", sizeHint: "15 cm - 18 cm", defaultPrice: 280000 },
    { webName: "Jar Cake", sizeHint: "15 cm", defaultPrice: 80000 },
  ],
};

/**
 * Menerjemahkan nama produk / spesifikasi kue di Web -> salah satu dari 9 label AI.
 * Mengembalikan null untuk produk non-kue (misal: Dimsum Mentai) agar tidak masuk folder dataset kue.
 */
export function mapWebProductToAiLabel(productName = "", cakeTypeSpec = "") {
  const text = `${productName} ${cakeTypeSpec}`.toLowerCase().trim();

  if (text.includes("dimsum")) return null;

  if (
    text.includes("boucake + cupcake") ||
    text.includes("bento + cupcake") ||
    text.includes("combo")
  ) {
    return "combo";
  }

  if (text.includes("double bento")) return "double bento cake";
  if (text.includes("bento")) return "bento cake";
  if (text.includes("boucake") || text.includes("boucupcake")) return "boucake";
  if (text.includes("2 tier") || text.includes("two tier")) return "2 tier cake";
  if (text.includes("cupcake")) return "cupcake";
  if (text.includes("cheese cake") || text.includes("cheesecake")) {
    return "cheesecake";
  }
  if (text.includes("whole") || text.includes("midi")) return "cake";

  return "custom cake";
}

/**
 * Mengubah hasil rekomendasi mentah dari FastAPI (/recommend) menjadi format menu web
 * agar pelanggan langsung melihat nama produk, ukuran, dan harga "Mulai dari" sesuai katalog web.
 */
export function translateAiResultsForCustomer(aiResults = [], webProducts = []) {
  return aiResults
    .filter((item) => {
      const lbl = String(item.label || item.category || "").toLowerCase().trim();
      return lbl !== "ragu" && lbl !== "dimsum";
    })
    .map((item) => {
      const rawLabel = String(item.label || item.category || "")
        .toLowerCase()
        .trim();
      const candidates =
        AI_TO_WEB_MENU_MAP[rawLabel] || AI_TO_WEB_MENU_MAP["custom cake"];

      const matchedMenus = candidates.map((cand) => {
        const dbProd = webProducts.find(
          (p) =>
            String(p.name || "").toLowerCase().trim() ===
            cand.webName.toLowerCase(),
        );
        return {
          productId: dbProd?.id || null,
          name: dbProd?.name || cand.webName,
          size: cand.sizeHint,
          startingPrice: dbProd?.base_price ?? cand.defaultPrice,
        };
      });

      return {
        ...item,
        aiLabel: rawLabel,
        primaryMenu: matchedMenus[0],
        availableMenus: matchedMenus,
      };
    });
}