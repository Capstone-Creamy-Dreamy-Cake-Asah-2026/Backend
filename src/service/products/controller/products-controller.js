import catalogRepositories from "../repositories/products-repositories.js";
import {
  AuthorizationError,
  InvariantError,
  NotFoundError,
} from "../../../exceptions/index.js";
import response from "../../../utils/response.js";
import CacheService from "../../cache/redis-cache.js";

const cacheService = new CacheService();

export const getProducts = async (req, res, next) => {
  const { category } = req.query;
  let products = await catalogRepositories.getProducts();
  if (category) {
    products = products.filter((product) => product.category_id === category);
  }
  return response(res, 200, "Produk berhasil ditampilkkan", products);
};

export const getProductVariants = async (req, res, next) => {
  const { productId } = req.params;
  let variants = await catalogRepositories.getProductVariants(productId);
  if (!variants) {
    return next(new NotFoundError("Variant Produk tidak ditemukan"));
  }
  return response(res, 200, "Produk berhasil ditampilkkan", variants);
};
