import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";

interface RemoteLog {
  timestamp: string;
  level: string;
  message: string;
  data?: any;
  userAgent?: string;
}

const remoteLogs: RemoteLog[] = [];
const MAX_LOGS = 500;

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

  const httpServer = createServer(app);

  return httpServer;
}
