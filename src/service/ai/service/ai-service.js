// src/service/ai/ai-service.js
import axios from "axios";

const aiClient = axios.create({
  baseURL: process.env.AI_API_BASE_URL || "http://localhost:8080",
  timeout: 30000,
});

export const aiService = {
  // 1. POST /recommend
  async getCakeRecommendation({
    query = "",
    label = null,
    budget = null,
    budgetStrict = false,
    people = null,
    topK = 5,
  }) {
    const response = await aiClient.post("/recommend", {
      query,
      label,
      budget,
      budget_strict: budgetStrict,
      people,
      top_k: topK,
    });
    return response.data;
  },

  // 2. GET /labels
  async getLabels() {
    const response = await aiClient.get("/labels");
    return response.data;
  },

  // 3. POST /chat
  async sendChat({ messages, image = null }) {
    const response = await aiClient.post("/chat", {
      messages, // Array of { role: "user"|"assistant", content: "..." }
      image, // String Base64 atau null
    });
    return response.data;
  },

  // 4. POST /classify
  async classifyImage(base64Image) {
    const response = await aiClient.post("/classify", {
      image: base64Image, // Fast API menerima string base64
    });
    return response.data;
  },
};
