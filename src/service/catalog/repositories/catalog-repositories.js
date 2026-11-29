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

  async getProducts() {
    const query = {
      text: `SELECT id, name, category_id, image_url, min_lead_days, is_customizable, starting_price FROM products`,
    };
    const results = await this.pool.query(query);
    return results.rows;
  }

  async addBusiness({ ownerId, businessName, invitationCode }) {
    const business_id = nanoid(16);
    const created_at = new Date().toISOString();
    const updated_at = created_at;
    const query = {
      text: `INSERT INTO businesses (business_id, owner_id, business_name, invitation_code, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING business_id, invitation_code`,
      values: [
        business_id,
        ownerId,
        businessName,
        invitationCode,
        created_at,
        updated_at,
      ],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }
}
export default new CatalogRepositories();
