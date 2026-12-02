import { Router } from "express";
import authentications from "../service/auth/routes/auth-routes.js";
import products from "../service/products/routes/products-route.js";
import category from "../service/categories/routes/category-route.js";
import portfolio from "../service/portfolio/routes/portfolio-route.js";
import customizeOptions from "../service/customization-options/routes/customization-option-route.js";
import orders from "../service/orders/routes/orders-route.js";
// import users from "../service/users/routes/users-route.js";
// import teams from "../service/teams/routes/team-members-routes.js";
// import transactions from "../service/transaction/routes/transaction-route.js";
// import carbon from "../service/carbon/routes/carbon-routes.js";
// import reports from "../service/reports/routes/report-routes.js";
const router = Router();

router.use("/", authentications);
router.use("/", products);
router.use("/", category);
router.use("/", portfolio);
router.use("/", customizeOptions);
router.use("/", orders);

// router.use("/", users);
// router.use("/", teams);
// router.use("/", transactions);
// router.use("/", carbon);
// router.use("/", reports);

export default router;
