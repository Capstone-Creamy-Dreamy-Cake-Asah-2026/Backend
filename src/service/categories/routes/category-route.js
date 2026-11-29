import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  getCategories,
  addCategory,
} from "../controller/category-controller.js";
import { addCategoryPayloadSchema } from "../validator/category-validator.js";
import AuthenticateToken from "../../../middlewares/auth.js";

const router = express.Router();

router.get("/categories", getCategories);
router.post(
  "/categories",
  AuthenticateToken,
  validate(addCategoryPayloadSchema),
  addCategory,
);

export default router;
