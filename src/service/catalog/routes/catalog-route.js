import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  getCategories,
  addCategory,
  getProducts,
} from "../controller/catalog-controller.js";
import { addCategoryPayloadSchema } from "../validator/catalog-validator.js";
import AuthenticateToken from "../../../middlewares/auth.js";

const router = express.Router();

router.get("/catalog/categories", getCategories);
router.post(
  "/catalog/categories",
  AuthenticateToken,
  validate(addCategoryPayloadSchema),
  addCategory,
);
router.get("/catalog/products", getProducts);

export default router;
