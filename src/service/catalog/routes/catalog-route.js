import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  getBusinessById,
  editBusinessById,
  getAccessibleBusiness,
  getCategories,
  addCategory,
} from "../controller/catalog-controller.js";
import {
  addCategoryPayloadSchema,
  editBusinessPayloadSchema,
} from "../validator/catalog-validator.js";
import AuthenticateToken from "../../../middlewares/auth.js";

const router = express.Router();

router.get("/catalog/categories", AuthenticateToken, getCategories);
router.post(
  "/catalog/categories",
  AuthenticateToken,
  validate(addCategoryPayloadSchema),
  addCategory,
);

router.get("/businesses/:businessId", AuthenticateToken, getBusinessById);
router.get(
  "/businesses/access/:userId",
  AuthenticateToken,
  getAccessibleBusiness,
);
router.put(
  "/businesses/:businessId",
  AuthenticateToken,
  validate(editBusinessPayloadSchema),
  editBusinessById,
);

export default router;
