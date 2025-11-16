/**
 * Utility functions for barcode scanning
 */

import { BrowserMultiFormatReader } from '@zxing/browser';
import { DecodeHintType, BarcodeFormat } from '@zxing/library';

/**
 * Create and configure a ZXing BrowserMultiFormatReader
 * @returns Configured code reader
 */
export function createCodeReader(): BrowserMultiFormatReader {
  const hints = new Map();
  const formats = [
    BarcodeFormat.PDF_417,
    BarcodeFormat.QR_CODE,
    BarcodeFormat.DATA_MATRIX,
    BarcodeFormat.AZTEC,
    BarcodeFormat.CODE_128,
    BarcodeFormat.CODE_39,
    BarcodeFormat.EAN_13,
    BarcodeFormat.EAN_8,
    BarcodeFormat.UPC_A,
    BarcodeFormat.UPC_E,
  ];
  hints.set(DecodeHintType.POSSIBLE_FORMATS, formats);
  hints.set(DecodeHintType.TRY_HARDER, true);

  return new BrowserMultiFormatReader(hints);
}

/**
 * Play success beep sound
 * @param audioContext - Web Audio API context
 */
export function playSuccessBeep(audioContext: AudioContext): void {
  try {
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    oscillator.frequency.value = 800;
    oscillator.type = 'sine';

    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(
      0.01,
      audioContext.currentTime + 0.2
    );

    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.2);
  } catch (error) {
    console.error('Error playing beep:', error);
  }
}

/**
 * Generate a unique scan ID
 * @returns Unique identifier string
 */
export function generateScanId(): string {
  return `scan-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * Draw scan region overlay on canvas
 * @param canvas - Canvas element
 * @param video - Video element
 * @param overlayText - Text to display above scan region
 */
export function drawScanRegion(
  canvas: HTMLCanvasElement,
  video: HTMLVideoElement,
  overlayText: string = 'Position barcode here'
): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Set canvas size to match video
  canvas.width = video.videoWidth || video.clientWidth;
  canvas.height = video.videoHeight || video.clientHeight;

  // Clear canvas
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // Define scan region (centered, 90% width, 40% height)
  const region = {
    x: canvas.width * 0.05,
    y: canvas.height * 0.30,
    width: canvas.width * 0.90,
    height: canvas.height * 0.40,
  };

  // Draw semi-transparent overlay outside scan region
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.fillRect(0, 0, canvas.width, region.y); // Top
  ctx.fillRect(0, region.y, region.x, region.height); // Left
  ctx.fillRect(
    region.x + region.width,
    region.y,
    canvas.width - (region.x + region.width),
    region.height
  ); // Right
  ctx.fillRect(
    0,
    region.y + region.height,
    canvas.width,
    canvas.height - (region.y + region.height)
  ); // Bottom

  // Draw scan region border
  ctx.strokeStyle = '#00ff00';
  ctx.lineWidth = 3;
  ctx.strokeRect(region.x, region.y, region.width, region.height);

  // Draw corner brackets
  const cornerLength = 30;
  ctx.strokeStyle = '#00ff00';
  ctx.lineWidth = 4;

  // Top-left
  ctx.beginPath();
  ctx.moveTo(region.x, region.y + cornerLength);
  ctx.lineTo(region.x, region.y);
  ctx.lineTo(region.x + cornerLength, region.y);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(region.x + region.width - cornerLength, region.y);
  ctx.lineTo(region.x + region.width, region.y);
  ctx.lineTo(region.x + region.width, region.y + cornerLength);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(region.x, region.y + region.height - cornerLength);
  ctx.lineTo(region.x, region.y + region.height);
  ctx.lineTo(region.x + cornerLength, region.y + region.height);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(region.x + region.width - cornerLength, region.y + region.height);
  ctx.lineTo(region.x + region.width, region.y + region.height);
  ctx.lineTo(region.x + region.width, region.y + region.height - cornerLength);
  ctx.stroke();

  // Add text hint
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#00ff00';
  ctx.textAlign = 'center';
  ctx.fillText(overlayText, canvas.width / 2, region.y - 20);
}

/**
 * Capture image from video at scan region
 * @param video - Video element
 * @returns Base64 encoded image data URL
 */
export function captureImageFromVideo(video: HTMLVideoElement): string | null {
  const canvas = document.createElement('canvas');
  
  // Calculate scan region
  const width = video.videoWidth || video.clientWidth;
  const height = video.videoHeight || video.clientHeight;
  
  const region = {
    x: width * 0.05,
    y: height * 0.30,
    width: width * 0.90,
    height: height * 0.40,
  };

  canvas.width = region.width;
  canvas.height = region.height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Draw cropped region
  ctx.drawImage(
    video,
    region.x,
    region.y,
    region.width,
    region.height,
    0,
    0,
    region.width,
    region.height
  );

  return canvas.toDataURL('image/png');
}

/**
 * Stop media stream and release camera
 * @param stream - MediaStream to stop
 */
export function stopMediaStream(stream: MediaStream | null): void {
  if (stream) {
    stream.getTracks().forEach((track) => {
      track.stop();
    });
  }
}
