import catalogRepositories from "../repositories/catalog-repositories.js";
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

export const getProducts = async (req, res, next) => {
  const { category } = req.query;
  let products = await catalogRepositories.getProducts();
  if (category) {
    products = products.filter((product) => product.category_id === category);
  }
  return response(res, 200, "Produk berhasil ditampilkkan", products);
};

// export const getAllJobs = async (req, res, next) => {
//   const { title } = req.query;
//   const company_name = req.query.company_name ?? req.query["company-name"];
//   let jobs = await JobRepositories.getAllJobs();
//   if (!jobs) {
//     return next(new NotFoundError("Pekerjaan tidak ditemukan"));
//   }
//   if (title != undefined) {
//     jobs = jobs.filter((job) =>
//       job.title.toLowerCase().includes(title.toLowerCase()),
//     );
//   }
//   if (company_name != undefined) {
//     jobs = jobs.filter((job) =>
//       job.company_name.toLowerCase().includes(company_name.toLowerCase()),
//     );
//   }
//   return response(res, 200, "Pekerjaan ditemukan", { jobs });
// };
