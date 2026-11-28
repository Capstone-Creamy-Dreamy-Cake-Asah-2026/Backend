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

export const addBusiness = async (req, res, next) => {
  const { ownerId: user_id } = req.user;
  const { businessName, invitationCode } = req.validated;
  const business = await catalogRepositories.addBusiness({
    ownerId: user_id,
    businessName,
    invitationCode,
  });
  if (!business) {
    return next(new InvariantError("Bisnis gagal ditambahkan"));
  }
  await cacheService.del(`accessibleBusinesses_${user_id}`); // Invalidate cache untuk daftar bisnis yang bisa diakses user
  return response(res, 201, "Bisnis berhasil ditambahkan", business);
};

export const getBusinessById = async (req, res, next) => {
  const { businessId } = req.params;
  const userId = req.user.user_id;

  const hasAccess = await catalogRepositories.verifyBusinessAccess(
    userId,
    businessId,
  );
  if (!hasAccess) {
    return next(
      new AuthorizationError(
        "Anda tidak memiliki akses untuk melihat data bisnis ini",
      ),
    );
  }
  const cacheKey = `business_${businessId}`;
  const cachedData = await cacheService.get(cacheKey);
  if (cachedData) {
    res.setHeader("X-Data-Source", "cache");
    return response(res, 200, "Business ditemukan (cache)", cachedData);
  }
  const business = await catalogRepositories.getBusinessById(businessId);
  if (!business) {
    return next(new NotFoundError("Business tidak ditemukan"));
  }
  await cacheService.set(cacheKey, business);
  res.setHeader("X-Data-Source", "database");
  return response(res, 200, "Business ditemukan", business);
};

export const editBusinessById = async (req, res, next) => {
  const { businessId } = req.params;
  const userId = req.user.user_id;

  const isBusinessExist = await catalogRepositories.getBusinessById(businessId);
  if (!isBusinessExist) {
    return next(new NotFoundError("Business tidak ditemukan"));
  }

  const isOwner = await catalogRepositories.verifyBusinessAccess(
    userId,
    businessId,
  );
  if (!isOwner) {
    return next(
      new AuthorizationError(
        "Anda tidak memiliki akses untuk mengedit bisnis ini",
      ),
    );
  }

  const payload = req.validated;
  const business = await catalogRepositories.editBusinessById({
    businessId,
    ...payload,
  });

  if (!business) {
    return next(new InvariantError("Business gagal diperbarui"));
  }

  await cacheService.del(`business_${businessId}`); // Invalidate cache untuk bisnis yang diperbarui
  return response(res, 200, "Business berhasil diperbarui", business);
};

export const getAccessibleBusiness = async (req, res, next) => {
  const userId = req.params.userId;
  const business = await catalogRepositories.getAccessibleBusinesses(userId);
  if (!business) {
    return next(
      new NotFoundError("Anda tidak memiliki akses ke bisnis manapun"),
    );
  }
  return response(res, 200, "Business ditemukan", business);
};
