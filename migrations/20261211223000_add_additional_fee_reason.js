export const up = (pgm) => {
  pgm.sql(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS additional_fee_reason TEXT",
  );
};

export const down = (pgm) => {
  pgm.sql("ALTER TABLE orders DROP COLUMN IF EXISTS additional_fee_reason");
};
