import { db } from "./db";
import { scans, type Scan, type InsertScan } from "@shared/schema";
import { desc, eq } from "drizzle-orm";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  // Scan operations
  createScan(scan: InsertScan): Promise<Scan>;
  getScan(scanId: string): Promise<Scan | undefined>;
  getAllScans(limit?: number, offset?: number): Promise<Scan[]>;
  getRecentScans(limit: number, offset?: number): Promise<Scan[]>;
}

export class DbStorage implements IStorage {
  // Create a new scan record
  async createScan(insertScan: InsertScan): Promise<Scan> {
    const [scan] = await db.insert(scans).values(insertScan).returning();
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

  // Get recent scans (with pagination)
  async getRecentScans(limit: number = 50, offset: number = 0): Promise<Scan[]> {
    return db.select().from(scans)
      .orderBy(desc(scans.timestamp))
      .limit(limit)
      .offset(offset);
  }
}

export const storage = new DbStorage();
