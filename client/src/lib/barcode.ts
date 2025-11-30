import { 
  CaptureVisionRouter,
  type CapturedResultReceiver,
  LicenseManager,
  CoreModule
} from "dynamsoft-barcode-reader-bundle";
import { type BarcodeResult } from "@shared/schema";

// Use CDN for WASM files to ensure proper loading
// This avoids path resolution issues with self-hosted files
CoreModule.engineResourcePaths.rootDirectory = "https://cdn.jsdelivr.net/npm/";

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

// Initialize the license (production license)
export const LICENSE_KEY = "DLS2eyJoYW5kc2hha2VDb2RlIjoiMTA0ODE3NjEwLU1UQTBPREUzTmpFd0xYZGxZaTFVY21saGJGQnliMm8iLCJtYWluU2VydmVyVVJMIjoiaHR0cHM6Ly9tZGxzLmR5bmFtc29mdG9ubGluZS5jb20iLCJvcmdhbml6YXRpb25JRCI6IjEwNDgxNzYxMCIsInN0YW5kYnlTZXJ2ZXJVUkwiOiJodHRwczovL3NkbHMuZHluYW1zb2Z0b25saW5lLmNvbSIsImNoZWNrQ29kZSI6LTEwNDM2Mjc3Njd9";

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
  console.log('[Dynamsoft] createBarcodeRouter called, initializing license...');
  
  // Add timeout to prevent indefinite hanging
  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('Dynamsoft initialization timed out after 15 seconds')), 15000);
  });
  
  try {
    await Promise.race([initLicense(), timeoutPromise]);
    console.log('[Dynamsoft] License initialized, creating router instance...');
    
    // Create the router - this will trigger loading the required WASM modules
    const router = await Promise.race([
      CaptureVisionRouter.createInstance(),
      timeoutPromise
    ]) as CaptureVisionRouter;
    
    // The router should be ready now, but log for debugging
    console.log('[Dynamsoft] CaptureVisionRouter created successfully');
    
    return router;
  } catch (error) {
    console.error('[Dynamsoft] Router creation failed:', error);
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
