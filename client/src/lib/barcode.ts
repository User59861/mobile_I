import { 
  CaptureVisionRouter,
  type CapturedResultReceiver,
  LicenseManager,
  CoreModule
} from "dynamsoft-barcode-reader-bundle";
import { type BarcodeResult } from "@shared/schema";

// Configure resource paths BEFORE initializing anything
// Use specific module paths for reliable loading
CoreModule.engineResourcePaths = {
  std: "https://cdn.jsdelivr.net/npm/dynamsoft-capture-vision-std@2.0.0/dist/",
  dip: "https://cdn.jsdelivr.net/npm/dynamsoft-image-processing@2.0.30/dist/",
  core: "https://cdn.jsdelivr.net/npm/dynamsoft-core@3.2.30/dist/",
  license: "https://cdn.jsdelivr.net/npm/dynamsoft-license@3.2.21/dist/",
  cvr: "https://cdn.jsdelivr.net/npm/dynamsoft-capture-vision-router@2.2.30/dist/",
  dbr: "https://cdn.jsdelivr.net/npm/dynamsoft-barcode-reader@10.2.10/dist/",
  dce: "https://cdn.jsdelivr.net/npm/dynamsoft-camera-enhancer@4.0.3/dist/"
};

// Try to hide the license banner
if (typeof window !== 'undefined') {
  // Wait for DOM to load
  setTimeout(() => {
    const banner = document.querySelector('[class*="dce-msg-poweredby"]') as HTMLElement;
    if (banner) {
      banner.style.display = 'none';
    }
    // Also try to find and hide any overlay
    const overlay = document.querySelector('[class*="dce-msg"]') as HTMLElement;
    if (overlay) {
      overlay.style.display = 'none';
    }
  }, 1000);
}

// Initialize the license (using public trial license for demo)
// Users can replace with their own license key
export const LICENSE_KEY = "DLS2eyJoYW5kc2hha2VDb2RlIjoiMjAwMDAxLTE2NDk4Mjk3OTI2MzUiLCJvcmdhbml6YXRpb25JRCI6IjIwMDAwMSIsInNlc3Npb25QYXNzd29yZCI6IndTcGR6Vm05WDJrcEQ5YUoifQ==";

let licenseInitialized = false;

export async function initLicense(): Promise<void> {
  if (licenseInitialized) return;
  
  try {
    await LicenseManager.initLicense(LICENSE_KEY);
    licenseInitialized = true;
  } catch (error) {
    console.error("Failed to initialize license:", error);
    throw error;
  }
}

export async function createBarcodeRouter(): Promise<CaptureVisionRouter> {
  await initLicense();
  return await CaptureVisionRouter.createInstance();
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
    "CODE_11": "Code 11",
    "MSI": "MSI",
    "GS1_DATABAR": "GS1 DataBar",
  };
  
  return formatMap[format] || format;
}

export function convertToAppResult(result: any, index: number): BarcodeResult {
  return {
    id: `${Date.now()}-${index}`,
    text: result.text || result.barcodeText,
    format: result.formatString || result.barcodeFormatString,
    confidence: result.confidence,
    timestamp: Date.now(),
  };
}
