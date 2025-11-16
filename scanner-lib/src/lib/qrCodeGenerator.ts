/**
 * QR Code generation utilities for mobile access
 */

import QRCode from 'qrcode';

/**
 * Generate QR code as data URL for a given URL
 * @param url - URL to encode in QR code
 * @param options - QR code generation options
 * @returns Promise resolving to data URL
 */
export async function generateQRCode(
  url: string,
  options?: {
    width?: number;
    margin?: number;
    color?: {
      dark?: string;
      light?: string;
    };
  }
): Promise<string> {
  return QRCode.toDataURL(url, {
    width: options?.width || 256,
    margin: options?.margin || 2,
    color: {
      dark: options?.color?.dark || '#000000',
      light: options?.color?.light || '#FFFFFF',
    },
  });
}

/**
 * Generate page-specific QR code for mobile access
 * @param pagePath - Page path (e.g., '/zxing-pdf417')
 * @returns Promise resolving to QR code data URL
 */
export async function generatePageQRCode(pagePath: string): Promise<string> {
  // Get current origin from window or use a default
  const origin = typeof window !== 'undefined' 
    ? window.location.origin 
    : 'https://localhost:5000';
  
  const fullUrl = `${origin}${pagePath}`;
  return generateQRCode(fullUrl);
}
