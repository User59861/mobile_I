import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertScanSchema, insertDeviceInfoSchema } from "@shared/schema";
import OpenAI from "openai";
import { GoogleGenAI } from "@google/genai";
import { ObjectStorageService, ObjectNotFoundError } from "./objectStorage";
import { analyzeScans, groupByDeviceFingerprint, generateIndividualDeviceFingerprintHash, generateDeviceTypeFingerprint } from "./fraudDetection";
import { createCipheriv, createDecipheriv, randomBytes, createHash, createHmac, timingSafeEqual } from "crypto";
import { getIpGeolocation } from "./geolocation";
import { parseUserAgent, getCommonName } from "./userAgentParser";
import { parseDeviceLogs } from "./logAnalyzer";
import { readFile } from "fs/promises";
import { existsSync } from "fs";
import { glob } from "glob";
import { pushToGitHub } from "./gitService";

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

// Initialize Gemini client using Replit AI Integrations
const gemini = new GoogleGenAI({
  apiKey: process.env.AI_INTEGRATIONS_GEMINI_API_KEY,
  httpOptions: {
    apiVersion: "",
    baseUrl: process.env.AI_INTEGRATIONS_GEMINI_BASE_URL,
  },
});

// Check if OpenAI integration is configured
const isOpenAIConfigured = () => {
  return !!(process.env.AI_INTEGRATIONS_OPENAI_BASE_URL && process.env.AI_INTEGRATIONS_OPENAI_API_KEY);
};

// Check if Gemini integration is configured
const isGeminiConfigured = () => {
  return !!(process.env.AI_INTEGRATIONS_GEMINI_BASE_URL && process.env.AI_INTEGRATIONS_GEMINI_API_KEY);
};

// Encrypt data using AES-256-CBC + HMAC-SHA256
function encryptData(data: any): string {
  const encryptionKey = process.env.SESSION_SECRET;
  if (!encryptionKey || encryptionKey === 'default-secret-key-change-me') {
    throw new Error("SESSION_SECRET not configured");
  }
  
  const key = createHash('sha256').update(encryptionKey).digest();
  const iv = randomBytes(16);
  
  const jsonData = JSON.stringify(data);
  const cipher = createCipheriv('aes-256-cbc', key, iv);
  let encrypted = cipher.update(jsonData, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  // Create HMAC signature
  const hmac = createHmac('sha256', encryptionKey);
  const payload = `${iv.toString('base64')}:${Buffer.from(encrypted, 'hex').toString('base64')}`;
  hmac.update(payload);
  const signature = hmac.digest('base64');
  
  // Return format: iv:encrypted:signature
  return `${payload}:${signature}`;
}

// Decrypt data using AES-256-CBC + HMAC-SHA256
function decryptData(token: string): any {
  const encryptionKey = process.env.SESSION_SECRET;
  if (!encryptionKey || encryptionKey === 'default-secret-key-change-me') {
    throw new Error("SESSION_SECRET not configured");
  }
  
  const parts = token.split(':');
  if (parts.length !== 3) {
    throw new Error("Invalid token format");
  }
  
  const [ivBase64, encryptedBase64, signatureBase64] = parts;
  
  // Verify HMAC signature
  const hmac = createHmac('sha256', encryptionKey);
  const payload = `${ivBase64}:${encryptedBase64}`;
  hmac.update(payload);
  const computedSignature = hmac.digest('base64');
  
  const expectedSigBuffer = Buffer.from(signatureBase64, 'base64');
  const computedSigBuffer = Buffer.from(computedSignature, 'base64');
  
  if (expectedSigBuffer.length !== computedSigBuffer.length || 
      !timingSafeEqual(expectedSigBuffer, computedSigBuffer)) {
    throw new Error("Invalid signature");
  }
  
  // Decrypt
  const key = createHash('sha256').update(encryptionKey).digest();
  const iv = Buffer.from(ivBase64, 'base64');
  const encryptedBuffer = Buffer.from(encryptedBase64, 'base64');
  const decipher = createDecipheriv('aes-256-cbc', key, iv);
  let decrypted = decipher.update(encryptedBuffer);
  decrypted = Buffer.concat([decrypted, decipher.final()]);
  
  return JSON.parse(decrypted.toString('utf8'));
}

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

  // Endpoint to retrieve remote logs (legacy)
  app.get("/api/logs/remote", (req, res) => {
    const limit = parseInt(req.query.limit as string) || 100;
    const recentLogs = remoteLogs.slice(-limit);
    res.json(recentLogs);
  });

  // Endpoint to clear remote logs
  app.delete("/api/logs", (req, res) => {
    remoteLogs.length = 0;
    res.json({ success: true });
  });

  // Debug logging endpoint for mobile device diagnostics
  app.post("/api/log-debug", (req, res) => {
    const { source, ...data } = req.body;
    console.log(`[DEBUG-${source}]`, JSON.stringify(data, null, 2));
    res.json({ success: true });
  });

  // Object Storage: Get presigned upload URL for scan images
  app.post("/api/scan-images/upload", async (req, res) => {
    try {
      const { contentType = 'image/jpeg' } = req.body;
      
      // Validate content type against allowlist and derive extension server-side
      const typeToExtension: Record<string, string> = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
      };
      
      const extension = typeToExtension[contentType.toLowerCase()];
      if (!extension) {
        return res.status(400).json({ 
          error: "Invalid content type",
          details: `Content type must be one of: ${Object.keys(typeToExtension).join(', ')}`
        });
      }
      
      const objectStorageService = new ObjectStorageService();
      const { uploadURL, objectPath } = await objectStorageService.getScanImageUploadURL(contentType, extension);
      res.json({ uploadURL, objectPath });
    } catch (error) {
      console.error("Error getting upload URL:", error);
      res.status(500).json({ 
        error: "Failed to get upload URL",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Object Storage: Serve scan images from storage
  app.get("/objects/:objectPath(*)", async (req, res) => {
    try {
      const objectStorageService = new ObjectStorageService();
      const objectFile = await objectStorageService.getObjectEntityFile(req.path);
      await objectStorageService.downloadObject(objectFile, res);
    } catch (error) {
      console.error("Error serving object:", error);
      if (error instanceof ObjectNotFoundError) {
        return res.status(404).json({ error: "Image not found" });
      }
      res.status(500).json({ 
        error: "Failed to serve image",
        details: error instanceof Error ? error.message : String(error)
      });
    }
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
      const { imageDataUrl, isBarcodeFallback } = req.body;
      
      if (!imageDataUrl) {
        return res.status(400).json({ error: "Image data URL is required" });
      }

      // Use specialized prompt for PDF417 barcode fallback (iOS)
      const prompt = isBarcodeFallback 
        ? "This image contains a PDF417 barcode on the back of a driver's license. Extract ALL visible data from the barcode including: Full Name, Date of Birth, Address (Street, City, State, ZIP), License Number, Issue Date, Expiration Date, Sex, Height, Weight, Eye Color, and any other visible fields. Return the information in a structured format with clear field labels."
        : "Extract all text from this ID card. Return the information in a structured format with fields like: Full Name, Date of Birth, Address, ID Number, Issue Date, Expiration Date, etc. Only include fields that are visible.";

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: prompt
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

  // OCR endpoint for general text extraction
  app.post("/api/ocr/extract-text", async (req, res) => {
    if (!isOpenAIConfigured()) {
      return res.status(503).json({ 
        error: "OCR service is not configured",
        details: "OpenAI integration is not set up. Please configure AI_INTEGRATIONS_OPENAI_BASE_URL and AI_INTEGRATIONS_OPENAI_API_KEY."
      });
    }

    try {
      const { image } = req.body;
      
      if (!image) {
        return res.status(400).json({ error: "Image data URL is required" });
      }

      const prompt = "Extract all visible text from this image. Return the text exactly as it appears, preserving line breaks and formatting where possible.";

      const response = await openai.chat.completions.create({
        model: "gpt-4o",
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: prompt
              },
              {
                type: "image_url",
                image_url: { url: image }
              }
            ]
          }
        ],
        max_tokens: 1000
      });

      const extractedText = response.choices[0]?.message?.content || "";
      
      res.json({ text: extractedText });
    } catch (error) {
      console.error("OCR extract-text error:", error);
      res.status(500).json({ 
        error: "Failed to extract text from image",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Scan storage endpoints
  
  // Initiate a transaction (creates initial record when camera starts)
  app.post("/api/scans/initiate", async (req, res) => {
    try {
      // Capture server-side IP
      let serverIp: string | null = req.ip || null;
      if (serverIp && serverIp.startsWith('::ffff:')) {
        serverIp = serverIp.substring(7);
      }
      
      // Generate unique scan ID
      const scanId = `scan-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
      
      // Create initial transaction record with ALL telemetry data
      const initialData = {
        scanId,
        useCase: req.body.useCase,
        status: 'initiated' as const,
        serverIp,
        // Save all telemetry fields for fingerprinting
        userAgent: req.body.userAgent || null,
        platform: req.body.platform || null,
        screenWidth: req.body.screenWidth || null,
        screenHeight: req.body.screenHeight || null,
        hardwareConcurrency: req.body.hardwareConcurrency || null,
        maxTouchPoints: req.body.maxTouchPoints || null,
        webglRenderer: req.body.webglRenderer || null,
        webglVendor: req.body.webglVendor || null,
        webglVersion: req.body.webglVersion || null,
        webglMaxTextureSize: req.body.webglMaxTextureSize || null,
        cameraFingerprints: req.body.cameraFingerprints || null,
        cameraCount: req.body.cameraCount || null,
        deviceMemory: req.body.deviceMemory || null,
        pixelRatio: req.body.pixelRatio || null,
        language: req.body.language || null,
        timezone: req.body.timezone || null,
      };
      
      const scan = await storage.createScan(initialData);
      
      res.json({ success: true, scanId: scan.scanId });
    } catch (error) {
      console.error("Error initiating transaction:", error);
      res.status(500).json({ 
        error: "Failed to initiate transaction",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Update a transaction (when scan completes, fails, or is cancelled)
  app.patch("/api/scans/:scanId", async (req, res) => {
    try {
      const { scanId } = req.params;
      
      // Capture server-side IP if not already set
      let serverIp: string | null = req.ip || null;
      if (serverIp && serverIp.startsWith('::ffff:')) {
        serverIp = serverIp.substring(7);
      }
      
      // Build update object with completedAt timestamp
      const updates = {
        ...req.body,
        completedAt: new Date(),
        serverIp: req.body.serverIp || serverIp,
      };
      
      const scan = await storage.updateScan(scanId, updates);
      
      if (!scan) {
        return res.status(404).json({ error: "Transaction not found" });
      }
      
      // Generate and track individual device fingerprint
      const fingerprintHash = generateIndividualDeviceFingerprintHash(scan);
      
      if (fingerprintHash) {
        console.log(`[Individual Device] Generated fingerprint hash for scan ${scanId}: ${fingerprintHash.substring(0, 16)}...`);
        
        // Extract camera identifiers for storage
        const cameraDeviceIds: string[] = [];
        
        if (scan.cameraFingerprints && Array.isArray(scan.cameraFingerprints)) {
          for (const cam of scan.cameraFingerprints as any[]) {
            if (cam.deviceId) cameraDeviceIds.push(cam.deviceId);
          }
        }
        
        // Look up device type by fingerprint
        const deviceTypeFingerprintHash = await generateDeviceTypeFingerprint({
          userAgent: scan.userAgent || '',
          cameraCount: scan.cameraCount ?? undefined,
          hardwareConcurrency: scan.hardwareConcurrency ?? undefined,
          maxTouchPoints: scan.maxTouchPoints ?? undefined,
        });
        
        const deviceType = await storage.getDeviceTypeByFingerprint(deviceTypeFingerprintHash);
        
        console.log(`[PATCH Individual Device] Device type lookup: ${deviceType ? `found ID ${deviceType.id}` : 'not found'}`);
        
        // Upsert individual device record
        const currentIp = scan.ipAddress || scan.serverIp || undefined;
        const individualDevice = await storage.upsertIndividualDevice({
          deviceFingerprintHash: fingerprintHash,
          deviceTypeId: deviceType?.id,
          individualFingerprint: {
            userAgent: scan.userAgent,
            webglRenderer: scan.webglRenderer,
            webglVendor: scan.webglVendor,
            hardwareConcurrency: scan.hardwareConcurrency,
            maxTouchPoints: scan.maxTouchPoints,
          },
          cameraDeviceIds,
          cameraEnumeratedIds: [], // Not available yet at scan time
          cameraCount: cameraDeviceIds.length,
          rejectedCamerasCount: 0, // Not available yet at scan time
          currentIpAddress: currentIp,
          ipAddressesSeen: currentIp ? [currentIp] : [],
          riskScore: 0,
          isFlagged: false,
        });
        
        console.log(`[Individual Device] Upserted device ID: ${individualDevice.id}, scan count: ${individualDevice.scanCount}`);
        
        // Update scan with individual device ID
        const linkedScan = await storage.updateScan(scanId, { individualDeviceId: individualDevice.id });
        
        if (!linkedScan) {
          throw new Error(`Failed to link scan ${scanId} to individual device ${individualDevice.id}`);
        }
        
        console.log(`[Individual Device] Successfully linked scan ${scanId} to device ${individualDevice.id}`);
        return res.json({ success: true, scan: linkedScan });
      } else {
        console.log(`[Individual Device] Insufficient telemetry to generate fingerprint for scan ${scanId}`);
      }
      
      res.json({ success: true, scan });
    } catch (error) {
      console.error("Error updating transaction:", error);
      res.status(500).json({ 
        error: "Failed to update transaction",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Create a new scan with telemetry (legacy endpoint - still used for auto-save workflows)
  app.post("/api/scans", async (req, res) => {
    try {
      // Capture and normalize server-side IP from Express request
      // req.ip already respects 'trust proxy' setting and returns the client IP
      let serverIp: string | null = req.ip || null;
      
      // Normalize IPv6-mapped IPv4 addresses (e.g., ::ffff:192.168.1.1 -> 192.168.1.1)
      if (serverIp && serverIp.startsWith('::ffff:')) {
        serverIp = serverIp.substring(7);
      }
      
      // DEBUG: Log camera fingerprints before validation
      console.log("📸 [Backend] Received camera data:", {
        hasCameraCount: 'cameraCount' in req.body,
        hasCameraFingerprints: 'cameraFingerprints' in req.body,
        cameraCount: req.body.cameraCount,
        fingerprintCount: req.body.cameraFingerprints?.length,
        fingerprintSample: req.body.cameraFingerprints?.[0]
      });
      
      // Parse user agent to extract OS/Kernel/Architecture with Client Hints
      let parsedUAFields = {};
      if (req.body.userAgent) {
        const clientHints = req.body.clientHints || null;
        const parsedUA = parseUserAgent(req.body.userAgent, clientHints);
        parsedUAFields = {
          operatingSystem: parsedUA.operatingSystem || undefined,
          osKernel: parsedUA.osKernel || undefined,
          cpuArchitecture: parsedUA.cpuArchitecture || undefined,
        };
      }
      
      // Validate request body against schema and add normalized server IP + parsed UA fields
      const scanData = insertScanSchema.parse({
        ...req.body,
        serverIp,
        ...parsedUAFields,
      });
      
      // DEBUG: Log camera fingerprints after validation
      console.log("📸 [Backend] After Zod validation:", {
        hasCameraCount: 'cameraCount' in scanData,
        hasCameraFingerprints: 'cameraFingerprints' in scanData,
        cameraCount: scanData.cameraCount,
        fingerprintCount: (scanData as any).cameraFingerprints?.length
      });

      const scan = await storage.createScan(scanData);
      
      // Generate and track individual device fingerprint (same logic as PATCH route)
      const fingerprintHash = generateIndividualDeviceFingerprintHash(scan);
      
      if (fingerprintHash) {
        console.log(`[POST Individual Device] Generated fingerprint hash for scan ${scan.scanId}: ${fingerprintHash.substring(0, 16)}...`);
        
        // Extract camera identifiers for storage
        const cameraDeviceIds: string[] = [];
        
        if (scan.cameraFingerprints && Array.isArray(scan.cameraFingerprints)) {
          for (const cam of scan.cameraFingerprints as any[]) {
            if (cam.deviceId) cameraDeviceIds.push(cam.deviceId);
          }
        }
        
        // Look up or create device type by fingerprint
        const deviceTypeFingerprintHash = await generateDeviceTypeFingerprint({
          userAgent: scan.userAgent || '',
          cameraCount: scan.cameraCount ?? undefined,
          hardwareConcurrency: scan.hardwareConcurrency ?? undefined,
          maxTouchPoints: scan.maxTouchPoints ?? undefined,
        });
        
        let deviceType = await storage.getDeviceTypeByFingerprint(deviceTypeFingerprintHash);
        
        // If device type not found, create it from scan data
        if (!deviceType && scan.userAgent) {
          console.log(`[POST Individual Device] Device type not found, creating from scan data`);
          const parsedUA = parseUserAgent(scan.userAgent);
          const deviceTypeData = {
            userAgent: scan.userAgent,
            deviceType: parsedUA.platform || 'Unknown',
            platform: parsedUA.platform || 'Unknown',
            osVersion: parsedUA.osVersion,
            // NEW: OS/Kernel/Architecture distinction
            operatingSystem: parsedUA.operatingSystem || 'Unknown',
            osKernel: parsedUA.osKernel || 'Unknown',
            cpuArchitecture: parsedUA.cpuArchitecture || 'Unknown',
            make: parsedUA.make,
            model: parsedUA.model,
            commonName: parsedUA.commonName,
            browserName: parsedUA.browserName,
            browserVersion: parsedUA.browserVersion,
            deviceTypeFingerprintHash,
            deviceTypeFingerprint: `${parsedUA.platform}-${parsedUA.make}-${parsedUA.model}-${parsedUA.osVersion}-${parsedUA.browserName}-${parsedUA.browserVersion}`,
            cameraCount: scan.cameraCount,
          };
          deviceType = await storage.upsertDeviceType(deviceTypeData);
          console.log(`[POST Individual Device] Created device type ${deviceType.id} (${parsedUA.operatingSystem} ${parsedUA.make} ${parsedUA.model} ${parsedUA.cpuArchitecture})`);
        } else {
          console.log(`[POST Individual Device] Device type lookup: ${deviceType ? `found ID ${deviceType.id}` : 'not found'}`);
        }
        
        // Upsert individual device record
        const currentIp = scan.ipAddress || scan.serverIp || undefined;
        const individualDevice = await storage.upsertIndividualDevice({
          deviceFingerprintHash: fingerprintHash,
          deviceTypeId: deviceType?.id,
          individualFingerprint: {
            userAgent: scan.userAgent,
            webglRenderer: scan.webglRenderer,
            webglVendor: scan.webglVendor,
            hardwareConcurrency: scan.hardwareConcurrency,
            maxTouchPoints: scan.maxTouchPoints,
          },
          cameraDeviceIds,
          cameraEnumeratedIds: [], // Not available yet at scan time
          cameraCount: cameraDeviceIds.length,
          rejectedCamerasCount: 0, // Not available yet at scan time
          currentIpAddress: currentIp,
          ipAddressesSeen: currentIp ? [currentIp] : [],
          riskScore: 0,
          isFlagged: false,
        });
        
        console.log(`[POST Individual Device] Upserted device ID: ${individualDevice.id}, scan count: ${individualDevice.scanCount}`);
        
        // Update scan with individual device ID
        const updatedScan = await storage.updateScan(scan.scanId, { individualDeviceId: individualDevice.id });
        
        if (updatedScan) {
          console.log(`[POST Individual Device] Successfully linked scan ${scan.scanId} to device ${individualDevice.id}`);
          return res.json({ success: true, scan: updatedScan });
        }
      } else {
        console.log(`[POST Individual Device] Insufficient telemetry to generate fingerprint for scan ${scan.scanId}`);
      }
      
      res.json({ success: true, scan });
    } catch (error) {
      if (error instanceof Error && error.name === 'ZodError') {
        console.error("❌ Zod validation failed:", JSON.stringify(error, null, 2));
        console.error("Request body keys:", Object.keys(req.body));
        return res.status(400).json({ 
          error: "Invalid scan data",
          details: error.message
        });
      }
      console.error("Error saving scan:", error);
      res.status(500).json({ 
        error: "Failed to save scan",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get all scans (paginated, most recent first)
  app.get("/api/scans", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 50;
      const offset = parseInt(req.query.offset as string) || 0;
      
      const scans = await storage.getRecentScans(limit, offset);
      res.json({ scans, limit, offset });
    } catch (error) {
      console.error("Error fetching scans:", error);
      res.status(500).json({ 
        error: "Failed to fetch scans",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get single scan by ID with full telemetry
  app.get("/api/scans/:scanId", async (req, res) => {
    try {
      const { scanId } = req.params;
      const scan = await storage.getScan(scanId);
      
      if (!scan) {
        return res.status(404).json({ error: "Scan not found" });
      }
      
      res.json(scan);
    } catch (error) {
      console.error("Error fetching scan:", error);
      res.status(500).json({ 
        error: "Failed to fetch scan data",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Device tracking endpoints
  
  // Track or update device information (upsert)
  app.post("/api/devices", async (req, res) => {
    try {
      const deviceData = insertDeviceInfoSchema.parse(req.body);
      
      // Parse user agent to extract make, model, browser info, OS version, and platform
      // Use Client Hints if available (Chrome 90+) for real device information
      const clientHints = req.body.clientHints || null;
      const parsedUA = parseUserAgent(deviceData.userAgent, clientHints);
      
      // ALWAYS recompute device type fingerprint hash on server using latest Client Hints
      // DO NOT trust client-provided hash to ensure OS version and model are always included
      // This prevents devices with different OS/model from sharing the same device type
      const deviceTypeFingerprintHash = await generateDeviceTypeFingerprint({
        userAgent: deviceData.userAgent,
        cameraCount: req.body.cameraCount,
        hardwareConcurrency: req.body.hardwareConcurrency,
        maxTouchPoints: req.body.maxTouchPoints,
        osVersion: parsedUA.osVersion || undefined,
        deviceModel: parsedUA.model || undefined,
      });
      
      // Defensive sanitization: Remove deviceId from optimal constraints (in case frontend didn't)
      let sanitizedOptimalConstraints = req.body.optimalConstraints;
      if (sanitizedOptimalConstraints && typeof sanitizedOptimalConstraints === 'object') {
        sanitizedOptimalConstraints = JSON.parse(JSON.stringify(sanitizedOptimalConstraints));
        for (const key of Object.keys(sanitizedOptimalConstraints)) {
          if (sanitizedOptimalConstraints[key] && typeof sanitizedOptimalConstraints[key] === 'object') {
            delete sanitizedOptimalConstraints[key].deviceId;
          }
        }
      }
      
      // Use parsed platform (Android, iOS, etc.) instead of navigator.platform (Linux armv8l, etc.)
      // Fall back to frontend platform only if parser couldn't determine it
      const detectedPlatform = (parsedUA.platform && parsedUA.platform !== 'Unknown') 
        ? parsedUA.platform 
        : (deviceData.platform || 'Unknown');
      
      // Skip device type creation if platform is unknown
      if (!detectedPlatform || detectedPlatform === 'Unknown') {
        return res.status(400).json({ 
          error: "Could not determine device platform. Please ensure device information is provided correctly." 
        });
      }
      
      // Ensure platform exists before creating device type
      let platform = await storage.getPlatform(detectedPlatform);
      if (!platform) {
        console.log(`[Platform] Creating new platform: ${detectedPlatform}`);
        platform = await storage.createPlatform({
          name: detectedPlatform,
          displayName: detectedPlatform, // Use same as name for now
        });
      }

      // Upsert into tracked_device_types table with fingerprint
      // Camera capabilities and optimal constraints are sanitized (no deviceId)
      const trackedDevice = await storage.upsertDeviceType({
        userAgent: deviceData.userAgent,
        deviceType: deviceData.deviceType,
        platform: detectedPlatform, // Use detected platform (Android/iOS) not navigator.platform (Linux armv8l)
        osVersion: parsedUA.osVersion || undefined,
        // NEW: OS/Kernel/Architecture distinction
        operatingSystem: parsedUA.operatingSystem || undefined,
        osKernel: parsedUA.osKernel || undefined,
        cpuArchitecture: parsedUA.cpuArchitecture || undefined,
        make: parsedUA.make,
        model: parsedUA.model,
        commonName: parsedUA.commonName || undefined,
        browserName: parsedUA.browserName,
        browserVersion: parsedUA.browserVersion,
        deviceTypeFingerprintHash,
        cameraCount: req.body.cameraCount,
        cameraCapabilities: req.body.cameraCapabilities, // Sanitized capabilities (deviceId removed)
        optimalConstraints: sanitizedOptimalConstraints, // Sanitized constraints (deviceId removed)
      });
      
      // CRITICAL: Backfill device_type_id on any individual devices that match this fingerprint
      // This ensures individual devices created during authentication get linked to their device type
      const linkedCount = await storage.linkIndividualDevicesToDeviceType(deviceTypeFingerprintHash, trackedDevice.id);
      
      // Log structured telemetry for linkage success monitoring
      console.log(`[Device Type Linking] Device type ${trackedDevice.id} created/updated, ${linkedCount} individual device(s) linked (fingerprint: ${deviceTypeFingerprintHash.substring(0, 8)}...)`);
      
      // Increment platform device type count
      await storage.incrementPlatformDeviceTypeCount(detectedPlatform);
      
      // ANDROID COMPREHENSIVE DATA: Auto-populate device_configurations table
      // This stores the definitive ground truth configuration for this specific device combination
      if (parsedUA.make && parsedUA.model && parsedUA.browserVersion && parsedUA.osVersion && detectedPlatform && platform) {
        try {
          const deviceConfig = await storage.upsertDeviceConfiguration({
            make: parsedUA.make as string,
            model: parsedUA.model as string,
            commonName: parsedUA.commonName || undefined,
            platform: detectedPlatform, // Use detected platform (Android/iOS) for consistency
            browserVersion: parsedUA.browserVersion as string,
            osVersion: parsedUA.osVersion as string,
            browserName: parsedUA.browserName || undefined,
            platformId: platform.id, // Link to platform record
            optimalConstraints: sanitizedOptimalConstraints,
            needsManualReview: parsedUA.needsManualReview || false,
          });
          console.log(`[DeviceConfig] ✓ Upserted device configuration ${deviceConfig.id} for ${parsedUA.make} ${parsedUA.model} (platform: ${detectedPlatform}, browser: ${parsedUA.browserVersion}, OS: ${parsedUA.osVersion})`);
          
          // Extract individual device ID from token for deterministic session linkage
          let individualDeviceId: number | null = null;
          try {
            // Read device_token cookie to get individual device ID
            if (req.headers.cookie) {
              const cookies = req.headers.cookie.split(';');
              for (const cookie of cookies) {
                const trimmed = cookie.trim();
                if (trimmed.startsWith('device_token=')) {
                  const token = trimmed.substring('device_token='.length);
                  try {
                    const tokenData = decryptData(token);
                    individualDeviceId = tokenData.deviceId; // This is the individual device ID
                    console.log(`[Session] Extracted individual device ID ${individualDeviceId} from token`);
                  } catch (decryptError) {
                    console.warn("[Session] Failed to decrypt token:", decryptError);
                  }
                  break;
                }
              }
            }
          } catch (tokenError) {
            console.warn("[Session] Failed to extract token:", tokenError);
          }
          
          // Create or get active session for this device configuration
          // This enables test isolation by tracking which logs belong to the current device session
          if (individualDeviceId) {
            try {
              let session = await storage.getActiveSession(deviceConfig.id);
              
              // CRITICAL: Verify the active session belongs to the current individual device
              // If it belongs to a different device, close it and create a new session
              // This prevents cross-device log contamination when multiple devices share the same configuration
              if (session && session.individualDeviceId !== individualDeviceId) {
                console.log(`[Session] Active session ${session.sessionId} belongs to device ${session.individualDeviceId}, not current device ${individualDeviceId} - closing and creating new session`);
                await storage.closeSession(session.sessionId);
                session = null; // Force creation of new session
              }
              
              if (!session) {
                // Create new session with individual device ID for deterministic linkage
                session = await storage.createSession(deviceConfig.id, individualDeviceId);
                console.log(`[Session] Created session ${session.sessionId} for device config ${deviceConfig.id}, individual device ${individualDeviceId}`);
              } else {
                console.log(`[Session] Using existing active session ${session.sessionId} for device config ${deviceConfig.id}, individual device ${individualDeviceId}`);
              }
              
              // Retroactively link recent authentication logs to this session and device config
              // Uses individual device ID for deterministic linkage (prevents cross-device hijacking)
              const linkedCount = await storage.linkAuthenticationLogsToSession(
                session.sessionId,
                deviceConfig.id,
                individualDeviceId,
                5 // 5 minutes
              );
              
              if (linkedCount > 0) {
                console.log(`[Session] Linked ${linkedCount} recent authentication log(s) to session ${session.sessionId}`);
              }
            } catch (sessionError) {
              console.error("[Session] Failed to create/link session:", sessionError);
              // Don't fail the request if session creation fails
            }
          } else {
            console.warn("[Session] Could not extract individual device ID - session creation skipped. Device may need to re-authenticate.");
          }
        } catch (configError) {
          console.error("[DeviceConfig] ✗ CRITICAL: Failed to persist device configuration:", {
            make: parsedUA.make,
            model: parsedUA.model,
            platform: detectedPlatform,
            error: configError instanceof Error ? configError.message : String(configError)
          });
          // Don't fail the request if device config upsert fails (already logged critical error)
        }
      } else {
        console.log(`[DeviceConfig] Skipping device configuration upsert - incomplete parsed data (make: ${parsedUA.make || 'null'}, model: ${parsedUA.model || 'null'}, browserVersion: ${parsedUA.browserVersion || 'null'}, osVersion: ${parsedUA.osVersion || 'null'})`);
      }
      
      // Return the tracked device type (with ID for transparent canvas check)
      res.json(trackedDevice);
    } catch (error) {
      console.error("Error tracking device:", error);
      
      // Handle unique constraint violations gracefully (race condition during backfill)
      if (error instanceof Error && error.message.includes('unique constraint')) {
        return res.status(409).json({ 
          error: "Device type conflict - retry",
          details: "Concurrent device registration detected. Please retry the request.",
          retryable: true
        });
      }
      
      res.status(400).json({ 
        error: "Invalid device data",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get all tracked devices
  app.get("/api/devices", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const devices = await storage.getAllDevices(limit);
      res.json({ devices, count: devices.length });
    } catch (error) {
      console.error("Error fetching devices:", error);
      res.status(500).json({ 
        error: "Failed to fetch devices",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get device info by user agent
  app.get("/api/devices/:userAgent", async (req, res) => {
    try {
      const userAgent = decodeURIComponent(req.params.userAgent);
      const device = await storage.getDeviceInfo(userAgent);
      
      if (!device) {
        return res.status(404).json({ error: "Device not found" });
      }
      
      res.json(device);
    } catch (error) {
      console.error("Error fetching device:", error);
      res.status(500).json({ 
        error: "Failed to fetch device data",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Update device instructions
  app.patch("/api/devices/:userAgent/instructions", async (req, res) => {
    try {
      const userAgent = decodeURIComponent(req.params.userAgent);
      const { instructionText } = req.body;
      
      // Allow empty string or null to clear instructions
      if (instructionText === undefined) {
        return res.status(400).json({ error: "instructionText field is required (can be empty string or null to clear)" });
      }
      
      const device = await storage.updateDeviceInstructions(userAgent, instructionText);
      
      if (!device) {
        return res.status(404).json({ error: "Device not found" });
      }
      
      res.json(device);
    } catch (error) {
      console.error("Error updating device instructions:", error);
      res.status(500).json({ 
        error: "Failed to update device instructions",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Delete device type by ID
  app.delete("/api/device-types/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id, 10);
      
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid device type ID" });
      }
      
      const deleted = await storage.deleteDeviceType(id);
      
      if (!deleted) {
        return res.status(404).json({ error: "Device type not found" });
      }
      
      res.json({ success: true, message: "Device type deleted successfully" });
    } catch (error) {
      console.error("Error deleting device type:", error);
      res.status(500).json({ 
        error: "Failed to delete device type",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Individual Device tracking endpoints
  
  // Get all individual devices
  app.get("/api/individual-devices", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const devices = await storage.getAllIndividualDevices(limit);
      res.json({ devices, count: devices.length });
    } catch (error) {
      console.error("Error fetching individual devices:", error);
      res.status(500).json({ 
        error: "Failed to fetch individual devices",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get individual device by fingerprint hash
  app.get("/api/individual-devices/:fingerprintHash", async (req, res) => {
    try {
      const { fingerprintHash } = req.params;
      const device = await storage.getIndividualDevice(fingerprintHash);
      
      if (!device) {
        return res.status(404).json({ error: "Individual device not found" });
      }
      
      res.json(device);
    } catch (error) {
      console.error("Error fetching individual device:", error);
      res.status(500).json({ 
        error: "Failed to fetch individual device data",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get device history by device ID with change highlighting
  app.get("/api/individual-devices/:deviceId/history", async (req, res) => {
    try {
      const deviceId = parseInt(req.params.deviceId);
      const limit = parseInt(req.query.limit as string) || 100;
      
      if (isNaN(deviceId)) {
        return res.status(400).json({ error: "Invalid device ID" });
      }
      
      // History is returned newest-first (DESC order by recordedAt)
      const history = await storage.getDeviceHistory(deviceId, limit);
      
      // Add change comparisons between consecutive records
      // history[0] = newest, history[n-1] = oldest
      const historyWithChanges = history.map((record, index) => {
        if (index === history.length - 1) {
          // Oldest record, no previous state to compare against
          return { ...record, changes: null };
        }
        
        // Previous record in time (next in array since we're DESC ordered)
        const previousRecord = history[index + 1];
        const changes: Record<string, { old: any; new: any }> = {};
        
        // Compare all tracked fields
        const fieldsToCompare = [
          'deviceTypeId', 'stableFingerprintHash', 'deviceTypeFingerprintHash',
          'browserName', 'browserVersion',
          'operatingSystem', 'osKernel', 'cpuArchitecture',
          'individualFingerprint', 'cameraCapabilities', 'optimalConstraints',
          'rawWebRtcResponse', 'permissionFreeSnapshot',
          'cameraCount', 'rejectedCamerasCount',
          'currentToken', 'currentIpAddress', 'ipCity', 'ipRegion', 'ipCountry',
          'riskScore', 'isFlagged', 'flagReason',
          'cameraDeviceIds', 'cameraEnumeratedIds', 'ipAddressesSeen',
          'scanCount'
        ];
        
        for (const field of fieldsToCompare) {
          const oldValue = (previousRecord as any)[field];
          const newValue = (record as any)[field];
          
          // Compare using JSON to handle objects and arrays
          if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
            changes[field] = { old: oldValue, new: newValue };
          }
        }
        
        // Only attach changes if there are actual differences
        return { 
          ...record, 
          changes: Object.keys(changes).length > 0 ? changes : null 
        };
      });
      
      res.json({ history: historyWithChanges, count: history.length });
    } catch (error) {
      console.error("Error fetching device history:", error);
      res.status(500).json({ 
        error: "Failed to fetch device history",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get cameras for an individual device (normalized data from device_cameras table)
  app.get("/api/individual-devices/:deviceId/cameras", async (req, res) => {
    try {
      const deviceId = parseInt(req.params.deviceId);
      
      if (isNaN(deviceId)) {
        return res.status(400).json({ error: "Invalid device ID" });
      }
      
      const cameras = await storage.getDeviceCameras(deviceId);
      res.json({ cameras, count: cameras.length });
    } catch (error) {
      console.error("Error fetching device cameras:", error);
      res.status(500).json({ 
        error: "Failed to fetch device cameras",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Backfill individual devices from historical scans
  app.post("/api/individual-devices/backfill", async (req, res) => {
    try {
      console.log("[Backfill] Starting individual device backfill from historical scans...");
      
      const allScans = await storage.getAllScans(1000);
      const results = {
        totalScans: allScans.length,
        processed: 0,
        devicesCreated: 0,
        scansUpdated: 0,
        skipped: 0,
        linkageFailures: 0,
        errors: 0,
        failedScans: [] as string[],
      };
      
      for (const scan of allScans) {
        try {
          results.processed++;
          
          // Skip if already has individualDeviceId
          if (scan.individualDeviceId) {
            results.skipped++;
            continue;
          }
          
          // Generate fingerprint hash
          const fingerprintHash = generateIndividualDeviceFingerprintHash(scan);
          
          if (!fingerprintHash) {
            results.skipped++;
            console.log(`[Backfill] Skipped scan ${scan.scanId} - insufficient telemetry`);
            continue;
          }
          
          // Extract camera identifiers
          const cameraDeviceIds: string[] = [];
          
          if (scan.cameraFingerprints && Array.isArray(scan.cameraFingerprints)) {
            for (const cam of scan.cameraFingerprints as any[]) {
              if (cam.deviceId) cameraDeviceIds.push(cam.deviceId);
            }
          }
          
          // Check if device already exists
          const existingDevice = await storage.getIndividualDevice(fingerprintHash);
          const isNewDevice = !existingDevice;
          
          // Upsert individual device
          const currentIp = scan.ipAddress || scan.serverIp || undefined;
          const individualDevice = await storage.upsertIndividualDevice({
            deviceFingerprintHash: fingerprintHash,
            individualFingerprint: {
              userAgent: scan.userAgent,
              webglRenderer: scan.webglRenderer,
              webglVendor: scan.webglVendor,
              hardwareConcurrency: scan.hardwareConcurrency,
              maxTouchPoints: scan.maxTouchPoints,
              cameraDeviceIds,
            },
            cameraDeviceIds,
            cameraEnumeratedIds: [], // Not available in backfill
            cameraCount: cameraDeviceIds.length,
            rejectedCamerasCount: 0, // Not available in backfill
            currentIpAddress: currentIp,
            ipAddressesSeen: currentIp ? [currentIp] : [],
            riskScore: 0,
            isFlagged: false,
          });
          
          if (isNewDevice) {
            results.devicesCreated++;
          }
          
          // Update scan with device ID and validate linkage
          const linkedScan = await storage.updateScan(scan.scanId, { individualDeviceId: individualDevice.id });
          
          if (!linkedScan) {
            results.linkageFailures++;
            results.failedScans.push(scan.scanId);
            console.error(`[Backfill] Failed to link scan ${scan.scanId} to device ${individualDevice.id}`);
          } else {
            results.scansUpdated++;
          }
          
          if (results.processed % 10 === 0) {
            console.log(`[Backfill] Progress: ${results.processed}/${results.totalScans} scans processed`);
          }
        } catch (scanError) {
          results.errors++;
          results.failedScans.push(scan.scanId);
          console.error(`[Backfill] Error processing scan ${scan.scanId}:`, scanError);
        }
      }
      
      console.log("[Backfill] Complete:", results);
      
      // Return error status if any failures occurred
      const hasFailures = results.linkageFailures > 0 || results.errors > 0;
      
      if (hasFailures) {
        return res.status(500).json({ 
          success: false,
          error: `Backfill failed with ${results.linkageFailures} linkage failures and ${results.errors} errors`,
          results,
          failedScans: results.failedScans
        });
      }
      
      res.json({ 
        success: true, 
        results,
        message: "Backfill completed successfully"
      });
    } catch (error) {
      console.error("[Backfill] Fatal error:", error);
      res.status(500).json({ 
        error: "Backfill failed",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Backfill common names for existing device types and configurations
  app.post("/api/device-types/backfill-common-names", async (req, res) => {
    try {
      console.log("[Backfill Common Names] Starting backfill of common names...");
      
      const results = {
        deviceTypesUpdated: 0,
        deviceConfigsUpdated: 0,
        errors: 0,
      };
      
      // Get all device types
      const deviceTypes = await storage.getAllDeviceTypes(1000);
      
      for (const deviceType of deviceTypes) {
        try {
          // Parse to get common name
          const commonName = getCommonName(deviceType.make || '', deviceType.model || '');
          
          // Only update if we found a common name and it's not already set
          if (commonName && !deviceType.commonName) {
            // Upsert with commonName field (all other fields remain unchanged)
            await storage.upsertDeviceType({
              userAgent: deviceType.userAgent,
              deviceType: deviceType.deviceType,
              platform: deviceType.platform,
              osVersion: deviceType.osVersion,
              make: deviceType.make,
              model: deviceType.model,
              commonName, // Add common name
              browserName: deviceType.browserName,
              browserVersion: deviceType.browserVersion,
              deviceTypeFingerprintHash: deviceType.deviceTypeFingerprintHash,
              cameraCount: deviceType.cameraCount,
              deviceTypeFingerprint: deviceType.deviceTypeFingerprint,
              cameraCapabilities: deviceType.cameraCapabilities,
              optimalConstraints: deviceType.optimalConstraints,
              instructionText: deviceType.instructionText,
            });
            
            results.deviceTypesUpdated++;
            console.log(`[Backfill] Updated device type ${deviceType.id}: ${deviceType.make} ${deviceType.model} → ${commonName}`);
          }
        } catch (error) {
          results.errors++;
          console.error(`[Backfill] Error updating device type ${deviceType.id}:`, error);
        }
      }
      
      // Get all device configurations
      const deviceConfigs = await storage.getAllDeviceConfigurations(1000);
      
      for (const config of deviceConfigs) {
        try {
          // Parse to get common name
          const commonName = getCommonName(config.make || '', config.model || '');
          
          // Only update if we found a common name and it's not already set
          if (commonName && !config.commonName) {
            await storage.updateDeviceConfiguration(config.id, { commonName });
            
            results.deviceConfigsUpdated++;
            console.log(`[Backfill] Updated device config ${config.id}: ${config.make} ${config.model} → ${commonName}`);
          }
        } catch (error) {
          results.errors++;
          console.error(`[Backfill] Error updating device config ${config.id}:`, error);
        }
      }
      
      console.log("[Backfill Common Names] Complete:", results);
      
      res.json({ 
        success: true, 
        results,
        message: "Backfill completed successfully"
      });
    } catch (error) {
      console.error("[Backfill Common Names] Fatal error:", error);
      res.status(500).json({ 
        error: "Backfill failed",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Repair orphaned individual devices (create missing device types)
  app.post("/api/individual-devices/repair-orphaned", async (req, res) => {
    try {
      console.log("[Repair] Starting repair of orphaned individual devices...");
      
      // Get all individual devices
      const allDevices = await storage.getAllIndividualDevices(1000);
      
      const results = {
        totalDevices: allDevices.length,
        processed: 0,
        deviceTypesCreated: 0,
        devicesLinked: 0,
        skipped: 0,
        errors: 0,
        failedDevices: [] as number[],
      };
      
      for (const device of allDevices) {
        try {
          results.processed++;
          
          // Skip if already has device_type_id
          if (device.deviceTypeId) {
            results.skipped++;
            continue;
          }
          
          // Skip if missing required data
          const fingerprint = device.individualFingerprint as any;
          if (!fingerprint || !fingerprint.userAgent) {
            results.skipped++;
            console.log(`[Repair] Skipped device ${device.id} - missing user agent`);
            continue;
          }
          
          const userAgent = fingerprint.userAgent;
          const clientHints = fingerprint.clientHints || null;
          const cameraCount = device.cameraDeviceIds?.length || 0;
          const hardwareConcurrency = fingerprint.hardwareConcurrency || null;
          const maxTouchPoints = fingerprint.maxTouchPoints || null;
          
          // Parse user agent with client hints
          const parsedUA = parseUserAgent(userAgent, clientHints);
          
          // Determine device type from platform
          let detectedDeviceType = 'Mobile'; // Default
          if (parsedUA.platform === 'Windows' || parsedUA.platform === 'macOS' || parsedUA.platform === 'Linux') {
            detectedDeviceType = 'Desktop';
          } else if (parsedUA.model?.includes('iPad') || fingerprint.webglRenderer?.includes('iPad')) {
            detectedDeviceType = 'Tablet';
          }
          
          // Generate device type fingerprint (matches frontend logic)
          const deviceTypeFingerprintHash = await generateDeviceTypeFingerprint({
            userAgent,
            cameraCount,
            hardwareConcurrency,
            maxTouchPoints,
          });
          
          // Check if device type already exists
          let deviceType = await storage.getDeviceTypeByFingerprint(deviceTypeFingerprintHash);
          
          if (!deviceType) {
            // Create new device type
            console.log(`[Repair] Creating device type for device ${device.id}: ${parsedUA.make} ${parsedUA.model}`);
            
            deviceType = await storage.upsertDeviceType({
              userAgent,
              deviceType: detectedDeviceType,
              platform: parsedUA.platform,
              osVersion: parsedUA.osVersion || undefined,
              // NEW: OS/Kernel/Architecture distinction
              operatingSystem: parsedUA.operatingSystem || undefined,
              osKernel: parsedUA.osKernel || undefined,
              cpuArchitecture: parsedUA.cpuArchitecture || undefined,
              make: parsedUA.make,
              model: parsedUA.model,
              commonName: parsedUA.commonName || undefined,
              browserName: device.browserName || parsedUA.browserName,
              browserVersion: device.browserVersion || parsedUA.browserVersion,
              deviceTypeFingerprint: {
                userAgent,
                cameraCount,
                hardwareConcurrency,
                maxTouchPoints,
              },
              deviceTypeFingerprintHash,
              cameraCount,
            });
            
            results.deviceTypesCreated++;
          }
          
          // Link device to device type by upserting with deviceTypeId and hash
          await storage.upsertIndividualDevice({
            deviceFingerprintHash: device.deviceFingerprintHash,
            individualFingerprint: device.individualFingerprint,
            cameraDeviceIds: device.cameraDeviceIds || [],
            cameraEnumeratedIds: device.cameraEnumeratedIds || [],
            cameraCount: device.cameraCount || 0,
            rejectedCamerasCount: device.rejectedCamerasCount || 0,
            deviceTypeId: deviceType.id,
            deviceTypeFingerprintHash,
            browserName: device.browserName,
            browserVersion: device.browserVersion,
            currentIpAddress: device.currentIpAddress,
            ipAddressesSeen: device.ipAddressesSeen || [],
            ipCity: device.ipCity,
            ipRegion: device.ipRegion,
            ipCountry: device.ipCountry,
            riskScore: device.riskScore || 0,
            isFlagged: device.isFlagged || false,
            flagReason: device.flagReason,
            cameraCapabilities: device.cameraCapabilities,
            optimalConstraints: device.optimalConstraints,
          });
          
          results.devicesLinked++;
          console.log(`[Repair] Linked device ${device.id} to device type ${deviceType.id}`);
          
          if (results.processed % 10 === 0) {
            console.log(`[Repair] Progress: ${results.processed}/${results.totalDevices} devices processed`);
          }
        } catch (deviceError) {
          results.errors++;
          results.failedDevices.push(device.id);
          console.error(`[Repair] Error processing device ${device.id}:`, deviceError);
        }
      }
      
      console.log("[Repair] Complete:", results);
      
      if (results.errors > 0) {
        return res.status(500).json({ 
          success: false,
          error: `Repair failed with ${results.errors} errors`,
          results,
          failedDevices: results.failedDevices
        });
      }
      
      res.json({ 
        success: true, 
        results,
        message: "Repair completed successfully"
      });
    } catch (error) {
      console.error("[Repair] Fatal error:", error);
      res.status(500).json({ 
        error: "Repair failed",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Delete individual device
  app.delete("/api/individual-devices/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid device ID" });
      }
      
      const success = await storage.deleteIndividualDevice(id);
      
      if (!success) {
        return res.status(404).json({ error: "Individual device not found" });
      }
      
      res.json({ success: true, message: "Individual device deleted successfully" });
    } catch (error) {
      console.error("Error deleting individual device:", error);
      res.status(500).json({ 
        error: "Failed to delete individual device",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get device config mapping data (raw logs + database values)
  // Returns data from the 2 most recent MOBILE device log entries:
  // 1. Permission Free log - collected before camera permissions
  // 2. Open Device Config log - collected during authentication with camera permissions
  app.get("/api/device-config-mapping", async (req, res) => {
    try {
      // Get all individual devices to find mobile devices with complete data
      const allDevices = await storage.getAllIndividualDevices(100);
      
      if (!allDevices || allDevices.length === 0) {
        return res.status(404).json({ error: "No devices found" });
      }
      
      // Find the most recent MOBILE device with permission free snapshot
      // Mobile devices have operating_system like "Android" or "iOS"
      const mobileDevice = allDevices.find(d => 
        (d.operatingSystem === 'Android' || d.operatingSystem === 'iOS') &&
        d.permissionFreeSnapshot !== null
      );
      
      // If no mobile device with permission free, try to find any device with it
      const deviceWithPermFree = mobileDevice || allDevices.find(d => d.permissionFreeSnapshot !== null);
      
      // Find the most recent mobile device with rawWebRtcResponse (Open Device Config data)
      const mobileDeviceWithOpenConfig = allDevices.find(d =>
        (d.operatingSystem === 'Android' || d.operatingSystem === 'iOS') &&
        d.rawWebRtcResponse !== null
      );
      
      // If no mobile device with open config, try to find any device with it
      const deviceWithOpenConfig = mobileDeviceWithOpenConfig || allDevices.find(d => d.rawWebRtcResponse !== null);
      
      // Get auth logs for the device with open config
      const authLogs = await storage.getRecentAuthenticationLogs(100);
      let authLogData = null;
      let authLogEntry = null;
      
      if (deviceWithOpenConfig) {
        authLogEntry = authLogs.find(log => log.individualDeviceId === deviceWithOpenConfig.id);
        
        if (authLogEntry?.rawLogMessage) {
          try {
            authLogData = JSON.parse(authLogEntry.rawLogMessage);
          } catch (e) {
            authLogData = { rawMessage: authLogEntry.rawLogMessage };
          }
        }
        
        // Add rawWebRtcResponse to the authLogData
        if (authLogData && deviceWithOpenConfig.rawWebRtcResponse) {
          authLogData.rawWebRtcResponse = deviceWithOpenConfig.rawWebRtcResponse;
        }
      }
      
      // Extract OS and model from permission free snapshot if not in device record
      const permFreeSnapshot = deviceWithPermFree?.permissionFreeSnapshot as any;
      const permFreeOS = deviceWithPermFree?.operatingSystem || 
        permFreeSnapshot?.computed?.deviceType || 
        permFreeSnapshot?.clientHints?.platform || null;
      const permFreeModel = deviceWithPermFree?.model || 
        permFreeSnapshot?.clientHints?.model || null;
      
      // Extract OS and model from open config device
      const openConfigSnapshot = deviceWithOpenConfig?.permissionFreeSnapshot as any;
      const openConfigOS = deviceWithOpenConfig?.operatingSystem || 
        openConfigSnapshot?.computed?.deviceType || 
        openConfigSnapshot?.clientHints?.platform || null;
      const openConfigModel = deviceWithOpenConfig?.model || 
        openConfigSnapshot?.clientHints?.model || null;
      
      res.json({
        // Permission Free data from mobile device (or fallback)
        permissionFreeSnapshot: deviceWithPermFree?.permissionFreeSnapshot || null,
        permissionFreeDeviceId: deviceWithPermFree?.id || null,
        permissionFreeDeviceOS: permFreeOS,
        permissionFreeDeviceModel: permFreeModel,
        
        // Open Device Config data from mobile device (or fallback)
        authenticationLog: authLogData ? JSON.stringify(authLogData) : null,
        openConfigDeviceId: deviceWithOpenConfig?.id || null,
        openConfigDeviceOS: openConfigOS,
        openConfigDeviceModel: openConfigModel,
        authLogTimestamp: authLogEntry?.timestamp || null,
        
        // Database values from the device with open config (most complete data)
        databaseValues: deviceWithOpenConfig || deviceWithPermFree || allDevices[0],
        rawWebRtcResponse: deviceWithOpenConfig?.rawWebRtcResponse || null,
      });
    } catch (error) {
      console.error("Error fetching device config mapping data:", error);
      res.status(500).json({ 
        error: "Failed to fetch device config mapping data",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Platform endpoints
  
  // Get all platforms with actual OS versions
  app.get("/api/platforms", async (req, res) => {
    try {
      const platforms = await storage.getAllPlatforms();
      
      // Enrich each platform with actual OS versions from tracked device types
      const enrichedPlatforms = await Promise.all(
        platforms.map(async (platform) => {
          const deviceTypes = await storage.getTrackedDeviceTypesByPlatformName(platform.name);
          
          // Get unique OS versions, filter out null/undefined, and sort
          const actualOsVersions = Array.from(
            new Set(
              deviceTypes
                .map(dt => dt.osVersion)
                .filter(v => v !== null && v !== undefined && v !== '')
            )
          ).sort();
          
          return {
            ...platform,
            actualOsVersions, // Array of actual specific OS versions seen
          };
        })
      );
      
      res.json({ platforms: enrichedPlatforms, count: enrichedPlatforms.length });
    } catch (error) {
      console.error("Error fetching platforms:", error);
      res.status(500).json({ 
        error: "Failed to fetch platforms",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Delete a platform
  app.delete("/api/platforms/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ error: "Invalid platform ID" });
      }

      const deleted = await storage.deletePlatform(id);
      if (deleted) {
        res.json({ success: true, message: "Platform deleted successfully" });
      } else {
        res.status(404).json({ error: "Platform not found" });
      }
    } catch (error) {
      console.error("Error deleting platform:", error);
      res.status(500).json({ 
        error: "Failed to delete platform",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get tracked device types for a platform
  app.get("/api/platforms/:name/device-types", async (req, res) => {
    try {
      const platformName = req.params.name;
      const deviceTypes = await storage.getTrackedDeviceTypesByPlatformName(platformName);
      res.json({ deviceTypes, count: deviceTypes.length });
    } catch (error) {
      console.error("Error fetching device types for platform:", error);
      res.status(500).json({ 
        error: "Failed to fetch device types",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Platform metadata with camera discovery strategies (shared constant)
  const PLATFORM_METADATA: Record<string, any> = {
    "iOS": {
      name: "iOS",
      displayName: "Apple iOS",
      discoveryStrategy: "getUserMedia() BEFORE enumerateDevices() to get proper camera labels. iOS Safari requires camera permission before device enumeration.",
      requiresPermissionFirst: true,
      prioritizeCamera0: false,
      defaultCameraFacing: "environment",
      cameraOrderingStrategy: "Use standard enumeration order. Back camera typically appears first.",
      expectedCameraLabelPattern: "Back Camera, Front Camera",
      platformNotes: "iOS Safari has strict privacy controls. Camera access requires user permission. WebKit-based browser.",
      webkitIssues: "WebKit getUserMedia() API may not properly initialize cameras without permission. Device Type 422 uses DynamSoft SDK to address initialization issues. Active autofocus re-triggering required for optimal focus.",
    },
    "Android": {
      name: "Android",
      displayName: "Google Android",
      discoveryStrategy: "Standard enumerateDevices() works reliably. Reorder camera list to prioritize 'Camera 0' (main rear camera).",
      requiresPermissionFirst: false,
      prioritizeCamera0: true,
      defaultCameraFacing: "environment",
      cameraOrderingStrategy: "Move 'Camera 0' to front of list as it's typically the main rear camera with best quality.",
      expectedCameraLabelPattern: "Camera 0, Camera 1, camera2 0 facing back",
      platformNotes: "Android Chrome provides reliable camera access. Multiple camera labels possible depending on manufacturer.",
      webkitIssues: null,
    },
    "Windows": {
      name: "Windows",
      displayName: "Microsoft Windows",
      discoveryStrategy: "Standard enumerateDevices() provides detailed camera labels. Usually includes manufacturer names.",
      requiresPermissionFirst: false,
      prioritizeCamera0: false,
      defaultCameraFacing: "user",
      cameraOrderingStrategy: "Use standard enumeration order. Built-in webcams typically appear first.",
      expectedCameraLabelPattern: "Integrated Camera, USB Camera, Logitech HD Pro Webcam",
      platformNotes: "Windows provides detailed device labels. Multiple cameras common (built-in + external).",
      webkitIssues: null,
    },
    "macOS": {
      name: "macOS",
      displayName: "Apple macOS",
      discoveryStrategy: "Standard enumerateDevices() works reliably. Safari and Chrome both provide good camera access.",
      requiresPermissionFirst: false,
      prioritizeCamera0: false,
      defaultCameraFacing: "user",
      cameraOrderingStrategy: "Use standard enumeration order. FaceTime cameras typically appear first.",
      expectedCameraLabelPattern: "FaceTime HD Camera, FaceTime Camera",
      platformNotes: "macOS Safari and Chrome provide reliable camera access. System permissions required.",
      webkitIssues: null,
    },
    "Linux": {
      name: "Linux",
      displayName: "Linux",
      discoveryStrategy: "Standard enumerateDevices() provides camera access. Device labels vary by distribution.",
      requiresPermissionFirst: false,
      prioritizeCamera0: false,
      defaultCameraFacing: "user",
      cameraOrderingStrategy: "Use standard enumeration order. Built-in webcams typically appear first.",
      expectedCameraLabelPattern: "Integrated Webcam, USB Camera, /dev/video0",
      platformNotes: "Linux camera support varies by distribution and hardware. Chrome/Firefox provide good WebRTC support.",
      webkitIssues: null,
    },
  };
  
  // Seed initial platform data
  app.post("/api/platforms/seed", async (req, res) => {
    try {
      const platformsData = Object.values(PLATFORM_METADATA);
      
      const createdPlatforms = [];
      for (const platformData of platformsData) {
        const existing = await storage.getPlatform(platformData.name);
        if (!existing) {
          const platform = await storage.createPlatform(platformData);
          createdPlatforms.push(platform);
        }
      }
      
      res.json({ 
        success: true, 
        created: createdPlatforms.length,
        message: `Seeded ${createdPlatforms.length} platforms` 
      });
    } catch (error) {
      console.error("Error seeding platforms:", error);
      res.status(500).json({ 
        error: "Failed to seed platforms",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Auto-update missing friendly names in platforms table
  app.post("/api/platforms/auto-update-names", async (req, res) => {
    try {
      const allPlatforms = await storage.getAllPlatforms();
      let updated = 0;
      let skipped = 0;
      let failed = 0;
      const results: Array<{ id: number; model: string; friendlyName: string }> = [];
      
      for (const platform of allPlatforms) {
        // Skip if already has friendly name
        if (platform.deviceModelFriendly && platform.deviceModelFriendly.trim() !== '') {
          skipped++;
          continue;
        }
        
        // Try to get friendly name using our mapping
        const friendlyName = getCommonName(platform.deviceMake, platform.deviceModel);
        
        if (friendlyName && friendlyName.trim() !== '') {
          try {
            // Update platform with friendly name via storage layer
            await storage.updatePlatform(platform.id, {
              deviceModelFriendly: friendlyName
            });
            
            updated++;
            results.push({
              id: platform.id,
              model: platform.deviceModel,
              friendlyName: friendlyName
            });
          } catch (error) {
            console.error(`Failed to update platform ${platform.id}:`, error);
            failed++;
          }
        } else {
          skipped++;
        }
      }
      
      res.json({
        success: true,
        total: allPlatforms.length,
        updated,
        skipped,
        failed,
        results
      });
    } catch (error) {
      console.error("Error auto-updating platform names:", error);
      res.status(500).json({
        error: "Failed to auto-update platform names",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Device Configuration endpoints
  
  // Get all device configurations
  app.get("/api/device-configurations", async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : undefined;
      const platformId = req.query.platformId ? parseInt(req.query.platformId as string) : undefined;
      
      let configurations;
      if (platformId) {
        configurations = await storage.getDeviceConfigurationsByPlatform(platformId);
      } else {
        configurations = await storage.getAllDeviceConfigurations(limit);
      }
      
      res.json({ configurations, count: configurations.length });
    } catch (error) {
      console.error("Error fetching device configurations:", error);
      res.status(500).json({ 
        error: "Failed to fetch device configurations",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Get device configuration by ID
  app.get("/api/device-configurations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const configuration = await storage.getDeviceConfiguration(id);
      
      if (!configuration) {
        return res.status(404).json({ error: "Device configuration not found" });
      }
      
      res.json(configuration);
    } catch (error) {
      console.error("Error fetching device configuration:", error);
      res.status(500).json({ 
        error: "Failed to fetch device configuration",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Create or update device configuration (upsert)
  app.post("/api/device-configurations", async (req, res) => {
    try {
      const configuration = await storage.upsertDeviceConfiguration(req.body);
      res.json(configuration);
    } catch (error) {
      console.error("Error upserting device configuration:", error);
      res.status(500).json({ 
        error: "Failed to save device configuration",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Update specific device configuration
  app.patch("/api/device-configurations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const configuration = await storage.updateDeviceConfiguration(id, req.body);
      
      if (!configuration) {
        return res.status(404).json({ error: "Device configuration not found" });
      }
      
      res.json(configuration);
    } catch (error) {
      console.error("Error updating device configuration:", error);
      res.status(500).json({ 
        error: "Failed to update device configuration",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Get active session for a device configuration (for test isolation)
  app.get("/api/device-configurations/:id/active-session", async (req, res) => {
    try {
      const deviceConfigId = parseInt(req.params.id);
      const session = await storage.getActiveSession(deviceConfigId);
      
      if (!session) {
        return res.json({ session: null });
      }
      
      res.json({ session });
    } catch (error) {
      console.error("Error fetching active session:", error);
      res.status(500).json({ 
        error: "Failed to fetch active session",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Delete device configuration
  app.delete("/api/device-configurations/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const deleted = await storage.deleteDeviceConfiguration(id);
      
      if (!deleted) {
        return res.status(404).json({ error: "Device configuration not found" });
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error("Error deleting device configuration:", error);
      res.status(500).json({ 
        error: "Failed to delete device configuration",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Baseline Test Device endpoints
  
  // Get current baseline test device
  app.get("/api/baseline-device", async (req, res) => {
    try {
      const baseline = await storage.getBaselineTestDevice();
      
      if (!baseline) {
        return res.json({ baseline: null, platform: null });
      }
      
      // Fetch the full platform details
      const platform = await storage.getPlatformById(baseline.platformId);
      
      res.json({ 
        baseline, 
        platform 
      });
    } catch (error) {
      console.error("Error fetching baseline test device:", error);
      res.status(500).json({ 
        error: "Failed to fetch baseline test device",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Set baseline test device
  app.post("/api/baseline-device", async (req, res) => {
    try {
      const { platformId } = req.body;
      
      if (!platformId) {
        return res.status(400).json({ error: "platformId is required" });
      }
      
      // Verify platform exists
      const platform = await storage.getPlatformById(platformId);
      if (!platform) {
        return res.status(404).json({ error: "Platform not found" });
      }
      
      const baseline = await storage.setBaselineTestDevice(platformId);
      
      res.json({ 
        success: true,
        baseline,
        platform
      });
    } catch (error) {
      console.error("Error setting baseline test device:", error);
      res.status(500).json({ 
        error: "Failed to set baseline test device",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Clear baseline test device (detection mode)
  app.delete("/api/baseline-device", async (req, res) => {
    try {
      await storage.clearBaselineTestDevice();
      
      res.json({ 
        success: true,
        message: "Baseline cleared - detection mode active"
      });
    } catch (error) {
      console.error("Error clearing baseline test device:", error);
      res.status(500).json({ 
        error: "Failed to clear baseline test device",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Save detected platform as baseline
  app.post("/api/baseline-device/save-current", async (req, res) => {
    try {
      const { deviceInfo } = req.body;
      
      if (!deviceInfo || !deviceInfo.platform) {
        return res.status(400).json({ error: "deviceInfo with platform is required" });
      }

      // Look up platform by name to get platformId
      const platform = await storage.getPlatform(deviceInfo.platform);
      
      if (!platform) {
        return res.status(400).json({ 
          error: `Platform "${deviceInfo.platform}" not found in platform catalog. Please register this platform first.`,
          platform: deviceInfo.platform
        });
      }

      // Set platform as baseline
      const baseline = await storage.setBaselineTestDevice(platform.id);
      
      console.log(`[Baseline] Saved detected platform as baseline: ${platform.name} (Platform ID: ${platform.id})`);
      
      res.json({ 
        success: true,
        baseline,
        platform
      });
    } catch (error) {
      console.error("Error saving detected device as baseline:", error);
      res.status(500).json({ 
        error: "Failed to save detected device as baseline",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });
  
  // Backfill device configurations from tracked device types
  app.post("/api/device-configurations/backfill", async (req, res) => {
    try {
      const deviceTypes = await storage.getAllDeviceTypes();
      const platforms = await storage.getAllPlatforms();
      
      let created = 0;
      let updated = 0;
      let errors = 0;
      
      for (const deviceType of deviceTypes) {
        try {
          // Parse user agent to get make, model, browser info
          const parsedUA = parseUserAgent(deviceType.userAgent);
          
          // Find matching platform
          const platform = platforms.find(p => p.name === parsedUA.platform);
          
          // Create/update device configuration
          const config = await storage.upsertDeviceConfiguration({
            make: parsedUA.make,
            model: parsedUA.model,
            commonName: parsedUA.commonName || undefined,
            platform: parsedUA.platform,
            browserVersion: parsedUA.browserVersion,
            osVersion: parsedUA.osVersion || deviceType.osVersion || 'Unknown',
            platformId: platform?.id || null,
            browserName: parsedUA.browserName,
            needsManualReview: parsedUA.needsManualReview,
            optimalConstraints: deviceType.optimalConstraints || null,
            instructionText: deviceType.instructionText || null,
          });
          
          // Check if this was a new record or an update
          const existing = await storage.getDeviceConfigurationByComposite(
            parsedUA.make,
            parsedUA.model,
            parsedUA.platform,
            parsedUA.browserVersion,
            parsedUA.osVersion || deviceType.osVersion || 'Unknown'
          );
          
          if (existing && existing.id === config.id) {
            updated++;
          } else {
            created++;
          }
        } catch (error) {
          console.error(`Error backfilling device type ${deviceType.id}:`, error);
          errors++;
        }
      }
      
      res.json({ 
        success: true,
        created,
        updated,
        errors,
        total: deviceTypes.length,
        message: `Backfill complete: ${created} created, ${updated} updated, ${errors} errors out of ${deviceTypes.length} device types`
      });
    } catch (error) {
      console.error("Error backfilling device configurations:", error);
      res.status(500).json({ 
        error: "Failed to backfill device configurations",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Fraud detection endpoints
  
  // Get fraud analysis for all scans
  app.get("/api/fraud-analysis", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const offset = parseInt(req.query.offset as string) || 0;
      
      const scans = await storage.getAllScans(limit, offset);
      const analyses = analyzeScans(scans);
      
      const highRiskCount = analyses.filter(a => a.isHighRisk).length;
      const totalFlags = analyses.reduce((sum, a) => sum + a.flags.length, 0);
      const avgRiskScore = analyses.length > 0 
        ? analyses.reduce((sum, a) => sum + a.riskScore, 0) / analyses.length 
        : 0;
      
      res.json({ 
        analyses,
        summary: {
          totalScans: analyses.length,
          highRiskScans: highRiskCount,
          totalFlags,
          averageRiskScore: Math.round(avgRiskScore),
        }
      });
    } catch (error) {
      console.error("Error analyzing scans for fraud:", error);
      res.status(500).json({ 
        error: "Failed to analyze scans",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get fraud analysis for a specific scan
  app.get("/api/fraud-analysis/:scanId", async (req, res) => {
    try {
      const { scanId } = req.params;
      const scan = await storage.getScan(scanId);
      
      if (!scan) {
        return res.status(404).json({ error: "Scan not found" });
      }
      
      const analyses = analyzeScans([scan]);
      const analysis = analyses[0];
      
      res.json(analysis);
    } catch (error) {
      console.error("Error analyzing scan for fraud:", error);
      res.status(500).json({ 
        error: "Failed to analyze scan",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get device fingerprint grouping
  app.get("/api/fraud-analysis/fingerprints", async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const scans = await storage.getAllScans(limit, 0);
      const groups = groupByDeviceFingerprint(scans);
      
      res.json({ 
        groups,
        summary: {
          totalDevices: groups.length,
          devicesWithInconsistencies: groups.filter(g => g.hasInconsistencies).length,
        }
      });
    } catch (error) {
      console.error("Error grouping by device fingerprint:", error);
      res.status(500).json({ 
        error: "Failed to group devices",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // OCR endpoint for payment cards using Gemini
  app.post("/api/ocr/card", async (req, res) => {
    if (!isGeminiConfigured()) {
      return res.status(503).json({ 
        error: "OCR service is not configured",
        details: "Gemini integration is not set up. Please configure AI_INTEGRATIONS_GEMINI_BASE_URL and AI_INTEGRATIONS_GEMINI_API_KEY."
      });
    }

    try {
      const { imageDataUrl } = req.body;
      
      if (!imageDataUrl) {
        return res.status(400).json({ error: "Image data URL is required" });
      }

      // Extract base64 data from data URL
      const base64Data = imageDataUrl.split(',')[1];
      const mimeType = imageDataUrl.match(/data:(.*?);/)?.[1] || "image/jpeg";

      const response = await gemini.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [{
          role: "user",
          parts: [
            { 
              text: "Extract the following information from this payment card:\n1. Card Number (all digits)\n2. Expiration Date (MM/YY format)\n3. Cardholder Name\n\nProvide the information in a clear, structured format. Only include information that is clearly visible on the card." 
            },
            { 
              inlineData: { 
                mimeType, 
                data: base64Data 
              } 
            }
          ]
        }]
      });

      const extractedText = response.text || "";
      
      res.json({ text: extractedText });
    } catch (error) {
      console.error("OCR Card error:", error);
      res.status(500).json({ 
        error: "Failed to extract card information",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Get current device's individualDeviceId by fingerprint
  app.post("/api/current-device", async (req, res) => {
    try {
      const fingerprintHash = req.body.fingerprintHash;
      
      if (!fingerprintHash) {
        return res.status(400).json({ error: "Fingerprint hash required" });
      }
      
      const device = await storage.getIndividualDevice(fingerprintHash);
      
      if (!device) {
        return res.json({ individualDeviceId: null });
      }
      
      res.json({ individualDeviceId: device.id });
    } catch (error) {
      console.error("Error getting current device:", error);
      res.status(500).json({ 
        error: "Failed to get device",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Device authentication endpoint - creates/verifies device and returns encrypted token
  app.post("/api/device/authenticate", async (req, res) => {
    try {
      const { 
        deviceFingerprintHash,
        stableFingerprintHash,
        deviceTypeFingerprint,
        individualFingerprint,
        deviceTypeData,
        deviceType,
        cameraDeviceIds,
        cameraGroupIds,
        userAgent,
        cameraCount,
        hardwareConcurrency,
        maxTouchPoints,
        clientHints
      } = req.body;
      
      if (!deviceFingerprintHash) {
        return res.status(400).json({ error: "Device fingerprint hash required" });
      }
      
      // Get client IP address
      const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress || '';
      const currentIp = Array.isArray(ipAddress) ? ipAddress[0] : ipAddress.split(',')[0].trim();
      
      // Parse User Agent with Client Hints for real device information
      const parsedUA = parseUserAgent(userAgent, clientHints || null);
      
      // NOTE: We do NOT create device type here because camera capabilities will be sent later
      // which regenerates the fingerprint. Device type creation happens in /api/devices endpoint
      // after camera capabilities are collected, ensuring we only create ONE device type entry
      // with complete data (including camera capabilities and optimal constraints).
      
      // Check if individual device exists
      // Priority: stable fingerprint (permission-stable) > full fingerprint (includes camera IDs)
      let existingDevice: any = null;
      let lookupMethod: string = 'none';
      
      if (stableFingerprintHash) {
        existingDevice = await storage.getIndividualDeviceByStableFingerprint(stableFingerprintHash);
        if (existingDevice) {
          lookupMethod = 'stable';
          console.log(`[Auth] Found device ${existingDevice.id} by stable fingerprint (${stableFingerprintHash.substring(0, 12)}...)`);
          
          // Update full fingerprint hash if it changed (camera permissions changed)
          if (existingDevice.deviceFingerprintHash !== deviceFingerprintHash) {
            console.log(`[Auth] Updating full fingerprint for device ${existingDevice.id} (${existingDevice.deviceFingerprintHash?.substring(0, 12)}... → ${deviceFingerprintHash.substring(0, 12)}...)`);
          }
        }
      }
      
      // Fall back to full fingerprint lookup if stable lookup failed (backward compatibility)
      if (!existingDevice) {
        existingDevice = await storage.getIndividualDevice(deviceFingerprintHash);
        if (existingDevice) {
          lookupMethod = 'full';
          console.log(`[Auth] Found device ${existingDevice.id} by full fingerprint (${deviceFingerprintHash.substring(0, 12)}...)`);
        }
      }
      
      if (!existingDevice) {
        console.log(`[Auth] No existing device found (new device)`);
      }
      
      // ALWAYS recompute device type fingerprint using latest Client Hints
      // DO NOT preserve old hash to ensure OS version and model are always included
      // This prevents devices with different OS/model from sharing the same device type
      const deviceTypeFingerprintHash = await generateDeviceTypeFingerprint({
        userAgent,
        cameraCount,
        hardwareConcurrency,
        maxTouchPoints,
        osVersion: parsedUA.osVersion || undefined,
        deviceModel: parsedUA.model || undefined,
      });
      
      if (existingDevice) {
        console.log(`[Auth] Recomputed device type fingerprint for existing device ${existingDevice.id}`);
      } else {
        console.log(`[Auth] Generated device type fingerprint for new device`);
      }
      
      // Try to find existing device type by looking up the individual device's device type
      let deviceTypeId: number | undefined = existingDevice?.deviceTypeId || undefined;
      
      let isNewDevice = false;
      let dataVerified = true;
      let changedFields: string[] = [];
      
      if (existingDevice) {
        // Verify existing device data matches current data
        if (existingDevice.deviceTypeId !== deviceTypeId) {
          changedFields.push('deviceType');
          dataVerified = false;
        }
        
        // Check camera IDs
        const existingCameraIds = new Set(existingDevice.cameraDeviceIds);
        const newCameraIds = new Set(cameraDeviceIds || []);
        const existingArray = Array.from(existingCameraIds);
        if (existingCameraIds.size !== newCameraIds.size || 
            !existingArray.every(id => newCameraIds.has(id))) {
          changedFields.push('cameraDeviceIds');
          dataVerified = false;
        }
      } else {
        isNewDevice = true;
      }
      
      // Ensure SESSION_SECRET is set (security requirement)
      const encryptionKey = process.env.SESSION_SECRET;
      if (!encryptionKey || encryptionKey === 'default-secret-key-change-me') {
        console.error("CRITICAL: SESSION_SECRET not set or using default value");
        return res.status(500).json({ error: "Server configuration error - contact administrator" });
      }
      
      // Token reuse: Use existing token for returning devices, only generate new token for new devices
      let token: string = '';
      let tokenTimestamp: number = Date.now();
      let shouldReuseToken = false;
      
      if (existingDevice && existingDevice.currentToken) {
        // Check if existing token has correct device ID by decrypting it
        try {
          // Decrypt token to verify it has the correct device ID
          const parts = existingDevice.currentToken.split(':');
          if (parts.length === 3) {
            const [ivBase64, encryptedBase64] = parts;
            const key = createHash('sha256').update(encryptionKey).digest();
            const iv = Buffer.from(ivBase64, 'base64');
            const encryptedBuffer = Buffer.from(encryptedBase64, 'base64');
            const decipher = createDecipheriv('aes-256-cbc', key, iv);
            let decrypted = decipher.update(encryptedBuffer);
            decrypted = Buffer.concat([decrypted, decipher.final()]);
            const decryptedToken = JSON.parse(decrypted.toString('utf8'));
            
            if (decryptedToken.deviceId === existingDevice.id) {
              // Token has correct device ID - safe to reuse
              token = existingDevice.currentToken;
              tokenTimestamp = existingDevice.tokenCreatedAt?.getTime() || Date.now();
              shouldReuseToken = true;
              console.log(`[Auth] Reusing existing token for device ${existingDevice.id}`);
            } else {
              console.log(`[Auth] Token has stale device ID (${decryptedToken.deviceId} vs ${existingDevice.id}), generating new token`);
            }
          } else {
            console.warn(`[Auth] Token format invalid for device ${existingDevice.id}, generating new token`);
          }
        } catch (decryptError) {
          console.warn(`[Auth] Failed to decrypt existing token for device ${existingDevice.id}, generating new token`);
        }
      }
      
      if (!shouldReuseToken) {
        // Generate NEW encrypted token with HMAC signature for new devices
        const key = createHash('sha256').update(encryptionKey).digest();
        const iv = randomBytes(16);
        
        tokenTimestamp = Date.now();
        const tokenData = JSON.stringify({
          deviceId: existingDevice?.id || 0, // Placeholder for new devices
          fingerprintHash: deviceFingerprintHash,
          timestamp: tokenTimestamp,
        });
        
        const cipher = createCipheriv('aes-256-cbc', key, iv);
        let encrypted = cipher.update(tokenData, 'utf8', 'hex');
        encrypted += cipher.final('hex');
        
        // Create HMAC signature of encrypted data
        const hmac = createHmac('sha256', encryptionKey);
        const payload = `${iv.toString('base64')}:${Buffer.from(encrypted, 'hex').toString('base64')}`;
        hmac.update(payload);
        const signature = hmac.digest('base64');
        
        // Token format (URL-safe base64): iv:encrypted:signature
        // Use base64 to avoid delimiter issues with cookie parsing
        token = `${payload}:${signature}`;
        console.log(`[Auth] Generated new token for ${isNewDevice ? 'new' : 'existing'} device`);
      }
      
      // Fetch IP geolocation data (only if successful to preserve existing data)
      const geolocation = await getIpGeolocation(currentIp);
      if (geolocation) {
        console.log(`[Auth] Fetched geolocation for ${currentIp}:`, geolocation);
      }
      
      // Use parsed platform (Android, iOS, etc.) instead of raw platform string
      const detectedPlatform = (parsedUA.platform && parsedUA.platform !== 'Unknown') 
        ? parsedUA.platform 
        : 'Unknown';
      
      // Determine actual device form factor (mobile, tablet, desktop)
      // Use platform detection and UA hints to classify devices
      let deviceFormFactor = 'desktop'; // default
      if (maxTouchPoints && maxTouchPoints > 0) {
        // Touch-enabled device - likely mobile or tablet
        if (/tablet|ipad/i.test(userAgent || '')) {
          // Explicit tablet in UA (iPad, Android tablets)
          deviceFormFactor = 'tablet';
        } else if (/mobile/i.test(userAgent || '')) {
          // Explicit mobile in UA
          deviceFormFactor = 'mobile';
        } else if (/android/i.test(userAgent || '')) {
          // Android without "Mobile" or "Tablet" in UA (Chrome 10+ reduced UA, foldables)
          // Default to mobile - Android tablets explicitly include "Tablet" in UA
          deviceFormFactor = 'mobile';
        } else if (/iphone/i.test(userAgent || '')) {
          // iPhone without "Mobile" (shouldn't happen, but handle it)
          deviceFormFactor = 'mobile';
        } else {
          // Other touch devices (Windows tablets, etc.) - use touch points as signal
          deviceFormFactor = maxTouchPoints >= 5 ? 'tablet' : 'mobile';
        }
      } else {
        // No touch points - likely desktop
        deviceFormFactor = 'desktop';
      }
      
      // Log parsed device information for testing validation (will be added to remoteLogs after device creation)
      const authLogMessage = `[Auth] Device parsed: Browser ${parsedUA.browserName || 'Unknown'} ${parsedUA.browserVersion || ''}, Platform ${detectedPlatform || 'Unknown'}, Model ${parsedUA.model || 'Unknown'}, Type ${deviceFormFactor}`;
      console.log(authLogMessage);
      
      // CRITICAL: If we found device by stable fingerprint, use its EXISTING deviceFingerprintHash
      // to trigger the conflict update mechanism. This prevents duplicate devices when camera
      // permissions change the full fingerprint hash.
      const upsertFingerprintHash = (lookupMethod === 'stable' && existingDevice) 
        ? existingDevice.deviceFingerprintHash  // Use existing hash to trigger conflict update
        : deviceFingerprintHash;                // New device - use new hash
      
      const authFingerprintChanged = lookupMethod === 'stable' && existingDevice && existingDevice.deviceFingerprintHash !== deviceFingerprintHash;
      
      // Create or update device with token and device type fingerprint for linking
      // Only include geolocation if successfully fetched to preserve existing location data
      const deviceData: any = {
        deviceFingerprintHash: upsertFingerprintHash,
        stableFingerprintHash: stableFingerprintHash || null,
        deviceTypeId,
        deviceTypeFingerprintHash,
        individualFingerprint,
        cameraDeviceIds: cameraDeviceIds || [],
        browserName: parsedUA.browserName,
        browserVersion: parsedUA.browserVersion,
        operatingSystem: detectedPlatform || null,
        osKernel: parsedUA.osKernel || null,
        cpuArchitecture: parsedUA.cpuArchitecture || null,
        currentIpAddress: currentIp,
        ipAddressesSeen: currentIp ? [currentIp] : [],
        currentToken: token,
        tokenCreatedAt: new Date(tokenTimestamp),
        riskScore: 0,
        isFlagged: false,
      };
      
      // Only add geolocation fields if we successfully fetched them with non-empty values
      // This preserves existing location data when API returns partial or empty results
      if (geolocation) {
        if (geolocation.city) deviceData.ipCity = geolocation.city;
        if (geolocation.region) deviceData.ipRegion = geolocation.region;
        if (geolocation.country) deviceData.ipCountry = geolocation.country;
      }
      
      const device = await storage.upsertIndividualDevice(deviceData);
      
      // Update the fingerprint hash if it changed (camera permissions changed)
      if (authFingerprintChanged && device) {
        await storage.updateIndividualDeviceFingerprintHash(device.id, deviceFingerprintHash);
        console.log(`[Auth] Updated fingerprint hash for device ${device.id}: ${upsertFingerprintHash.substring(0, 12)}... → ${deviceFingerprintHash.substring(0, 12)}...`);
      }
      
      // Create platform and device type if platform is known
      // Platform = Browser Type + Browser Version + Device Type + Device Model + OS Version
      // This ensures platforms and device types are populated even if user doesn't visit scanner pages
      // Uses upsert with ON CONFLICT handling to safely manage concurrent authentications
      if (detectedPlatform && detectedPlatform !== 'Unknown') {
        try {
          // Get base platform metadata (camera discovery strategies) if available
          const baseMetadata = PLATFORM_METADATA[detectedPlatform] || {
            name: detectedPlatform,
            displayName: detectedPlatform,
          };
          
          // Create full platform metadata with device-specific information
          // All required fields must have values (use "Unknown" as fallback)
          const platformMetadata = {
            ...baseMetadata,
            browserName: parsedUA.browserName || 'Unknown',
            browserVersion: parsedUA.browserVersion || 'Unknown',
            deviceType: deviceFormFactor || 'Unknown',
            deviceMake: parsedUA.make || 'Unknown',
            deviceModel: parsedUA.model || 'Unknown',
            deviceModelFriendly: parsedUA.commonName || null,
            osVersion: parsedUA.osVersion || 'Unknown',
          };
          
          // Upsert platform with full device metadata (safe for concurrent authentications)
          const platform = await storage.upsertPlatform(platformMetadata);
          console.log(`[Auth] Platform ${platform.name} ensured with device metadata (id: ${platform.id}, browser: ${parsedUA.browserName} ${parsedUA.browserVersion}, device: ${parsedUA.model})`);
          
          // Create/update device type with preliminary fingerprint
          if (parsedUA.make && parsedUA.model) {
            // Check if device type already exists to avoid inflating counter
            const existingDeviceType = deviceTypeFingerprintHash 
              ? await storage.getDeviceTypeByFingerprint(deviceTypeFingerprintHash)
              : null;
            const isNewDeviceType = !existingDeviceType;
            
            const trackedDevice = await storage.upsertDeviceType({
              userAgent: userAgent || '',
              deviceType: detectedPlatform || 'unknown',
              platform: detectedPlatform,
              osVersion: parsedUA.osVersion || undefined,
              make: parsedUA.make,
              model: parsedUA.model,
              commonName: parsedUA.commonName || undefined,
              browserName: parsedUA.browserName,
              browserVersion: parsedUA.browserVersion,
              deviceTypeFingerprintHash,
              cameraCount: cameraCount || undefined,
              cameraCapabilities: null,
              optimalConstraints: null,
            });
            
            console.log(`[Auth] ${isNewDeviceType ? 'Created' : 'Updated'} device type ${trackedDevice.id} for ${parsedUA.make} ${parsedUA.model}`);
            
            // Update device with device type ID
            if (trackedDevice.id !== deviceTypeId) {
              await storage.upsertIndividualDevice({
                ...deviceData,
                deviceTypeId: trackedDevice.id,
              });
            }
            
            // Only increment platform device type count for NEW device types
            if (isNewDeviceType) {
              await storage.incrementPlatformDeviceTypeCount(detectedPlatform);
              console.log(`[Auth] Incremented device type count for platform ${detectedPlatform}`);
            }
          }
        } catch (platformError) {
          console.error("[Auth] Failed to create platform/device type:", platformError);
          // Don't fail the request if platform creation fails
        }
      }
      
      // Save authentication log to database for persistent test validation
      // Store the device configuration data as JSON in rawLogMessage for the Config 0.0 Mapping view
      try {
        const authLogData = {
          browserName: parsedUA.browserName || null,
          browserVersion: parsedUA.browserVersion || null,
          individualFingerprint: individualFingerprint || null,
          userAgent: userAgent || null,
          permissionFreeSnapshot: null, // Set when Device Config 0.0 is collected
        };
        
        await storage.saveAuthenticationLog({
          individualDeviceId: device.id,
          browserName: parsedUA.browserName || null,
          browserVersion: parsedUA.browserVersion || null,
          platform: detectedPlatform || null,
          model: parsedUA.model || null,
          make: parsedUA.make || null,
          osVersion: parsedUA.osVersion || null,
          ipAddress: currentIp || null,
          userAgent: userAgent || null,
          isNewDevice: isNewDevice,
          rawLogMessage: JSON.stringify(authLogData),
        });
        console.log(`[Auth] Saved authentication log to database for device ${device.id}`);
      } catch (logError) {
        console.error("[Auth] Failed to save authentication log:", logError);
        // Don't fail the request if log saving fails
      }
      
      // Add parsed device information to remote logs for test validation
      remoteLogs.push({
        timestamp: new Date().toISOString(),
        level: "info",
        message: authLogMessage,
        data: {
          browserName: parsedUA.browserName,
          browserVersion: parsedUA.browserVersion,
          platform: detectedPlatform,
          model: parsedUA.model,
          deviceId: device.id
        },
        userAgent: userAgent || ''
      });
      if (remoteLogs.length > MAX_LOGS) {
        remoteLogs.shift();
      }
      
      // Get device type information for enriched response
      let deviceTypeName = 'Unknown';
      let platform = 'Unknown';
      let osVersion = 'Unknown';
      
      if (deviceTypeId) {
        const deviceType = await storage.getDeviceTypeById(deviceTypeId);
        if (deviceType) {
          deviceTypeName = deviceType.userAgent || 'Unknown';
          platform = deviceType.platform || 'Unknown';
          osVersion = deviceType.osVersion || 'Unknown';
        }
      }
      
      // Set token as HTTP-only cookie for better security and persistence
      // IMPORTANT: Manually build Set-Cookie header to avoid URL-encoding the token value
      // res.cookie() automatically URL-encodes, which breaks the token format (iv:encrypted:signature)
      const cookieMaxAge = 60 * 60 * 24 * 7; // 7 days in seconds
      const isProduction = process.env.NODE_ENV === 'production';
      const cookieValue = `device_token=${token}; Path=/; Max-Age=${cookieMaxAge}; HttpOnly; SameSite=Strict${isProduction ? '; Secure' : ''}`;
      res.setHeader('Set-Cookie', cookieValue);
      
      res.json({
        success: true,
        isNewDevice,
        dataVerified,
        changedFields: changedFields.length > 0 ? changedFields : undefined,
        deviceId: device.id,
        token,
        deviceInfo: {
          fingerprintHash: deviceFingerprintHash,
          deviceTypeId: deviceTypeId || null,
          deviceTypeName,
          platform,
          osVersion,
          cameraCount: cameraCount || 0,
          ipAddress: currentIp,
          firstSeen: device.firstSeen,
          lastSeen: device.lastSeen,
          scanCount: device.scanCount,
        }
      });
    } catch (error) {
      console.error("Device authentication error:", error);
      res.status(500).json({ 
        error: "Failed to authenticate device",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Update individual device camera capabilities and optimal constraints
  app.patch("/api/individual-device/update-capabilities", async (req, res) => {
    try {
      const { 
        deviceFingerprintHash, 
        deviceTypeFingerprintHash, 
        cameraCapabilities, 
        optimalConstraints,
        rawWebRtcResponse, // Raw WebRTC API response
        cameraDeviceIds, // Array of truthIds from frontend
        cameraEnumeratedIds, // Array of enumeratedIds from frontend
        cameraCount, // Total number of cameras enumerated
        rejectedCamerasCount // Number of rejected cameras
      } = req.body;
      
      if (!deviceFingerprintHash) {
        return res.status(400).json({ error: "Device fingerprint hash required" });
      }
      
      // Get existing device
      const existingDevice = await storage.getIndividualDevice(deviceFingerprintHash);
      
      if (!existingDevice) {
        return res.status(404).json({ error: "Device not found" });
      }
      
      // Use updated device type fingerprint hash if provided (includes camera capabilities)
      const finalDeviceTypeFingerprintHash = deviceTypeFingerprintHash || existingDevice.deviceTypeFingerprintHash;
      
      // If device_type_id is missing but we have a device_type_fingerprint_hash, try to link it
      let deviceTypeId = existingDevice.deviceTypeId;
      if (!deviceTypeId && finalDeviceTypeFingerprintHash) {
        // Try to find matching device type using targeted lookup
        const matchingDeviceType = await storage.getDeviceTypeByFingerprint(
          finalDeviceTypeFingerprintHash
        );
        if (matchingDeviceType) {
          deviceTypeId = matchingDeviceType.id;
          console.log(`[Individual Device] Auto-linked device ${existingDevice.id} to device type ${deviceTypeId}`);
        }
      }
      
      // Prefer direct arrays from request body (more reliable), fallback to extracting from capabilities
      let newCameraTruthIds: (string | null)[] = [];
      let newCameraEnumeratedIds: (string | null)[] = [];
      let usedRequestBody = false;
      
      // Option 1: Use arrays directly from request body if provided (TRUST THEM - even if empty or contain nulls)
      if (Array.isArray(cameraDeviceIds)) {
        newCameraTruthIds = cameraDeviceIds;
        usedRequestBody = true;
        console.log(`[Individual Device] Using ${cameraDeviceIds.length} truthIds from request body (with ${cameraDeviceIds.filter(id => id === null).length} nulls):`, JSON.stringify(cameraDeviceIds));
      }
      
      if (Array.isArray(cameraEnumeratedIds)) {
        newCameraEnumeratedIds = cameraEnumeratedIds;
        usedRequestBody = true;
        console.log(`[Individual Device] Using ${cameraEnumeratedIds.length} enumeratedIds from request body (with ${cameraEnumeratedIds.filter(id => id === null).length} nulls):`, JSON.stringify(cameraEnumeratedIds));
      }
      
      // Option 2: Fallback to extracting from capabilities ONLY if request body arrays were NOT provided
      // (This maintains backward compatibility with old clients that don't send the arrays)
      if (!usedRequestBody && Array.isArray(cameraCapabilities) && cameraCapabilities.length > 0) {
        console.log('[Individual Device] Request body arrays not provided - extracting IDs from cameraCapabilities (fallback)');
        
        // PRESERVE NULL PLACEHOLDERS: Push null when ID is missing to maintain array alignment
        for (const cap of cameraCapabilities) {
          newCameraTruthIds.push(cap.deviceId || null);
          newCameraEnumeratedIds.push(cap.enumeratedId || null);
        }
        
        console.log(`[Individual Device] Fallback extracted ${newCameraTruthIds.length} IDs with alignment preserved`);
      }
      
      // REPLACE (not merge) camera ID arrays to preserve array alignment
      // Array indices must match: truthIds[0] corresponds to enumeratedIds[0]
      // Merging with Set would destroy this positional relationship
      const finalTruthIds = newCameraTruthIds;
      const finalEnumeratedIds = newCameraEnumeratedIds;
      
      // PRESERVE existing browser info - the initial authentication captured the correct
      // full version from clientHints.fullVersionList (e.g., 142.0.7444.171).
      // Do NOT re-parse from User-Agent header which only has truncated version (142.0.0.0).
      
      // Update device with full camera capabilities (including both deviceId types) AND updated fingerprint
      const updatedDevice = await storage.upsertIndividualDevice({
        deviceFingerprintHash,
        deviceTypeId,
        deviceTypeFingerprintHash: finalDeviceTypeFingerprintHash, // Use UPDATED fingerprint with capabilities
        individualFingerprint: existingDevice.individualFingerprint,
        cameraDeviceIds: finalTruthIds, // truthIds from track.getSettings().deviceId (aligned by index)
        cameraEnumeratedIds: finalEnumeratedIds, // enumeratedIds from enumerateDevices() (aligned by index)
        cameraCapabilities, // FULL capabilities with both deviceId and enumeratedId
        optimalConstraints, // Optimal constraints for this device
        rawWebRtcResponse, // Raw unprocessed WebRTC API response
        cameraCount: cameraCount ?? existingDevice.cameraCount, // Total cameras enumerated
        rejectedCamerasCount: rejectedCamerasCount ?? existingDevice.rejectedCamerasCount ?? 0, // Rejected cameras
        browserName: existingDevice.browserName, // Preserve from initial auth (has correct value from clientHints)
        browserVersion: existingDevice.browserVersion, // Preserve from initial auth (has full version from fullVersionList)
        currentIpAddress: existingDevice.currentIpAddress,
        ipAddressesSeen: existingDevice.ipAddressesSeen || [],
        currentToken: existingDevice.currentToken,
        tokenCreatedAt: existingDevice.tokenCreatedAt,
        riskScore: existingDevice.riskScore || 0,
        isFlagged: existingDevice.isFlagged || false,
        flagReason: existingDevice.flagReason,
      });
      
      console.log(`[Individual Device] Updated camera capabilities for device ${updatedDevice.id}`);
      
      // Populate normalized camera data tables
      if (cameraCapabilities && Array.isArray(cameraCapabilities) && cameraCapabilities.length > 0) {
        try {
          await storage.populateCameraData(updatedDevice.id, cameraCapabilities);
          console.log(`[Individual Device] ✓ Populated normalized camera data for device ${updatedDevice.id}`);
        } catch (error) {
          console.error(`[Individual Device] ✗ Failed to populate normalized camera data:`, error);
          // Non-critical - continue anyway
        }
      }
      
      // Create encrypted cookies for camera capabilities and optimal constraints
      try {
        const cookies: string[] = [];
        
        // Cookie 1: Camera Capabilities (encrypted)
        if (cameraCapabilities) {
          const capabilitiesToken = encryptData(cameraCapabilities);
          cookies.push(
            `camera_capabilities=${capabilitiesToken}; path=/; max-age=${7 * 24 * 60 * 60}; SameSite=Strict; HttpOnly; Secure`
          );
        }
        
        // Cookie 2: Optimal Constraints (encrypted)
        if (optimalConstraints) {
          const constraintsToken = encryptData(optimalConstraints);
          cookies.push(
            `optimal_constraints=${constraintsToken}; path=/; max-age=${7 * 24 * 60 * 60}; SameSite=Strict; HttpOnly; Secure`
          );
        }
        
        // Set both cookies
        if (cookies.length > 0) {
          res.setHeader('Set-Cookie', cookies);
        }
      } catch (encryptError) {
        console.error("Error encrypting camera data for cookies:", encryptError);
        // Continue without cookies - not critical
      }
      
      res.json({
        success: true,
        message: "Camera capabilities updated successfully",
        deviceId: updatedDevice.id,
      });
    } catch (error) {
      console.error("Error updating individual device capabilities:", error);
      res.status(500).json({ 
        error: "Failed to update camera capabilities",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Device Config 0.0 - Save permission-free device information
  app.post("/api/device-config-00", async (req, res) => {
    try {
      const {
        permissionFreeData,
        deviceFingerprintHash,
        stableFingerprintHash,
      } = req.body;

      if (!permissionFreeData) {
        return res.status(400).json({ error: "Permission-free device data required" });
      }

      // Extract User Agent and Client Hints
      // Fallback to request headers if permission-free data doesn't have navigator info
      const userAgent = permissionFreeData.navigator?.userAgent || req.headers['user-agent'] || '';
      const clientHints = permissionFreeData.clientHints || null;

      // Parse User Agent with Client Hints for real device information
      const parsedUA = parseUserAgent(userAgent, clientHints);

      console.log('[DeviceConfig00] Parsed UA:', parsedUA);

      // Get or create Platform record
      // Determine device type from computed data in permission-free snapshot
      const deviceType = permissionFreeData.computed?.deviceType || parsedUA.platform || 'Unknown';
      
      const platformData = {
        name: parsedUA.platform || 'Unknown',
        displayName: `${parsedUA.make || 'Unknown'} ${parsedUA.platform || 'Unknown'}`,
        browserName: parsedUA.browserName || 'Unknown',
        browserVersion: parsedUA.browserVersion || 'Unknown',
        deviceType: deviceType === 'mobile' || deviceType === 'tablet' || deviceType === 'desktop' ? deviceType : 'mobile',
        deviceMake: parsedUA.make || 'Unknown',
        deviceModel: parsedUA.model || 'Unknown',
        deviceModelFriendly: parsedUA.commonName || parsedUA.model || 'Unknown',
        osVersion: parsedUA.osVersion || 'Unknown',
        permissionFreeSummary: permissionFreeData,
      };

      // Get or create TrackedDeviceType record
      const deviceTypeData = {
        userAgent,
        deviceType: parsedUA.platform || 'Unknown',
        platform: parsedUA.platform || 'Unknown',
        osVersion: parsedUA.osVersion,
        make: parsedUA.make,
        model: parsedUA.model,
        commonName: parsedUA.commonName,
        browserName: parsedUA.browserName,
        browserVersion: parsedUA.browserVersion,
        permissionFreeProfile: permissionFreeData,
      };

      // If we have a device fingerprint hash, create or update IndividualDevice record
      let createdDevice: any = null;
      if (deviceFingerprintHash) {
        // Prepare device type fingerprint for linking
        const deviceTypeComponents = {
          platform: parsedUA.platform || 'Unknown',
          deviceModel: parsedUA.model || 'Unknown',
          deviceMake: parsedUA.make || 'Unknown',
          osVersion: parsedUA.osVersion || 'Unknown',
          browserName: parsedUA.browserName || 'Unknown',
          browserVersion: parsedUA.browserVersion || 'Unknown',
        };
        const deviceTypeFingerprint = `${deviceTypeComponents.platform}-${deviceTypeComponents.deviceMake}-${deviceTypeComponents.deviceModel}-${deviceTypeComponents.osVersion}-${deviceTypeComponents.browserName}-${deviceTypeComponents.browserVersion}`;

        // Generate device type fingerprint hash
        const deviceTypeFingerprintHash = await generateDeviceTypeFingerprint({
          userAgent,
          cameraCount: undefined,
          hardwareConcurrency: permissionFreeData.navigator?.hardwareConcurrency,
          maxTouchPoints: permissionFreeData.navigator?.maxTouchPoints,
        });

        // Upsert TrackedDeviceType record (create/update device type from permission-free snapshot)
        const trackedDeviceType = await storage.upsertDeviceType({
          userAgent,
          deviceType: parsedUA.platform || 'Unknown',
          platform: parsedUA.platform || 'Unknown',
          osVersion: parsedUA.osVersion,
          // NEW: OS/Kernel/Architecture distinction
          operatingSystem: parsedUA.operatingSystem || undefined,
          osKernel: parsedUA.osKernel || undefined,
          cpuArchitecture: parsedUA.cpuArchitecture || undefined,
          make: parsedUA.make,
          model: parsedUA.model,
          commonName: parsedUA.commonName,
          browserName: parsedUA.browserName,
          browserVersion: parsedUA.browserVersion,
          deviceTypeFingerprintHash,
          deviceTypeFingerprint,
          permissionFreeProfile: permissionFreeData,
        });
        console.log(`[DeviceConfig00] Upserted device type ${trackedDeviceType.id} (${trackedDeviceType.platform} ${trackedDeviceType.make} ${trackedDeviceType.model})`);

        // Extract individual fingerprint data from permission-free snapshot
        const individualFingerprint: any = {};
        
        // WebGL fingerprinting (GPU info)
        if (permissionFreeData.webgl) {
          individualFingerprint.webglRenderer = permissionFreeData.webgl.renderer;
          individualFingerprint.webglVendor = permissionFreeData.webgl.vendor;
          individualFingerprint.webglVersion = permissionFreeData.webgl.version;
          individualFingerprint.webglMaxTextureSize = permissionFreeData.webgl.maxTextureSize;
        }
        
        // Battery fingerprinting (charging patterns)
        if (permissionFreeData.battery) {
          individualFingerprint.batteryLevel = permissionFreeData.battery.level;
          individualFingerprint.batteryCharging = permissionFreeData.battery.charging;
          individualFingerprint.batteryChargingTime = permissionFreeData.battery.chargingTime;
          individualFingerprint.batteryDischargingTime = permissionFreeData.battery.dischargingTime;
        }
        
        // Hardware capabilities
        if (permissionFreeData.navigator) {
          individualFingerprint.hardwareConcurrency = permissionFreeData.navigator.hardwareConcurrency;
          individualFingerprint.maxTouchPoints = permissionFreeData.navigator.maxTouchPoints;
          individualFingerprint.deviceMemory = permissionFreeData.navigator.deviceMemory;
        }
        
        // Screen fingerprinting
        if (permissionFreeData.screen) {
          individualFingerprint.screenWidth = permissionFreeData.screen.width;
          individualFingerprint.screenHeight = permissionFreeData.screen.height;
          individualFingerprint.devicePixelRatio = permissionFreeData.screen.devicePixelRatio;
          individualFingerprint.orientation = permissionFreeData.screen.orientation;
        }

        // Get server IP address for geolocation
        const serverIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || 
                        req.socket.remoteAddress || 
                        'unknown';

        // Fetch IP geolocation data
        let ipCity: string | null = null;
        let ipRegion: string | null = null;
        let ipCountry: string | null = null;
        
        if (serverIp && serverIp !== 'unknown') {
          try {
            const ipinfoResponse = await fetch(`https://ipinfo.io/${serverIp}/json`);
            if (ipinfoResponse.ok) {
              const ipData = await ipinfoResponse.json();
              ipCity = ipData.city || null;
              ipRegion = ipData.region || null;
              ipCountry = ipData.country || null;
              console.log(`[DeviceConfig00] IP geolocation: ${ipCity}, ${ipRegion}, ${ipCountry}`);
            }
          } catch (ipError) {
            console.warn('[DeviceConfig00] Failed to fetch IP geolocation:', ipError);
          }
        }

        // CRITICAL: Check for existing device by STABLE fingerprint first (permission-free components)
        // This prevents duplicate devices when camera permissions change the full fingerprint hash
        let existingDevice: any = null;
        let lookupMethod: string = 'none';
        
        if (stableFingerprintHash) {
          existingDevice = await storage.getIndividualDeviceByStableFingerprint(stableFingerprintHash);
          if (existingDevice) {
            lookupMethod = 'stable';
            console.log(`[DeviceConfig00] Found existing device ${existingDevice.id} by STABLE fingerprint (${stableFingerprintHash.substring(0, 12)}...)`);
            
            // If full fingerprint changed (camera permissions changed), log it
            if (existingDevice.deviceFingerprintHash !== deviceFingerprintHash) {
              console.log(`[DeviceConfig00] Full fingerprint changed for device ${existingDevice.id}: ${existingDevice.deviceFingerprintHash?.substring(0, 12)}... → ${deviceFingerprintHash.substring(0, 12)}...`);
            }
          }
        }
        
        // Fall back to full fingerprint lookup if stable lookup failed
        if (!existingDevice) {
          existingDevice = await storage.getIndividualDevice(deviceFingerprintHash);
          if (existingDevice) {
            lookupMethod = 'full';
            console.log(`[DeviceConfig00] Found existing device ${existingDevice.id} by FULL fingerprint (${deviceFingerprintHash.substring(0, 12)}...)`);
          }
        }
        
        if (!existingDevice) {
          console.log(`[DeviceConfig00] No existing device found - will create new device`);
        }
        
        const existingIps = existingDevice?.ipAddressesSeen || [];
        const updatedIps = serverIp && serverIp !== 'unknown' && !existingIps.includes(serverIp)
          ? [...existingIps, serverIp]
          : existingIps;

        // Upsert individual device (create if new, update if exists)
        // CRITICAL: If we found device by stable fingerprint, use its EXISTING deviceFingerprintHash
        // to trigger the conflict update mechanism, then update the hash in the set clause
        const upsertFingerprintHash = (lookupMethod === 'stable' && existingDevice) 
          ? existingDevice.deviceFingerprintHash  // Use existing hash to trigger conflict update
          : deviceFingerprintHash;                // New device - use new hash
        
        const individualDeviceData: any = {
          deviceFingerprintHash: upsertFingerprintHash,
          stableFingerprintHash: stableFingerprintHash || null,
          deviceTypeId: trackedDeviceType.id,
          deviceTypeFingerprintHash: deviceTypeFingerprint,
          browserName: parsedUA.browserName || 'Unknown',
          browserVersion: parsedUA.browserVersion || 'Unknown',
          permissionFreeSnapshot: permissionFreeData,
          individualFingerprint,
          currentIpAddress: serverIp !== 'unknown' ? serverIp : null,
          ipAddressesSeen: updatedIps,
          ipCity,
          ipRegion,
          ipCountry,
        };
        
        // If fingerprint changed, we need to update it after the upsert
        const fingerprintChanged = lookupMethod === 'stable' && existingDevice && existingDevice.deviceFingerprintHash !== deviceFingerprintHash;

        createdDevice = await storage.upsertIndividualDevice(individualDeviceData);
        
        // Update the fingerprint hash if it changed (camera permissions changed)
        if (fingerprintChanged && createdDevice) {
          await storage.updateIndividualDeviceFingerprintHash(createdDevice.id, deviceFingerprintHash);
          console.log(`[DeviceConfig00] Updated fingerprint hash for device ${createdDevice.id}: ${upsertFingerprintHash.substring(0, 12)}... → ${deviceFingerprintHash.substring(0, 12)}...`);
        }
        console.log(`[DeviceConfig00] Upserted individual device ${createdDevice.id} (fingerprint: ${deviceFingerprintHash.substring(0, 12)}..., stable: ${stableFingerprintHash?.substring(0, 12) || 'none'}..., IP: ${serverIp})`);
        
        // Populate normalized device data tables from permissionFreeSnapshot
        if (permissionFreeData && createdDevice) {
          try {
            await storage.populateNormalizedDeviceData(createdDevice.id, permissionFreeData);
            console.log(`[DeviceConfig00] ✓ Populated normalized device data for device ${createdDevice.id}`);
          } catch (error) {
            console.error(`[DeviceConfig00] ✗ Failed to populate normalized device data:`, error);
            // Non-critical - continue anyway
          }
        }
      }

      // Save device type with permission-free profile (if we have enough info)
      if (userAgent) {
        await storage.upsertDeviceTypePermissionFreeProfile(userAgent, permissionFreeData);
        console.log(`[DeviceConfig00] Saved permission-free profile for device type`);
      }

      // Save platform with permission-free summary
      await storage.upsertPlatformPermissionFreeSummary(platformData);
      console.log(`[DeviceConfig00] Saved permission-free summary for platform`);

      res.json({
        success: true,
        message: 'Permission-free device data saved successfully',
        parsedInfo: {
          platform: parsedUA.platform,
          deviceMake: parsedUA.make,
          deviceModel: parsedUA.model,
          browserName: parsedUA.browserName,
          osVersion: parsedUA.osVersion,
        },
        device: createdDevice ? {
          id: createdDevice.id,
          fingerprintHash: deviceFingerprintHash?.substring(0, 12) + '...',
        } : null,
      });
    } catch (error) {
      console.error("Error saving permission-free device data:", error);
      res.status(500).json({
        error: "Failed to save permission-free device data",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Verify device token from cookie
  app.get("/api/device/verify", async (req, res) => {
    const clearCookie = () => {
      res.setHeader('Set-Cookie', 'device_token=; path=/; max-age=0; SameSite=Strict');
    };

    try {
      // Get token from cookie (safe parsing - only split on first =)
      let token: string | undefined;
      if (req.headers.cookie) {
        const cookies = req.headers.cookie.split(';');
        for (const cookie of cookies) {
          const trimmed = cookie.trim();
          if (trimmed.startsWith('device_token=')) {
            token = trimmed.substring('device_token='.length);
            break;
          }
        }
      }
      
      if (!token) {
        console.log("[Verify] No token found in cookie");
        clearCookie();
        return res.status(401).json({ 
          isAuthenticated: false,
          reason: "No token found"
        });
      }
      
      console.log("[Verify] Token found in cookie, length:", token.length);
      
      // Verify SESSION_SECRET is set
      const encryptionKey = process.env.SESSION_SECRET;
      if (!encryptionKey || encryptionKey === 'default-secret-key-change-me') {
        console.error("CRITICAL: SESSION_SECRET not set or using default value");
        clearCookie();
        return res.status(500).json({ 
          isAuthenticated: false,
          reason: "Server configuration error"
        });
      }
      
      // Decrypt and verify token
      try {
        // Parse token format: ivBase64:encryptedBase64:signatureBase64
        const parts = token.split(':');
        console.log("[Verify] Token parts count:", parts.length);
        if (parts.length !== 3) {
          console.log("[Verify] Invalid token format - expected 3 parts, got", parts.length);
          clearCookie();
          return res.status(401).json({ 
            isAuthenticated: false,
            reason: "Invalid token format"
          });
        }
        
        const [ivBase64, encryptedBase64, signature] = parts;
        const payload = `${ivBase64}:${encryptedBase64}`;
        
        // Verify HMAC signature first (constant-time comparison)
        const hmac = createHmac('sha256', encryptionKey);
        hmac.update(payload);
        const expectedSignature = hmac.digest('base64');
        
        // Validate signature length before comparison
        if (!signature || signature.length !== expectedSignature.length) {
          console.warn("Token signature length mismatch");
          clearCookie();
          return res.status(401).json({ 
            isAuthenticated: false,
            reason: "Invalid token signature format"
          });
        }
        
        // Constant-time comparison to prevent timing attacks
        try {
          if (!timingSafeEqual(Buffer.from(signature, 'base64'), Buffer.from(expectedSignature, 'base64'))) {
            console.warn("Token HMAC verification failed - possible forgery attempt");
            clearCookie();
            return res.status(401).json({ 
              isAuthenticated: false,
              reason: "Invalid token signature"
            });
          }
        } catch (comparisonError) {
          console.warn("Token signature comparison error:", comparisonError);
          clearCookie();
          return res.status(401).json({ 
            isAuthenticated: false,
            reason: "Token signature validation failed"
          });
        }
        
        // Decrypt token data
        const key = createHash('sha256').update(encryptionKey).digest();
        const iv = Buffer.from(ivBase64, 'base64');
        const encryptedBuffer = Buffer.from(encryptedBase64, 'base64');
        const decipher = createDecipheriv('aes-256-cbc', key, iv);
        let decrypted = decipher.update(encryptedBuffer);
        decrypted = Buffer.concat([decrypted, decipher.final()]);
        
        const tokenData = JSON.parse(decrypted.toString('utf8'));
        const { deviceId, fingerprintHash } = tokenData;
        
        // Verify device exists in database
        const device = await storage.getIndividualDevice(fingerprintHash);
        
        if (!device) {
          clearCookie();
          return res.status(401).json({ 
            isAuthenticated: false,
            reason: "Device not found"
          });
        }
        
        if (device.id !== deviceId) {
          clearCookie();
          return res.status(401).json({ 
            isAuthenticated: false,
            reason: "Device ID mismatch"
          });
        }
        
        // Verify token matches the one stored in database
        if (device.currentToken !== token) {
          clearCookie();
          return res.status(401).json({ 
            isAuthenticated: false,
            reason: "Token mismatch - device may have been re-authenticated"
          });
        }
        
        // Get device type information
        let deviceTypeName = 'Unknown';
        let platform = 'Unknown';
        let osVersion = 'Unknown';
        
        if (device.deviceTypeId) {
          const deviceType = await storage.getDeviceTypeById(device.deviceTypeId);
          if (deviceType) {
            deviceTypeName = deviceType.userAgent || 'Unknown';
            platform = deviceType.platform || 'Unknown';
            osVersion = deviceType.osVersion || 'Unknown';
          }
        }
        
        res.json({
          isAuthenticated: true,
          deviceId: device.id,
          deviceInfo: {
            fingerprintHash,
            deviceTypeId: device.deviceTypeId || null,
            deviceTypeName,
            platform,
            osVersion,
            cameraCount: device.cameraDeviceIds?.length || 0,
            scanCount: device.scanCount,
            firstSeen: device.firstSeen,
            lastSeen: device.lastSeen,
          }
        });
      } catch (decryptError) {
        console.error("Token decryption error:", decryptError);
        clearCookie();
        return res.status(401).json({ 
          isAuthenticated: false,
          reason: "Invalid or corrupted token"
        });
      }
    } catch (error) {
      console.error("Token verification error:", error);
      res.status(500).json({ 
        error: "Failed to verify device token",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // Test Management routes
  app.get("/api/test-cases", async (req, res) => {
    try {
      const activeOnly = req.query.activeOnly === 'true';
      const testCases = await storage.getAllTestCases(activeOnly);
      res.json({ testCases, count: testCases.length });
    } catch (error) {
      console.error("Error fetching test cases:", error);
      res.status(500).json({ error: "Failed to fetch test cases" });
    }
  });

  app.get("/api/test-runs", async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
      const testRuns = await storage.getAllTestRuns(limit);
      res.json({ testRuns, count: testRuns.length });
    } catch (error) {
      console.error("Error fetching test runs:", error);
      res.status(500).json({ error: "Failed to fetch test runs" });
    }
  });

  app.post("/api/test-runs", async (req, res) => {
    try {
      const testRun = await storage.createTestRun(req.body);
      res.json(testRun);
    } catch (error) {
      console.error("Error creating test run:", error);
      res.status(500).json({ error: "Failed to create test run" });
    }
  });

  app.get("/api/test-runs/:id/results", async (req, res) => {
    try {
      const testRunId = parseInt(req.params.id);
      const results = await storage.getTestResultsByRun(testRunId);
      res.json({ results, count: results.length });
    } catch (error) {
      console.error("Error fetching test results:", error);
      res.status(500).json({ error: "Failed to fetch test results" });
    }
  });

  app.post("/api/test-results", async (req, res) => {
    try {
      const testResult = await storage.createTestResult(req.body);
      
      // Update test run counts
      const testRun = await storage.getTestRun(testResult.testRunId);
      if (testRun) {
        const updates: any = {};
        if (testResult.status === 'passed') {
          updates.passedTests = (testRun.passedTests || 0) + 1;
        } else if (testResult.status === 'failed') {
          updates.failedTests = (testRun.failedTests || 0) + 1;
        } else if (testResult.status === 'skipped') {
          updates.skippedTests = (testRun.skippedTests || 0) + 1;
        }
        await storage.updateTestRun(testResult.testRunId, updates);
      }
      
      res.json(testResult);
    } catch (error) {
      console.error("Error creating test result:", error);
      res.status(500).json({ error: "Failed to create test result" });
    }
  });

  app.patch("/api/test-runs/:id", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const testRun = await storage.updateTestRun(id, req.body);
      res.json(testRun);
    } catch (error) {
      console.error("Error updating test run:", error);
      res.status(500).json({ error: "Failed to update test run" });
    }
  });

  app.post("/api/test-runs/:id/complete", async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const testRun = await storage.completeTestRun(id);
      res.json(testRun);
    } catch (error) {
      console.error("Error completing test run:", error);
      res.status(500).json({ error: "Failed to complete test run" });
    }
  });

  // Get server logs for testing validation (consolidated endpoint)
  app.get("/api/logs", async (req, res) => {
    try {
      // If 'type=remote' query param, return remote logs (legacy behavior)
      if (req.query.type === 'remote') {
        const limit = parseInt(req.query.limit as string) || 100;
        const recentLogs = remoteLogs.slice(-limit);
        return res.json(recentLogs);
      }
      
      // Support session and device config filtering for test isolation
      let authLogs;
      
      if (req.query.sessionId) {
        // Filter by session ID (for test isolation)
        const sessionId = req.query.sessionId as string;
        authLogs = await storage.getAuthenticationLogsBySession(sessionId);
        console.log(`[Logs API] Fetching logs for session ${sessionId}, found ${authLogs.length} entries`);
      } else if (req.query.deviceConfigId) {
        // Filter by device config ID (for test isolation)
        const deviceConfigId = parseInt(req.query.deviceConfigId as string);
        authLogs = await storage.getAuthenticationLogsByDeviceConfig(deviceConfigId);
        console.log(`[Logs API] Fetching logs for device config ${deviceConfigId}, found ${authLogs.length} entries`);
      } else {
        // Fetch all recent authentication logs (default behavior)
        const limit = req.query.lines ? parseInt(req.query.lines as string) : 500;
        authLogs = await storage.getRecentAuthenticationLogs(limit);
      }
      
      // Convert database logs to the format expected by frontend
      const deviceEntries = authLogs.map(log => ({
        timestamp: log.timestamp.toISOString(),
        browserName: log.browserName || null,
        browserVersion: log.browserVersion || null,
        platform: log.platform || null,
        model: log.model || null,
        make: log.make || null,
        osVersion: log.osVersion || null,
        rawLogLine: log.rawLogMessage || '',
        deviceId: log.individualDeviceId,
      }));
      
      // Create log content string for compatibility
      const logContent = authLogs.map(log => log.rawLogMessage).join('\n');
      
      res.json({
        logs: logContent,
        entries: deviceEntries,
        totalLines: authLogs.length,
        returnedLines: authLogs.length
      });
    } catch (error) {
      console.error("Error reading logs:", error);
      res.status(500).json({ 
        error: "Failed to read logs",
        details: error instanceof Error ? error.message : String(error)
      });
    }
  });

  // GitHub Push endpoint
  app.post("/api/github/push", async (req, res) => {
    try {
      const { commitMessage } = req.body;
      const result = await pushToGitHub(commitMessage);
      
      if (result.success) {
        res.json(result);
      } else {
        res.status(400).json(result);
      }
    } catch (error) {
      console.error("GitHub push error:", error);
      res.status(500).json({ 
        success: false,
        message: error instanceof Error ? error.message : "Unknown error",
      });
    }
  });

  const httpServer = createServer(app);

  return httpServer;
}
