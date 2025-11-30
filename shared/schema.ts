import { pgTable, serial, varchar, text, integer, boolean, timestamp, jsonb, unique, uniqueIndex, index } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Scans table - comprehensive telemetry and scan data storage
export const scans = pgTable("scans", {
  id: serial("id").primaryKey(),
  scanId: varchar("scan_id").notNull().unique(), // Unique ID for each scan
  
  // Scan metadata
  useCase: varchar("use_case").notNull(), // 'pdf417', 'ocr-id', 'ocr-card'
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  individualDeviceId: integer("individual_device_id"), // FK to individual_devices table
  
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
  platform: varchar("platform"), // DEPRECATED: Use operatingSystem instead (kept for backward compatibility)
  
  // Operating System, Kernel, and Architecture (NEW - clear distinction)
  operatingSystem: varchar("operating_system"), // User-facing OS: 'Android', 'iOS', 'iPadOS', 'Windows', 'macOS', 'ChromeOS', 'Linux'
  osKernel: varchar("os_kernel"), // Underlying kernel: 'Linux', 'NT', 'Darwin', 'BSD'
  cpuArchitecture: varchar("cpu_architecture"), // CPU instruction set: 'armv8l', 'aarch64', 'x86_64', 'x86', 'arm64'
  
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
  // New OS/Kernel/Architecture fields
  operatingSystem: z.string().optional().nullable(),
  osKernel: z.string().optional().nullable(),
  cpuArchitecture: z.string().optional().nullable(),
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
  motionInterval: z.number().optional().nullable().transform(val => {
    // Convert from seconds to milliseconds if value exists
    // DeviceMotionEvent.interval is in seconds (e.g., 0.0167 = 1/60)
    // Database expects milliseconds
    if (val !== null && val !== undefined) {
      return Math.round(val * 1000);
    }
    return val;
  }),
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

// Tracked Device Types table - tracks device TYPES and their expected hardware configuration
// Example: "iPhone 13 Pro on iOS 17.2.1" - all devices of this type share these characteristics
export const trackedDeviceTypes = pgTable("tracked_device_types", {
  id: serial("id").primaryKey(),
  userAgent: text("user_agent").notNull(), // User agent string (not unique - same UA can have different camera counts)
  deviceType: varchar("device_type").notNull(), // 'iOS', 'Android', 'Windows', 'macOS', 'Linux'
  platform: varchar("platform"), // DEPRECATED: Use operatingSystem instead (kept for backward compatibility)
  osVersion: varchar("os_version"), // Extracted OS version (e.g., "17.2.1", "13")
  
  // Operating System, Kernel, and Architecture (NEW - clear distinction)
  operatingSystem: varchar("operating_system"), // User-facing OS: 'Android', 'iOS', 'iPadOS', 'Windows', 'macOS', 'ChromeOS', 'Linux'
  osKernel: varchar("os_kernel"), // Underlying kernel: 'Linux', 'NT', 'Darwin', 'BSD'
  cpuArchitecture: varchar("cpu_architecture"), // CPU instruction set: 'armv8l', 'aarch64', 'x86_64', 'x86', 'arm64'
  
  // Device identification (parsed from user agent)
  make: varchar("make"), // Device manufacturer (e.g., "Apple", "Samsung", "Google", "Unknown")
  model: varchar("model"), // Technical model name (e.g., "SM-F936U1", "iPhone15,3", "Pixel 7", "Unknown")
  commonName: varchar("common_name"), // Common/marketing name (e.g., "Samsung Galaxy Z Fold 4", "iPhone 14 Pro")
  browserName: varchar("browser_name"), // Browser name (e.g., "Safari", "Chrome", "Firefox")
  browserVersion: varchar("browser_version"), // Browser version (e.g., "16.0", "119.0.0.0")
  
  instructionText: text("instruction_text"), // Device-specific scanning instructions
  
  // Device type fingerprint hash - unique identifier for this device type configuration
  // Generated from userAgent + cameraCount + hardwareConcurrency + maxTouchPoints
  // Unique constraint enforced at database level (partial index WHERE NOT NULL)
  deviceTypeFingerprintHash: varchar("device_type_fingerprint_hash", { length: 64 }), // SHA-256 hash
  
  // Device type fingerprint - hardware/software configuration expected for this device type
  deviceTypeFingerprint: jsonb("device_type_fingerprint"), // {
    // cpuCores: 8,
    // ramGB: 6,
    // maxTouchPoints: 5,
    // screenResolution: "1170x2532",
    // webglRenderer: "Apple GPU",
    // cameraCapabilities: { /* resolution ranges, focus modes, etc */ }
  // }
  
  // Camera capabilities discovered from device type (no deviceId/groupId)
  cameraCount: integer("camera_count"), // Number of cameras detected on device
  cameraCapabilities: jsonb("camera_capabilities"), // MediaTrackCapabilities without unique identifiers
  optimalConstraints: jsonb("optimal_constraints"), // Optimal camera constraints for this device type
  
  // Permission-free device type profile (Device Config 0.0)
  permissionFreeProfile: jsonb("permission_free_profile"), // Device type characteristics from permission-free collection
  
  firstSeen: timestamp("first_seen").notNull().defaultNow(),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
  accessCount: integer("access_count").notNull().default(1),
});

// Insert schema for tracked device types
export const insertTrackedDeviceTypeSchema = createInsertSchema(trackedDeviceTypes).omit({
  id: true,
  firstSeen: true,
  lastSeen: true,
  accessCount: true,
}).extend({
  instructionText: z.string().optional().nullable(),
  platform: z.string().optional().nullable(),
  osVersion: z.string().optional().nullable(),
  // New OS/Kernel/Architecture fields
  operatingSystem: z.string().optional().nullable(),
  osKernel: z.string().optional().nullable(),
  cpuArchitecture: z.string().optional().nullable(),
  // Device identification
  make: z.string().optional().nullable(),
  model: z.string().optional().nullable(),
  commonName: z.string().optional().nullable(),
  browserName: z.string().optional().nullable(),
  browserVersion: z.string().optional().nullable(),
  deviceTypeFingerprintHash: z.string().optional().nullable(),
  deviceTypeFingerprint: z.any().optional().nullable(),
  cameraCapabilities: z.any().optional().nullable(),
  optimalConstraints: z.any().optional().nullable(),
  permissionFreeProfile: z.any().optional().nullable(),
});

export type InsertTrackedDeviceType = z.infer<typeof insertTrackedDeviceTypeSchema>;
export type TrackedDeviceType = typeof trackedDeviceTypes.$inferSelect;

// Individual Devices table - tracks UNIQUE PHYSICAL DEVICES
// Example: One specific iPhone 13 Pro distinguished by its unique camera deviceId/groupId
export const individualDevices = pgTable("individual_devices", {
  id: serial("id").primaryKey(),
  deviceFingerprintHash: varchar("device_fingerprint_hash", { length: 64 }).notNull().unique(), // SHA-256 hash of unique identifiers
  
  // Stable fingerprint (permission-free components only - no camera IDs)
  // Used to link Device Config 0.0 and Open Device Config for the same physical device
  // UNIQUE constraint prevents race condition duplicates during concurrent requests
  stableFingerprintHash: varchar("stable_fingerprint_hash", { length: 64 }).unique(), // SHA-256 hash without camera IDs
  
  // Link to device type (foreign key for referential integrity)
  deviceTypeId: integer("device_type_id").references(() => trackedDeviceTypes.id),
  deviceTypeFingerprintHash: varchar("device_type_fingerprint_hash", { length: 64 }), // Hash of device type for linking
  
  // Browser information
  browserName: varchar("browser_name"), // Browser name (e.g., "Safari", "Chrome", "Firefox")
  browserVersion: varchar("browser_version"), // Browser version (e.g., "16.0", "119.0.0.0")
  
  // Operating System, Kernel, and Architecture (same as tracked_device_types)
  operatingSystem: varchar("operating_system"), // User-facing OS: 'Android', 'iOS', 'iPadOS', 'Windows', 'macOS'
  osKernel: varchar("os_kernel"), // Underlying kernel: 'Linux', 'NT', 'Darwin'
  cpuArchitecture: varchar("cpu_architecture"), // CPU instruction set: 'armv8l', 'aarch64', 'x86_64', 'x86', 'arm64'
  
  // Individual device fingerprint - unique identifiers that distinguish this physical device
  individualFingerprint: jsonb("individual_fingerprint"), // {
    // cameraDeviceIds: ["abc123", "def456"],
    // webglUnmaskedRenderer: "Apple A15 GPU",
    // batteryPattern: "unique charging behavior"
  // }
  
  // Camera unique identifiers (extracted for easy querying)
  cameraDeviceIds: text("camera_device_ids").array().default(sql`ARRAY[]::text[]`), // Array of camera truthId values (from track.getSettings().deviceId)
  cameraEnumeratedIds: text("camera_enumerated_ids").array().default(sql`ARRAY[]::text[]`), // Array of camera enumeratedId values (from enumerateDevices())
  
  // Full camera capabilities (including deviceId) for this individual device
  cameraCapabilities: jsonb("camera_capabilities"), // Array of full CameraCapabilities objects with deviceId
  
  // Optimal constraints for this individual device
  optimalConstraints: jsonb("optimal_constraints"), // OptimalConstraints object (pdf417, ocrId, ocrCard)
  
  // Raw WebRTC response (unprocessed data from browser API)
  rawWebRtcResponse: jsonb("raw_webrtc_response"), // { capabilities: track.getCapabilities(), settings: track.getSettings(), constraints: ... }
  
  // Permission-free device snapshot (Device Config 0.0)
  permissionFreeSnapshot: jsonb("permission_free_snapshot"), // Complete device info without camera permissions
  
  // Camera counts
  cameraCount: integer("camera_count").default(0), // Total number of cameras enumerated (before validation)
  rejectedCamerasCount: integer("rejected_cameras_count").default(0), // Number of cameras rejected during validation (black-feed, frozen-feed, etc.)
  
  // Authentication token (AES-256-CBC encrypted)
  currentToken: text("current_token"), // Encrypted authentication token for this device
  tokenCreatedAt: timestamp("token_created_at"), // When the current token was generated
  
  // IP addresses seen from this device
  currentIpAddress: varchar("current_ip_address"), // Most recent/presenting IP address
  ipAddressesSeen: text("ip_addresses_seen").array().default(sql`ARRAY[]::text[]`), // Array of IPs this device has used
  ipCity: varchar("ip_city"), // City for current IP address
  ipRegion: varchar("ip_region"), // State/region for current IP address
  ipCountry: varchar("ip_country"), // Country for current IP address
  
  // Fraud risk assessment
  riskScore: integer("risk_score").default(0), // 0-100 risk score
  isFlagged: boolean("is_flagged").default(false), // Flagged for manual review
  flagReason: text("flag_reason"), // Why this device was flagged
  
  firstSeen: timestamp("first_seen").notNull().defaultNow(),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
  scanCount: integer("scan_count").notNull().default(1), // Number of scans from this device
});

// Insert schema for individual devices
export const insertIndividualDeviceSchema = createInsertSchema(individualDevices).omit({
  id: true,
  firstSeen: true,
  lastSeen: true,
  scanCount: true,
}).extend({
  stableFingerprintHash: z.string().optional().nullable(),
  deviceTypeId: z.number().optional().nullable(),
  deviceTypeFingerprintHash: z.string().optional().nullable(),
  browserName: z.string().optional().nullable(),
  browserVersion: z.string().optional().nullable(),
  // NEW: OS/Kernel/Architecture fields
  operatingSystem: z.string().optional().nullable(),
  osKernel: z.string().optional().nullable(),
  cpuArchitecture: z.string().optional().nullable(),
  individualFingerprint: z.any().optional().nullable(),
  cameraDeviceIds: z.array(z.string().nullable()).optional().default([]), // Allow null to preserve array alignment
  cameraEnumeratedIds: z.array(z.string().nullable()).optional().default([]), // Allow null to preserve array alignment
  cameraCapabilities: z.any().optional().nullable(), // Full capabilities with deviceId
  optimalConstraints: z.any().optional().nullable(), // Optimal constraints for this device
  rawWebRtcResponse: z.any().optional().nullable(), // Raw WebRTC API response
  cameraCount: z.number().optional().default(0), // Total cameras enumerated
  rejectedCamerasCount: z.number().optional().default(0), // Rejected cameras count
  currentIpAddress: z.string().optional().nullable(),
  ipAddressesSeen: z.array(z.string()).optional().default([]),
  ipCity: z.string().optional().nullable(),
  ipRegion: z.string().optional().nullable(),
  ipCountry: z.string().optional().nullable(),
  riskScore: z.number().optional().default(0),
  isFlagged: z.boolean().optional().default(false),
  flagReason: z.string().optional().nullable(),
});

export type InsertIndividualDevice = z.infer<typeof insertIndividualDeviceSchema>;
export type IndividualDevice = typeof individualDevices.$inferSelect;

// Individual Devices History table - tracks ALL changes to individual devices over time
// Captures complete snapshots for audit trails, fraud detection, and behavioral analysis
export const individualDevicesHistory = pgTable("individual_devices_history", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }), // FK to parent device with CASCADE delete
  
  // Operation metadata
  operation: varchar("operation", { length: 20 }).notNull(), // 'insert', 'update', 'delete'
  changedFields: text("changed_fields").array(), // List of field names that changed (for updates)
  changeReason: text("change_reason"), // Why the change occurred (e.g., "new scan", "IP address change", "risk score update")
  
  // Complete snapshot of device state at this point in time
  deviceFingerprintHash: varchar("device_fingerprint_hash", { length: 64 }).notNull(),
  stableFingerprintHash: varchar("stable_fingerprint_hash", { length: 64 }),
  deviceTypeId: integer("device_type_id"),
  deviceTypeFingerprintHash: varchar("device_type_fingerprint_hash", { length: 64 }),
  
  // Browser information snapshot
  browserName: varchar("browser_name"),
  browserVersion: varchar("browser_version"),
  
  // Operating System, Kernel, and Architecture snapshot
  operatingSystem: varchar("operating_system"),
  osKernel: varchar("os_kernel"),
  cpuArchitecture: varchar("cpu_architecture"),
  
  // Device fingerprint snapshot
  individualFingerprint: jsonb("individual_fingerprint"),
  
  // Camera identifiers snapshot
  cameraDeviceIds: text("camera_device_ids").array(),
  cameraEnumeratedIds: text("camera_enumerated_ids").array(),
  
  // Camera data snapshot
  cameraCapabilities: jsonb("camera_capabilities"),
  optimalConstraints: jsonb("optimal_constraints"),
  rawWebRtcResponse: jsonb("raw_webrtc_response"),
  permissionFreeSnapshot: jsonb("permission_free_snapshot"),
  
  // Camera counts snapshot
  cameraCount: integer("camera_count"),
  rejectedCamerasCount: integer("rejected_cameras_count"),
  
  // Authentication token snapshot
  currentToken: text("current_token"),
  tokenCreatedAt: timestamp("token_created_at"),
  
  // IP address snapshot
  currentIpAddress: varchar("current_ip_address"),
  ipAddressesSeen: text("ip_addresses_seen").array(),
  ipCity: varchar("ip_city"),
  ipRegion: varchar("ip_region"),
  ipCountry: varchar("ip_country"),
  
  // Fraud risk assessment snapshot
  riskScore: integer("risk_score"),
  isFlagged: boolean("is_flagged"),
  flagReason: text("flag_reason"),
  
  // Scan count at this point in time
  scanCount: integer("scan_count"),
  
  // Device timestamps snapshot
  firstSeen: timestamp("first_seen"),
  lastSeen: timestamp("last_seen"),
  
  // When this history record was created (NOT the same as device timestamps)
  recordedAt: timestamp("recorded_at").notNull().defaultNow(),
}, (table) => ({
  // Non-unique index on device ID and timestamp for efficient history lookups
  deviceIdIdx: index("individual_devices_history_device_id_idx").on(table.individualDeviceId, table.recordedAt),
}));

// Insert schema for individual devices history
export const insertIndividualDeviceHistorySchema = createInsertSchema(individualDevicesHistory).omit({
  id: true,
  recordedAt: true,
}).extend({
  operation: z.enum(['insert', 'update', 'delete']),
  changedFields: z.array(z.string()).optional().nullable(),
  changeReason: z.string().optional().nullable(),
  stableFingerprintHash: z.string().optional().nullable(),
  deviceTypeId: z.number().optional().nullable(),
  deviceTypeFingerprintHash: z.string().optional().nullable(),
  browserName: z.string().optional().nullable(),
  browserVersion: z.string().optional().nullable(),
  operatingSystem: z.string().optional().nullable(),
  osKernel: z.string().optional().nullable(),
  cpuArchitecture: z.string().optional().nullable(),
  individualFingerprint: z.any().optional().nullable(),
  cameraDeviceIds: z.array(z.string()).optional().nullable(),
  cameraEnumeratedIds: z.array(z.string()).optional().nullable(),
  cameraCapabilities: z.any().optional().nullable(),
  optimalConstraints: z.any().optional().nullable(),
  rawWebRtcResponse: z.any().optional().nullable(),
  permissionFreeSnapshot: z.any().optional().nullable(),
  cameraCount: z.number().optional().nullable(),
  rejectedCamerasCount: z.number().optional().nullable(),
  currentToken: z.string().optional().nullable(),
  tokenCreatedAt: z.any().optional().nullable(),
  currentIpAddress: z.string().optional().nullable(),
  ipAddressesSeen: z.array(z.string()).optional().nullable(),
  ipCity: z.string().optional().nullable(),
  ipRegion: z.string().optional().nullable(),
  ipCountry: z.string().optional().nullable(),
  riskScore: z.number().optional().nullable(),
  isFlagged: z.boolean().optional().nullable(),
  flagReason: z.string().optional().nullable(),
  scanCount: z.number().optional().nullable(),
  firstSeen: z.any().optional().nullable(),
  lastSeen: z.any().optional().nullable(),
});

export type InsertIndividualDeviceHistory = z.infer<typeof insertIndividualDeviceHistorySchema>;
export type IndividualDeviceHistory = typeof individualDevicesHistory.$inferSelect;

// Platforms table - tracks specific device platforms defined as:
// Browser Type + Browser Version + Device Type + Device Model + OS Version
export const platforms = pgTable("platforms", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 50 }).notNull(), // 'iOS', 'Android', 'Windows', 'macOS', 'Linux'
  displayName: varchar("display_name", { length: 100 }).notNull(), // 'Apple iOS', 'Google Android', etc.
  
  // Platform identification (defines unique platform combination)
  browserName: varchar("browser_name", { length: 50 }).notNull(), // Browser name (e.g., "Safari", "Chrome", "Firefox")
  browserVersion: varchar("browser_version", { length: 50 }).notNull(), // Browser version (e.g., "16.3", "119.0.0.0")
  deviceType: varchar("device_type", { length: 50 }).notNull(), // Device type (e.g., "mobile", "tablet", "desktop")
  deviceMake: varchar("device_make", { length: 100 }).notNull(), // Device manufacturer (e.g., "Apple", "Samsung")
  deviceModel: varchar("device_model", { length: 150 }).notNull(), // Technical model (e.g., "iPhone15,3", "SM-F936U1")
  deviceModelFriendly: varchar("device_model_friendly", { length: 150 }), // Friendly name (e.g., "iPhone 14 Pro", "Galaxy Z Fold 4")
  osVersion: varchar("os_version", { length: 50 }).notNull(), // Operating system version (e.g., "17.1", "13")
  
  // Discovery strategy metadata
  discoveryStrategy: text("discovery_strategy"), // Description of camera enumeration approach
  requiresPermissionFirst: boolean("requires_permission_first").notNull().default(false), // iOS needs getUserMedia before enumerate
  prioritizeCamera0: boolean("prioritize_camera0").notNull().default(false), // Android-specific
  defaultCameraFacing: varchar("default_camera_facing", { length: 20 }), // 'environment', 'user', 'any'
  cameraOrderingStrategy: text("camera_ordering_strategy"), // How to reorder camera list
  
  // Expected camera label patterns (for validation)
  expectedCameraLabelPattern: text("expected_camera_label_pattern"), // Examples: "Camera 0", "Back Camera", "FaceTime HD Camera"
  
  // Platform quirks and notes
  platformNotes: text("platform_notes"), // Special considerations, bugs, workarounds
  webkitIssues: text("webkit_issues"), // iOS Safari/WebKit specific issues
  
  // Permission-free metadata (Device Config 0.0)
  permissionFreeSummary: jsonb("permission_free_summary"), // Aggregated summary of permission-free data from this platform
  
  // Statistics (updated by triggers or application logic)
  deviceTypeCount: integer("device_type_count").notNull().default(0), // Number of device types using this platform
  totalScans: integer("total_scans").notNull().default(0), // Total scans from this platform
  
  // Timestamps
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  // Composite unique constraint on platform-defining fields
  // Note: deviceType (mobile/tablet/desktop) is NOT part of uniqueness
  // because foldable devices like Samsung Galaxy Z Fold report different
  // device types depending on fold state, but are still the same device model
  platformUnique: uniqueIndex("platform_unique_idx").on(
    table.name,
    table.browserName,
    table.browserVersion,
    table.deviceMake,
    table.deviceModel,
    table.osVersion
  ),
}));

// Insert schema for platforms
export const insertPlatformSchema = createInsertSchema(platforms).omit({
  id: true,
  deviceTypeCount: true,
  totalScans: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  deviceModelFriendly: z.string().optional().nullable(),
  discoveryStrategy: z.string().optional().nullable(),
  defaultCameraFacing: z.string().optional().nullable(),
  cameraOrderingStrategy: z.string().optional().nullable(),
  expectedCameraLabelPattern: z.string().optional().nullable(),
  platformNotes: z.string().optional().nullable(),
  webkitIssues: z.string().optional().nullable(),
});

export type InsertPlatform = z.infer<typeof insertPlatformSchema>;
export type Platform = typeof platforms.$inferSelect;

// Device Configurations table - unique device configurations with composite unique key
// Represents a specific combination of make, model, platform, browser version, and OS version
// Links to platforms table for OS-level discovery strategy inheritance
export const deviceConfigurations = pgTable("device_configurations", {
  id: serial("id").primaryKey(),
  
  // Composite unique identifier components
  make: varchar("make", { length: 100 }).notNull(), // Device manufacturer (e.g., "Apple", "Samsung", "Google", "Unknown")
  model: varchar("model", { length: 100 }).notNull(), // Technical model name (e.g., "SM-F936U1", "iPhone15,3", "Pixel 7", "Unknown")
  commonName: varchar("common_name", { length: 150 }), // Common/marketing name (e.g., "Samsung Galaxy Z Fold 4", "iPhone 14 Pro")
  platform: varchar("platform", { length: 50 }).notNull(), // Platform/OS (e.g., "iOS", "Android", "Windows")
  browserVersion: varchar("browser_version", { length: 50 }).notNull(), // Browser version (e.g., "16.0", "119.0.0.0")
  osVersion: varchar("os_version", { length: 50 }).notNull(), // Operating system version (e.g., "17.1", "13")
  
  // Foreign key to platforms table (for OS-level strategy inheritance)
  platformId: integer("platform_id").references(() => platforms.id),
  
  // Browser information
  browserName: varchar("browser_name", { length: 50 }), // Browser name (e.g., "Safari", "Chrome", "Firefox")
  
  // Camera discovery overrides (inherit from platform if null)
  discoveryStrategy: text("discovery_strategy"), // Override platform discovery strategy
  requiresPermissionFirst: boolean("requires_permission_first"), // Override permission requirement
  prioritizeCamera0: boolean("prioritize_camera0"), // Override camera 0 prioritization
  defaultCameraFacing: varchar("default_camera_facing", { length: 20 }), // Override default facing mode
  cameraOrderingStrategy: text("camera_ordering_strategy"), // Override ordering strategy
  
  // Device-specific optimizations
  optimalConstraints: jsonb("optimal_constraints"), // Device-specific optimal camera constraints
  instructionText: text("instruction_text"), // Device-specific scanning instructions
  
  // Data quality flags
  needsManualReview: boolean("needs_manual_review").notNull().default(false), // Make/model parsed but needs confirmation
  
  // Session tracking
  activeSessionId: varchar("active_session_id", { length: 36 }), // FK to device_config_sessions.sessionId (current active session)
  
  // Statistics
  deviceCount: integer("device_count").notNull().default(0), // Number of individual devices with this configuration
  scanCount: integer("scan_count").notNull().default(0), // Total scans from this configuration
  
  // Timestamps
  firstSeen: timestamp("first_seen").notNull().defaultNow(),
  lastSeen: timestamp("last_seen").notNull().defaultNow(),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  // Composite unique constraint on the five key fields
  uniqueConfiguration: unique("unique_device_configuration").on(
    table.make,
    table.model,
    table.platform,
    table.browserVersion,
    table.osVersion
  ),
}));

// Insert schema for device configurations
export const insertDeviceConfigurationSchema = createInsertSchema(deviceConfigurations).omit({
  id: true,
  deviceCount: true,
  scanCount: true,
  firstSeen: true,
  lastSeen: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  platformId: z.number().optional().nullable(),
  browserName: z.string().optional().nullable(),
  discoveryStrategy: z.string().optional().nullable(),
  requiresPermissionFirst: z.boolean().optional().nullable(),
  prioritizeCamera0: z.boolean().optional().nullable(),
  defaultCameraFacing: z.string().optional().nullable(),
  cameraOrderingStrategy: z.string().optional().nullable(),
  optimalConstraints: z.any().optional().nullable(),
  instructionText: z.string().optional().nullable(),
  needsManualReview: z.boolean().optional().default(false),
});

export type InsertDeviceConfiguration = z.infer<typeof insertDeviceConfigurationSchema>;
export type DeviceConfiguration = typeof deviceConfigurations.$inferSelect;

// Device Config Sessions table - tracks device configuration sessions for test isolation
// Each session represents a period of activity for a specific device configuration
export const deviceConfigSessions = pgTable("device_config_sessions", {
  id: serial("id").primaryKey(),
  sessionId: varchar("session_id", { length: 36 }).notNull().unique().default(sql`gen_random_uuid()`), // UUID for session tracking
  deviceConfigId: integer("device_config_id").notNull().references(() => deviceConfigurations.id), // FK to device_configurations
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id), // FK to individual_devices (required for deterministic linkage)
  isActive: boolean("is_active").notNull().default(true), // Only one active session per deviceConfigId
  startedAt: timestamp("started_at").notNull().defaultNow(),
  endedAt: timestamp("ended_at"), // Null while active, set when session closes
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceConfigSessionSchema = createInsertSchema(deviceConfigSessions).omit({
  id: true,
  sessionId: true,
  startedAt: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceConfigSession = z.infer<typeof insertDeviceConfigSessionSchema>;
export type DeviceConfigSession = typeof deviceConfigSessions.$inferSelect;

// Authentication logs table - stores all device authentication events
export const authenticationLogs = pgTable("authentication_logs", {
  id: serial("id").primaryKey(),
  timestamp: timestamp("timestamp").notNull().defaultNow(),
  sessionId: varchar("session_id", { length: 36 }), // FK to device_config_sessions (links logs to session)
  deviceConfigId: integer("device_config_id"), // FK to device_configurations (direct link for filtering)
  individualDeviceId: integer("individual_device_id"), // FK to individual_devices
  browserName: varchar("browser_name"),
  browserVersion: varchar("browser_version"),
  platform: varchar("platform"),
  model: varchar("model"),
  make: varchar("make"),
  osVersion: varchar("os_version"),
  ipAddress: varchar("ip_address"),
  userAgent: text("user_agent"),
  isNewDevice: boolean("is_new_device").default(false),
  rawLogMessage: text("raw_log_message"), // Full authentication log message
});

export const insertAuthenticationLogSchema = createInsertSchema(authenticationLogs).omit({
  id: true,
  timestamp: true,
});

export type InsertAuthenticationLog = z.infer<typeof insertAuthenticationLogSchema>;
export type AuthenticationLog = typeof authenticationLogs.$inferSelect;

// Test Cases table - stores individual test procedures from INDIVIDUAL_DEVICE_TESTING_RULES.md
export const testCases = pgTable("test_cases", {
  id: serial("id").primaryKey(),
  ruleNumber: varchar("rule_number", { length: 20 }).notNull(), // "0", "1", "2", etc.
  ruleName: varchar("rule_name", { length: 255 }).notNull(), // "Device Type & Browser Version Recognition"
  testNumber: varchar("test_number", { length: 20 }).notNull(), // "0.1", "0.2", "1.1", etc.
  testName: varchar("test_name", { length: 255 }).notNull(), // "Verify Device Type Recognition"
  testDescription: text("test_description").notNull(), // Full description of what to test
  category: varchar("category", { length: 50 }).notNull(), // "foundation", "camera", "authentication", etc.
  priority: varchar("priority", { length: 20 }).notNull().default("medium"), // "critical", "high", "medium", "low"
  isActive: boolean("is_active").notNull().default(true), // Can disable tests temporarily
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

// Test Runs table - tracks when tests are executed
export const testRuns = pgTable("test_runs", {
  id: serial("id").primaryKey(),
  runName: varchar("run_name", { length: 255 }).notNull(), // "Manual Test Run 2025-11-22"
  runType: varchar("run_type", { length: 50 }).notNull().default("manual"), // "manual", "automated", "regression"
  environment: varchar("environment", { length: 50 }).notNull().default("development"), // "development", "staging", "production"
  deviceInfo: jsonb("device_info"), // Information about the device used for testing
  startedAt: timestamp("started_at").notNull().defaultNow(),
  completedAt: timestamp("completed_at"),
  status: varchar("status", { length: 20 }).notNull().default("in_progress"), // "in_progress", "completed", "failed"
  totalTests: integer("total_tests").notNull().default(0),
  passedTests: integer("passed_tests").notNull().default(0),
  failedTests: integer("failed_tests").notNull().default(0),
  skippedTests: integer("skipped_tests").notNull().default(0),
  notes: text("notes"), // Overall notes about the test run
});

// Test Results table - stores results of individual test executions
export const testResults = pgTable("test_results", {
  id: serial("id").primaryKey(),
  testRunId: integer("test_run_id").notNull().references(() => testRuns.id),
  testCaseId: integer("test_case_id").notNull().references(() => testCases.id),
  status: varchar("status", { length: 20 }).notNull(), // "passed", "failed", "skipped"
  executedAt: timestamp("executed_at").notNull().defaultNow(),
  duration: integer("duration"), // Test duration in milliseconds
  errorMessage: text("error_message"), // If failed, what went wrong
  evidence: jsonb("evidence"), // Screenshots, logs, database queries, etc.
  notes: text("notes"), // Tester notes
});

// Insert schemas
export const insertTestCaseSchema = createInsertSchema(testCases).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const insertTestRunSchema = createInsertSchema(testRuns).omit({
  id: true,
  startedAt: true,
});

export const insertTestResultSchema = createInsertSchema(testResults).omit({
  id: true,
  executedAt: true,
});

export type InsertTestCase = z.infer<typeof insertTestCaseSchema>;
export type TestCase = typeof testCases.$inferSelect;

export type InsertTestRun = z.infer<typeof insertTestRunSchema>;
export type TestRun = typeof testRuns.$inferSelect;

export type InsertTestResult = z.infer<typeof insertTestResultSchema>;
export type TestResult = typeof testResults.$inferSelect;

// Baseline Test Device table - stores the selected baseline platform for validation testing
// Singleton table (one row) that tracks which platform is used as the expected baseline
export const baselineTestDevice = pgTable("baseline_test_device", {
  id: serial("id").primaryKey(),
  platformId: integer("platform_id").notNull().references(() => platforms.id), // FK to platforms
  selectedAt: timestamp("selected_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertBaselineTestDeviceSchema = createInsertSchema(baselineTestDevice).omit({
  id: true,
  selectedAt: true,
  updatedAt: true,
});

export type InsertBaselineTestDevice = z.infer<typeof insertBaselineTestDeviceSchema>;
export type BaselineTestDevice = typeof baselineTestDevice.$inferSelect;

// ============================================================================
// NORMALIZED DEVICE DATA TABLES
// Separate tables for nested JSON data from individual_devices
// ============================================================================

// Device WebGL table - WebGL fingerprint data
export const deviceWebgl = pgTable("device_webgl", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }).unique(), // One-to-one relationship
  vendor: varchar("vendor"), // GPU vendor (e.g., "Qualcomm", "Apple Inc.")
  renderer: varchar("renderer"), // GPU model (e.g., "Adreno (TM) 730", "Apple GPU")
  version: varchar("version"), // WebGL version (e.g., "WebGL 1.0 (OpenGL ES 2.0 Chromium)")
  maxTextureSize: integer("max_texture_size"), // Maximum texture size in pixels
  maxViewportDimsWidth: integer("max_viewport_dims_width"), // Maximum viewport width
  maxViewportDimsHeight: integer("max_viewport_dims_height"), // Maximum viewport height
  shadingLanguageVersion: varchar("shading_language_version"), // GLSL version
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceWebglSchema = createInsertSchema(deviceWebgl).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceWebgl = z.infer<typeof insertDeviceWebglSchema>;
export type DeviceWebgl = typeof deviceWebgl.$inferSelect;

// Device Screen table - Screen capabilities
export const deviceScreen = pgTable("device_screen", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }).unique(), // One-to-one relationship
  width: integer("width"), // Screen width in pixels
  height: integer("height"), // Screen height in pixels
  availWidth: integer("avail_width"), // Available width (excluding toolbars)
  availHeight: integer("avail_height"), // Available height (excluding toolbars)
  colorDepth: integer("color_depth"), // Color depth in bits
  pixelDepth: integer("pixel_depth"), // Pixel depth in bits
  orientation: varchar("orientation"), // Screen orientation (e.g., "portrait-primary", "landscape-primary")
  devicePixelRatio: varchar("device_pixel_ratio"), // Device pixel ratio (e.g., "2.625", "3")
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceScreenSchema = createInsertSchema(deviceScreen).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceScreen = z.infer<typeof insertDeviceScreenSchema>;
export type DeviceScreen = typeof deviceScreen.$inferSelect;

// Device Battery table - Battery status
export const deviceBattery = pgTable("device_battery", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }).unique(), // One-to-one relationship
  level: varchar("level"), // Battery level (0.0 to 1.0)
  charging: boolean("charging"), // Is battery charging
  chargingTime: varchar("charging_time"), // Time until fully charged (seconds, can be fractional or null/Infinity)
  dischargingTime: varchar("discharging_time"), // Time until battery depleted (seconds, can be fractional or null/Infinity)
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceBatterySchema = createInsertSchema(deviceBattery).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceBattery = z.infer<typeof insertDeviceBatterySchema>;
export type DeviceBattery = typeof deviceBattery.$inferSelect;

// Device Navigator table - Navigator/browser capabilities
export const deviceNavigator = pgTable("device_navigator", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }).unique(), // One-to-one relationship
  hardwareConcurrency: integer("hardware_concurrency"), // Number of CPU cores
  deviceMemory: integer("device_memory"), // RAM in GB
  maxTouchPoints: integer("max_touch_points"), // Maximum simultaneous touch points
  platform: varchar("platform"), // Platform string (e.g., "Linux armv8l")
  userAgent: text("user_agent"), // Full user agent string
  language: varchar("language"), // Browser language (e.g., "en-US")
  languages: text("languages").array(), // Array of accepted languages
  vendor: varchar("vendor"), // Browser vendor (e.g., "Google Inc.")
  onLine: boolean("on_line"), // Is online
  cookieEnabled: boolean("cookie_enabled"), // Are cookies enabled
  vendorSub: varchar("vendor_sub"), // Browser vendor sub-version
  productSub: varchar("product_sub"), // Browser product sub-version (e.g., "20030107")
  appName: varchar("app_name"), // Application name (e.g., "Netscape")
  appVersion: text("app_version"), // Application version string
  appCodeName: varchar("app_code_name"), // Application code name (e.g., "Mozilla")
  doNotTrack: varchar("do_not_track"), // Do Not Track preference (e.g., "1", "0", null)
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceNavigatorSchema = createInsertSchema(deviceNavigator).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceNavigator = z.infer<typeof insertDeviceNavigatorSchema>;
export type DeviceNavigator = typeof deviceNavigator.$inferSelect;

// Device Window table - Window/viewport data
export const deviceWindow = pgTable("device_window", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }).unique(), // One-to-one relationship
  innerWidth: integer("inner_width"), // Viewport inner width
  innerHeight: integer("inner_height"), // Viewport inner height
  outerWidth: integer("outer_width"), // Window outer width
  outerHeight: integer("outer_height"), // Window outer height
  isSecureContext: boolean("is_secure_context"), // Is HTTPS
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceWindowSchema = createInsertSchema(deviceWindow).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceWindow = z.infer<typeof insertDeviceWindowSchema>;
export type DeviceWindow = typeof deviceWindow.$inferSelect;

// Device Cameras table - Individual camera capabilities (one row per camera)
export const deviceCameras = pgTable("device_cameras", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }), // Many-to-one relationship
  cameraIndex: integer("camera_index").notNull(), // Camera index in array (0, 1, 2, etc.)
  deviceId: varchar("device_id"), // Camera truth ID from track.getSettings().deviceId
  enumeratedId: varchar("enumerated_id"), // Camera enumerated ID from enumerateDevices()
  label: varchar("label"), // Camera label (e.g., "camera2 0, facing back")
  
  // Resolution capabilities
  widthMin: integer("width_min"),
  widthMax: integer("width_max"),
  heightMin: integer("height_min"),
  heightMax: integer("height_max"),
  aspectRatioMin: varchar("aspect_ratio_min"),
  aspectRatioMax: varchar("aspect_ratio_max"),
  frameRateMin: varchar("frame_rate_min"),
  frameRateMax: varchar("frame_rate_max"),
  
  // Focus capabilities
  focusMode: text("focus_mode").array(), // Array of supported focus modes
  focusDistanceMin: varchar("focus_distance_min"),
  focusDistanceMax: varchar("focus_distance_max"),
  
  // Exposure capabilities
  exposureMode: text("exposure_mode").array(), // Array of supported exposure modes
  exposureCompensationMin: varchar("exposure_compensation_min"),
  exposureCompensationMax: varchar("exposure_compensation_max"),
  exposureCompensationStep: varchar("exposure_compensation_step"),
  exposureTimeMin: varchar("exposure_time_min"),
  exposureTimeMax: varchar("exposure_time_max"),
  isoMin: integer("iso_min"),
  isoMax: integer("iso_max"),
  isoStep: integer("iso_step"),
  
  // White balance
  whiteBalanceMode: text("white_balance_mode").array(), // Array of supported white balance modes
  colorTemperatureMin: integer("color_temperature_min"),
  colorTemperatureMax: integer("color_temperature_max"),
  colorTemperatureStep: integer("color_temperature_step"),
  
  // Other capabilities
  torch: boolean("torch"), // Has flash/torch
  zoomMin: varchar("zoom_min"),
  zoomMax: varchar("zoom_max"),
  zoomStep: varchar("zoom_step"),
  brightnessMin: varchar("brightness_min"),
  brightnessMax: varchar("brightness_max"),
  brightnessStep: varchar("brightness_step"),
  contrastMin: varchar("contrast_min"),
  contrastMax: varchar("contrast_max"),
  contrastStep: varchar("contrast_step"),
  saturationMin: varchar("saturation_min"),
  saturationMax: varchar("saturation_max"),
  saturationStep: varchar("saturation_step"),
  sharpnessMin: varchar("sharpness_min"),
  sharpnessMax: varchar("sharpness_max"),
  sharpnessStep: varchar("sharpness_step"),
  
  // Raw data (for reference)
  rawCapabilities: jsonb("raw_capabilities"),
  rawSettings: jsonb("raw_settings"),
  
  // ImageCapture Photo Capabilities (from getPhotoCapabilities() - different from video stream)
  // These represent the still photo resolution range, which may differ from video stream resolution
  photoWidthMin: integer("photo_width_min"), // Min still photo width
  photoWidthMax: integer("photo_width_max"), // Max still photo width (e.g., 4080)
  photoHeightMin: integer("photo_height_min"), // Min still photo height
  photoHeightMax: integer("photo_height_max"), // Max still photo height (e.g., 3060)
  photoAspectRatio: varchar("photo_aspect_ratio"), // Calculated aspect ratio of max photo dimensions (e.g., "0.75")
  rawPhotoCapabilities: jsonb("raw_photo_capabilities"), // Raw PhotoCapabilities object from ImageCapture API
  
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  // Composite unique index on device + camera index
  deviceCameraIdx: uniqueIndex("device_cameras_device_id_camera_index_idx").on(table.individualDeviceId, table.cameraIndex),
}));

export const insertDeviceCameraSchema = createInsertSchema(deviceCameras).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceCamera = z.infer<typeof insertDeviceCameraSchema>;
export type DeviceCamera = typeof deviceCameras.$inferSelect;

// Device Client Hints table - User-Agent Client Hints API data (Chrome 90+)
export const deviceClientHints = pgTable("device_client_hints", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }).unique(), // One-to-one relationship
  platform: varchar("platform"), // OS platform (e.g., "Android", "Windows", "macOS")
  platformVersion: varchar("platform_version"), // OS version (e.g., "16.0.0", "13.0.0")
  model: varchar("model"), // Device model (e.g., "SM-F936U1", "SM-G988U")
  architecture: varchar("architecture"), // CPU architecture (e.g., "arm", "x86")
  bitness: varchar("bitness"), // CPU bitness (e.g., "64", "32")
  mobile: boolean("mobile"), // Is mobile device
  uaFullVersion: varchar("ua_full_version"), // Full browser version (e.g., "142.0.7444.171")
  brands: jsonb("brands"), // Array of brand objects [{brand: "Chrome", version: "142"}]
  fullVersionList: jsonb("full_version_list"), // Array of full version objects [{brand: "Chrome", version: "142.0.7444.171"}]
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceClientHintsSchema = createInsertSchema(deviceClientHints).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceClientHints = z.infer<typeof insertDeviceClientHintsSchema>;
export type DeviceClientHints = typeof deviceClientHints.$inferSelect;

// Device Connection table - Network Information API data
export const deviceConnection = pgTable("device_connection", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }).unique(), // One-to-one relationship
  effectiveType: varchar("effective_type"), // Network type (e.g., "4g", "3g", "2g", "slow-2g")
  downlink: varchar("downlink"), // Estimated downlink speed in Mbps
  rtt: integer("rtt"), // Estimated round-trip time in milliseconds
  saveData: boolean("save_data"), // Data saver mode enabled
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceConnectionSchema = createInsertSchema(deviceConnection).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceConnection = z.infer<typeof insertDeviceConnectionSchema>;
export type DeviceConnection = typeof deviceConnection.$inferSelect;

// Device Rejected Cameras table - Cameras that failed feed validation (black/frozen)
export const deviceRejectedCameras = pgTable("device_rejected_cameras", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }), // Many-to-one relationship
  cameraIndex: integer("camera_index").notNull(), // Camera index in the original array
  label: varchar("label"), // Camera label (e.g., "camera2 0, facing back")
  reason: varchar("reason"), // Rejection reason (e.g., "black-feed", "frozen-feed", "play-failed", "frame-capture-failed", "no-dimensions")
  avgBrightness: varchar("avg_brightness"), // Average brightness value (for black-feed detection)
  frameDiff: varchar("frame_diff"), // Frame difference value (for frozen-feed detection)
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  // Composite unique index on device + camera index
  deviceRejectedCameraIdx: uniqueIndex("device_rejected_cameras_device_id_camera_index_idx").on(table.individualDeviceId, table.cameraIndex),
}));

export const insertDeviceRejectedCameraSchema = createInsertSchema(deviceRejectedCameras).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceRejectedCamera = z.infer<typeof insertDeviceRejectedCameraSchema>;
export type DeviceRejectedCamera = typeof deviceRejectedCameras.$inferSelect;

// Device Optimal Constraints table - Generated optimal constraints per camera
export const deviceOptimalConstraints = pgTable("device_optimal_constraints", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }), // Many-to-one relationship
  cameraIndex: integer("camera_index").notNull(), // Camera index in the array
  deviceId: varchar("device_id"), // Camera device ID
  enumeratedId: varchar("enumerated_id"), // Camera enumerated ID
  label: varchar("label"), // Camera label
  constraints: jsonb("constraints"), // The generated optimal constraints object
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, (table) => ({
  // Composite unique index on device + camera index
  deviceOptimalConstraintIdx: uniqueIndex("device_optimal_constraints_device_id_camera_index_idx").on(table.individualDeviceId, table.cameraIndex),
}));

export const insertDeviceOptimalConstraintSchema = createInsertSchema(deviceOptimalConstraints).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceOptimalConstraint = z.infer<typeof insertDeviceOptimalConstraintSchema>;
export type DeviceOptimalConstraint = typeof deviceOptimalConstraints.$inferSelect;

// Device Android Probe table - Android-specific probe results
export const deviceAndroidProbe = pgTable("device_android_probe", {
  id: serial("id").primaryKey(),
  individualDeviceId: integer("individual_device_id").notNull().references(() => individualDevices.id, { onDelete: 'cascade' }).unique(), // One-to-one relationship
  secureContext: boolean("secure_context"), // Was probe run in secure context (HTTPS)
  userAgent: text("user_agent"), // User agent during probe
  origin: varchar("origin"), // Origin URL during probe
  totalCamerasFound: integer("total_cameras_found"), // Total cameras found during probe
  frontCamerasCount: integer("front_cameras_count"), // Number of front-facing cameras
  backCamerasCount: integer("back_cameras_count"), // Number of back-facing cameras
  probeStrategy: varchar("probe_strategy"), // Strategy used (e.g., "comprehensive", "basic")
  probeResults: jsonb("probe_results"), // Full probe results array
  errors: jsonb("errors"), // Any errors encountered during probe
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
});

export const insertDeviceAndroidProbeSchema = createInsertSchema(deviceAndroidProbe).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertDeviceAndroidProbe = z.infer<typeof insertDeviceAndroidProbeSchema>;
export type DeviceAndroidProbe = typeof deviceAndroidProbe.$inferSelect;

// Legacy export for backward compatibility (maps to tracked device types)
export const deviceInfo = trackedDeviceTypes;
export const insertDeviceInfoSchema = insertTrackedDeviceTypeSchema;
export type InsertDeviceInfo = InsertTrackedDeviceType;
export type DeviceInfo = TrackedDeviceType;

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
