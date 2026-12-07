// src/service/ai/routes/ai-routes.js
import express from "express";
import {
  handleAiChat,
  handleCakeRecommendation,
  handleGetLabels,
  handleImageClassification,
} from "../controller/ai-controller.js";

const router = express.Router();

router.post("/ai/chat", handleAiChat);
router.post("/ai/recommend", handleCakeRecommendation);
router.get("/ai/labels", handleGetLabels);
router.post("/ai/classify", handleImageClassification);

export default router;
