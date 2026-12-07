// src/service/ai/controller/ai-controller.js
import { aiService } from "../service/ai-service.js";
import response from "../../../utils/response.js";

// 1. Chatbot AI
export const handleAiChat = async (req, res, next) => {
  try {
    const { messages, image } = req.body;

    // Pass messages array & image ke AI service
    const aiResult = await aiService.sendChat({ messages, image });
    return response(res, 200, "Berhasil mendapatkan respon AI", aiResult);
  } catch (error) {
    next(error);
  }
};

// 2. Rekomendasi Kue
export const handleCakeRecommendation = async (req, res, next) => {
  try {
    const { query, label, budget, budgetStrict, people, topK } = req.body;

    const recommendation = await aiService.getCakeRecommendation({
      query,
      label,
      budget,
      budgetStrict,
      people,
      topK,
    });

    return response(
      res,
      200,
      "Rekomendasi kue berhasil diambil",
      recommendation,
    );
  } catch (error) {
    next(error);
  }
};

// 3. Daftar Label
export const handleGetLabels = async (req, res, next) => {
  try {
    const labels = await aiService.getLabels();
    return response(res, 200, "Berhasil mengambil daftar label", labels);
  } catch (error) {
    next(error);
  }
};

// 4. Klasifikasi Gambar (Base64)
export const handleImageClassification = async (req, res, next) => {
  try {
    const { image } = req.body; // Menerima base64 string dari frontend/req.body

    const classificationResult = await aiService.classifyImage(image);
    return response(
      res,
      200,
      "Klasifikasi gambar berhasil",
      classificationResult,
    );
  } catch (error) {
    next(error);
  }
};
