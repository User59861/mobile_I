import { 
  CaptureVisionRouter,
  type CapturedResultReceiver,
  LicenseManager,
  CoreModule
} from "dynamsoft-barcode-reader-bundle";
import { type BarcodeResult } from "@shared/schema";

// Host WASM files locally to avoid CDN packaging/rewriting issues on mobile
// Files copied from node_modules/dynamsoft-barcode-reader-bundle/dist to public/dynamsoft
// Configure engine resource paths for all Dynamsoft modules
CoreModule.engineResourcePaths = {
  core: "/dynamsoft/",
  license: "/dynamsoft/",
  dbr: "/dynamsoft/",
  dce: "/dynamsoft/",
  dcp: "/dynamsoft/",
  dlr: "/dynamsoft/",
  ddn: "/dynamsoft/",
  utility: "/dynamsoft/"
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
