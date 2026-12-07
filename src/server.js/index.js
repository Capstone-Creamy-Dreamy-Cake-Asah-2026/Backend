import express from "express";
import cors from "cors";
import "dotenv/config";
import routes from "../routes/route.js";
const app = express();

app.use(
  cors({
    origin: 'http://localhost:5173',
    credentials: true
  }),
);

app.use(express.json());
app.use(routes);

export default app;
