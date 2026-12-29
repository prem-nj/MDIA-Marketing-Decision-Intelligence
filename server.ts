import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import {
  extractHttpError,
  handleAnalystExplain,
  handleAnalystPlan,
  handleInsightsGeneration,
  handlePresentationNarrative,
  handleStorytellingGeneration,
} from "./server/ai.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: "2mb" }));

// Security headers for iframe compatibility
app.use((_req, res, next) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer-when-downgrade");
  next();
});

app.get("/api/health", (_req, res) => {
  const keyConfigured =
    Boolean(process.env.GEMINI_API_KEY) &&
    process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY";
  res.json({
    ok: true,
    aiConfigured: keyConfigured,
    timestamp: new Date().toISOString(),
  });
});

app.post("/api/ai/analyst", async (req, res) => {
  try {
    const plan = await handleAnalystPlan(req.body);
    res.json({ plan });
  } catch (err) {
    const { status, message } = extractHttpError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/ai/explain", async (req, res) => {
  try {
    const explanation = await handleAnalystExplain(req.body);
    res.json({ explanation });
  } catch (err) {
    const { status, message } = extractHttpError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/ai/insights", async (req, res) => {
  try {
    const result = await handleInsightsGeneration(req.body);
    res.json(result);
  } catch (err) {
    const { status, message } = extractHttpError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/ai/presentation-narrative", async (req, res) => {
  try {
    const narrative = await handlePresentationNarrative(req.body);
    res.json({ narrative });
  } catch (err) {
    const { status, message } = extractHttpError(err);
    res.status(status).json({ error: message });
  }
});

app.post("/api/ai/storytelling", async (req, res) => {
  try {
    const result = await handleStorytellingGeneration(req.body);
    res.json(result);
  } catch (err) {
    const { status, message } = extractHttpError(err);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  const isProd = process.env.NODE_ENV === "production";

  if (!isProd) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MDIA server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
