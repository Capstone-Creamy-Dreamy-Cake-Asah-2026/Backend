import { pool } from "../../../config/db.js";
import DashboardRepository from "../repositories/dashboard-repository.js";
import response from "../../../utils/response.js";

const dashboardRepository = new DashboardRepository(pool);

export const getAdminDashboard = async (req, res, next) => {
  try {
    const { days = 7, cakeType = "all", recentLimit = 5 } = req.query;
    const parsedDays = parseInt(days, 10);

    const [summary, orderTrends, favoriteCakes, recentOrders, reminders] =
      await Promise.all([
        dashboardRepository.getSummaryStats(),
        dashboardRepository.getOrderTrends({ days: parsedDays, cakeType }),
        dashboardRepository.getFavoriteCakes({ days: parsedDays, cakeType }),
        dashboardRepository.getRecentOrders(parseInt(recentLimit, 10)),
        dashboardRepository.getDashboardAlerts(),
      ]);

    return response(res, 200, "Berhasil mengambil data dashboard admin", {
      summary,
      analytics: {
        filter: {
          days: parsedDays,
          cakeType,
        },
        orderTrends,
        favoriteCakes,
      },
      recentOrders,
      reminders,
    });
  } catch (error) {
    next(error);
  }
};
