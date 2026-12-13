import express from "express";
import cors from "cors";
import "dotenv/config";
import routes from "../routes/route.js";
import ErrorHandler from "../middlewares/error.js";
import {
  startRetentionReminderJob,
  runRetentionJob,
} from "../jobs/retention-reminder-job.js";

const app = express();

// Jalankan cron in-memory hanya di server lokal/always-on (bukan Vercel serverless)
if (process.env.NODE_ENV !== "test" && process.env.VERCEL !== "1") {
  startRetentionReminderJob();
}

const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:5173")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""));

app.use(
  cors({
    origin(origin, callback) {
      // Izinkan request tanpa origin (Postman / server-to-server / cron) atau yang terdaftar di FRONTEND_URL
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error(`Origin ${origin} tidak diizinkan oleh CORS`));
    },
    credentials: true,
  }),
);

app.get("/cron/retention", async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  await runRetentionJob();
  res.json({ ok: true });
});

app.use(express.json());
app.use(routes);
app.use(ErrorHandler);

export default app;
