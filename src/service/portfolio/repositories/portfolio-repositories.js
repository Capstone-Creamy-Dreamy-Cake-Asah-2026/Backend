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
    visibilityStatus = "published",
  ) {
    const portfolioId = uuidv4();
    const createdAt = new Date().toISOString();
    const updatedAt = createdAt;
    const imageUrlValue =
      typeof imageUrls === "string" ? imageUrls : JSON.stringify(imageUrls);

    const query = {
      text: `INSERT INTO portfolios(
        id, name, category_id, cake_type_spec, base_cake, flavor,
        completion_date, realized_price, image_url, visibility_status, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *`,
      values: [
        portfolioId,
        name,
        categoryId,
        cakeTypeSpec,
        baseCake,
        flavor,
        completionDate,
        realizedPrice,
        imageUrlValue,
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
    baseCake,
    flavor,
    completionDate,
    realizedPrice,
    imageUrls,
    visibilityStatus = "published",
  ) {
    const updatedAt = new Date().toISOString();
    const imageUrlValue =
      typeof imageUrls === "string" ? imageUrls : JSON.stringify(imageUrls);

    const query = {
      text: `
      UPDATE portfolios 
      SET 
        name = $1,
        category_id = $2,
        cake_type_spec = $3,
        base_cake = $4,
        flavor = $5,
        completion_date = $6,
        realized_price = $7,
        image_url = $8,
        visibility_status = $9,
        updated_at = $10
      WHERE id = $11
      RETURNING *
    `,
      values: [
        name,
        categoryId,
        cakeTypeSpec,
        baseCake,
        flavor,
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
      text: `SELECT
        id, name, category_id, cake_type_spec, base_cake, flavor,
        completion_date, realized_price, image_url, visibility_status, created_at
      FROM portfolios
      ORDER BY created_at DESC`,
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
      text: `SELECT
        id, name, category_id, cake_type_spec, base_cake, flavor,
        completion_date, realized_price, image_url, visibility_status
      FROM portfolios WHERE id = $1`,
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

  async getCategories() {
    const query = {
      text: `SELECT id, name FROM categories ORDER BY name ASC`,
    };
    const results = await this.pool.query(query);
    return results.rows;
  }

  async getPortfolioFormOptions() {
    const [categoriesRes, productsRes, variantsRes, optionsRes] =
      await Promise.all([
        this.pool.query(`SELECT id, name FROM categories ORDER BY name ASC`),
        this.pool.query(
          `SELECT id, name, category_id FROM products WHERE is_active = TRUE ORDER BY name ASC`,
        ),
        this.pool.query(
          `SELECT id, product_id, variant_name, size_spec, base_price FROM product_variants WHERE is_active = TRUE ORDER BY variant_name ASC`,
        ),
        this.pool.query(
          `SELECT id, option_group, name, additional_price FROM customization_options ORDER BY option_group ASC, name ASC`,
        ),
      ]);

    return {
      categories: categoriesRes.rows,
      products: productsRes.rows,
      variants: variantsRes.rows,
      customizationOptions: optionsRes.rows,
    };
  }
}

export default new PortfolioRepositories();