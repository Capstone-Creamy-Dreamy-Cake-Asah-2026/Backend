import catalogRepositories from "../repositories/category-repositories.js";
import {
  AuthorizationError,
  InvariantError,
  NotFoundError,
} from "../../../exceptions/index.js";
import response from "../../../utils/response.js";
import CacheService from "../../cache/redis-cache.js";

const cacheService = new CacheService();

export const addCategory = async (req, res, next) => {
  const { name } = req.validated;
  const category = await catalogRepositories.addCategory(name);
  if (!category) {
    return next(new InvariantError("Category gagal ditambahkan"));
  }
  return response(res, 201, "Category berhasil ditambahkan", category);
};

export const getCategories = async (req, res, next) => {
  const categories = await catalogRepositories.getCategories();
  return response(res, 200, "Categories berhasil ditampilkan", categories);
};
