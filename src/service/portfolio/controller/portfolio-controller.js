import catalogRepositories from "../repositories/portfolio-repositories.js";
import { InvariantError, NotFoundError } from "../../../exceptions/index.js";
import response from "../../../utils/response.js";
import CacheService from "../../cache/redis-cache.js";
import {
  uploadMultipleImagesToSupabase,
  deleteImagesFromSupabase,
} from "../../../utils/storage.js";
import portfolioRepositories from "../repositories/portfolio-repositories.js";

const cacheService = new CacheService();

export const addPortfolio = async (req, res, next) => {
  try {
    const {
      name,
      categoryId,
      cakeTypeSpec,
      baseCake,
      flavor,
      completionDate,
      realizedPrice,
      visibilityStatus,
    } = req.body;

    if (!req.files || req.files.length === 0) {
      throw new InvariantError("Minimal 1 foto portofolio wajib diunggah");
    }

    const imageUrls = await uploadMultipleImagesToSupabase(
      req.files,
      "portfolios",
    );

    const portfolio = await portfolioRepositories.addPortfolio(
      name,
      categoryId,
      cakeTypeSpec,
      baseCake,
      flavor,
      completionDate,
      realizedPrice,
      imageUrls,
      visibilityStatus,
    );

    return response(res, 201, "Portofolio berhasil ditambahkan", portfolio);
  } catch (error) {
    next(error);
  }
};

export const getCategories = async (req, res, next) => {
  const categories = await catalogRepositories.getCategories();
  return response(res, 200, "Categories berhasil ditampilkan", categories);
};

export const getPortfolios = async (req, res, next) => {
  const { category } = req.query;
  let portfolios = await portfolioRepositories.getPortfolios();
  if (category) {
    portfolios = portfolios.filter(
      (portfolio) => portfolio.category_id === category,
    );
  }
  return response(res, 200, "Produk berhasil ditampilkkan", portfolios);
};

export const getPortfolioDetails = async (req, res, next) => {
  const { id } = req.params;
  const portfolios = await portfolioRepositories.getPortfolioDetails(id);
  if (!portfolios) {
    return next(new InvariantError("Portfolio tidak ditemukan"));
  }
  return response(res, 200, "Produk berhasil ditampilkkan", portfolios);
};

export const editPortfolio = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      name,
      categoryId,
      cakeTypeSpec,
      completionDate,
      realizedPrice,
      visibilityStatus,
    } = req.body;

    const existingPortfolio = await portfolioRepositories.getPortfolioById(id);
    if (!existingPortfolio) {
      throw new NotFoundError("Portofolio tidak ditemukan");
    }

    let finalImageUrls = existingPortfolio.image_url;

    if (req.files && req.files.length > 0) {
      if (existingPortfolio.image_url) {
        await deleteImagesFromSupabase(
          existingPortfolio.image_url,
          "portfolios",
        );
      }

      finalImageUrls = await uploadMultipleImagesToSupabase(
        req.files,
        "portfolios",
      );
    }

    const updatedPortfolio = await portfolioRepositories.updatePortfolio(
      id,
      name,
      categoryId,
      cakeTypeSpec,
      completionDate,
      realizedPrice,
      finalImageUrls,
      visibilityStatus,
    );

    if (!updatedPortfolio) {
      throw new InvariantError("Gagal memperbarui portofolio");
    }

    return response(
      res,
      200,
      "Portofolio berhasil diperbarui",
      updatedPortfolio,
    );
  } catch (error) {
    next(error);
  }
};

export const deletePortfolio = async (req, res, next) => {
  try {
    const { id } = req.params;

    const portfolio = await portfolioRepositories.getPortfolioById(id);

    if (!portfolio) {
      throw new NotFoundError("Portofolio tidak ditemukan");
    }

    if (portfolio.image_url) {
      await deleteImagesFromSupabase(portfolio.image_url, "portfolios");
    }

    await portfolioRepositories.deletePortfolioById(id);

    return response(res, 200, "Portofolio dan foto terkait berhasil dihapus");
  } catch (error) {
    next(error);
  }
};
