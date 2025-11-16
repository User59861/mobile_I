import { BarcodeReader } from "dynamsoft-javascript-barcode";
import { type BarcodeResult } from "@shared/schema";

// Initialize the license (using public trial license for demo)
// Users can replace with their own license key
export const LICENSE_KEY = "DLS2eyJoYW5kc2hha2VDb2RlIjoiMjAwMDAxLTE2NDk4Mjk3OTI2MzUiLCJvcmdhbml6YXRpb25JRCI6IjIwMDAwMSIsInNlc3Npb25QYXNzd29yZCI6IndTcGR6Vm05WDJrcEQ5YUoifQ==";

let reader: BarcodeReader | null = null;
let isInitialized = false;

export async function initBarcodeReader(): Promise<BarcodeReader> {
  if (reader && isInitialized) {
    return reader;
  }

  try {
    // Set license
    BarcodeReader.license = LICENSE_KEY;
    
    // Create instance
    reader = await BarcodeReader.createInstance();
    
    // Configure runtime settings for optimal performance
    const settings = await reader.getRuntimeSettings();
    settings.expectedBarcodesCount = 512;
    settings.timeout = 10000;
    await reader.updateRuntimeSettings(settings);
    
    isInitialized = true;
    return reader;
  } catch (error) {
    console.error("Failed to initialize barcode reader:", error);
    throw error;
  }
}

export function formatBarcodeType(format: string): string {
  const formatMap: Record<string, string> = {
    "QR_CODE": "QR Code",
    "PDF417": "PDF417",
    "DATAMATRIX": "Data Matrix",
    "AZTEC": "Aztec",
    "MAXICODE": "MaxiCode",
    "CODE_128": "Code 128",
    "CODE_39": "Code 39",
    "CODE_93": "Code 93",
    "EAN_13": "EAN-13",
    "EAN_8": "EAN-8",
    "UPC_A": "UPC-A",
    "UPC_E": "UPC-E",
    "ITF": "ITF",
    "CODABAR": "Codabar",
  };
  
  return formatMap[format] || format;
}

export function convertToAppResult(result: any, index: number): BarcodeResult {
  return {
    id: `${Date.now()}-${index}`,
    text: result.barcodeText,
    format: result.barcodeFormatString,
    confidence: result.confidence,
    timestamp: Date.now(),
  };
}
