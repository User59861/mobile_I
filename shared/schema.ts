import { z } from "zod";

// Barcode result schema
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
