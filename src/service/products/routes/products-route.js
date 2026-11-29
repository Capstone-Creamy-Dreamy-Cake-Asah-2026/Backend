import express from "express";
import validate from "../../../middlewares/validator.js";
import {
  getProducts,
  getProductVariants,
} from "../controller/products-controller.js";
import AuthenticateToken from "../../../middlewares/auth.js";

const router = express.Router();

router.get("/products", getProducts);
router.get("/products/:productId/variants", getProductVariants);
// router.post(
//   "/catalog/categories",
//   AuthenticateToken,
//   validate(addCategoryPayloadSchema),
//   addCategory,
// );

export default router;
