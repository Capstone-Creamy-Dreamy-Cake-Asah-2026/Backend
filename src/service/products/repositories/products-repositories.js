import { pool } from "../../../config/db.js";
import { v4 as uuidv4 } from "uuid";

class ProductRepositories {
  constructor() {
    this.pool = pool;
  }

  async addCategory(name) {
    const categoryId = uuidv4();
    const created_at = new Date().toISOString();
    const query = {
      text: `INSERT INTO categories(id, name, created_at) VALUES ($1, $2, $3) RETURNING id, name`,
      values: [categoryId, name, created_at],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }

  async getProducts() {
    const query = {
      text: `SELECT id, name, category_id, image_url, min_lead_days, is_customizable, starting_price FROM products`,
    };
    const results = await this.pool.query(query);
    return results.rows;
  }

  async getProductVariants(productId) {
    const query = {
      text: `SELECT id, variant_name, size_spec, base_price FROM product_variants WHERE product_id = $1`,
      values: [productId],
    };
    const results = await this.pool.query(query);
    return results.rows;
  }

  async getProductVariantsById(variantId) {
    const query = {
      text: `SELECT id, product_id, variant_name, size_spec, base_price FROM product_variants WHERE id = $1`,
      values: [variantId],
    };
    const results = await this.pool.query(query);
    return results.rows[0];
  }
}
export default new ProductRepositories();
