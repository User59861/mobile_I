/**
 * Camera Configuration Utility
 * Discovers device camera capabilities and generates optimal constraints
 * for different scan types (PDF417, ID OCR, Payment Card OCR)
 */

export interface CameraCapabilities {
  // Basic capabilities
  deviceId?: string;
  label?: string;
  
  // Raw capabilities and settings (for cookie storage)
  rawCapabilities?: any;
  rawSettings?: any;
  
  // Resolution capabilities
  width?: { min?: number; max?: number };
  height?: { min?: number; max?: number };
  aspectRatio?: { min?: number; max?: number };
  frameRate?: { min?: number; max?: number };
  
  // Focus capabilities
  focusMode?: string[]; // ['manual', 'single-shot', 'continuous']
  focusDistance?: { min?: number; max?: number };
  
  // Exposure capabilities
  exposureMode?: string[]; // ['manual', 'continuous']
  exposureCompensation?: { min?: number; max?: number; step?: number };
  exposureTime?: { min?: number; max?: number };
  iso?: { min?: number; max?: number; step?: number };
  
  // White balance
  whiteBalanceMode?: string[]; // ['manual', 'continuous']
  colorTemperature?: { min?: number; max?: number; step?: number };
  
  // Flash/torch
  torch?: boolean;
  
  // Other
  zoom?: { min?: number; max?: number; step?: number };
  brightness?: { min?: number; max?: number; step?: number };
  contrast?: { min?: number; max?: number; step?: number };
  saturation?: { min?: number; max?: number; step?: number };
  sharpness?: { min?: number; max?: number; step?: number };
}

export interface OptimalConstraints {
  pdf417?: MediaTrackConstraints;
  ocrId?: MediaTrackConstraints;
  ocrCard?: MediaTrackConstraints;
}

/**
 * Discover full camera capabilities from a video track
 */
export async function discoverCameraCapabilities(deviceId: string): Promise<CameraCapabilities> {
  try {
    // Request camera access
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: deviceId } }
    });
    
    const track = stream.getVideoTracks()[0];
    const capabilities: any = track.getCapabilities();
    const settings: any = track.getSettings();
    
    // Stop stream immediately
    stream.getTracks().forEach(t => t.stop());
    
    // Map capabilities to our interface
    return {
      deviceId,
      label: track.label,
      rawCapabilities: capabilities,  // Store raw for cookie
      rawSettings: settings,           // Store raw for cookie
      width: capabilities.width,
      height: capabilities.height,
      aspectRatio: capabilities.aspectRatio,
      frameRate: capabilities.frameRate,
      focusMode: capabilities.focusMode,
      focusDistance: capabilities.focusDistance,
      exposureMode: capabilities.exposureMode,
      exposureCompensation: capabilities.exposureCompensation,
      exposureTime: capabilities.exposureTime,
      iso: capabilities.iso,
      whiteBalanceMode: capabilities.whiteBalanceMode,
      colorTemperature: capabilities.colorTemperature,
      torch: capabilities.torch,
      zoom: capabilities.zoom,
      brightness: capabilities.brightness,
      contrast: capabilities.contrast,
      saturation: capabilities.saturation,
      sharpness: capabilities.sharpness,
    };
  } catch (error) {
    console.error("Failed to discover camera capabilities:", error);
    throw error;
  }
}

/**
 * Generate optimal constraints for different scan types based on device capabilities
 */
export function generateOptimalConstraints(
  capabilities: CameraCapabilities,
  deviceType: string
): OptimalConstraints {
  const isAndroid = deviceType === 'Android';
  const isIOS = deviceType === 'iOS';
  
  // Base constraints for all scan types
  const baseConstraints: MediaTrackConstraints = {
    deviceId: capabilities.deviceId ? { exact: capabilities.deviceId } : undefined,
  };
  
  // PDF417 Barcode - needs sharp focus, moderate resolution
  const pdf417Constraints: MediaTrackConstraints = {
    ...baseConstraints,
    width: { ideal: 1920, max: 1920 },
    height: { ideal: 1080, max: 1080 },
    frameRate: { ideal: 30 },
    aspectRatio: { ideal: 16/9 },
    advanced: []
  };
  
  // Add focus mode if supported
  if (capabilities.focusMode?.includes('continuous')) {
    (pdf417Constraints.advanced as any[])!.push({ focusMode: 'continuous' });
  }
  
  // Android-specific: prefer manual exposure for consistent barcode lighting
  if (isAndroid && capabilities.exposureMode?.includes('manual')) {
    (pdf417Constraints.advanced as any[])!.push({ exposureMode: 'continuous' });
  }
  
  // ID Card OCR - needs higher resolution, good detail
  const ocrIdConstraints: MediaTrackConstraints = {
    ...baseConstraints,
    width: { ideal: 1920, max: 3840 },
    height: { ideal: 1080, max: 2160 },
    frameRate: { ideal: 30 },
    advanced: []
  };
  
  // Add continuous focus for sharp text
  if (capabilities.focusMode?.includes('continuous')) {
    (ocrIdConstraints.advanced as any[])!.push({ focusMode: 'continuous' });
  }
  
  // Increase sharpness if supported (helps OCR)
  if (capabilities.sharpness) {
    (ocrIdConstraints.advanced as any[])!.push({ 
      sharpness: capabilities.sharpness.max || 100 
    });
  }
  
  // Payment Card OCR - needs macro focus, high sharpness, good lighting
  const ocrCardConstraints: MediaTrackConstraints = {
    ...baseConstraints,
    width: { ideal: 1920, max: 3840 },
    height: { ideal: 1080, max: 2160 },
    frameRate: { ideal: 30 },
    advanced: []
  };
  
  // Prefer single-shot focus for card (macro mode)
  if (capabilities.focusMode?.includes('single-shot')) {
    (ocrCardConstraints.advanced as any[])!.push({ focusMode: 'single-shot' });
  } else if (capabilities.focusMode?.includes('continuous')) {
    (ocrCardConstraints.advanced as any[])!.push({ focusMode: 'continuous' });
  }
  
  // iOS-specific: enable torch for card scanning
  if (isIOS && capabilities.torch) {
    (ocrCardConstraints.advanced as any[])!.push({ torch: true });
  }
  
  // Maximize sharpness for card numbers
  if (capabilities.sharpness) {
    (ocrCardConstraints.advanced as any[])!.push({ 
      sharpness: capabilities.sharpness.max || 100 
    });
  }
  
  // Increase contrast for better number recognition
  if (capabilities.contrast) {
    (ocrCardConstraints.advanced as any[])!.push({ 
      contrast: capabilities.contrast.max || 100 
    });
  }
  
  return {
    pdf417: pdf417Constraints,
    ocrId: ocrIdConstraints,
    ocrCard: ocrCardConstraints,
  };
}

/**
 * Sanitize camera capabilities by removing only the deviceId (unique device identifier)
 * Keeps label and all other capability features for device type fingerprinting
 */
export function sanitizeCameraCapabilities(capabilities: CameraCapabilities): Omit<CameraCapabilities, 'deviceId'> {
  const { deviceId, ...sanitized } = capabilities;
  return sanitized;
}

/**
 * Sanitize optimal constraints by removing deviceId references
 * Used for device type storage to avoid storing device-specific identifiers
 */
export function sanitizeOptimalConstraints(constraints: OptimalConstraints): OptimalConstraints {
  const sanitized: OptimalConstraints = {};
  
  // Process each constraint type (pdf417, ocrId, ocrCard)
  for (const [key, value] of Object.entries(constraints)) {
    if (value && typeof value === 'object') {
      const constraintCopy = { ...value };
      
      // Remove deviceId from the constraint
      delete (constraintCopy as any).deviceId;
      
      // Clean up empty advanced arrays
      if (Array.isArray((constraintCopy as any).advanced) && (constraintCopy as any).advanced.length === 0) {
        delete (constraintCopy as any).advanced;
      }
      
      sanitized[key as keyof OptimalConstraints] = constraintCopy;
    }
  }
  
  return sanitized;
}

/**
 * Get human-readable summary of camera capabilities
 */
export function getCapabilitiesSummary(capabilities: CameraCapabilities): string {
  const lines: string[] = [];
  
  lines.push(`📹 Camera: ${capabilities.label || 'Unknown'}`);
  
  if (capabilities.width && capabilities.height) {
    lines.push(`📐 Resolution: ${capabilities.width.max}x${capabilities.height.max} max`);
  }
  
  if (capabilities.focusMode) {
    lines.push(`🎯 Focus Modes: ${capabilities.focusMode.join(', ')}`);
  }
  
  if (capabilities.torch) {
    lines.push(`💡 Torch: Supported`);
  }
  
  if (capabilities.exposureMode) {
    lines.push(`☀️ Exposure Modes: ${capabilities.exposureMode.join(', ')}`);
  }
  
  if (capabilities.zoom) {
    lines.push(`🔍 Zoom: ${capabilities.zoom.min}x - ${capabilities.zoom.max}x`);
  }
  
  return lines.join('\n');
}
