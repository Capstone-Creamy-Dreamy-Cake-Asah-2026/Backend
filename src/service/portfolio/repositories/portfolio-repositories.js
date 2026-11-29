import { pool } from "../../../config/db.js";
import { v4 as uuidv4 } from "uuid";

class PortfolioRepositories {
  constructor() {
    this.pool = pool;
  }

  async addPortfolio(
    name,
    categoryId,
    cakeTypeSpec,
    baseCake,
    flavor,
    completionDate,
    realizedPrice,
    imageUrls,
    visibilityStatus,
  ) {
    const portfolioId = uuidv4();
    const createdAt = new Date().toISOString();
    const updatedAt = createdAt;
    const query = {
      text: `INSERT INTO portfolios(id, name, category_id, cake_type_spec, base_cake, flavor, completion_date, realized_price, image_url, visibility_status, created_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) RETURNING id, name`,
      values: [
        portfolioId,
        name,
        categoryId,
        cakeTypeSpec,
        baseCake,
        flavor,
        completionDate,
        realizedPrice,
        imageUrls,
        visibilityStatus,
        createdAt,
        updatedAt,
      ],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }

  async updatePortfolio(
    id,
    name,
    categoryId,
    cakeTypeSpec,
    completionDate,
    realizedPrice,
    imageUrls,
    visibilityStatus,
  ) {
    const updatedAt = new Date().toISOString();
    const imageUrlValue = JSON.stringify(imageUrls);

    const query = {
      text: `
      UPDATE portfolios 
      SET 
        name = $1,
        category_id = $2,
        cake_type_spec = $3,
        completion_date = $4,
        realized_price = $5,
        image_url = $6,
        visibility_status = $7,
        updated_at = $8
      WHERE id = $9
      RETURNING id, name, image_url, updated_at
    `,
      values: [
        name,
        categoryId,
        cakeTypeSpec,
        completionDate,
        realizedPrice,
        imageUrlValue,
        visibilityStatus,
        updatedAt,
        id,
      ],
    };

    const result = await this.pool.query(query);
    return result.rows[0];
  }

  async getPortfolios() {
    const query = {
      text: `SELECT id, name, cake_type_spec, completion_date, image_url FROM portfolios`,
    };
    const results = await this.pool.query(query);
    return results.rows;
  }

  async getPortfolioById(id) {
    const query = {
      text: `SELECT id, image_url FROM portfolios WHERE id = $1`,
      values: [id],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }

  async getPortfolioDetails(id) {
    const query = {
      text: `SELECT id, name, category_id, cake_type_spec, completion_date, realized_price, image_url, visibility_status FROM portfolios WHERE id = $1`,
      values: [id],
    };
    const results = await this.pool.query(query);
    return results.rows[0];
  }

  async deletePortfolioById(id) {
    const query = {
      text: `DELETE FROM portfolios WHERE id = $1 RETURNING id`,
      values: [id],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }
}
export default new PortfolioRepositories();
