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
  
  // Individual Device operations (tracks unique physical devices)
  upsertIndividualDevice(device: InsertIndividualDevice): Promise<IndividualDevice>;
  getIndividualDevice(fingerprintHash: string): Promise<IndividualDevice | undefined>;
  getAllIndividualDevices(limit?: number): Promise<IndividualDevice[]>;
  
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
  async getRecentScans(limit: number = 50, offset: number = 0): Promise<Scan[]> {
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
      })
      .from(scans)
      .orderBy(desc(scans.timestamp))
      .limit(limit)
      .offset(offset);
    
    return results as Scan[];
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
    
    // Try to insert with fingerprint hash as conflict target (for new fingerprint-based matching)
    // Fall back to userAgent for backward compatibility with existing rows
    let result;
    
    if (device.deviceTypeFingerprintHash) {
      // New fingerprint-based approach: match on deviceTypeFingerprintHash
      try {
        [result] = await db
          .insert(trackedDeviceTypes)
          .values(device)
          .onConflictDoUpdate({
            target: trackedDeviceTypes.deviceTypeFingerprintHash,
            set: setClause,
          })
          .returning();
      } catch (error) {
        // If conflict on deviceTypeFingerprintHash fails, try userAgent fallback
        // This handles case where old row exists without hash
        [result] = await db
          .insert(trackedDeviceTypes)
          .values(device)
          .onConflictDoUpdate({
            target: trackedDeviceTypes.userAgent,
            set: setClause,
          })
          .returning();
      }
    } else {
      // Legacy approach: match on userAgent (for backward compatibility)
      [result] = await db
        .insert(trackedDeviceTypes)
        .values(device)
        .onConflictDoUpdate({
          target: trackedDeviceTypes.userAgent,
          set: setClause,
        })
        .returning();
    }
    
    return result;
  }
  
  async getDeviceType(userAgent: string): Promise<TrackedDeviceType | undefined> {
    const [device] = await db.select().from(trackedDeviceTypes).where(eq(trackedDeviceTypes.userAgent, userAgent));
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
    
    // Handle array fields - append new values to existing arrays
    if (device.cameraDeviceIds && device.cameraDeviceIds.length > 0) {
      setClause.cameraDeviceIds = sql`array_cat(COALESCE(${individualDevices.cameraDeviceIds}, ARRAY[]::text[]), ${device.cameraDeviceIds}::text[])`;
    }
    if (device.cameraGroupIds && device.cameraGroupIds.length > 0) {
      setClause.cameraGroupIds = sql`array_cat(COALESCE(${individualDevices.cameraGroupIds}, ARRAY[]::text[]), ${device.cameraGroupIds}::text[])`;
    }
    if (device.ipAddressesSeen && device.ipAddressesSeen.length > 0) {
      setClause.ipAddressesSeen = sql`array_cat(COALESCE(${individualDevices.ipAddressesSeen}, ARRAY[]::text[]), ${device.ipAddressesSeen}::text[])`;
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
  
  async getAllIndividualDevices(limit: number = 100): Promise<IndividualDevice[]> {
    return db.select().from(individualDevices)
      .orderBy(desc(individualDevices.lastSeen))
      .limit(limit);
  }
}

export const storage = new DbStorage();
