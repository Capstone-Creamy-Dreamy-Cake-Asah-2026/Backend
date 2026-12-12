import server from "./src/server/index.js";

const host = process.env.HOST || "localhost";
const port = process.env.PORT || 5000;

if (process.env.VERCEL !== "1") {
  server.listen(port, () => {
    console.log(`Server berjalan di http://${host}:${port}`);
  });
}

export default server;
