import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  addPortfolio,
  deletePortfolio,
  editPortfolio,
  getCategories,
  getPortfolioDetails,
  getPortfolioOptions,
  getPortfolios,
} from "../controller/portfolio-controller.js";
import { addPortfolioPayloadSchema } from "../validator/portfolio-validator.js";
import AuthenticateToken from "../../../middlewares/auth.js";
import { uploadMultipleImages } from "../../../middlewares/upload.js";

const router = express.Router();

router.post(
  "/admin/portfolios",
  AuthenticateToken,
  uploadMultipleImages,
  validate(addPortfolioPayloadSchema),
  addPortfolio,
);
router.put(
  "/admin/portfolios/:id",
  AuthenticateToken,
  uploadMultipleImages,
  validate(addPortfolioPayloadSchema),
  editPortfolio,
);
router.get("/catalog/categories", getCategories);
router.get("/catalog/portfolio-options", getPortfolioOptions);
router.get("/catalog/portfolios", getPortfolios);
router.get("/catalog/portfolios/:id", getPortfolioDetails);
router.delete("/admin/portfolios/:id", AuthenticateToken, deletePortfolio);

export default router;