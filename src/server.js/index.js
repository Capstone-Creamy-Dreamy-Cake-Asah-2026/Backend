import express from "express";
import cors from "cors";
import "dotenv/config";
import routes from "../routes/route.js";
import ErrorHandler from "../middlewares/error.js";
import { startRetentionReminderJob } from "../jobs/retention-reminder-job.js";

const app = express();

if (process.env.NODE_ENV !== "test") {
  startRetentionReminderJob();
}

app.use(
  cors({
    origin: 'http://localhost:5173',
    credentials: true
  }),
);

app.use(express.json());
app.use(routes);
app.use(ErrorHandler);

export default app;
