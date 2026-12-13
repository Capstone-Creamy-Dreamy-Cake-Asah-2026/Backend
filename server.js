import express from "express";
import app from "./src/server/index.js";

const server = express();
server.use(app);

const host = process.env.HOST || "localhost";
const port = process.env.PORT || 3000;

if (process.env.VERCEL !== "1") {
  server.listen(port, () => {
    console.log(`Server berjalan di http://${host}:${port}`);
  });
}

export default server;
