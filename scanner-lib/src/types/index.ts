/**
 * Type definitions for ID Card Scanner library
 */

import { AAMVAFields } from '../lib/aamvaParser';

export type UseCase = 'pdf417' | 'ocr-id' | 'ocr-card';

export interface ScanResult {
  id: string;
  timestamp: number;
  useCase: UseCase;
  rawText?: string;
  parsedFields?: AAMVAFields;
  ocrText?: string;
  cardData?: {
    number?: string;
    expiration?: string;
    name?: string;
  };
}

export interface ScannerConfig {
  /**
   * Enable sound feedback on successful scan
   * @default true
   */
  soundEnabled?: boolean;

  /**
   * Camera resolution preferences
   * @default { width: 1920, height: 1080 }
   */
  resolution?: {
    width: number;
    height: number;
  };

  /**
   * Autofocus delay in milliseconds before capture
   * @default 3000
   */
  autofocusDelay?: number;

  /**
   * Maximum number of retry attempts for PDF417 scanning
   * @default 5
   */
  maxRetryAttempts?: number;

  /**
   * Delay between retry attempts in milliseconds
   * @default 3000
   */
  retryDelay?: number;

  /**
   * API endpoints for OCR processing
   */
  apiEndpoints?: {
    ocrId?: string;
    ocrCard?: string;
  };
}

export interface ScannerCallbacks {
  /**
   * Called when a scan is successfully processed
   */
  onScanSuccess?: (result: ScanResult) => void;

  /**
   * Called when a scan fails
   */
  onScanError?: (error: Error) => void;

  /**
   * Called on retry attempts (PDF417 only)
   */
  onRetryAttempt?: (attempt: number, maxAttempts: number) => void;
}

export type { AAMVAFields } from '../lib/aamvaParser';
