import { pgTable, serial, varchar, text, integer, boolean, timestamp, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Scans table - comprehensive telemetry and scan data storage
export const scans = pgTable("scans", {
  id: serial("id").primaryKey(),
  scanId: varchar("scan_id").notNull().unique(), // Unique ID for each scan
  
  // Scan metadata
  useCase: varchar("use_case").notNull(), // 'pdf417', 'ocr-id', 'ocr-card'
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  
  // Raw scan data
  rawText: text("raw_text"), // Raw barcode text or OCR result
  imageDataUrl: text("image_data_url"), // Base64 image data
  
  // Parsed/extracted results (stored as JSON)
  parsedFields: jsonb("parsed_fields"), // AAMVA fields for PDF417
  ocrText: text("ocr_text"), // Extracted text from OCR
  cardData: jsonb("card_data"), // { number, expiration, name } for payment cards
  
  // API response data (full responses for audit trail)
  apiResponse: jsonb("api_response"), // Full OpenAI/Gemini response
  apiProvider: varchar("api_provider"), // 'openai', 'gemini', 'zxing'
  
  // Device telemetry - Basic info
  userAgent: text("user_agent"),
  screenWidth: integer("screen_width"),
  screenHeight: integer("screen_height"),
  pixelRatio: varchar("pixel_ratio"),
  language: varchar("language"),
  timezone: varchar("timezone"),
  platform: varchar("platform"), // 'iOS', 'Android', 'Windows', etc.
  
  // Camera metadata
  cameraResolution: varchar("camera_resolution"), // "1920x1080"
  cameraFacing: varchar("camera_facing"), // 'user' or 'environment'
  autofocusDuration: integer("autofocus_duration"), // milliseconds
  captureTimestamp: varchar("capture_timestamp"),
  
  // Motion & orientation sensors
  deviceOrientation: jsonb("device_orientation"), // { alpha, beta, gamma }
  deviceMotion: jsonb("device_motion"), // { x, y, z }
  isDeviceStable: boolean("is_device_stable"), // Calculated from motion data
  
  // Location data (GPS or IP-based)
  gpsLatitude: varchar("gps_latitude"),
  gpsLongitude: varchar("gps_longitude"),
  gpsAccuracy: varchar("gps_accuracy"), // meters
  ipAddress: varchar("ip_address"),
  ipCity: varchar("ip_city"),
  ipRegion: varchar("ip_region"),
  ipCountry: varchar("ip_country"),
  ipLatitude: varchar("ip_latitude"),
  ipLongitude: varchar("ip_longitude"),
  
  // Network info
  connectionType: varchar("connection_type"), // 'wifi', '4g', '5g', etc.
  isp: varchar("isp"), // Internet service provider
  
  // Scan performance metrics
  retryAttempts: integer("retry_attempts").default(0),
  totalScanDuration: integer("total_scan_duration"), // milliseconds from page load to success
  imageFileSize: integer("image_file_size"), // bytes
  imageWidth: integer("image_width"),
  imageHeight: integer("image_height"),
  
  // Success/failure tracking
  isSuccessful: boolean("is_successful").notNull().default(true),
  errorMessage: text("error_message"),
});

// Insert schema
export const insertScanSchema = createInsertSchema(scans).omit({
  id: true,
  timestamp: true,
});

export type InsertScan = z.infer<typeof insertScanSchema>;
export type Scan = typeof scans.$inferSelect;

// Barcode result schema (keeping for compatibility)
export const barcodeResultSchema = z.object({
  id: z.string(),
  text: z.string(),
  format: z.string(),
  confidence: z.number().optional(),
  timestamp: z.number(),
});

export type BarcodeResult = z.infer<typeof barcodeResultSchema>;

// Scan mode type
export type ScanMode = "camera" | "upload";
