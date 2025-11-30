import { db } from "./db";
import { 
  scans, 
  trackedDeviceTypes,
  individualDevices,
  individualDevicesHistory,
  platforms,
  deviceConfigurations,
  deviceConfigSessions,
  testCases,
  testRuns,
  testResults,
  authenticationLogs,
  baselineTestDevice,
  // Normalized device data tables
  deviceWebgl,
  deviceScreen,
  deviceBattery,
  deviceNavigator,
  deviceWindow,
  deviceCameras,
  deviceClientHints,
  deviceConnection,
  deviceRejectedCameras,
  deviceOptimalConstraints,
  deviceAndroidProbe,
  type Scan, 
  type InsertScan, 
  type TrackedDeviceType, 
  type InsertTrackedDeviceType,
  type IndividualDevice,
  type InsertIndividualDevice,
  type IndividualDeviceHistory,
  type InsertIndividualDeviceHistory,
  type Platform,
  type InsertPlatform,
  type DeviceConfiguration,
  type InsertDeviceConfiguration,
  type DeviceConfigSession,
  type InsertDeviceConfigSession,
  type TestCase,
  type InsertTestCase,
  type TestRun,
  type InsertTestRun,
  type TestResult,
  type InsertTestResult,
  type AuthenticationLog,
  type InsertAuthenticationLog,
  type BaselineTestDevice,
  type InsertBaselineTestDevice,
  // Normalized device data types
  type DeviceWebgl,
  type InsertDeviceWebgl,
  type DeviceScreen,
  type InsertDeviceScreen,
  type DeviceBattery,
  type InsertDeviceBattery,
  type DeviceNavigator,
  type InsertDeviceNavigator,
  type DeviceWindow,
  type InsertDeviceWindow,
  type DeviceCamera,
  type InsertDeviceCamera,
  type DeviceClientHints,
  type InsertDeviceClientHints,
  type DeviceConnection,
  type InsertDeviceConnection,
  type DeviceRejectedCamera,
  type InsertDeviceRejectedCamera,
  type DeviceOptimalConstraint,
  type InsertDeviceOptimalConstraint,
  type DeviceAndroidProbe,
  type InsertDeviceAndroidProbe,
  // Legacy aliases
  deviceInfo,
  type DeviceInfo, 
  type InsertDeviceInfo 
} from "@shared/schema";
import { desc, eq, sql, and, or } from "drizzle-orm";

/**
 * Startup migration: Ensure partial unique index exists for device type fingerprint
 * This runs on every server start to ensure fresh deployments have the required index
 */
export async function ensureDeviceTypeFingerprintIndex(): Promise<void> {
  try {
    await db.execute(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS tracked_device_types_fingerprint_hash_unique 
      ON tracked_device_types(device_type_fingerprint_hash) 
      WHERE device_type_fingerprint_hash IS NOT NULL
    `);
    console.log("✓ Device type fingerprint index verified");
  } catch (error) {
    console.error("✗ Failed to create device type fingerprint index:", error);
    throw error;
  }
}

/**
 * Helper function to create a history record for an individual device
 * Captures complete snapshot for audit trails and fraud detection
 */
async function recordDeviceHistory(
  device: IndividualDevice,
  operation: 'insert' | 'update' | 'delete',
  changedFields?: string[],
  changeReason?: string
): Promise<void> {
  try {
    const historyRecord: InsertIndividualDeviceHistory = {
      individualDeviceId: device.id,
      operation,
      changedFields: changedFields || null,
      changeReason: changeReason || null,
      
      // Complete snapshot of device state
      deviceFingerprintHash: device.deviceFingerprintHash,
      stableFingerprintHash: device.stableFingerprintHash,
      deviceTypeId: device.deviceTypeId,
      deviceTypeFingerprintHash: device.deviceTypeFingerprintHash,
      
      browserName: device.browserName,
      browserVersion: device.browserVersion,
      
      operatingSystem: device.operatingSystem,
      osKernel: device.osKernel,
      cpuArchitecture: device.cpuArchitecture,
      
      individualFingerprint: device.individualFingerprint,
      cameraDeviceIds: device.cameraDeviceIds,
      cameraEnumeratedIds: device.cameraEnumeratedIds,
      cameraCapabilities: device.cameraCapabilities,
      optimalConstraints: device.optimalConstraints,
      rawWebRtcResponse: device.rawWebRtcResponse,
      permissionFreeSnapshot: device.permissionFreeSnapshot,
      
      cameraCount: device.cameraCount,
      rejectedCamerasCount: device.rejectedCamerasCount,
      
      currentToken: device.currentToken,
      tokenCreatedAt: device.tokenCreatedAt,
      
      currentIpAddress: device.currentIpAddress,
      ipAddressesSeen: device.ipAddressesSeen,
      ipCity: device.ipCity,
      ipRegion: device.ipRegion,
      ipCountry: device.ipCountry,
      
      riskScore: device.riskScore,
      isFlagged: device.isFlagged,
      flagReason: device.flagReason,
      
      scanCount: device.scanCount,
      firstSeen: device.firstSeen,
      lastSeen: device.lastSeen,
    };
    
    await db.insert(individualDevicesHistory).values(historyRecord);
  } catch (error) {
    console.error("[recordDeviceHistory] Failed to create history record:", error);
    // Don't throw - history recording failure shouldn't break the main operation
  }
}

/**
 * Helper function to compare two device objects and determine which fields changed
 */
function getChangedFields(oldDevice: IndividualDevice, newDevice: Partial<IndividualDevice>): string[] {
  const changed: string[] = [];
  
  // List of non-array fields to track for changes
  const fieldsToTrack: (keyof IndividualDevice)[] = [
    'deviceTypeId', 'stableFingerprintHash', 'deviceTypeFingerprintHash',
    'browserName', 'browserVersion',
    'operatingSystem', 'osKernel', 'cpuArchitecture',
    'individualFingerprint', 'cameraCapabilities', 'optimalConstraints', 
    'rawWebRtcResponse', 'permissionFreeSnapshot',
    'cameraCount', 'rejectedCamerasCount',
    'currentToken', 'currentIpAddress', 'ipCity', 'ipRegion', 'ipCountry',
    'riskScore', 'isFlagged', 'flagReason'
  ];
  
  // Check non-array fields using JSON comparison
  for (const field of fieldsToTrack) {
    if (newDevice[field] !== undefined && JSON.stringify(oldDevice[field]) !== JSON.stringify(newDevice[field])) {
      changed.push(field);
    }
  }
  
  // Check array fields separately with proper comparison
  // Note: Array fields in upsertIndividualDevice use SQL to merge/deduplicate,
  // so we need to check if ANY new values are being added
  const arrayFields: (keyof IndividualDevice)[] = ['cameraDeviceIds', 'cameraEnumeratedIds', 'ipAddressesSeen'];
  for (const field of arrayFields) {
    const newValue = newDevice[field];
    const oldValue = oldDevice[field];
    
    if (newValue !== undefined) {
      // Compare arrays by their serialized form
      const oldArray = Array.isArray(oldValue) ? oldValue : [];
      const newArray = Array.isArray(newValue) ? newValue : [];
      
      // If new values are being added (not just the same array), mark as changed
      if (JSON.stringify(oldArray.sort()) !== JSON.stringify(newArray.sort())) {
        changed.push(field);
      }
    }
  }
  
  return changed;
}

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  // Scan operations
  createScan(scan: InsertScan): Promise<Scan>;
  updateScan(scanId: string, updates: Partial<InsertScan>): Promise<Scan | undefined>;
  getScan(scanId: string): Promise<Scan | undefined>;
  getAllScans(limit?: number, offset?: number): Promise<Scan[]>;
  getRecentScans(limit: number, offset?: number): Promise<Scan[]>;
  
  // Device Type operations (tracks device types by user agent)
  upsertDeviceType(device: InsertTrackedDeviceType): Promise<TrackedDeviceType>;
  getDeviceType(userAgent: string): Promise<TrackedDeviceType | undefined>;
  getDeviceTypeById(id: number): Promise<TrackedDeviceType | undefined>;
  getDeviceTypeByFingerprint(fingerprintHash: string): Promise<TrackedDeviceType | undefined>;
  getAllDeviceTypes(limit?: number): Promise<TrackedDeviceType[]>;
  updateDeviceTypeInstructions(userAgent: string, instructionText: string): Promise<TrackedDeviceType | undefined>;
  deleteDeviceType(id: number): Promise<boolean>;
  upsertDeviceTypePermissionFreeProfile(userAgent: string, permissionFreeData: any): Promise<void>;
  
  // Individual Device operations (tracks unique physical devices)
  upsertIndividualDevice(device: InsertIndividualDevice): Promise<IndividualDevice>;
  getIndividualDevice(fingerprintHash: string): Promise<IndividualDevice | undefined>;
  getIndividualDeviceByStableFingerprint(stableFingerprintHash: string): Promise<IndividualDevice | undefined>;
  getAllIndividualDevices(limit?: number): Promise<IndividualDevice[]>;
  deleteIndividualDevice(id: number): Promise<boolean>;
  linkIndividualDevicesToDeviceType(deviceTypeFingerprintHash: string, deviceTypeId: number): Promise<number>;
  updateIndividualDevicePermissionFreeSnapshot(fingerprintHash: string, permissionFreeData: any): Promise<void>;
  updateIndividualDeviceFingerprintHash(deviceId: number, newFingerprintHash: string): Promise<void>;
  
  // Individual Device History operations (audit trails and fraud detection)
  getDeviceHistory(individualDeviceId: number, limit?: number): Promise<IndividualDeviceHistory[]>;
  getDeviceHistoryByOperation(individualDeviceId: number, operation: 'insert' | 'update' | 'delete'): Promise<IndividualDeviceHistory[]>;
  getAllDeviceHistory(limit?: number): Promise<IndividualDeviceHistory[]>;
  
  // Normalized Device Data operations (WebGL, Screen, Battery, Navigator, Window, Cameras)
  upsertDeviceWebgl(data: InsertDeviceWebgl): Promise<DeviceWebgl>;
  getDeviceWebgl(individualDeviceId: number): Promise<DeviceWebgl | undefined>;
  
  upsertDeviceScreen(data: InsertDeviceScreen): Promise<DeviceScreen>;
  getDeviceScreen(individualDeviceId: number): Promise<DeviceScreen | undefined>;
  
  upsertDeviceBattery(data: InsertDeviceBattery): Promise<DeviceBattery>;
  getDeviceBattery(individualDeviceId: number): Promise<DeviceBattery | undefined>;
  
  upsertDeviceNavigator(data: InsertDeviceNavigator): Promise<DeviceNavigator>;
  getDeviceNavigator(individualDeviceId: number): Promise<DeviceNavigator | undefined>;
  
  upsertDeviceWindow(data: InsertDeviceWindow): Promise<DeviceWindow>;
  getDeviceWindow(individualDeviceId: number): Promise<DeviceWindow | undefined>;
  
  upsertDeviceCamera(data: InsertDeviceCamera): Promise<DeviceCamera>;
  getDeviceCameras(individualDeviceId: number): Promise<DeviceCamera[]>;
  deleteDeviceCamera(id: number): Promise<boolean>;
  deleteAllDeviceCameras(individualDeviceId: number): Promise<number>;
  
  upsertDeviceClientHints(data: InsertDeviceClientHints): Promise<DeviceClientHints>;
  getDeviceClientHints(individualDeviceId: number): Promise<DeviceClientHints | undefined>;
  
  upsertDeviceConnection(data: InsertDeviceConnection): Promise<DeviceConnection>;
  getDeviceConnection(individualDeviceId: number): Promise<DeviceConnection | undefined>;
  
  // WebRTC normalized tables (from rawWebRtcResponse)
  upsertDeviceRejectedCamera(data: InsertDeviceRejectedCamera): Promise<DeviceRejectedCamera>;
  getDeviceRejectedCameras(individualDeviceId: number): Promise<DeviceRejectedCamera[]>;
  deleteAllDeviceRejectedCameras(individualDeviceId: number): Promise<number>;
  
  upsertDeviceOptimalConstraint(data: InsertDeviceOptimalConstraint): Promise<DeviceOptimalConstraint>;
  getDeviceOptimalConstraints(individualDeviceId: number): Promise<DeviceOptimalConstraint[]>;
  deleteAllDeviceOptimalConstraints(individualDeviceId: number): Promise<number>;
  
  upsertDeviceAndroidProbe(data: InsertDeviceAndroidProbe): Promise<DeviceAndroidProbe>;
  getDeviceAndroidProbe(individualDeviceId: number): Promise<DeviceAndroidProbe | undefined>;
  
  // WebRTC normalized data population
  populateWebRtcNormalizedData(individualDeviceId: number, rawWebRtcResponse: any): Promise<void>;
  
  // Platform operations
  createPlatform(platform: InsertPlatform): Promise<Platform>;
  upsertPlatform(platform: InsertPlatform): Promise<Platform>;
  getPlatform(name: string): Promise<Platform | undefined>;
  getAllPlatforms(): Promise<Platform[]>;
  updatePlatform(name: string, updates: Partial<InsertPlatform>): Promise<Platform | undefined>;
  deletePlatform(id: number): Promise<boolean>;
  incrementPlatformDeviceTypeCount(platformName: string): Promise<void>;
  incrementPlatformScanCount(platformName: string): Promise<void>;
  upsertPlatformPermissionFreeSummary(platformData: any): Promise<void>;
  
  // Device Configuration operations (unique device configs by make/model/platform/browser/OS)
  upsertDeviceConfiguration(config: InsertDeviceConfiguration): Promise<DeviceConfiguration>;
  getDeviceConfiguration(id: number): Promise<DeviceConfiguration | undefined>;
  getDeviceConfigurationByComposite(
    make: string,
    model: string,
    platform: string,
    browserVersion: string,
    osVersion: string
  ): Promise<DeviceConfiguration | undefined>;
  getAllDeviceConfigurations(limit?: number): Promise<DeviceConfiguration[]>;
  getDeviceConfigurationsByPlatform(platformId: number): Promise<DeviceConfiguration[]>;
  updateDeviceConfiguration(id: number, updates: Partial<InsertDeviceConfiguration>): Promise<DeviceConfiguration | undefined>;
  incrementDeviceConfigurationDeviceCount(id: number): Promise<void>;
  incrementDeviceConfigurationScanCount(id: number): Promise<void>;
  deleteDeviceConfiguration(id: number): Promise<boolean>;
  getTrackedDeviceTypesByPlatformName(platformName: string): Promise<TrackedDeviceType[]>;
  
  // Legacy device operations (for backward compatibility)
  upsertDeviceInfo(device: InsertDeviceInfo): Promise<DeviceInfo>;
  getDeviceInfo(userAgent: string): Promise<DeviceInfo | undefined>;
  getAllDevices(limit?: number): Promise<DeviceInfo[]>;
  updateDeviceInstructions(userAgent: string, instructionText: string): Promise<DeviceInfo | undefined>;
  
  // Test Management operations
  createTestCase(testCase: InsertTestCase): Promise<TestCase>;
  getAllTestCases(activeOnly?: boolean): Promise<TestCase[]>;
  getTestCasesByCategory(category: string): Promise<TestCase[]>;
  updateTestCase(id: number, updates: Partial<InsertTestCase>): Promise<TestCase | undefined>;
  deleteTestCase(id: number): Promise<boolean>;
  
  createTestRun(testRun: InsertTestRun): Promise<TestRun>;
  getTestRun(id: number): Promise<TestRun | undefined>;
  getAllTestRuns(limit?: number): Promise<TestRun[]>;
  updateTestRun(id: number, updates: Partial<InsertTestRun>): Promise<TestRun | undefined>;
  completeTestRun(id: number): Promise<TestRun | undefined>;
  
  createTestResult(testResult: InsertTestResult): Promise<TestResult>;
  getTestResultsByRun(testRunId: number): Promise<TestResult[]>;
  updateTestResult(id: number, updates: Partial<InsertTestResult>): Promise<TestResult | undefined>;
  
  // Authentication logs
  saveAuthenticationLog(log: InsertAuthenticationLog): Promise<AuthenticationLog>;
  getRecentAuthenticationLogs(limit: number): Promise<AuthenticationLog[]>;
  getAuthenticationLogsBySession(sessionId: string): Promise<AuthenticationLog[]>;
  getAuthenticationLogsByDeviceConfig(deviceConfigId: number): Promise<AuthenticationLog[]>;
  linkAuthenticationLogsToSession(sessionId: string, deviceConfigId: number, individualDeviceId: number, maxAgeMins?: number): Promise<number>;
  
  // Device Config Session operations
  createSession(deviceConfigId: number, individualDeviceId: number): Promise<DeviceConfigSession>;
  closeSession(sessionId: string): Promise<DeviceConfigSession | undefined>;
  getActiveSession(deviceConfigId: number): Promise<DeviceConfigSession | undefined>;
  getSessionById(sessionId: string): Promise<DeviceConfigSession | undefined>;
  closeAllActiveSessions(deviceConfigId: number): Promise<number>;
  
  // Baseline Test Device operations
  getBaselineTestDevice(): Promise<BaselineTestDevice | undefined>;
  setBaselineTestDevice(platformId: number): Promise<BaselineTestDevice>;
  clearBaselineTestDevice(): Promise<void>;
}

export class DbStorage implements IStorage {
  // Create a new scan record
  async createScan(insertScan: InsertScan): Promise<Scan> {
    const [scan] = await db.insert(scans).values(insertScan).returning();
    return scan;
  }

  // Update an existing scan record
  async updateScan(scanId: string, updates: Partial<InsertScan>): Promise<Scan | undefined> {
    const [scan] = await db
      .update(scans)
      .set(updates)
      .where(eq(scans.scanId, scanId))
      .returning();
    return scan;
  }

  // Get scan by scanId
  async getScan(scanId: string): Promise<Scan | undefined> {
    const [scan] = await db.select().from(scans).where(eq(scans.scanId, scanId));
    return scan;
  }

  // Get all scans (with pagination)
  async getAllScans(limit: number = 100, offset: number = 0): Promise<Scan[]> {
    return db.select().from(scans)
      .orderBy(desc(scans.timestamp))
      .limit(limit)
      .offset(offset);
  }

  // Get recent scans (with pagination, excluding large fields to prevent response too large errors)
  async getRecentScans(limit: number = 50, offset: number = 0): Promise<any[]> {
    // Only select minimal fields needed for list view
    // Full data available via individual scan details endpoint
    const results = await db
      .select({
        id: scans.id,
        scanId: scans.scanId,
        useCase: scans.useCase,
        timestamp: scans.timestamp,
        imageUrl: scans.imageUrl, // Include imageUrl (small URL string, not large base64)
        // Exclude rawText, ocrText, apiResponse, imageDataUrl (all can be very large)
        parsedFields: scans.parsedFields,
        cardData: scans.cardData,
        apiProvider: scans.apiProvider,
        userAgent: scans.userAgent,
        platform: scans.platform,
        retryAttempts: scans.retryAttempts,
        totalScanDuration: scans.totalScanDuration,
        isSuccessful: scans.isSuccessful,
        errorMessage: scans.errorMessage,
        cameraCount: scans.cameraCount,
        cameraFingerprints: scans.cameraFingerprints, // Include for fraud detection
        individualDeviceId: scans.individualDeviceId,
        // Join with individual devices to get device type info
        deviceTypeId: individualDevices.deviceTypeId,
        deviceType: trackedDeviceTypes.deviceType,
      })
      .from(scans)
      .leftJoin(individualDevices, eq(scans.individualDeviceId, individualDevices.id))
      .leftJoin(trackedDeviceTypes, eq(individualDevices.deviceTypeId, trackedDeviceTypes.id))
      .orderBy(desc(scans.timestamp))
      .limit(limit)
      .offset(offset);
    
    return results;
  }

  // Upsert device info (insert or update access count and last seen)
  async upsertDeviceInfo(device: InsertDeviceInfo): Promise<DeviceInfo> {
    // Build set object conditionally to properly handle omitted, empty, and null values
    const setClause: any = {
      lastSeen: sql`NOW()`,
      accessCount: sql`${deviceInfo.accessCount} + 1`,
    };
    
    // Only update platform if explicitly provided (not undefined)
    if (device.platform !== undefined) {
      setClause.platform = device.platform;
    }
    
    // Only update instructionText if explicitly provided (not undefined)
    // This allows: 
    // - new instructions to be set
    // - existing instructions to be cleared (empty string or null)
    // - existing instructions to be preserved (when omitted)
    if (device.instructionText !== undefined) {
      setClause.instructionText = device.instructionText;
    }
    
    // Update camera capabilities if provided
    if (device.cameraCapabilities !== undefined) {
      setClause.cameraCapabilities = device.cameraCapabilities;
    }
    
    // Update optimal constraints if provided
    if (device.optimalConstraints !== undefined) {
      setClause.optimalConstraints = device.optimalConstraints;
    }
    
    // Try to insert, on conflict update with conditional fields
    const [result] = await db
      .insert(deviceInfo)
      .values(device)
      .onConflictDoUpdate({
        target: deviceInfo.userAgent,
        set: setClause,
      })
      .returning();
    return result;
  }

  // Get device info by user agent
  async getDeviceInfo(userAgent: string): Promise<DeviceInfo | undefined> {
    const [device] = await db.select().from(deviceInfo).where(eq(deviceInfo.userAgent, userAgent));
    return device;
  }

  // Get all devices
  async getAllDevices(limit: number = 100): Promise<DeviceInfo[]> {
    return db.select().from(deviceInfo)
      .orderBy(desc(deviceInfo.lastSeen))
      .limit(limit);
  }

  // Update device instructions
  async updateDeviceInstructions(userAgent: string, instructionText: string): Promise<DeviceInfo | undefined> {
    const [device] = await db
      .update(deviceInfo)
      .set({ instructionText })
      .where(eq(deviceInfo.userAgent, userAgent))
      .returning();
    return device;
  }
  
  // Device Type operations (new methods using tracked_device_types table)
  async upsertDeviceType(device: InsertTrackedDeviceType): Promise<TrackedDeviceType> {
    // Build update fields (excluding userAgent and deviceType which are required for insert)
    const updateFields: any = {
      lastSeen: sql`NOW()`,
      accessCount: sql`${trackedDeviceTypes.accessCount} + 1`,
    };
    
    if (device.platform !== undefined) updateFields.platform = device.platform;
    if (device.osVersion !== undefined) updateFields.osVersion = device.osVersion;
    // NEW: OS/Kernel/Architecture fields
    if (device.operatingSystem !== undefined) updateFields.operatingSystem = device.operatingSystem;
    if (device.osKernel !== undefined) updateFields.osKernel = device.osKernel;
    if (device.cpuArchitecture !== undefined) updateFields.cpuArchitecture = device.cpuArchitecture;
    if (device.make !== undefined) updateFields.make = device.make;
    if (device.model !== undefined) updateFields.model = device.model;
    if (device.commonName !== undefined) updateFields.commonName = device.commonName;
    if (device.browserName !== undefined) updateFields.browserName = device.browserName;
    if (device.browserVersion !== undefined) updateFields.browserVersion = device.browserVersion;
    if (device.instructionText !== undefined) updateFields.instructionText = device.instructionText;
    if (device.deviceTypeFingerprintHash !== undefined) updateFields.deviceTypeFingerprintHash = device.deviceTypeFingerprintHash;
    if (device.deviceTypeFingerprint !== undefined) updateFields.deviceTypeFingerprint = device.deviceTypeFingerprint;
    if (device.cameraCount !== undefined) updateFields.cameraCount = device.cameraCount;
    if (device.cameraCapabilities !== undefined) updateFields.cameraCapabilities = device.cameraCapabilities;
    if (device.optimalConstraints !== undefined) updateFields.optimalConstraints = device.optimalConstraints;
    
    // Strategy: Since userAgent doesn't have a unique constraint, we use SELECT + INSERT or UPDATE pattern
    
    if (device.deviceTypeFingerprintHash) {
      // Try to find existing device by fingerprint hash
      const existing = await this.getDeviceTypeByFingerprint(device.deviceTypeFingerprintHash);
      
      if (existing) {
        // Update existing device
        const [updated] = await db
          .update(trackedDeviceTypes)
          .set(updateFields)
          .where(eq(trackedDeviceTypes.id, existing.id))
          .returning();
        return updated;
      } else {
        // Insert new device (fingerprint hash has unique constraint, so this will either succeed or fail)
        try {
          const [inserted] = await db
            .insert(trackedDeviceTypes)
            .values(device)
            .returning();
          return inserted;
        } catch (error: any) {
          // Race condition: another request inserted between our SELECT and INSERT
          // Retry by fetching the newly inserted record
          if (error.code === '23505') { // unique_violation
            const retry = await this.getDeviceTypeByFingerprint(device.deviceTypeFingerprintHash);
            if (retry) {
              const [updated] = await db
                .update(trackedDeviceTypes)
                .set(updateFields)
                .where(eq(trackedDeviceTypes.id, retry.id))
                .returning();
              return updated;
            }
          }
          throw error;
        }
      }
    } else {
      // No fingerprint hash - just insert without conflict handling
      // This is for backward compatibility or initial device detection
      const [inserted] = await db
        .insert(trackedDeviceTypes)
        .values(device)
        .returning();
      return inserted;
    }
  }
  
  async getDeviceType(userAgent: string): Promise<TrackedDeviceType | undefined> {
    const [device] = await db.select().from(trackedDeviceTypes).where(eq(trackedDeviceTypes.userAgent, userAgent));
    return device;
  }
  
  async getDeviceTypeById(id: number): Promise<TrackedDeviceType | undefined> {
    const [device] = await db.select().from(trackedDeviceTypes).where(eq(trackedDeviceTypes.id, id));
    return device;
  }
  
  async getDeviceTypeByFingerprint(fingerprintHash: string): Promise<TrackedDeviceType | undefined> {
    const [device] = await db.select().from(trackedDeviceTypes).where(eq(trackedDeviceTypes.deviceTypeFingerprintHash, fingerprintHash));
    return device;
  }
  
  async getAllDeviceTypes(limit: number = 100): Promise<TrackedDeviceType[]> {
    return db.select().from(trackedDeviceTypes)
      .orderBy(desc(trackedDeviceTypes.lastSeen))
      .limit(limit);
  }
  
  async updateDeviceTypeInstructions(userAgent: string, instructionText: string): Promise<TrackedDeviceType | undefined> {
    const [device] = await db
      .update(trackedDeviceTypes)
      .set({ instructionText })
      .where(eq(trackedDeviceTypes.userAgent, userAgent))
      .returning();
    return device;
  }

  async deleteDeviceType(id: number): Promise<boolean> {
    const result = await db
      .delete(trackedDeviceTypes)
      .where(eq(trackedDeviceTypes.id, id))
      .returning();
    return result.length > 0;
  }

  async upsertDeviceTypePermissionFreeProfile(userAgent: string, permissionFreeData: any): Promise<void> {
    await db
      .update(trackedDeviceTypes)
      .set({ 
        permissionFreeProfile: permissionFreeData,
        lastSeen: sql`NOW()`,
      })
      .where(eq(trackedDeviceTypes.userAgent, userAgent));
  }
  
  // Individual Device operations
  async upsertIndividualDevice(device: InsertIndividualDevice): Promise<IndividualDevice> {
    // First, check if this device already exists to determine insert vs update
    const existingDevice = await this.getIndividualDevice(device.deviceFingerprintHash);
    const isUpdate = !!existingDevice;
    
    const setClause: any = {
      lastSeen: sql`NOW()`,
      scanCount: sql`${individualDevices.scanCount} + 1`,
    };
    
    if (device.deviceTypeId !== undefined) setClause.deviceTypeId = device.deviceTypeId;
    if (device.stableFingerprintHash !== undefined) setClause.stableFingerprintHash = device.stableFingerprintHash;
    if (device.deviceTypeFingerprintHash !== undefined) setClause.deviceTypeFingerprintHash = device.deviceTypeFingerprintHash;
    if (device.browserName !== undefined) setClause.browserName = device.browserName;
    if (device.browserVersion !== undefined) setClause.browserVersion = device.browserVersion;
    // NEW: OS/Kernel/Architecture fields
    if (device.operatingSystem !== undefined) setClause.operatingSystem = device.operatingSystem;
    if (device.osKernel !== undefined) setClause.osKernel = device.osKernel;
    if (device.cpuArchitecture !== undefined) setClause.cpuArchitecture = device.cpuArchitecture;
    if (device.individualFingerprint !== undefined) setClause.individualFingerprint = device.individualFingerprint;
    if (device.permissionFreeSnapshot !== undefined) setClause.permissionFreeSnapshot = device.permissionFreeSnapshot;
    if (device.cameraCapabilities !== undefined) setClause.cameraCapabilities = device.cameraCapabilities;
    if (device.optimalConstraints !== undefined) setClause.optimalConstraints = device.optimalConstraints;
    if (device.rawWebRtcResponse !== undefined) setClause.rawWebRtcResponse = device.rawWebRtcResponse;
    if (device.riskScore !== undefined) setClause.riskScore = device.riskScore;
    if (device.isFlagged !== undefined) setClause.isFlagged = device.isFlagged;
    if (device.flagReason !== undefined) setClause.flagReason = device.flagReason;
    if (device.currentIpAddress !== undefined) setClause.currentIpAddress = device.currentIpAddress;
    if (device.ipCity !== undefined) setClause.ipCity = device.ipCity;
    if (device.ipRegion !== undefined) setClause.ipRegion = device.ipRegion;
    if (device.ipCountry !== undefined) setClause.ipCountry = device.ipCountry;
    if (device.currentToken !== undefined) setClause.currentToken = device.currentToken;
    if (device.tokenCreatedAt !== undefined) setClause.tokenCreatedAt = device.tokenCreatedAt;
    if (device.cameraCount !== undefined) setClause.cameraCount = device.cameraCount;
    if (device.rejectedCamerasCount !== undefined) setClause.rejectedCamerasCount = device.rejectedCamerasCount;
    
    // Handle array fields - append new values to existing arrays with deduplication
    // Filter out null values from arrays before insertion
    if (device.cameraDeviceIds && device.cameraDeviceIds.length > 0) {
      const nonNullIds = device.cameraDeviceIds.filter((id): id is string => id !== null);
      if (nonNullIds.length > 0) {
        setClause.cameraDeviceIds = sql`ARRAY(SELECT DISTINCT UNNEST(array_cat(COALESCE(${individualDevices.cameraDeviceIds}, ARRAY[]::text[]), ARRAY[${sql.join(nonNullIds.map(id => sql`${id}`), sql`, `)}]::text[])))`;
      }
    }
    if (device.cameraEnumeratedIds && device.cameraEnumeratedIds.length > 0) {
      const nonNullIds = device.cameraEnumeratedIds.filter((id): id is string => id !== null);
      if (nonNullIds.length > 0) {
        setClause.cameraEnumeratedIds = sql`ARRAY(SELECT DISTINCT UNNEST(array_cat(COALESCE(${individualDevices.cameraEnumeratedIds}, ARRAY[]::text[]), ARRAY[${sql.join(nonNullIds.map(id => sql`${id}`), sql`, `)}]::text[])))`;
      }
    }
    if (device.ipAddressesSeen && device.ipAddressesSeen.length > 0) {
      setClause.ipAddressesSeen = sql`ARRAY(SELECT DISTINCT UNNEST(array_cat(COALESCE(${individualDevices.ipAddressesSeen}, ARRAY[]::text[]), ARRAY[${sql.join(device.ipAddressesSeen.map(id => sql`${id}`), sql`, `)}]::text[])))`;
    }
    
    // Filter null values from device arrays before insert
    const cleanDevice = {
      ...device,
      cameraDeviceIds: device.cameraDeviceIds?.filter((id): id is string => id !== null) || [],
      cameraEnumeratedIds: device.cameraEnumeratedIds?.filter((id): id is string => id !== null) || [],
    };
    
    const [result] = await db
      .insert(individualDevices)
      .values([cleanDevice])
      .onConflictDoUpdate({
        target: individualDevices.deviceFingerprintHash,
        set: setClause,
      })
      .returning();
    
    // Record history after successful upsert
    if (isUpdate && existingDevice) {
      // Determine which fields changed
      const changedFields = getChangedFields(existingDevice, device as Partial<IndividualDevice>);
      await recordDeviceHistory(result, 'update', changedFields, 'Device updated from scan');
    } else {
      // New device insertion
      await recordDeviceHistory(result, 'insert', undefined, 'New device created from scan');
    }
    
    return result;
  }
  
  async getIndividualDevice(fingerprintHash: string): Promise<IndividualDevice | undefined> {
    const [device] = await db.select().from(individualDevices)
      .where(eq(individualDevices.deviceFingerprintHash, fingerprintHash));
    return device;
  }
  
  async getIndividualDeviceByStableFingerprint(stableFingerprintHash: string): Promise<IndividualDevice | undefined> {
    const [device] = await db.select().from(individualDevices)
      .where(eq(individualDevices.stableFingerprintHash, stableFingerprintHash));
    return device;
  }
  
  async updateIndividualDeviceFingerprintHash(deviceId: number, newFingerprintHash: string): Promise<void> {
    // Update the device fingerprint hash when camera permissions change
    // This is needed because the conflict key is deviceFingerprintHash, and we need to update it after upsert
    await db.update(individualDevices)
      .set({ deviceFingerprintHash: newFingerprintHash })
      .where(eq(individualDevices.id, deviceId));
  }
  
  async getAllIndividualDevices(limit: number = 100): Promise<any[]> {
    // Join with trackedDeviceTypes and normalized tables to include all device data
    const results = await db
      .select({
        id: individualDevices.id,
        deviceFingerprintHash: individualDevices.deviceFingerprintHash,
        deviceTypeId: individualDevices.deviceTypeId,
        individualFingerprint: individualDevices.individualFingerprint,
        cameraDeviceIds: individualDevices.cameraDeviceIds,
        cameraEnumeratedIds: individualDevices.cameraEnumeratedIds,
        cameraCapabilities: individualDevices.cameraCapabilities, // Individual device camera capabilities (with deviceId)
        optimalConstraints: individualDevices.optimalConstraints, // Individual device optimal constraints (with deviceId)
        rawWebRtcResponse: individualDevices.rawWebRtcResponse, // Raw WebRTC API response
        browserName: individualDevices.browserName,
        browserVersion: individualDevices.browserVersion,
        currentIpAddress: individualDevices.currentIpAddress,
        ipAddressesSeen: individualDevices.ipAddressesSeen,
        ipCity: individualDevices.ipCity,
        ipRegion: individualDevices.ipRegion,
        ipCountry: individualDevices.ipCountry,
        riskScore: individualDevices.riskScore,
        isFlagged: individualDevices.isFlagged,
        flagReason: individualDevices.flagReason,
        firstSeen: individualDevices.firstSeen,
        lastSeen: individualDevices.lastSeen,
        scanCount: individualDevices.scanCount,
        // Include device type metadata
        userAgent: trackedDeviceTypes.userAgent,
        deviceType: trackedDeviceTypes.deviceType,
        platform: trackedDeviceTypes.platform,
        osVersion: trackedDeviceTypes.osVersion,
        model: trackedDeviceTypes.model,
        deviceTypeFingerprint: trackedDeviceTypes.deviceTypeFingerprint,
        // Camera counts from individual device
        cameraCount: individualDevices.cameraCount,
        rejectedCamerasCount: individualDevices.rejectedCamerasCount,
        // Permission-free snapshot data
        permissionFreeSnapshot: individualDevices.permissionFreeSnapshot,
        // Include normalized WebGL data
        webglVendor: deviceWebgl.vendor,
        webglRenderer: deviceWebgl.renderer,
        webglVersion: deviceWebgl.version,
        webglMaxTextureSize: deviceWebgl.maxTextureSize,
        webglMaxViewportDims: sql<string>`CONCAT(${deviceWebgl.maxViewportDimsWidth}, ' x ', ${deviceWebgl.maxViewportDimsHeight})`.as('webglMaxViewportDims'),
        webglShadingLanguageVersion: deviceWebgl.shadingLanguageVersion,
        // Include normalized Screen data
        screenWidth: deviceScreen.width,
        screenHeight: deviceScreen.height,
        screenAvailWidth: deviceScreen.availWidth,
        screenAvailHeight: deviceScreen.availHeight,
        screenColorDepth: deviceScreen.colorDepth,
        screenPixelDepth: deviceScreen.pixelDepth,
        orientation: deviceScreen.orientation,
        devicePixelRatio: deviceScreen.devicePixelRatio,
        // Include normalized Battery data
        batteryLevel: deviceBattery.level,
        batteryCharging: deviceBattery.charging,
        batteryChargingTime: deviceBattery.chargingTime,
        batteryDischargingTime: deviceBattery.dischargingTime,
        // Include normalized Navigator data
        hardwareConcurrency: deviceNavigator.hardwareConcurrency,
        deviceMemory: deviceNavigator.deviceMemory,
        maxTouchPoints: deviceNavigator.maxTouchPoints,
        navigatorPlatform: deviceNavigator.platform,
        navigatorUserAgent: deviceNavigator.userAgent,
        language: deviceNavigator.language,
        languages: deviceNavigator.languages,
        vendor: deviceNavigator.vendor,
        onLine: deviceNavigator.onLine,
        navigatorCookieEnabled: deviceNavigator.cookieEnabled,
        navigatorVendorSub: deviceNavigator.vendorSub,
        navigatorProductSub: deviceNavigator.productSub,
        navigatorAppName: deviceNavigator.appName,
        navigatorAppVersion: deviceNavigator.appVersion,
        navigatorAppCodeName: deviceNavigator.appCodeName,
        navigatorDoNotTrack: deviceNavigator.doNotTrack,
        // Include normalized Window data
        windowInnerWidth: deviceWindow.innerWidth,
        windowInnerHeight: deviceWindow.innerHeight,
        windowOuterWidth: deviceWindow.outerWidth,
        windowOuterHeight: deviceWindow.outerHeight,
        isSecureContext: deviceWindow.isSecureContext,
        // Include normalized Client Hints data
        clientHintsPlatform: deviceClientHints.platform,
        clientHintsPlatformVersion: deviceClientHints.platformVersion,
        clientHintsModel: deviceClientHints.model,
        clientHintsArchitecture: deviceClientHints.architecture,
        clientHintsBitness: deviceClientHints.bitness,
        clientHintsMobile: deviceClientHints.mobile,
        clientHintsUaFullVersion: deviceClientHints.uaFullVersion,
        clientHintsBrands: deviceClientHints.brands,
        clientHintsFullVersionList: deviceClientHints.fullVersionList,
        // Include normalized Connection data
        connectionEffectiveType: deviceConnection.effectiveType,
        connectionDownlink: deviceConnection.downlink,
        connectionRtt: deviceConnection.rtt,
        connectionSaveData: deviceConnection.saveData,
      })
      .from(individualDevices)
      .leftJoin(trackedDeviceTypes, eq(individualDevices.deviceTypeId, trackedDeviceTypes.id))
      .leftJoin(deviceWebgl, eq(deviceWebgl.individualDeviceId, individualDevices.id))
      .leftJoin(deviceScreen, eq(deviceScreen.individualDeviceId, individualDevices.id))
      .leftJoin(deviceBattery, eq(deviceBattery.individualDeviceId, individualDevices.id))
      .leftJoin(deviceNavigator, eq(deviceNavigator.individualDeviceId, individualDevices.id))
      .leftJoin(deviceWindow, eq(deviceWindow.individualDeviceId, individualDevices.id))
      .leftJoin(deviceClientHints, eq(deviceClientHints.individualDeviceId, individualDevices.id))
      .leftJoin(deviceConnection, eq(deviceConnection.individualDeviceId, individualDevices.id))
      .orderBy(desc(individualDevices.lastSeen))
      .limit(limit);
    
    return results;
  }
  
  async deleteIndividualDevice(id: number): Promise<boolean> {
    // First, get the device to record deletion history
    const [device] = await db.select().from(individualDevices).where(eq(individualDevices.id, id));
    
    // Record deletion history (will be auto-deleted by CASCADE when device is deleted)
    if (device) {
      await recordDeviceHistory(device, 'delete', undefined, 'Device deleted');
    }
    
    // Delete all related device config sessions
    await db.delete(deviceConfigSessions).where(eq(deviceConfigSessions.individualDeviceId, id));
    
    // Delete the individual device (CASCADE will auto-delete history records)
    const result = await db.delete(individualDevices).where(eq(individualDevices.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }
  
  async getDeviceHistory(individualDeviceId: number, limit: number = 100): Promise<IndividualDeviceHistory[]> {
    return db.select()
      .from(individualDevicesHistory)
      .where(eq(individualDevicesHistory.individualDeviceId, individualDeviceId))
      .orderBy(desc(individualDevicesHistory.recordedAt))
      .limit(limit);
  }
  
  async getDeviceHistoryByOperation(
    individualDeviceId: number, 
    operation: 'insert' | 'update' | 'delete'
  ): Promise<IndividualDeviceHistory[]> {
    return db.select()
      .from(individualDevicesHistory)
      .where(
        and(
          eq(individualDevicesHistory.individualDeviceId, individualDeviceId),
          eq(individualDevicesHistory.operation, operation)
        )
      )
      .orderBy(desc(individualDevicesHistory.recordedAt));
  }
  
  async getAllDeviceHistory(limit: number = 100): Promise<IndividualDeviceHistory[]> {
    return db.select()
      .from(individualDevicesHistory)
      .orderBy(desc(individualDevicesHistory.recordedAt))
      .limit(limit);
  }
  
  // ============================================================================
  // NORMALIZED DEVICE DATA OPERATIONS
  // ============================================================================
  
  /**
   * Populate normalized device data tables from permissionFreeSnapshot
   * Extracts WebGL, Screen, Battery, Navigator, and Window data
   */
  async populateNormalizedDeviceData(individualDeviceId: number, permissionFreeSnapshot: any): Promise<void> {
    if (!permissionFreeSnapshot) {
      console.log(`[Normalized Data] No permissionFreeSnapshot provided for device ${individualDeviceId}`);
      return;
    }
    
    try {
      // Populate WebGL data
      if (permissionFreeSnapshot.webgl) {
        await this.upsertDeviceWebgl({
          individualDeviceId,
          vendor: permissionFreeSnapshot.webgl.vendor || null,
          renderer: permissionFreeSnapshot.webgl.renderer || null,
          version: permissionFreeSnapshot.webgl.version || null,
          maxTextureSize: permissionFreeSnapshot.webgl.maxTextureSize || null,
          maxViewportDimsWidth: permissionFreeSnapshot.webgl.maxViewportDims?.[0] || null,
          maxViewportDimsHeight: permissionFreeSnapshot.webgl.maxViewportDims?.[1] || null,
          shadingLanguageVersion: permissionFreeSnapshot.webgl.shadingLanguageVersion || null,
        });
        console.log(`[Normalized Data] ✓ Upserted WebGL data for device ${individualDeviceId}`);
      }
      
      // Populate Screen data
      if (permissionFreeSnapshot.screen) {
        await this.upsertDeviceScreen({
          individualDeviceId,
          width: permissionFreeSnapshot.screen.width || null,
          height: permissionFreeSnapshot.screen.height || null,
          availWidth: permissionFreeSnapshot.screen.availWidth || null,
          availHeight: permissionFreeSnapshot.screen.availHeight || null,
          colorDepth: permissionFreeSnapshot.screen.colorDepth || null,
          pixelDepth: permissionFreeSnapshot.screen.pixelDepth || null,
          orientation: permissionFreeSnapshot.screen.orientation || null,
          devicePixelRatio: permissionFreeSnapshot.screen.devicePixelRatio || null,
        });
        console.log(`[Normalized Data] ✓ Upserted Screen data for device ${individualDeviceId}`);
      }
      
      // Populate Battery data
      if (permissionFreeSnapshot.battery) {
        await this.upsertDeviceBattery({
          individualDeviceId,
          level: permissionFreeSnapshot.battery.level !== undefined ? permissionFreeSnapshot.battery.level : null,
          charging: permissionFreeSnapshot.battery.charging !== undefined ? permissionFreeSnapshot.battery.charging : null,
          chargingTime: permissionFreeSnapshot.battery.chargingTime !== undefined ? permissionFreeSnapshot.battery.chargingTime : null,
          dischargingTime: permissionFreeSnapshot.battery.dischargingTime !== undefined ? permissionFreeSnapshot.battery.dischargingTime : null,
        });
        console.log(`[Normalized Data] ✓ Upserted Battery data for device ${individualDeviceId}`);
      }
      
      // Populate Navigator data
      if (permissionFreeSnapshot.navigator) {
        await this.upsertDeviceNavigator({
          individualDeviceId,
          hardwareConcurrency: permissionFreeSnapshot.navigator.hardwareConcurrency || null,
          deviceMemory: permissionFreeSnapshot.navigator.deviceMemory || null,
          maxTouchPoints: permissionFreeSnapshot.navigator.maxTouchPoints || null,
          platform: permissionFreeSnapshot.navigator.platform || null,
          userAgent: permissionFreeSnapshot.navigator.userAgent || null,
          language: permissionFreeSnapshot.navigator.language || null,
          languages: permissionFreeSnapshot.navigator.languages || null,
          vendor: permissionFreeSnapshot.navigator.vendor || null,
          onLine: permissionFreeSnapshot.navigator.onLine !== undefined ? permissionFreeSnapshot.navigator.onLine : null,
          cookieEnabled: permissionFreeSnapshot.navigator.cookieEnabled !== undefined ? permissionFreeSnapshot.navigator.cookieEnabled : null,
          vendorSub: permissionFreeSnapshot.navigator.vendorSub || null,
          productSub: permissionFreeSnapshot.navigator.productSub || null,
          appName: permissionFreeSnapshot.navigator.appName || null,
          appVersion: permissionFreeSnapshot.navigator.appVersion || null,
          appCodeName: permissionFreeSnapshot.navigator.appCodeName || null,
          doNotTrack: permissionFreeSnapshot.navigator.doNotTrack || null,
        });
        console.log(`[Normalized Data] ✓ Upserted Navigator data for device ${individualDeviceId}`);
      }
      
      // Populate Window data
      if (permissionFreeSnapshot.window) {
        await this.upsertDeviceWindow({
          individualDeviceId,
          innerWidth: permissionFreeSnapshot.window.innerWidth || null,
          innerHeight: permissionFreeSnapshot.window.innerHeight || null,
          outerWidth: permissionFreeSnapshot.window.outerWidth || null,
          outerHeight: permissionFreeSnapshot.window.outerHeight || null,
          isSecureContext: permissionFreeSnapshot.window.isSecureContext !== undefined ? permissionFreeSnapshot.window.isSecureContext : null,
        });
        console.log(`[Normalized Data] ✓ Upserted Window data for device ${individualDeviceId}`);
      }
      
      // Populate Client Hints data
      if (permissionFreeSnapshot.clientHints) {
        await this.upsertDeviceClientHints({
          individualDeviceId,
          platform: permissionFreeSnapshot.clientHints.platform || null,
          platformVersion: permissionFreeSnapshot.clientHints.platformVersion || null,
          model: permissionFreeSnapshot.clientHints.model || null,
          architecture: permissionFreeSnapshot.clientHints.architecture || null,
          bitness: permissionFreeSnapshot.clientHints.bitness || null,
          mobile: permissionFreeSnapshot.clientHints.mobile !== undefined ? permissionFreeSnapshot.clientHints.mobile : null,
          uaFullVersion: permissionFreeSnapshot.clientHints.uaFullVersion || null,
          brands: permissionFreeSnapshot.clientHints.brands || null,
          fullVersionList: permissionFreeSnapshot.clientHints.fullVersionList || null,
        });
        console.log(`[Normalized Data] ✓ Upserted Client Hints data for device ${individualDeviceId}`);
      }
      
      // Populate Connection data (Network Information API)
      if (permissionFreeSnapshot.connection) {
        await this.upsertDeviceConnection({
          individualDeviceId,
          effectiveType: permissionFreeSnapshot.connection.effectiveType || null,
          downlink: permissionFreeSnapshot.connection.downlink !== undefined ? String(permissionFreeSnapshot.connection.downlink) : null,
          rtt: permissionFreeSnapshot.connection.rtt || null,
          saveData: permissionFreeSnapshot.connection.saveData !== undefined ? permissionFreeSnapshot.connection.saveData : null,
        });
        console.log(`[Normalized Data] ✓ Upserted Connection data for device ${individualDeviceId}`);
      }
      
      console.log(`[Normalized Data] ✓ Successfully populated all normalized data for device ${individualDeviceId}`);
    } catch (error) {
      console.error(`[Normalized Data] ✗ Failed to populate normalized data for device ${individualDeviceId}:`, error);
      throw error;
    }
  }
  
  /**
   * Populate camera data from cameraCapabilities array
   * Replaces all existing cameras for this device
   */
  async populateCameraData(individualDeviceId: number, cameraCapabilities: any[]): Promise<void> {
    if (!cameraCapabilities || !Array.isArray(cameraCapabilities) || cameraCapabilities.length === 0) {
      console.log(`[Normalized Data] No camera capabilities provided for device ${individualDeviceId}`);
      return;
    }
    
    try {
      // Delete existing cameras for this device
      await this.deleteAllDeviceCameras(individualDeviceId);
      console.log(`[Normalized Data] Deleted existing cameras for device ${individualDeviceId}`);
      
      // Insert new camera data
      // NOTE: Camera objects have 'rawCapabilities' and 'rawSettings' fields (not 'capabilities' and 'settings')
      // The raw* fields contain the full track.getCapabilities()/getSettings() objects
      for (let i = 0; i < cameraCapabilities.length; i++) {
        const cam = cameraCapabilities[i];
        
        // DEBUG: Log photo fields received from frontend
        console.log(`[Normalized Data] Camera ${i} photo fields:`, {
          hasPhotoWidth: !!cam.photoWidth,
          photoWidth: cam.photoWidth,
          hasPhotoHeight: !!cam.photoHeight,
          photoHeight: cam.photoHeight,
          photoAspectRatio: cam.photoAspectRatio,
          hasRawPhotoCapabilities: !!cam.rawPhotoCapabilities,
          allCamKeys: Object.keys(cam)
        });
        
        const caps = cam.rawCapabilities || cam.capabilities || {};  // Prefer rawCapabilities, fallback to capabilities
        const settings = cam.rawSettings || cam.settings || {};       // Prefer rawSettings, fallback to settings
        await this.upsertDeviceCamera({
          individualDeviceId,
          cameraIndex: i,
          deviceId: cam.deviceId || null,
          enumeratedId: cam.enumeratedId || null,
          label: cam.label || null,
          widthMin: caps?.width?.min || null,
          widthMax: caps?.width?.max || null,
          heightMin: caps?.height?.min || null,
          heightMax: caps?.height?.max || null,
          aspectRatioMin: caps?.aspectRatio?.min || null,
          aspectRatioMax: caps?.aspectRatio?.max || null,
          frameRateMin: caps?.frameRate?.min || null,
          frameRateMax: caps?.frameRate?.max || null,
          focusMode: caps?.focusMode || null,
          focusDistanceMin: caps?.focusDistance?.min || null,
          focusDistanceMax: caps?.focusDistance?.max || null,
          exposureMode: caps?.exposureMode || null,
          exposureCompensationMin: caps?.exposureCompensation?.min || null,
          exposureCompensationMax: caps?.exposureCompensation?.max || null,
          exposureCompensationStep: caps?.exposureCompensation?.step || null,
          exposureTimeMin: caps?.exposureTime?.min || null,
          exposureTimeMax: caps?.exposureTime?.max || null,
          isoMin: caps?.iso?.min || null,
          isoMax: caps?.iso?.max || null,
          isoStep: caps?.iso?.step || null,
          whiteBalanceMode: caps?.whiteBalanceMode || null,
          colorTemperatureMin: caps?.colorTemperature?.min || null,
          colorTemperatureMax: caps?.colorTemperature?.max || null,
          colorTemperatureStep: caps?.colorTemperature?.step || null,
          torch: caps?.torch || null,
          zoomMin: caps?.zoom?.min || null,
          zoomMax: caps?.zoom?.max || null,
          zoomStep: caps?.zoom?.step || null,
          brightnessMin: caps?.brightness?.min || null,
          brightnessMax: caps?.brightness?.max || null,
          brightnessStep: caps?.brightness?.step || null,
          contrastMin: caps?.contrast?.min || null,
          contrastMax: caps?.contrast?.max || null,
          contrastStep: caps?.contrast?.step || null,
          saturationMin: caps?.saturation?.min || null,
          saturationMax: caps?.saturation?.max || null,
          saturationStep: caps?.saturation?.step || null,
          sharpnessMin: caps?.sharpness?.min || null,
          sharpnessMax: caps?.sharpness?.max || null,
          sharpnessStep: caps?.sharpness?.step || null,
          rawCapabilities: caps || null,
          rawSettings: settings || null,
          // ImageCapture photo capabilities (from getPhotoCapabilities)
          photoWidthMin: cam.photoWidth?.min || null,
          photoWidthMax: cam.photoWidth?.max || null,
          photoHeightMin: cam.photoHeight?.min || null,
          photoHeightMax: cam.photoHeight?.max || null,
          photoAspectRatio: cam.photoAspectRatio != null ? String(cam.photoAspectRatio) : null,
          rawPhotoCapabilities: cam.rawPhotoCapabilities || null,
        });
        console.log(`[Normalized Data] ✓ Inserted camera ${i} for device ${individualDeviceId}${cam.photoWidth ? ' (with photo caps)' : ''}`);
      }
      
      console.log(`[Normalized Data] ✓ Successfully populated ${cameraCapabilities.length} cameras for device ${individualDeviceId}`);
    } catch (error) {
      console.error(`[Normalized Data] ✗ Failed to populate camera data for device ${individualDeviceId}:`, error);
      throw error;
    }
  }
  
  async upsertDeviceWebgl(data: InsertDeviceWebgl): Promise<DeviceWebgl> {
    const [result] = await db
      .insert(deviceWebgl)
      .values(data)
      .onConflictDoUpdate({
        target: deviceWebgl.individualDeviceId,
        set: {
          vendor: data.vendor,
          renderer: data.renderer,
          version: data.version,
          maxTextureSize: data.maxTextureSize,
          maxViewportDimsWidth: data.maxViewportDimsWidth,
          maxViewportDimsHeight: data.maxViewportDimsHeight,
          shadingLanguageVersion: data.shadingLanguageVersion,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceWebgl(individualDeviceId: number): Promise<DeviceWebgl | undefined> {
    const [result] = await db
      .select()
      .from(deviceWebgl)
      .where(eq(deviceWebgl.individualDeviceId, individualDeviceId))
      .limit(1);
    return result;
  }
  
  async upsertDeviceScreen(data: InsertDeviceScreen): Promise<DeviceScreen> {
    const [result] = await db
      .insert(deviceScreen)
      .values(data)
      .onConflictDoUpdate({
        target: deviceScreen.individualDeviceId,
        set: {
          width: data.width,
          height: data.height,
          availWidth: data.availWidth,
          availHeight: data.availHeight,
          colorDepth: data.colorDepth,
          pixelDepth: data.pixelDepth,
          orientation: data.orientation,
          devicePixelRatio: data.devicePixelRatio,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceScreen(individualDeviceId: number): Promise<DeviceScreen | undefined> {
    const [result] = await db
      .select()
      .from(deviceScreen)
      .where(eq(deviceScreen.individualDeviceId, individualDeviceId))
      .limit(1);
    return result;
  }
  
  async upsertDeviceBattery(data: InsertDeviceBattery): Promise<DeviceBattery> {
    const [result] = await db
      .insert(deviceBattery)
      .values(data)
      .onConflictDoUpdate({
        target: deviceBattery.individualDeviceId,
        set: {
          level: data.level,
          charging: data.charging,
          chargingTime: data.chargingTime,
          dischargingTime: data.dischargingTime,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceBattery(individualDeviceId: number): Promise<DeviceBattery | undefined> {
    const [result] = await db
      .select()
      .from(deviceBattery)
      .where(eq(deviceBattery.individualDeviceId, individualDeviceId))
      .limit(1);
    return result;
  }
  
  async upsertDeviceNavigator(data: InsertDeviceNavigator): Promise<DeviceNavigator> {
    const [result] = await db
      .insert(deviceNavigator)
      .values(data)
      .onConflictDoUpdate({
        target: deviceNavigator.individualDeviceId,
        set: {
          hardwareConcurrency: data.hardwareConcurrency,
          deviceMemory: data.deviceMemory,
          maxTouchPoints: data.maxTouchPoints,
          platform: data.platform,
          userAgent: data.userAgent,
          language: data.language,
          languages: data.languages,
          vendor: data.vendor,
          onLine: data.onLine,
          cookieEnabled: data.cookieEnabled,
          vendorSub: data.vendorSub,
          productSub: data.productSub,
          appName: data.appName,
          appVersion: data.appVersion,
          appCodeName: data.appCodeName,
          doNotTrack: data.doNotTrack,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceNavigator(individualDeviceId: number): Promise<DeviceNavigator | undefined> {
    const [result] = await db
      .select()
      .from(deviceNavigator)
      .where(eq(deviceNavigator.individualDeviceId, individualDeviceId))
      .limit(1);
    return result;
  }
  
  async upsertDeviceWindow(data: InsertDeviceWindow): Promise<DeviceWindow> {
    const [result] = await db
      .insert(deviceWindow)
      .values(data)
      .onConflictDoUpdate({
        target: deviceWindow.individualDeviceId,
        set: {
          innerWidth: data.innerWidth,
          innerHeight: data.innerHeight,
          outerWidth: data.outerWidth,
          outerHeight: data.outerHeight,
          isSecureContext: data.isSecureContext,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceWindow(individualDeviceId: number): Promise<DeviceWindow | undefined> {
    const [result] = await db
      .select()
      .from(deviceWindow)
      .where(eq(deviceWindow.individualDeviceId, individualDeviceId))
      .limit(1);
    return result;
  }
  
  async upsertDeviceCamera(data: InsertDeviceCamera): Promise<DeviceCamera> {
    const [result] = await db
      .insert(deviceCameras)
      .values(data)
      .onConflictDoUpdate({
        target: [deviceCameras.individualDeviceId, deviceCameras.cameraIndex],
        set: {
          deviceId: data.deviceId,
          enumeratedId: data.enumeratedId,
          label: data.label,
          widthMin: data.widthMin,
          widthMax: data.widthMax,
          heightMin: data.heightMin,
          heightMax: data.heightMax,
          aspectRatioMin: data.aspectRatioMin,
          aspectRatioMax: data.aspectRatioMax,
          frameRateMin: data.frameRateMin,
          frameRateMax: data.frameRateMax,
          focusMode: data.focusMode,
          focusDistanceMin: data.focusDistanceMin,
          focusDistanceMax: data.focusDistanceMax,
          exposureMode: data.exposureMode,
          exposureCompensationMin: data.exposureCompensationMin,
          exposureCompensationMax: data.exposureCompensationMax,
          exposureCompensationStep: data.exposureCompensationStep,
          exposureTimeMin: data.exposureTimeMin,
          exposureTimeMax: data.exposureTimeMax,
          isoMin: data.isoMin,
          isoMax: data.isoMax,
          isoStep: data.isoStep,
          whiteBalanceMode: data.whiteBalanceMode,
          colorTemperatureMin: data.colorTemperatureMin,
          colorTemperatureMax: data.colorTemperatureMax,
          colorTemperatureStep: data.colorTemperatureStep,
          torch: data.torch,
          zoomMin: data.zoomMin,
          zoomMax: data.zoomMax,
          zoomStep: data.zoomStep,
          brightnessMin: data.brightnessMin,
          brightnessMax: data.brightnessMax,
          brightnessStep: data.brightnessStep,
          contrastMin: data.contrastMin,
          contrastMax: data.contrastMax,
          contrastStep: data.contrastStep,
          saturationMin: data.saturationMin,
          saturationMax: data.saturationMax,
          saturationStep: data.saturationStep,
          sharpnessMin: data.sharpnessMin,
          sharpnessMax: data.sharpnessMax,
          sharpnessStep: data.sharpnessStep,
          rawCapabilities: data.rawCapabilities,
          rawSettings: data.rawSettings,
          // ImageCapture photo capabilities
          photoWidthMin: data.photoWidthMin,
          photoWidthMax: data.photoWidthMax,
          photoHeightMin: data.photoHeightMin,
          photoHeightMax: data.photoHeightMax,
          photoAspectRatio: data.photoAspectRatio,
          rawPhotoCapabilities: data.rawPhotoCapabilities,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceCameras(individualDeviceId: number): Promise<DeviceCamera[]> {
    return db
      .select()
      .from(deviceCameras)
      .where(eq(deviceCameras.individualDeviceId, individualDeviceId))
      .orderBy(deviceCameras.cameraIndex);
  }
  
  async deleteDeviceCamera(id: number): Promise<boolean> {
    const result = await db
      .delete(deviceCameras)
      .where(eq(deviceCameras.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }
  
  async deleteAllDeviceCameras(individualDeviceId: number): Promise<number> {
    const result = await db
      .delete(deviceCameras)
      .where(eq(deviceCameras.individualDeviceId, individualDeviceId));
    return result.rowCount || 0;
  }
  
  async upsertDeviceClientHints(data: InsertDeviceClientHints): Promise<DeviceClientHints> {
    const [result] = await db
      .insert(deviceClientHints)
      .values(data)
      .onConflictDoUpdate({
        target: deviceClientHints.individualDeviceId,
        set: {
          platform: data.platform,
          platformVersion: data.platformVersion,
          model: data.model,
          architecture: data.architecture,
          bitness: data.bitness,
          mobile: data.mobile,
          uaFullVersion: data.uaFullVersion,
          brands: data.brands,
          fullVersionList: data.fullVersionList,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceClientHints(individualDeviceId: number): Promise<DeviceClientHints | undefined> {
    const [result] = await db
      .select()
      .from(deviceClientHints)
      .where(eq(deviceClientHints.individualDeviceId, individualDeviceId))
      .limit(1);
    return result;
  }
  
  async upsertDeviceConnection(data: InsertDeviceConnection): Promise<DeviceConnection> {
    const [result] = await db
      .insert(deviceConnection)
      .values(data)
      .onConflictDoUpdate({
        target: deviceConnection.individualDeviceId,
        set: {
          effectiveType: data.effectiveType,
          downlink: data.downlink,
          rtt: data.rtt,
          saveData: data.saveData,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceConnection(individualDeviceId: number): Promise<DeviceConnection | undefined> {
    const [result] = await db
      .select()
      .from(deviceConnection)
      .where(eq(deviceConnection.individualDeviceId, individualDeviceId))
      .limit(1);
    return result;
  }
  
  // ============================================================================
  // WEBRTC NORMALIZED DATA OPERATIONS (from rawWebRtcResponse)
  // ============================================================================
  
  async upsertDeviceRejectedCamera(data: InsertDeviceRejectedCamera): Promise<DeviceRejectedCamera> {
    const [result] = await db
      .insert(deviceRejectedCameras)
      .values(data)
      .onConflictDoUpdate({
        target: [deviceRejectedCameras.individualDeviceId, deviceRejectedCameras.cameraIndex],
        set: {
          label: data.label,
          reason: data.reason,
          avgBrightness: data.avgBrightness,
          frameDiff: data.frameDiff,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceRejectedCameras(individualDeviceId: number): Promise<DeviceRejectedCamera[]> {
    return db
      .select()
      .from(deviceRejectedCameras)
      .where(eq(deviceRejectedCameras.individualDeviceId, individualDeviceId))
      .orderBy(deviceRejectedCameras.cameraIndex);
  }
  
  async deleteAllDeviceRejectedCameras(individualDeviceId: number): Promise<number> {
    const result = await db
      .delete(deviceRejectedCameras)
      .where(eq(deviceRejectedCameras.individualDeviceId, individualDeviceId));
    return result.rowCount || 0;
  }
  
  async upsertDeviceOptimalConstraint(data: InsertDeviceOptimalConstraint): Promise<DeviceOptimalConstraint> {
    const [result] = await db
      .insert(deviceOptimalConstraints)
      .values(data)
      .onConflictDoUpdate({
        target: [deviceOptimalConstraints.individualDeviceId, deviceOptimalConstraints.cameraIndex],
        set: {
          deviceId: data.deviceId,
          enumeratedId: data.enumeratedId,
          label: data.label,
          constraints: data.constraints,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceOptimalConstraints(individualDeviceId: number): Promise<DeviceOptimalConstraint[]> {
    return db
      .select()
      .from(deviceOptimalConstraints)
      .where(eq(deviceOptimalConstraints.individualDeviceId, individualDeviceId))
      .orderBy(deviceOptimalConstraints.cameraIndex);
  }
  
  async deleteAllDeviceOptimalConstraints(individualDeviceId: number): Promise<number> {
    const result = await db
      .delete(deviceOptimalConstraints)
      .where(eq(deviceOptimalConstraints.individualDeviceId, individualDeviceId));
    return result.rowCount || 0;
  }
  
  async upsertDeviceAndroidProbe(data: InsertDeviceAndroidProbe): Promise<DeviceAndroidProbe> {
    const [result] = await db
      .insert(deviceAndroidProbe)
      .values(data)
      .onConflictDoUpdate({
        target: deviceAndroidProbe.individualDeviceId,
        set: {
          secureContext: data.secureContext,
          userAgent: data.userAgent,
          origin: data.origin,
          totalCamerasFound: data.totalCamerasFound,
          frontCamerasCount: data.frontCamerasCount,
          backCamerasCount: data.backCamerasCount,
          probeStrategy: data.probeStrategy,
          probeResults: data.probeResults,
          errors: data.errors,
          updatedAt: sql`now()`,
        },
      })
      .returning();
    return result;
  }
  
  async getDeviceAndroidProbe(individualDeviceId: number): Promise<DeviceAndroidProbe | undefined> {
    const [result] = await db
      .select()
      .from(deviceAndroidProbe)
      .where(eq(deviceAndroidProbe.individualDeviceId, individualDeviceId))
      .limit(1);
    return result;
  }
  
  /**
   * Populate WebRTC normalized data tables from rawWebRtcResponse
   * Extracts rejected cameras, optimal constraints, and Android probe data
   */
  async populateWebRtcNormalizedData(individualDeviceId: number, rawWebRtcResponse: any): Promise<void> {
    if (!rawWebRtcResponse) {
      console.log(`[WebRTC Normalized Data] No rawWebRtcResponse provided for device ${individualDeviceId}`);
      return;
    }
    
    try {
      // Populate rejected cameras
      if (rawWebRtcResponse.rejectedCameras && Array.isArray(rawWebRtcResponse.rejectedCameras)) {
        // Clear existing rejected cameras first
        await this.deleteAllDeviceRejectedCameras(individualDeviceId);
        
        for (const rejected of rawWebRtcResponse.rejectedCameras) {
          await this.upsertDeviceRejectedCamera({
            individualDeviceId,
            cameraIndex: rejected.index ?? 0,
            label: rejected.label || null,
            reason: rejected.reason || null,
            avgBrightness: rejected.avgBrightness !== undefined ? String(rejected.avgBrightness) : null,
            frameDiff: rejected.frameDiff !== undefined ? String(rejected.frameDiff) : null,
          });
        }
        console.log(`[WebRTC Normalized Data] ✓ Upserted ${rawWebRtcResponse.rejectedCameras.length} rejected cameras for device ${individualDeviceId}`);
      }
      
      // Populate optimal constraints
      if (rawWebRtcResponse.optimalConstraints && Array.isArray(rawWebRtcResponse.optimalConstraints)) {
        // Clear existing optimal constraints first
        await this.deleteAllDeviceOptimalConstraints(individualDeviceId);
        
        for (const constraint of rawWebRtcResponse.optimalConstraints) {
          await this.upsertDeviceOptimalConstraint({
            individualDeviceId,
            cameraIndex: constraint.index ?? 0,
            deviceId: constraint.deviceId || null,
            enumeratedId: constraint.enumeratedId || null,
            label: constraint.label || null,
            constraints: constraint.constraints || null,
          });
        }
        console.log(`[WebRTC Normalized Data] ✓ Upserted ${rawWebRtcResponse.optimalConstraints.length} optimal constraints for device ${individualDeviceId}`);
      }
      
      // Populate Android probe data
      if (rawWebRtcResponse.androidProbeResult) {
        const probe = rawWebRtcResponse.androidProbeResult;
        const environment = probe.environment || {};
        const cameras = probe.cameras || [];
        
        // Count front and back cameras
        let frontCount = 0;
        let backCount = 0;
        for (const cam of cameras) {
          if (cam.facingMode === 'user') frontCount++;
          else if (cam.facingMode === 'environment') backCount++;
        }
        
        await this.upsertDeviceAndroidProbe({
          individualDeviceId,
          secureContext: environment.secureContext !== undefined ? environment.secureContext : null,
          userAgent: environment.userAgent || null,
          origin: environment.origin || null,
          totalCamerasFound: cameras.length || null,
          frontCamerasCount: frontCount || null,
          backCamerasCount: backCount || null,
          probeStrategy: probe.strategy || 'comprehensive',
          probeResults: cameras || null,
          errors: probe.errors || null,
        });
        console.log(`[WebRTC Normalized Data] ✓ Upserted Android probe data for device ${individualDeviceId}`);
      }
      
      console.log(`[WebRTC Normalized Data] ✓ Successfully populated WebRTC normalized data for device ${individualDeviceId}`);
    } catch (error) {
      console.error(`[WebRTC Normalized Data] ✗ Failed to populate WebRTC normalized data for device ${individualDeviceId}:`, error);
      throw error;
    }
  }
  
  async linkIndividualDevicesToDeviceType(deviceTypeFingerprintHash: string, deviceTypeId: number): Promise<number> {
    // Fetch devices before update to compare changes
    const devicesBeforeUpdate = await db
      .select()
      .from(individualDevices)
      .where(eq(individualDevices.deviceTypeFingerprintHash, deviceTypeFingerprintHash));
    
    // Create a map of old device states by fingerprint hash for efficient lookup
    const oldDeviceMap = new Map(
      devicesBeforeUpdate.map(d => [d.deviceFingerprintHash, d])
    );
    
    // Perform the update and get new states
    const updatedDevices = await db
      .update(individualDevices)
      .set({ deviceTypeId })
      .where(eq(individualDevices.deviceTypeFingerprintHash, deviceTypeFingerprintHash))
      .returning();
    
    // Record history only for devices where deviceTypeId actually changed
    for (const updatedDevice of updatedDevices) {
      const oldDevice = oldDeviceMap.get(updatedDevice.deviceFingerprintHash);
      if (oldDevice && oldDevice.deviceTypeId !== updatedDevice.deviceTypeId) {
        // Only record if the value actually changed
        await recordDeviceHistory(
          updatedDevice, 
          'update', 
          ['deviceTypeId'], 
          'Device linked to device type'
        );
      }
    }
    
    return updatedDevices.length;
  }

  async updateIndividualDevicePermissionFreeSnapshot(fingerprintHash: string, permissionFreeData: any): Promise<void> {
    // Fetch the device before update to detect actual changes
    const existingDevice = await this.getIndividualDevice(fingerprintHash);
    if (!existingDevice) return;
    
    // Perform the update
    const [updatedDevice] = await db
      .update(individualDevices)
      .set({ permissionFreeSnapshot: permissionFreeData })
      .where(eq(individualDevices.deviceFingerprintHash, fingerprintHash))
      .returning();
    
    // Only record history if the permission-free snapshot actually changed
    if (updatedDevice) {
      const changedFields = getChangedFields(existingDevice, { permissionFreeSnapshot: permissionFreeData });
      if (changedFields.length > 0) {
        await recordDeviceHistory(
          updatedDevice,
          'update',
          changedFields,
          'Permission-free snapshot updated'
        );
      }
    }
  }
  
  // Platform operations
  async createPlatform(platform: InsertPlatform): Promise<Platform> {
    const [result] = await db.insert(platforms).values(platform).returning();
    return result;
  }
  
  async upsertPlatform(platform: InsertPlatform): Promise<Platform> {
    // Use ON CONFLICT DO UPDATE to safely handle concurrent platform creations
    // Platform is uniquely identified by: name + browserName + browserVersion + deviceMake + deviceModel + osVersion
    // Note: deviceType is NOT part of uniqueness (foldable devices report different types depending on fold state)
    const [result] = await db
      .insert(platforms)
      .values(platform)
      .onConflictDoUpdate({
        target: [
          platforms.name,
          platforms.browserName,
          platforms.browserVersion,
          platforms.deviceMake,
          platforms.deviceModel,
          platforms.osVersion
        ],
        set: {
          updatedAt: sql`NOW()`,
          displayName: platform.displayName,
          deviceType: platform.deviceType, // Update deviceType if it changes (folded vs unfolded)
          deviceModelFriendly: platform.deviceModelFriendly,
          discoveryStrategy: platform.discoveryStrategy,
          requiresPermissionFirst: platform.requiresPermissionFirst,
          prioritizeCamera0: platform.prioritizeCamera0,
          defaultCameraFacing: platform.defaultCameraFacing,
          cameraOrderingStrategy: platform.cameraOrderingStrategy,
          expectedCameraLabelPattern: platform.expectedCameraLabelPattern,
          platformNotes: platform.platformNotes,
          webkitIssues: platform.webkitIssues,
        }
      })
      .returning();
    
    return result;
  }
  
  async getPlatform(name: string): Promise<Platform | undefined> {
    const [platform] = await db.select().from(platforms).where(eq(platforms.name, name));
    return platform;
  }
  
  async getPlatformByComposite(
    name: string,
    browserName: string,
    browserVersion: string,
    deviceMake: string,
    deviceModel: string,
    osVersion: string
  ): Promise<Platform | undefined> {
    // Note: deviceType is NOT part of uniqueness (foldable devices report different types)
    const [platform] = await db.select().from(platforms).where(
      and(
        eq(platforms.name, name),
        eq(platforms.browserName, browserName),
        eq(platforms.browserVersion, browserVersion),
        eq(platforms.deviceMake, deviceMake),
        eq(platforms.deviceModel, deviceModel),
        eq(platforms.osVersion, osVersion)
      )
    );
    return platform;
  }
  
  async getAllPlatforms(): Promise<Platform[]> {
    return db.select().from(platforms).orderBy(platforms.name);
  }
  
  async updatePlatform(name: string, updates: Partial<InsertPlatform>): Promise<Platform | undefined> {
    const [platform] = await db
      .update(platforms)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(platforms.name, name))
      .returning();
    return platform;
  }
  
  async deletePlatform(id: number): Promise<boolean> {
    // First, delete all device configurations that reference this platform
    await db.delete(deviceConfigurations).where(eq(deviceConfigurations.platformId, id));
    
    // Then delete the platform itself
    const result = await db.delete(platforms).where(eq(platforms.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }
  
  async incrementPlatformDeviceTypeCount(platformName: string): Promise<void> {
    await db
      .update(platforms)
      .set({ 
        deviceTypeCount: sql`${platforms.deviceTypeCount} + 1`,
        updatedAt: new Date()
      })
      .where(eq(platforms.name, platformName));
  }
  
  async incrementPlatformScanCount(platformName: string): Promise<void> {
    await db
      .update(platforms)
      .set({ 
        totalScans: sql`${platforms.totalScans} + 1`,
        updatedAt: new Date()
      })
      .where(eq(platforms.name, platformName));
  }

  async upsertPlatformPermissionFreeSummary(platformData: any): Promise<void> {
    // Upsert platform record with permission-free summary
    // Note: deviceType is NOT part of uniqueness (foldable devices report different types depending on fold state)
    await db
      .insert(platforms)
      .values(platformData)
      .onConflictDoUpdate({
        target: [
          platforms.name,
          platforms.browserName,
          platforms.browserVersion,
          platforms.deviceMake,
          platforms.deviceModel,
          platforms.osVersion
        ],
        set: {
          permissionFreeSummary: platformData.permissionFreeSummary,
          deviceType: platformData.deviceType, // Update deviceType if it changes
          updatedAt: new Date(),
        },
      });
  }
  
  // Device Configuration operations
  async upsertDeviceConfiguration(config: InsertDeviceConfiguration): Promise<DeviceConfiguration> {
    const existing = await this.getDeviceConfigurationByComposite(
      config.make,
      config.model,
      config.platform,
      config.browserVersion,
      config.osVersion
    );
    
    if (existing) {
      const [updated] = await db
        .update(deviceConfigurations)
        .set({ ...config, lastSeen: new Date(), updatedAt: new Date() })
        .where(eq(deviceConfigurations.id, existing.id))
        .returning();
      return updated;
    } else {
      const [created] = await db.insert(deviceConfigurations).values(config).returning();
      return created;
    }
  }
  
  async getDeviceConfiguration(id: number): Promise<DeviceConfiguration | undefined> {
    const [config] = await db.select().from(deviceConfigurations).where(eq(deviceConfigurations.id, id));
    return config;
  }
  
  async getDeviceConfigurationByComposite(
    make: string,
    model: string,
    platform: string,
    browserVersion: string,
    osVersion: string
  ): Promise<DeviceConfiguration | undefined> {
    const [config] = await db.select().from(deviceConfigurations).where(
      and(
        eq(deviceConfigurations.make, make),
        eq(deviceConfigurations.model, model),
        eq(deviceConfigurations.platform, platform),
        eq(deviceConfigurations.browserVersion, browserVersion),
        eq(deviceConfigurations.osVersion, osVersion)
      )
    );
    return config;
  }
  
  async getAllDeviceConfigurations(limit?: number): Promise<DeviceConfiguration[]> {
    if (limit) {
      return db.select().from(deviceConfigurations).limit(limit).orderBy(desc(deviceConfigurations.lastSeen));
    }
    return db.select().from(deviceConfigurations).orderBy(desc(deviceConfigurations.lastSeen));
  }
  
  async getDeviceConfigurationsByPlatform(platformId: number): Promise<DeviceConfiguration[]> {
    return db.select().from(deviceConfigurations)
      .where(eq(deviceConfigurations.platformId, platformId))
      .orderBy(desc(deviceConfigurations.lastSeen));
  }
  
  async updateDeviceConfiguration(id: number, updates: Partial<InsertDeviceConfiguration>): Promise<DeviceConfiguration | undefined> {
    const [config] = await db
      .update(deviceConfigurations)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(deviceConfigurations.id, id))
      .returning();
    return config;
  }
  
  async incrementDeviceConfigurationDeviceCount(id: number): Promise<void> {
    await db
      .update(deviceConfigurations)
      .set({ 
        deviceCount: sql`${deviceConfigurations.deviceCount} + 1`,
        updatedAt: new Date()
      })
      .where(eq(deviceConfigurations.id, id));
  }
  
  async incrementDeviceConfigurationScanCount(id: number): Promise<void> {
    await db
      .update(deviceConfigurations)
      .set({ 
        scanCount: sql`${deviceConfigurations.scanCount} + 1`,
        updatedAt: new Date()
      })
      .where(eq(deviceConfigurations.id, id));
  }
  
  async deleteDeviceConfiguration(id: number): Promise<boolean> {
    const result = await db.delete(deviceConfigurations).where(eq(deviceConfigurations.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }
  
  async getTrackedDeviceTypesByPlatformName(platformName: string): Promise<TrackedDeviceType[]> {
    return db.select()
      .from(trackedDeviceTypes)
      .where(eq(trackedDeviceTypes.platform, platformName))
      .orderBy(desc(trackedDeviceTypes.lastSeen));
  }

  // Test Management operations
  async createTestCase(testCase: InsertTestCase): Promise<TestCase> {
    const [result] = await db.insert(testCases).values(testCase).returning();
    return result;
  }

  async getAllTestCases(activeOnly: boolean = false): Promise<TestCase[]> {
    if (activeOnly) {
      return db.select().from(testCases).where(eq(testCases.isActive, true)).orderBy(testCases.testNumber);
    }
    return db.select().from(testCases).orderBy(testCases.testNumber);
  }

  async getTestCasesByCategory(category: string): Promise<TestCase[]> {
    return db.select().from(testCases)
      .where(and(eq(testCases.category, category), eq(testCases.isActive, true)))
      .orderBy(testCases.testNumber);
  }

  async updateTestCase(id: number, updates: Partial<InsertTestCase>): Promise<TestCase | undefined> {
    const [result] = await db.update(testCases)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(testCases.id, id))
      .returning();
    return result;
  }

  async deleteTestCase(id: number): Promise<boolean> {
    const result = await db.delete(testCases).where(eq(testCases.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }

  async createTestRun(testRun: InsertTestRun): Promise<TestRun> {
    const [result] = await db.insert(testRuns).values(testRun).returning();
    return result;
  }

  async getTestRun(id: number): Promise<TestRun | undefined> {
    const [result] = await db.select().from(testRuns).where(eq(testRuns.id, id));
    return result;
  }

  async getAllTestRuns(limit: number = 50): Promise<TestRun[]> {
    return db.select().from(testRuns)
      .orderBy(desc(testRuns.startedAt))
      .limit(limit);
  }

  async updateTestRun(id: number, updates: Partial<InsertTestRun>): Promise<TestRun | undefined> {
    const [result] = await db.update(testRuns)
      .set(updates)
      .where(eq(testRuns.id, id))
      .returning();
    return result;
  }

  async completeTestRun(id: number): Promise<TestRun | undefined> {
    const [result] = await db.update(testRuns)
      .set({ 
        completedAt: new Date(),
        status: 'completed'
      })
      .where(eq(testRuns.id, id))
      .returning();
    return result;
  }

  async createTestResult(testResult: InsertTestResult): Promise<TestResult> {
    const [result] = await db.insert(testResults).values(testResult).returning();
    return result;
  }

  async getTestResultsByRun(testRunId: number): Promise<TestResult[]> {
    return db.select().from(testResults)
      .where(eq(testResults.testRunId, testRunId))
      .orderBy(testResults.executedAt);
  }

  async updateTestResult(id: number, updates: Partial<InsertTestResult>): Promise<TestResult | undefined> {
    const [result] = await db.update(testResults)
      .set(updates)
      .where(eq(testResults.id, id))
      .returning();
    return result;
  }
  
  // Authentication logs operations
  async saveAuthenticationLog(log: InsertAuthenticationLog): Promise<AuthenticationLog> {
    const [savedLog] = await db.insert(authenticationLogs).values(log).returning();
    return savedLog;
  }
  
  async getRecentAuthenticationLogs(limit: number): Promise<AuthenticationLog[]> {
    return db.select()
      .from(authenticationLogs)
      .orderBy(desc(authenticationLogs.timestamp))
      .limit(limit);
  }
  
  async getAuthenticationLogsBySession(sessionId: string): Promise<AuthenticationLog[]> {
    return db.select()
      .from(authenticationLogs)
      .where(eq(authenticationLogs.sessionId, sessionId))
      .orderBy(desc(authenticationLogs.timestamp));
  }
  
  async getAuthenticationLogsByDeviceConfig(deviceConfigId: number): Promise<AuthenticationLog[]> {
    return db.select()
      .from(authenticationLogs)
      .where(eq(authenticationLogs.deviceConfigId, deviceConfigId))
      .orderBy(desc(authenticationLogs.timestamp));
  }
  
  async linkAuthenticationLogsToSession(sessionId: string, deviceConfigId: number, individualDeviceId: number, maxAgeMins: number = 5): Promise<number> {
    // Find recent logs without a session that match the time window
    // CRITICAL: Only link logs that match BOTH the individualDeviceId AND deviceConfigId/NULL
    // This provides deterministic linkage and prevents stealing logs from other devices
    const cutoffTime = new Date(Date.now() - maxAgeMins * 60 * 1000);
    
    const result = await db
      .update(authenticationLogs)
      .set({ sessionId, deviceConfigId })
      .where(
        and(
          sql`${authenticationLogs.sessionId} IS NULL`,
          sql`${authenticationLogs.timestamp} > ${cutoffTime.toISOString()}`,
          eq(authenticationLogs.individualDeviceId, individualDeviceId), // Match specific device
          or(
            sql`${authenticationLogs.deviceConfigId} IS NULL`,
            eq(authenticationLogs.deviceConfigId, deviceConfigId)
          )
        )
      );
    
    return result.rowCount || 0;
  }
  
  // Device Config Session operations
  async createSession(deviceConfigId: number, individualDeviceId: number): Promise<DeviceConfigSession> {
    // First, close any existing active sessions for this deviceConfigId
    await this.closeAllActiveSessions(deviceConfigId);
    
    // CRITICAL: Double-check for race condition
    // After closing, verify no new active session was created concurrently by another request
    const existingSession = await db.select()
      .from(deviceConfigSessions)
      .where(
        and(
          eq(deviceConfigSessions.deviceConfigId, deviceConfigId),
          eq(deviceConfigSessions.isActive, true)
        )
      )
      .limit(1);
    
    if (existingSession.length > 0) {
      const session = existingSession[0];
      // If the existing session belongs to the current device, reuse it
      if (session.individualDeviceId === individualDeviceId) {
        console.log(`[Session] Reusing concurrently-created session ${session.sessionId} for device config ${deviceConfigId}, individual device ${individualDeviceId}`);
        return session;
      } else {
        // If it belongs to a different device, close it and proceed with creation
        console.log(`[Session] Closing concurrently-created session ${session.sessionId} (belongs to device ${session.individualDeviceId}, not ${individualDeviceId})`);
        await db.update(deviceConfigSessions)
          .set({ isActive: false, endedAt: new Date() })
          .where(eq(deviceConfigSessions.sessionId, session.sessionId));
      }
    }
    
    // Create new session with required individualDeviceId for deterministic linkage
    const sessionData: InsertDeviceConfigSession = {
      deviceConfigId,
      individualDeviceId, // Required for deterministic authentication log linkage
      isActive: true,
      endedAt: null,
    };
    
    const [newSession] = await db.insert(deviceConfigSessions).values(sessionData).returning();
    
    // Update device configuration with active session ID
    await db
      .update(deviceConfigurations)
      .set({ 
        activeSessionId: newSession.sessionId,
        lastSeen: new Date(),
        updatedAt: new Date()
      })
      .where(eq(deviceConfigurations.id, deviceConfigId));
    
    console.log(`[Session] Created new session ${newSession.sessionId} for device config ${deviceConfigId}, individual device ${individualDeviceId}`);
    return newSession;
  }
  
  async closeSession(sessionId: string): Promise<DeviceConfigSession | undefined> {
    const [closedSession] = await db
      .update(deviceConfigSessions)
      .set({ 
        isActive: false,
        endedAt: new Date(),
        updatedAt: new Date()
      })
      .where(eq(deviceConfigSessions.sessionId, sessionId))
      .returning();
    
    if (closedSession) {
      // Clear active session ID from device configuration
      await db
        .update(deviceConfigurations)
        .set({ activeSessionId: null, updatedAt: new Date() })
        .where(eq(deviceConfigurations.activeSessionId, sessionId));
      
      console.log(`[Session] Closed session ${sessionId}`);
    }
    
    return closedSession;
  }
  
  async getActiveSession(deviceConfigId: number): Promise<DeviceConfigSession | undefined> {
    const [session] = await db
      .select()
      .from(deviceConfigSessions)
      .where(
        and(
          eq(deviceConfigSessions.deviceConfigId, deviceConfigId),
          eq(deviceConfigSessions.isActive, true)
        )
      )
      .orderBy(desc(deviceConfigSessions.startedAt))
      .limit(1);
    
    return session;
  }
  
  async getSessionById(sessionId: string): Promise<DeviceConfigSession | undefined> {
    const [session] = await db
      .select()
      .from(deviceConfigSessions)
      .where(eq(deviceConfigSessions.sessionId, sessionId));
    
    return session;
  }
  
  async closeAllActiveSessions(deviceConfigId: number): Promise<number> {
    const result = await db
      .update(deviceConfigSessions)
      .set({ 
        isActive: false,
        endedAt: new Date(),
        updatedAt: new Date()
      })
      .where(
        and(
          eq(deviceConfigSessions.deviceConfigId, deviceConfigId),
          eq(deviceConfigSessions.isActive, true)
        )
      );
    
    const count = result.rowCount || 0;
    if (count > 0) {
      console.log(`[Session] Closed ${count} active session(s) for device config ${deviceConfigId}`);
    }
    return count;
  }
  
  // Baseline Test Device operations
  async getBaselineTestDevice(): Promise<BaselineTestDevice | undefined> {
    const [baseline] = await db
      .select()
      .from(baselineTestDevice)
      .orderBy(desc(baselineTestDevice.updatedAt))
      .limit(1);
    
    return baseline;
  }
  
  async setBaselineTestDevice(platformId: number): Promise<BaselineTestDevice> {
    // Delete any existing baseline (singleton table)
    await db.delete(baselineTestDevice);
    
    // Insert new baseline
    const [baseline] = await db
      .insert(baselineTestDevice)
      .values({ platformId })
      .returning();
    
    console.log(`[Baseline] Set baseline test platform to platform ${platformId}`);
    return baseline;
  }
  
  async getPlatformById(id: number): Promise<Platform | undefined> {
    const [platform] = await db.select().from(platforms).where(eq(platforms.id, id));
    return platform;
  }
  
  async clearBaselineTestDevice(): Promise<void> {
    // Delete all baseline records (singleton table)
    await db.delete(baselineTestDevice);
    console.log(`[Baseline] Cleared baseline test device - detection mode active`);
  }
}

export const storage = new DbStorage();
