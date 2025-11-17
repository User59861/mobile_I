import { db } from "./db";
import { scans, deviceInfo, type Scan, type InsertScan, type DeviceInfo, type InsertDeviceInfo } from "@shared/schema";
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
  
  // Device operations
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
}

export const storage = new DbStorage();
