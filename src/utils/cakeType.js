export const CAKE_VARIANT_KEYWORDS = {
  bento: ["bento"], // Bento 10 cm, Bento + 2 cupcake, Bento + 5 cupcake
  boucake: ["boucake", "buket"], // Boucake 10/15 cm, Boucake + 2 cupcake, Boucake buah 15 cm, Buket cupcake 7 pcs
  cupcake: ["cupcake"], // Cupcake isi 6, Cupcake isi 9, Buket cupcake 7 pcs, Boucake + 2 cupcake, Bento + 2/5 cupcake
  midi_large: ["midi", "large"], // Midi 15 cm, Large 15/18/20 cm
  whole: ["whole"], // Whole 18 cm, Whole 20 cm
  tier: ["mini 10 + 7", "15 + 10", "18 + 12", "20 + 14"], // Mini 10 + 7 cm, 15 + 10 cm, 18 + 12 cm, 20 + 14 cm
  custom: ["custom"], // Custom 15 cm, Custom 18 cm
  dessert_cake: ["jar cake", "cheese cake"], // Jar cake 15 cm, Cheese cake 15 cm
  pcs: ["isi 8 pcs", "isi 20 pcs"], // Isi 8 pcs, Isi 20 pcs
};

export function matchesCakeTypeFilter(cakeTypeText, selectedFilter) {
  const raw =
    typeof selectedFilter === "object"
      ? selectedFilter?.value || selectedFilter?.label
      : selectedFilter;

  if (!raw) return true;
  const normalized = String(raw).trim().toLowerCase();

  if (normalized === "all" || normalized.includes("semua")) {
    return true;
  }

  const target = String(cakeTypeText || "").toLowerCase();
  const keywords = CAKE_VARIANT_KEYWORDS[normalized];

  if (keywords) {
    return keywords.some((kw) => target.includes(kw));
  }

  return target.includes(normalized);
}
