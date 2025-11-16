/**
 * ID Card Scanner Library
 * Reusable components and utilities for scanning driver's licenses, ID cards, and payment cards
 */

// Type exports
export type {
  UseCase,
  ScanResult,
  ScannerConfig,
  ScannerCallbacks,
  AAMVAFields,
} from './types';

// Utility exports
export {
  parseAAMVA,
} from './lib/aamvaParser';

export {
  createCodeReader,
  playSuccessBeep,
  generateScanId,
  drawScanRegion,
  captureImageFromVideo,
  stopMediaStream,
} from './lib/scannerUtils';

export {
  generateQRCode,
  generatePageQRCode,
} from './lib/qrCodeGenerator';

// Re-export ZXing types that users might need
export type { Result as ZXingResult } from '@zxing/library';
