import { Router } from "express";
import authentications from "../service/auth/routes/auth-routes.js";
import catalog from "../service/catalog/routes/catalog-route.js";
import portfolio from "../service/portfolio/routes/portfolio-route.js";
// import users from "../service/users/routes/users-route.js";
// import teams from "../service/teams/routes/team-members-routes.js";
// import transactions from "../service/transaction/routes/transaction-route.js";
// import carbon from "../service/carbon/routes/carbon-routes.js";
// import reports from "../service/reports/routes/report-routes.js";
const router = Router();

router.use("/", authentications);
router.use("/", catalog);
router.use("/", portfolio);

// router.use("/", users);
// router.use("/", teams);
// router.use("/", transactions);
// router.use("/", carbon);
// router.use("/", reports);

export default router;
