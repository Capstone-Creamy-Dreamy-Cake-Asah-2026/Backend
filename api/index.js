import express from "express";
import app from "../src/server/index.js";

const handler = express();
handler.use(app);

export default handler;
