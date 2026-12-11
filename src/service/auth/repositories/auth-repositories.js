import { v4 as uuidv4 } from "uuid";
import bcrypt from "bcrypt";
import { pool } from "../../../config/db.js";

class AuthenticationsRepositories {
  constructor() {
    this.pool = pool;
  }

  normalizeEmail(email) {
    return String(email || "")
      .trim()
      .toLowerCase();
  }

  async addRefreshToken({ adminId, tokenHash, expiresAt }) {
    const id = uuidv4();
    const query = {
      text: `INSERT INTO authentications (id, user_id, token_hash, expires_at)
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
      values: [id, adminId, tokenHash, expiresAt],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }

  async deleteRefreshToken(tokenHash) {
    const query = {
      text: `DELETE FROM authentications
             WHERE token_hash = $1`,
      values: [tokenHash],
    };
    await this.pool.query(query);
  }

  async verifyRefreshToken(tokenHash) {
    const query = {
      text: `SELECT id, user_id, token_hash, expires_at
             FROM authentications
             WHERE token_hash = $1`,
      values: [tokenHash],
    };
    const result = await this.pool.query(query);
    return result.rows[0];
  }

  async verifyEmail(email) {
    const normalizedEmail = this.normalizeEmail(email);
    const query = {
      text: "SELECT id FROM profiles WHERE email = $1",
      values: [normalizedEmail],
    };
    const results = await this.pool.query(query);
    return results.rows.length > 0;
  }

  async verifyAdminCredential(email, password) {
    const normalizedEmail = this.normalizeEmail(email);
    const query = {
      text: "SELECT id, email, password FROM profiles WHERE email = $1",
      values: [normalizedEmail],
    };

    const result = await this.pool.query(query);

    if (result.rows.length === 0) {
      return null;
    }

    const { password: hashedPassword, id } = result.rows[0];

    const match = await bcrypt.compare(password, hashedPassword);
    if (!match) {
      return null;
    }

    return id;
  }

  async addAdmin({ fullName, email, password, role }) {
    const normalizedEmail = this.normalizeEmail(email);
    const id = uuidv4();
    const created_at = new Date().toISOString();
    const updated_at = created_at;
    const query = {
      text: `INSERT INTO profiles(id, full_name, email, password, role, created_at, updated_at)
             VALUES($1, $2, $3, $4, $5, $6, $7)
             RETURNING id, full_name, email, role`,
      values: [
        id,
        fullName,
        normalizedEmail,
        password,
        role,
        created_at,
        updated_at,
      ],
    };
    const results = await this.pool.query(query);
    return results.rows[0];
  }

  async getAdminById(adminId) {
    const query = {
      text: `
        SELECT 
          id, 
          full_name, 
            email,
          role 
        FROM profiles 
        WHERE id = $1
      `,
      values: [adminId],
    };

    const results = await this.pool.query(query);
    return results.rows[0] || null;
  }
}
export default new AuthenticationsRepositories();
