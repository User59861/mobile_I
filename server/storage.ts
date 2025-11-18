import { db } from "./db";
import { 
  scans, 
  trackedDeviceTypes,
  individualDevices,
  type Scan, 
  type InsertScan, 
  type TrackedDeviceType, 
  type InsertTrackedDeviceType,
  type IndividualDevice,
  type InsertIndividualDevice,
  // Legacy aliases
  deviceInfo,
  type DeviceInfo, 
  type InsertDeviceInfo 
} from "@shared/schema";
import { desc, eq, sql } from "drizzle-orm";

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
  getAllDeviceTypes(limit?: number): Promise<TrackedDeviceType[]>;
  updateDeviceTypeInstructions(userAgent: string, instructionText: string): Promise<TrackedDeviceType | undefined>;
  deleteDeviceType(id: number): Promise<boolean>;
  
  // Individual Device operations (tracks unique physical devices)
  upsertIndividualDevice(device: InsertIndividualDevice): Promise<IndividualDevice>;
  getIndividualDevice(fingerprintHash: string): Promise<IndividualDevice | undefined>;
  getAllIndividualDevices(limit?: number): Promise<IndividualDevice[]>;
  deleteIndividualDevice(id: number): Promise<boolean>;
  
  // Legacy device operations (for backward compatibility)
  upsertDeviceInfo(device: InsertDeviceInfo): Promise<DeviceInfo>;
  getDeviceInfo(userAgent: string): Promise<DeviceInfo | undefined>;
  getAllDevices(limit?: number): Promise<DeviceInfo[]>;
  updateDeviceInstructions(userAgent: string, instructionText: string): Promise<DeviceInfo | undefined>;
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
    const setClause: any = {
      lastSeen: sql`NOW()`,
      accessCount: sql`${trackedDeviceTypes.accessCount} + 1`,
    };
    
    if (device.platform !== undefined) setClause.platform = device.platform;
    if (device.osVersion !== undefined) setClause.osVersion = device.osVersion;
    if (device.instructionText !== undefined) setClause.instructionText = device.instructionText;
    if (device.deviceTypeFingerprintHash !== undefined) setClause.deviceTypeFingerprintHash = device.deviceTypeFingerprintHash;
    if (device.deviceTypeFingerprint !== undefined) setClause.deviceTypeFingerprint = device.deviceTypeFingerprint;
    if (device.cameraCount !== undefined) setClause.cameraCount = device.cameraCount;
    if (device.cameraCapabilities !== undefined) setClause.cameraCapabilities = device.cameraCapabilities;
    if (device.optimalConstraints !== undefined) setClause.optimalConstraints = device.optimalConstraints;
    
    // CRITICAL FIX: Handle existing rows with NULL fingerprints
    // Since PostgreSQL partial indexes cannot be used as ON CONFLICT targets,
    // we must use userAgent (which has a full unique constraint) for conflict resolution
    
    if (device.deviceTypeFingerprintHash) {
      // Atomic backfill: Try to UPDATE any existing row with matching userAgent and NULL fingerprint
      // This is race-safe because UPDATE with WHERE will only affect one row at a time
      const backfilled = await db
        .update(trackedDeviceTypes)
        .set({
          ...setClause,
          deviceTypeFingerprintHash: device.deviceTypeFingerprintHash,
        })
        .where(
          sql`${trackedDeviceTypes.userAgent} = ${device.userAgent} 
              AND ${trackedDeviceTypes.deviceTypeFingerprintHash} IS NULL`
        )
        .returning();
      
      // If backfill succeeded, return the updated row
      if (backfilled.length > 0) {
        console.log(`Backfilled fingerprint for existing device type (ID: ${backfilled[0].id})`);
        return backfilled[0];
      }
      
      // No legacy row found - proceed with upsert using userAgent as conflict target
      // Note: We must use userAgent because partial indexes cannot be conflict targets
      const [result] = await db
        .insert(trackedDeviceTypes)
        .values(device)
        .onConflictDoUpdate({
          target: trackedDeviceTypes.userAgent,
          set: setClause,
        })
        .returning();
      return result;
    } else {
      // Legacy approach: match on userAgent only (for backward compatibility when no fingerprint)
      const [result] = await db
        .insert(trackedDeviceTypes)
        .values(device)
        .onConflictDoUpdate({
          target: trackedDeviceTypes.userAgent,
          set: setClause,
        })
        .returning();
      return result;
    }
  }
  
  async getDeviceType(userAgent: string): Promise<TrackedDeviceType | undefined> {
    const [device] = await db.select().from(trackedDeviceTypes).where(eq(trackedDeviceTypes.userAgent, userAgent));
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
  
  // Individual Device operations
  async upsertIndividualDevice(device: InsertIndividualDevice): Promise<IndividualDevice> {
    const setClause: any = {
      lastSeen: sql`NOW()`,
      scanCount: sql`${individualDevices.scanCount} + 1`,
    };
    
    if (device.deviceTypeId !== undefined) setClause.deviceTypeId = device.deviceTypeId;
    if (device.individualFingerprint !== undefined) setClause.individualFingerprint = device.individualFingerprint;
    if (device.riskScore !== undefined) setClause.riskScore = device.riskScore;
    if (device.isFlagged !== undefined) setClause.isFlagged = device.isFlagged;
    if (device.flagReason !== undefined) setClause.flagReason = device.flagReason;
    if (device.currentIpAddress !== undefined) setClause.currentIpAddress = device.currentIpAddress;
    
    // Handle array fields - append new values to existing arrays with deduplication
    if (device.cameraDeviceIds && device.cameraDeviceIds.length > 0) {
      setClause.cameraDeviceIds = sql`ARRAY(SELECT DISTINCT UNNEST(array_cat(COALESCE(${individualDevices.cameraDeviceIds}, ARRAY[]::text[]), ARRAY[${sql.join(device.cameraDeviceIds.map(id => sql`${id}`), sql`, `)}]::text[])))`;
    }
    if (device.cameraGroupIds && device.cameraGroupIds.length > 0) {
      setClause.cameraGroupIds = sql`ARRAY(SELECT DISTINCT UNNEST(array_cat(COALESCE(${individualDevices.cameraGroupIds}, ARRAY[]::text[]), ARRAY[${sql.join(device.cameraGroupIds.map(id => sql`${id}`), sql`, `)}]::text[])))`;
    }
    if (device.ipAddressesSeen && device.ipAddressesSeen.length > 0) {
      setClause.ipAddressesSeen = sql`ARRAY(SELECT DISTINCT UNNEST(array_cat(COALESCE(${individualDevices.ipAddressesSeen}, ARRAY[]::text[]), ARRAY[${sql.join(device.ipAddressesSeen.map(id => sql`${id}`), sql`, `)}]::text[])))`;
    }
    
    const [result] = await db
      .insert(individualDevices)
      .values(device)
      .onConflictDoUpdate({
        target: individualDevices.deviceFingerprintHash,
        set: setClause,
      })
      .returning();
    return result;
  }
  
  async getIndividualDevice(fingerprintHash: string): Promise<IndividualDevice | undefined> {
    const [device] = await db.select().from(individualDevices)
      .where(eq(individualDevices.deviceFingerprintHash, fingerprintHash));
    return device;
  }
  
  async getAllIndividualDevices(limit: number = 100): Promise<any[]> {
    // Join with trackedDeviceTypes to include user agent and device metadata
    const results = await db
      .select({
        id: individualDevices.id,
        deviceFingerprintHash: individualDevices.deviceFingerprintHash,
        deviceTypeId: individualDevices.deviceTypeId,
        individualFingerprint: individualDevices.individualFingerprint,
        cameraDeviceIds: individualDevices.cameraDeviceIds,
        cameraGroupIds: individualDevices.cameraGroupIds,
        currentIpAddress: individualDevices.currentIpAddress,
        ipAddressesSeen: individualDevices.ipAddressesSeen,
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
        deviceTypeFingerprint: trackedDeviceTypes.deviceTypeFingerprint,
        cameraCount: trackedDeviceTypes.cameraCount,
        cameraCapabilities: trackedDeviceTypes.cameraCapabilities,
      })
      .from(individualDevices)
      .leftJoin(trackedDeviceTypes, eq(individualDevices.deviceTypeId, trackedDeviceTypes.id))
      .orderBy(desc(individualDevices.lastSeen))
      .limit(limit);
    
    return results;
  }
  
  async deleteIndividualDevice(id: number): Promise<boolean> {
    const result = await db.delete(individualDevices).where(eq(individualDevices.id, id));
    return result.rowCount !== null && result.rowCount > 0;
  }
}

export const storage = new DbStorage();
