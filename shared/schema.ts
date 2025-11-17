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
  imageUrl: varchar("image_url"), // GCS object storage URL (e.g., /objects/scan-images/uuid)
  imageDataUrl: text("image_data_url"), // Legacy base64 image data (kept for backward compatibility)
  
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
  
  // Hardware fingerprinting (fraud detection)
  hardwareConcurrency: integer("hardware_concurrency"), // CPU cores
  deviceMemory: integer("device_memory"), // RAM in GB
  maxTouchPoints: integer("max_touch_points"), // Distinguishes mobile/tablet from desktop
  
  // Screen details (additional fingerprinting)
  screenAvailWidth: integer("screen_avail_width"),
  screenAvailHeight: integer("screen_avail_height"),
  colorDepth: integer("color_depth"),
  pixelDepth: integer("pixel_depth"),
  viewportInnerWidth: integer("viewport_inner_width"),
  viewportInnerHeight: integer("viewport_inner_height"),
  viewportOuterWidth: integer("viewport_outer_width"),
  viewportOuterHeight: integer("viewport_outer_height"),
  
  // WebGL fingerprinting (strongest device identifier)
  webglRenderer: varchar("webgl_renderer"), // GPU model (e.g., "Apple GPU")
  webglVendor: varchar("webgl_vendor"), // GPU vendor (e.g., "Apple Inc.")
  webglVersion: varchar("webgl_version"),
  webglMaxTextureSize: integer("webgl_max_texture_size"),
  
  // Battery status (emulator detection)
  batteryCharging: boolean("battery_charging"),
  batteryLevel: varchar("battery_level"), // 0.0 to 1.0
  batteryChargingTime: varchar("battery_charging_time"), // seconds (can be fractional)
  batteryDischargingTime: varchar("battery_discharging_time"), // seconds (can be fractional)
  
  // Storage capabilities
  hasLocalStorage: boolean("has_local_storage"),
  hasSessionStorage: boolean("has_session_storage"),
  hasIndexedDB: boolean("has_indexed_db"),
  
  // Camera metadata
  cameraResolution: varchar("camera_resolution"), // "1920x1080"
  cameraFacing: varchar("camera_facing"), // 'user' or 'environment'
  autofocusDuration: integer("autofocus_duration"), // milliseconds
  captureTimestamp: varchar("capture_timestamp"),
  cameraCount: integer("camera_count"), // Total number of cameras available on device
  
  // Enhanced camera fingerprinting for fraud detection
  cameraFingerprints: jsonb("camera_fingerprints"), // Array of { deviceId, groupId, label, kind, capabilities, settings }
  
  // Motion & orientation sensors - Initial (when camera starts)
  initialDeviceOrientation: jsonb("initial_device_orientation"), // { alpha, beta, gamma } at scan start
  initialDeviceMotion: jsonb("initial_device_motion"), // { x, y, z } at scan start
  
  // Motion & orientation sensors - Final (at capture moment)
  finalDeviceOrientation: jsonb("final_device_orientation"), // { alpha, beta, gamma } at capture
  finalDeviceMotion: jsonb("final_device_motion"), // { x, y, z } at capture
  finalAcceleration: jsonb("final_acceleration"), // { x, y, z } without gravity
  finalRotationRate: jsonb("final_rotation_rate"), // { alpha, beta, gamma } angular velocity
  motionInterval: integer("motion_interval"), // Sampling rate in ms
  isDeviceStable: boolean("is_device_stable"), // Calculated from motion data
  
  // Location data (GPS or IP-based) - Enhanced
  gpsLatitude: varchar("gps_latitude"),
  gpsLongitude: varchar("gps_longitude"),
  gpsAccuracy: varchar("gps_accuracy"), // meters
  gpsAltitude: varchar("gps_altitude"), // meters
  gpsAltitudeAccuracy: varchar("gps_altitude_accuracy"), // meters
  gpsHeading: varchar("gps_heading"), // degrees (0-360)
  gpsSpeed: varchar("gps_speed"), // meters/second
  gpsCity: varchar("gps_city"), // From reverse geocoding GPS coords
  gpsState: varchar("gps_state"), // From reverse geocoding GPS coords
  gpsCountry: varchar("gps_country"), // From reverse geocoding GPS coords
  gpsPostalCode: varchar("gps_postal_code"), // From reverse geocoding GPS coords
  ipAddress: varchar("ip_address"), // Client-reported IP from geolocation API
  serverIp: varchar("server_ip"), // Server-side IP from Express req.ip (proxy detection)
  ipCity: varchar("ip_city"),
  ipRegion: varchar("ip_region"),
  ipCountry: varchar("ip_country"),
  ipLatitude: varchar("ip_latitude"),
  ipLongitude: varchar("ip_longitude"),
  
  // Network info (enhanced)
  connectionType: varchar("connection_type"), // 'wifi', '4g', '5g', etc.
  connectionDownlink: varchar("connection_downlink"), // Mbps
  connectionRtt: integer("connection_rtt"), // Round-trip time in ms
  connectionSaveData: boolean("connection_save_data"), // Data saver mode enabled
  isp: varchar("isp"), // Internet service provider
  
  // Scan performance metrics
  retryAttempts: integer("retry_attempts").default(0),
  totalScanDuration: integer("total_scan_duration"), // milliseconds from page load to success
  imageFileSize: integer("image_file_size"), // bytes
  imageWidth: integer("image_width"),
  imageHeight: integer("image_height"),
  
  // Transaction status tracking
  status: varchar("status").notNull().default("initiated"), // 'initiated', 'completed', 'failed', 'cancelled'
  initiatedAt: timestamp("initiated_at").notNull().defaultNow(), // When camera started
  completedAt: timestamp("completed_at"), // When transaction finished (success/fail/cancel)
  
  // Success/failure tracking (legacy - kept for backward compatibility)
  isSuccessful: boolean("is_successful").notNull().default(true),
  errorMessage: text("error_message"),
});

// Insert schema - most fields are optional since telemetry may not be available
export const insertScanSchema = createInsertSchema(scans).omit({
  id: true,
  timestamp: true,
  initiatedAt: true, // Auto-generated
  completedAt: true, // Set on completion
}).extend({
  // Transaction status fields
  status: z.enum(['initiated', 'completed', 'failed', 'cancelled']).optional().default('initiated'),
  // Make all optional fields explicitly optional
  rawText: z.string().optional().nullable(),
  imageUrl: z.string().optional().nullable(),
  imageDataUrl: z.string().optional().nullable(),
  parsedFields: z.any().optional().nullable(),
  ocrText: z.string().optional().nullable(),
  cardData: z.any().optional().nullable(),
  apiResponse: z.any().optional().nullable(),
  apiProvider: z.string().optional().nullable(),
  userAgent: z.string().optional().nullable(),
  screenWidth: z.number().optional().nullable(),
  screenHeight: z.number().optional().nullable(),
  pixelRatio: z.string().optional().nullable(),
  language: z.string().optional().nullable(),
  timezone: z.string().optional().nullable(),
  platform: z.string().optional().nullable(),
  cameraResolution: z.string().optional().nullable(),
  cameraFacing: z.string().optional().nullable(),
  autofocusDuration: z.number().optional().nullable(),
  captureTimestamp: z.string().optional().nullable(),
  cameraCount: z.number().optional().nullable(),
  cameraFingerprints: z.any().optional().nullable(),
  initialDeviceOrientation: z.any().optional().nullable(),
  initialDeviceMotion: z.any().optional().nullable(),
  finalDeviceOrientation: z.any().optional().nullable(),
  finalDeviceMotion: z.any().optional().nullable(),
  isDeviceStable: z.boolean().optional().nullable(),
  // Hardware fingerprinting
  hardwareConcurrency: z.number().optional().nullable(),
  deviceMemory: z.number().optional().nullable(),
  maxTouchPoints: z.number().optional().nullable(),
  // Screen details
  screenAvailWidth: z.number().optional().nullable(),
  screenAvailHeight: z.number().optional().nullable(),
  colorDepth: z.number().optional().nullable(),
  pixelDepth: z.number().optional().nullable(),
  viewportInnerWidth: z.number().optional().nullable(),
  viewportInnerHeight: z.number().optional().nullable(),
  viewportOuterWidth: z.number().optional().nullable(),
  viewportOuterHeight: z.number().optional().nullable(),
  // WebGL fingerprinting
  webglRenderer: z.string().optional().nullable(),
  webglVendor: z.string().optional().nullable(),
  webglVersion: z.string().optional().nullable(),
  webglMaxTextureSize: z.number().optional().nullable(),
  // Battery status
  batteryCharging: z.boolean().optional().nullable(),
  batteryLevel: z.string().optional().nullable(),
  batteryChargingTime: z.string().optional().nullable(),
  batteryDischargingTime: z.string().optional().nullable(),
  // Storage capabilities
  hasLocalStorage: z.boolean().optional().nullable(),
  hasSessionStorage: z.boolean().optional().nullable(),
  hasIndexedDB: z.boolean().optional().nullable(),
  // Enhanced motion
  finalAcceleration: z.any().optional().nullable(),
  finalRotationRate: z.any().optional().nullable(),
  motionInterval: z.number().optional().nullable(),
  // Enhanced GPS
  gpsLatitude: z.string().optional().nullable(),
  gpsLongitude: z.string().optional().nullable(),
  gpsAccuracy: z.string().optional().nullable(),
  gpsAltitude: z.string().optional().nullable(),
  gpsAltitudeAccuracy: z.string().optional().nullable(),
  gpsHeading: z.string().optional().nullable(),
  gpsSpeed: z.string().optional().nullable(),
  gpsCity: z.string().optional().nullable(),
  gpsState: z.string().optional().nullable(),
  gpsCountry: z.string().optional().nullable(),
  gpsPostalCode: z.string().optional().nullable(),
  ipAddress: z.string().optional().nullable(),
  serverIp: z.string().optional().nullable(),
  ipCity: z.string().optional().nullable(),
  ipRegion: z.string().optional().nullable(),
  ipCountry: z.string().optional().nullable(),
  ipLatitude: z.string().optional().nullable(),
  ipLongitude: z.string().optional().nullable(),
  // Enhanced network
  connectionType: z.string().optional().nullable(),
  connectionDownlink: z.string().optional().nullable(),
  connectionRtt: z.number().optional().nullable(),
  connectionSaveData: z.boolean().optional().nullable(),
  isp: z.string().optional().nullable(),
  retryAttempts: z.number().optional().nullable(),
  totalScanDuration: z.number().optional().nullable(),
  imageFileSize: z.number().optional().nullable(),
  imageWidth: z.number().optional().nullable(),
  imageHeight: z.number().optional().nullable(),
  errorMessage: z.string().optional().nullable(),
});

export type InsertScan = z.infer<typeof insertScanSchema>;
export type Scan = typeof scans.$inferSelect;

// Device Info table - tracks unique devices and their characteristics
export const deviceInfo = pgTable("device_info", {
  id: serial("id").primaryKey(),
  userAgent: text("user_agent").notNull().unique(), // Unique browser user agent
  deviceType: varchar("device_type").notNull(), // 'iOS', 'Android', 'Windows', 'macOS', 'Linux'
  platform: varchar("platform"), // More detailed platform info
  instructionText: text("instruction_text"), // Device-specific instructions (human-readable)
  
  // Camera capabilities discovered from device
  cameraCapabilities: jsonb("camera_capabilities"), // Full MediaTrackCapabilities object
  optimalConstraints: jsonb("optimal_constraints"), // Optimal constraints for this device
  
  firstSeen: timestamp("first_seen").notNull().defaultNow(),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
  accessCount: integer("access_count").notNull().default(1),
});

// Insert schema for device info
export const insertDeviceInfoSchema = createInsertSchema(deviceInfo).omit({
  id: true,
  firstSeen: true,
  lastSeen: true,
  accessCount: true,
}).extend({
  instructionText: z.string().optional().nullable(),
  platform: z.string().optional().nullable(),
  cameraCapabilities: z.any().optional().nullable(),
  optimalConstraints: z.any().optional().nullable(),
});

export type InsertDeviceInfo = z.infer<typeof insertDeviceInfoSchema>;
export type DeviceInfo = typeof deviceInfo.$inferSelect;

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
