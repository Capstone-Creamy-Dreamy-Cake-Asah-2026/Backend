import catalogRepositories from "../repositories/portfolio-repositories.js";
import { InvariantError, NotFoundError } from "../../../exceptions/index.js";
import response from "../../../utils/response.js";
import CacheService from "../../cache/redis-cache.js";
import {
  uploadMultipleImagesToSupabase,
  deleteImagesFromSupabase,
  getPortfolioImageUrls,
} from "../../../utils/storage.js";
import portfolioRepositories from "../repositories/portfolio-repositories.js";

const cacheService = new CacheService();

const withSignedPortfolioImages = async (portfolio) => ({
  ...portfolio,
  image_url: JSON.stringify(await getPortfolioImageUrls(portfolio.image_url)),
});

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
      visibilityStatus = "published",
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
  try {
    const categories = await catalogRepositories.getCategories();
    return response(res, 200, "Categories berhasil ditampilkan", categories);
  } catch (error) {
    next(error);
  }
};

export const getPortfolios = async (req, res, next) => {
  try {
    const { category } = req.query;
    let portfolios = await portfolioRepositories.getPortfolios();
    if (category) {
      portfolios = portfolios.filter(
        (portfolio) => portfolio.category_id === category,
      );
    }
    portfolios = await Promise.all(portfolios.map(withSignedPortfolioImages));
    return response(res, 200, "Produk berhasil ditampilkkan", portfolios);
  } catch (error) {
    next(error);
  }
};

export const getPortfolioDetails = async (req, res, next) => {
  try {
    const { id } = req.params;
    const portfolios = await portfolioRepositories.getPortfolioDetails(id);
    if (!portfolios) {
      return next(new InvariantError("Portfolio tidak ditemukan"));
    }
    return response(
      res,
      200,
      "Produk berhasil ditampilkkan",
      await withSignedPortfolioImages(portfolios),
    );
  } catch (error) {
    next(error);
  }
};

export const editPortfolio = async (req, res, next) => {
  try {
    const { id } = req.params;
    const {
      name,
      categoryId,
      cakeTypeSpec,
      baseCake,
      flavor,
      completionDate,
      realizedPrice,
      visibilityStatus = "published",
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
      baseCake,
      flavor,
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

export const getPortfolioOptions = async (req, res, next) => {
  try {
    const options = await portfolioRepositories.getPortfolioFormOptions();
    return response(res, 200, "Opsi portofolio berhasil ditampilkan", options);
  } catch (error) {
    next(error);
  }
};