import { pool } from "../../../config/db.js";
import { v4 as uuidv4 } from "uuid";

class CustomizationOptionRepositories {
  constructor() {
    this.pool = pool;
  }

  // async addCategory(name) {
  //   const categoryId = uuidv4();
  //   const created_at = new Date().toISOString();
  //   const query = {
  //     text: `INSERT INTO categories(id, name, created_at) VALUES ($1, $2, $3) RETURNING id, name`,
  //     values: [categoryId, name, created_at],
  //   };
  //   const result = await this.pool.query(query);
  //   return result.rows[0];
  // }

  async getCustomizeOptionOrder() {
    const query = {
      text: `SELECT id, option_group, name, additional_price FROM customization_options ORDER BY option_group ASC`,
    };
    const results = await this.pool.query(query);
    return results.rows;
  }

  async getCustomizeOptionById(optionId) {
    const query = {
      text: `SELECT id, name, additional_price FROM customization_options WHERE id = $1`,
      values: [optionId],
    };
    const results = await this.pool.query(query);
    return results.rows[0];
  }

  // async getProductVariants(productId) {
  //   const query = {
  //     text: `SELECT id, variant_name, size_spec, base_price FROM product_variants WHERE product_id = $1`,
  //     values: [productId],
  //   };
  //   const results = await this.pool.query(query);
  //   return results.rows;
  // }
}
export default new CustomizationOptionRepositories();
