export const up = (pgm) => {
  pgm.sql(
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS cancellation_reason TEXT",
  );
};

export const down = (pgm) => {
  pgm.sql("ALTER TABLE orders DROP COLUMN IF EXISTS cancellation_reason");
};
