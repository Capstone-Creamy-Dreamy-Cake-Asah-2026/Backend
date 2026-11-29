import { pool } from "../../../config/db.js";
import { v4 as uuidv4 } from "uuid";

class CatalogRepositories {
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

  async getCategories() {
    const query = {
      text: `SELECT id, name FROM categories ORDER BY name ASC`,
    };
    const results = await this.pool.query(query);
    return results.rows;
  }
}
export default new CatalogRepositories();
