import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import OpenAI from "openai";

interface RemoteLog {
  timestamp: string;
  level: string;
  message: string;
  data?: any;
  userAgent?: string;
}

const remoteLogs: RemoteLog[] = [];
const MAX_LOGS = 500;

// Initialize OpenAI client using Replit AI Integrations
const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY
});

// Check if OpenAI integration is configured
const isOpenAIConfigured = () => {
  return !!(process.env.AI_INTEGRATIONS_OPENAI_BASE_URL && process.env.AI_INTEGRATIONS_OPENAI_API_KEY);
};

export async function registerRoutes(app: Express): Promise<Server> {
  // Remote logging endpoint - receives logs from mobile devices
  app.post("/api/logs", (req, res) => {
    const { level, message, data } = req.body;
    const log: RemoteLog = {
      timestamp: new Date().toISOString(),
      level: level || "info",
      message,
      data,
      userAgent: req.headers["user-agent"],
    };
    
    remoteLogs.push(log);
    
    // Keep only the most recent logs
    if (remoteLogs.length > MAX_LOGS) {
      remoteLogs.shift();
    }
    
    console.log(`[Remote Log - ${log.level}]`, message, data || "");
    
    res.json({ success: true });
  });

  // Endpoint to retrieve remote logs
  app.get("/api/logs", (req, res) => {
    const limit = parseInt(req.query.limit as string) || 100;
    const recentLogs = remoteLogs.slice(-limit);
    res.json(recentLogs);
  });

  // Endpoint to clear remote logs
  app.delete("/api/logs", (req, res) => {
    remoteLogs.length = 0;
    res.json({ success: true });
  });

  // OCR endpoint for ID cards
  app.post("/api/ocr/id", async (req, res) => {
    if (!isOpenAIConfigured()) {
      return res.status(503).json({ 
        error: "OCR service is not configured",
        details: "OpenAI integration is not set up. Please configure AI_INTEGRATIONS_OPENAI_BASE_URL and AI_INTEGRATIONS_OPENAI_API_KEY."
      });
    }

    try {
      const { imageDataUrl } = req.body;
      
      if (!imageDataUrl) {
        return res.status(400).json({ error: "Image data URL is required" });
      }

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Extract all text from this ID card. Return the information in a structured format with fields like: Full Name, Date of Birth, Address, ID Number, Issue Date, Expiration Date, etc. Only include fields that are visible."
              },
              {
                type: "image_url",
                image_url: { url: imageDataUrl }
              }
            ]
          }
        ],
        max_tokens: 500
      });

      const extractedText = response.choices[0]?.message?.content || "";
      
      res.json({ text: extractedText });
    } catch (error) {
      console.error("OCR ID error:", error);
      res.status(500).json({ 
        error: "Failed to extract text from ID",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // OCR endpoint for payment cards
  app.post("/api/ocr/card", async (req, res) => {
    if (!isOpenAIConfigured()) {
      return res.status(503).json({ 
        error: "OCR service is not configured",
        details: "OpenAI integration is not set up. Please configure AI_INTEGRATIONS_OPENAI_BASE_URL and AI_INTEGRATIONS_OPENAI_API_KEY."
      });
    }

    try {
      const { imageDataUrl } = req.body;
      
      if (!imageDataUrl) {
        return res.status(400).json({ error: "Image data URL is required" });
      }

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Extract the card number and expiration date from this credit/debit card. Return ONLY these two fields in this exact format:\nCard Number: XXXX XXXX XXXX XXXX\nExpiration: MM/YY"
              },
              {
                type: "image_url",
                image_url: { url: imageDataUrl }
              }
            ]
          }
        ],
        max_tokens: 100
      });

      const extractedText = response.choices[0]?.message?.content || "";
      
      res.json({ text: extractedText });
    } catch (error) {
      console.error("OCR Card error:", error);
      res.status(500).json({ 
        error: "Failed to extract card information",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
