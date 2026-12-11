import bcrypt from "bcrypt";
import AuthenticationRepositories from "../repositories/auth-repositories.js";
import TokenManager from "../../../security/token-manager.js";
import response from "../../../utils/response.js";
import {
  AuthenticationError,
  InvariantError,
  NotFoundError,
} from "../../../exceptions/index.js";
import authRepositories from "../repositories/auth-repositories.js";

export const register = async (req, res, next) => {
  try {
    const { fullName, email, password, role } = req.validated;

    const emailTaken = await authRepositories.verifyEmail(email);
    if (emailTaken) {
      return next(new InvariantError("Email sudah digunakan"));
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const { id } = await authRepositories.addAdmin({
      fullName,
      email,
      password: passwordHash,
      role,
    });

    const profiles = { id, fullName, email, role };
    return response(res, 201, "Akun berhasil dibuat", profiles);
  } catch (error) {
    next(error);
  }
};

export const login = async (req, res, next) => {
  const { email, password } = req.validated;

  const adminId = await authRepositories.verifyAdminCredential(email, password);
  if (!adminId) {
    return next(new AuthenticationError("Email atau kata sandi salah"));
  }

  const accessToken = TokenManager.generateAccessToken({ adminId });
  const refreshToken = TokenManager.generateRefreshToken({ adminId });
  const { exp } = TokenManager.verifyRefreshToken(refreshToken);

  await authRepositories.addRefreshToken({
    adminId,
    tokenHash: TokenManager.hashToken(refreshToken),
    expiresAt: new Date(exp * 1000),
  });

  const adminProfile = await authRepositories.getAdminById(adminId);

  return response(res, 200, "Authentication berhasil", {
    accessToken,
    refreshToken,
    email,
    fullName: adminProfile?.full_name || "Admin",
    role: adminProfile?.role || "Admin",
    Profile: {
      id: adminId,
      fullName: adminProfile?.full_name || "Pengguna",
      role: adminProfile?.role || "Admin",
    },
  });
};

export const refreshToken = async (req, res, next) => {
  const { refreshToken } = req.validated;

  const result = await AuthenticationRepositories.verifyRefreshToken(
    TokenManager.hashToken(refreshToken),
  );
  if (!result) {
    return next(new InvariantError("Refresh token tidak valid"));
  }

  const { user_id } = TokenManager.verifyRefreshToken(refreshToken);

  const currentUserId = req.user.user_id;

  if (currentUserId !== user_id) {
    return next(
      new InvariantError(
        "Refresh token tidak sesuai dengan kredensial pengguna",
      ),
    );
  }

  // 4. Generate token baru jika identitas cocok
  const accessToken = TokenManager.generateAccessToken({ user_id });

  return response(res, 200, "Access Token berhasil diperbarui", {
    accessToken,
  });
};

export const logout = async (req, res, next) => {
  const { refreshToken } = req.validated;

  const result = await AuthenticationRepositories.verifyRefreshToken(
    TokenManager.hashToken(refreshToken),
  );
  if (!result) {
    return next(new InvariantError("Refresh token tidak valid"));
  }

  const { user_id } = TokenManager.verifyRefreshToken(refreshToken);
  const currentUserId = req.user.user_id;

  if (currentUserId !== user_id) {
    return next(
      new InvariantError(
        "Refresh token tidak sesuai dengan kredensial pengguna",
      ),
    );
  }

  await AuthenticationRepositories.deleteRefreshToken(
    TokenManager.hashToken(refreshToken),
  );

  return response(res, 200, "Refresh token berhasil dihapus");
};

export const adminProfile = async (req, res, next) => {
  const { adminId } = req.params;
  const cachedUser = await cacheService.get(`user:${adminId}`);
  if (cachedUser) {
    res.setHeader("X-Data-Source", "cache");
    return response(res, 200, "Akun ditemukan (cache)", cachedUser);
  }
  const user = await authRepositories.getAdminById(adminId);
  if (!user) {
    return next(new NotFoundError("Akun tidak ditemukan"));
  }
  await cacheService.set(`user:${adminId}`, user);
  res.setHeader("X-Data-Source", "database");
  return response(res, 200, "Akun ditemukan", user);
};
