import app from "./src/server/index.js";

const host = process.env.HOST || "localhost";
const port = process.env.PORT || 3000;

if (process.env.VERCEL !== "1") {
  app.listen(port, () => {
    console.log(`Server berjalan di http://${host}:${port}`);
  });
}

export default app;
