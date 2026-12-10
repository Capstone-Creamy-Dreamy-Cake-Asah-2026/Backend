import { Router } from "express";
import authentications from "../service/auth/routes/auth-routes.js";
import products from "../service/products/routes/products-route.js";
import category from "../service/categories/routes/category-route.js";
import portfolio from "../service/portfolio/routes/portfolio-route.js";
import customizeOptions from "../service/customization-options/routes/customization-option-route.js";
import orders from "../service/orders/routes/orders-route.js";
import payments from "../service/payments/routes/payments-route.js";
import retention from "../service/retentions/routes/retention-route.js";
import dashboard from "../service/dashboard/routes/dashboard-route.js";
import ai from "../service/ai/routes/ai-route.js";
const router = Router();

router.use("/", authentications);
router.use("/", dashboard);
router.use("/", products);
router.use("/", category);
router.use("/", portfolio);
router.use("/", customizeOptions);
router.use("/", orders);
router.use("/", payments);
router.use("/", retention);
router.use("/", ai);

export default router;
