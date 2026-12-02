import express from "express";
import validate from "../../../middlewares/validator.js";
import { getCustomizeOptionOrder } from "../controller/customization-option-controller.js";
import AuthenticateToken from "../../../middlewares/auth.js";

const router = express.Router();

router.get("/customize-options", getCustomizeOptionOrder);
// router.get("/products/:productId/variants", getProductVariants);
// router.post(
//   "/catalog/categories",
//   AuthenticateToken,
//   validate(addCategoryPayloadSchema),
//   addCategory,
// );

export default router;
