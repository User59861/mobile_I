/**
 * Camera Configuration Utility
 * Discovers device camera capabilities and generates optimal constraints
 * for different scan types (PDF417, ID OCR, Payment Card OCR)
 */

export interface CameraCapabilities {
  // Basic capabilities
  deviceId?: string; // truthId (from track.getSettings().deviceId)
  enumeratedId?: string; // enumeratedId (from enumerateDevices())
  label?: string;
  
  // Raw capabilities and settings (for cookie storage)
  rawCapabilities?: any;
  rawSettings?: any;
  
  // Resolution capabilities (VIDEO STREAM - from track.getCapabilities())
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
  
  // ImageCapture Photo Capabilities (STILL PHOTO - from getPhotoCapabilities())
  // These may differ from video stream resolution
  photoWidth?: { min?: number; max?: number };
  photoHeight?: { min?: number; max?: number };
  photoAspectRatio?: number; // Calculated from max photo dimensions
  rawPhotoCapabilities?: any; // Raw PhotoCapabilities object
}

export interface OptimalConstraints {
  pdf417?: MediaTrackConstraints;
  ocrId?: MediaTrackConstraints;
  ocrCard?: MediaTrackConstraints;
}

/**
 * Android-specific comprehensive camera probe result
 * Captures enumerated vs truth IDs, settings, capabilities, and optimal constraints
 */
export interface AndroidCameraProbeResult {
  index: number;
  status: 'ok' | 'reject' | string; // 'ok', 'reject', or 'fail: <reason>'
  enumeratedLabel: string;
  enumeratedId: string;
  groupId: string;
  truthLabel?: string;
  truthId?: string;
  constraintsUsedToOpen?: MediaStreamConstraints;
  settings?: MediaTrackSettings;
  capabilities?: MediaTrackCapabilities;
  optimalConstraints?: MediaStreamConstraints;
  rejectReason?: string; // Reason why camera was rejected (black-feed, frozen-feed, etc.)
  error?: string;
  // ImageCapture photo capabilities
  photoCapabilities?: {
    imageWidth?: { min?: number; max?: number };
    imageHeight?: { min?: number; max?: number };
    aspectRatio?: number;
    raw?: any;
  };
}

/**
 * Android comprehensive probe environment data
 */
export interface AndroidProbeEnvironment {
  secureContext: boolean;
  userAgent: string;
  origin: string;
  enumeratedCount: number;
}

/**
 * Discover full camera capabilities from a video track
 * Includes both video stream capabilities (from track.getCapabilities())
 * AND still photo capabilities (from ImageCapture.getPhotoCapabilities())
 */
export async function discoverCameraCapabilities(enumeratedDeviceId: string): Promise<CameraCapabilities> {
  try {
    // Request camera access using enumeratedId
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { deviceId: { exact: enumeratedDeviceId } }
    });
    
    const track = stream.getVideoTracks()[0];
    const capabilities: any = track.getCapabilities();
    const settings: any = track.getSettings();
    
    // Extract truth deviceId from track settings (actual deviceId used by getUserMedia)
    const truthDeviceId = settings.deviceId || enumeratedDeviceId;
    
    // Collect ImageCapture photo capabilities (if API is available)
    let photoWidth: { min?: number; max?: number } | undefined;
    let photoHeight: { min?: number; max?: number } | undefined;
    let photoAspectRatio: number | undefined;
    let rawPhotoCapabilities: any | undefined;
    
    if ('ImageCapture' in window) {
      try {
        const imageCapture = new (window as any).ImageCapture(track);
        const photoCaps = await imageCapture.getPhotoCapabilities();
        
        // Extract photo resolution range
        if (photoCaps.imageWidth) {
          photoWidth = {
            min: photoCaps.imageWidth.min,
            max: photoCaps.imageWidth.max
          };
        }
        if (photoCaps.imageHeight) {
          photoHeight = {
            min: photoCaps.imageHeight.min,
            max: photoCaps.imageHeight.max
          };
        }
        
        // Calculate aspect ratio from max dimensions
        if (photoCaps.imageWidth?.max && photoCaps.imageHeight?.max) {
          photoAspectRatio = photoCaps.imageWidth.max / photoCaps.imageHeight.max;
        }
        
        // Store raw for debugging
        rawPhotoCapabilities = {
          imageWidth: photoCaps.imageWidth,
          imageHeight: photoCaps.imageHeight,
          fillLightMode: photoCaps.fillLightMode,
          redEyeReduction: photoCaps.redEyeReduction
        };
        
        console.log('[CameraConfig] ImageCapture photo capabilities:', {
          photoWidth,
          photoHeight,
          photoAspectRatio: photoAspectRatio?.toFixed(4),
          videoAspect: capabilities.width?.max && capabilities.height?.max 
            ? (capabilities.width.max / capabilities.height.max).toFixed(4) 
            : 'N/A'
        });
      } catch (icError) {
        console.warn('[CameraConfig] ImageCapture getPhotoCapabilities failed:', icError);
        // Continue without photo capabilities - not all browsers/cameras support this
      }
    } else {
      console.log('[CameraConfig] ImageCapture API not available in this browser');
    }
    
    // Stop stream after collecting all capabilities
    stream.getTracks().forEach(t => t.stop());
    
    // Map capabilities to our interface
    return {
      deviceId: truthDeviceId,              // truthId (from track.getSettings().deviceId)
      enumeratedId: enumeratedDeviceId,     // enumeratedId (from enumerateDevices())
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
      // ImageCapture photo capabilities
      photoWidth,
      photoHeight,
      photoAspectRatio,
      rawPhotoCapabilities,
    };
  } catch (error) {
    console.error("Failed to discover camera capabilities:", error);
    throw error;
  }
}

/**
 * ANDROID COMPREHENSIVE CAMERA DISCOVERY
 * Implements Android-specific camera probing to get ground truth camera data
 */

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Ensure permission is granted once (required before enumeration on Android)
 */
async function ensurePermissionOnce(): Promise<void> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    stream.getTracks().forEach(t => t.stop());
  } catch (error) {
    console.warn("[AndroidProbe] Permission denied or unavailable, continuing anyway:", error);
    // Don't throw - allow probing to continue even if permission is denied
  }
}

/**
 * Prime ALL Android cameras (front and back) to ensure they appear in enumeration
 * On Android, enumerateDevices() only returns cameras for which permission has been granted
 */
async function primeAllCameras(): Promise<void> {
  try {
    // Request BACK camera permission
    let stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "environment" } }
    });
    stream.getTracks().forEach(t => t.stop());
    
    // Also request FRONT camera permission to ensure front cameras appear in enumeration
    stream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: "user" } }
    });
    stream.getTracks().forEach(t => t.stop());
    
    await sleep(200);
  } catch (error) {
    console.warn("[AndroidProbe] Could not prime cameras:", error);
  }
}

/**
 * Check if a video frame is mostly black (indicates fake/broken camera)
 */
function frameIsMostlyBlack(imageData: ImageData): boolean {
  const d = imageData.data;
  let sum = 0;
  let n = 0;
  
  // Sample every ~32 pixels for performance
  for (let i = 0; i < d.length; i += 4 * 32) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    sum += (0.299 * r + 0.587 * g + 0.114 * b);
    n++;
  }
  
  const avg = sum / n;
  return avg < 12; // Very dark threshold
}

/**
 * Calculate difference score between two frames (detects frozen feeds)
 */
function frameDiffScore(a: ImageData, b: ImageData): number {
  const da = a.data;
  const db = b.data;
  let diff = 0;
  let n = 0;
  
  // Sample every ~32 pixels for performance
  for (let i = 0; i < da.length; i += 4 * 32) {
    const ga = 0.299 * da[i] + 0.587 * da[i + 1] + 0.114 * da[i + 2];
    const gb = 0.299 * db[i] + 0.587 * db[i + 1] + 0.114 * db[i + 2];
    diff += Math.abs(ga - gb);
    n++;
  }
  
  return diff / n;
}

/**
 * Capture a single frame from video stream
 */
async function grabFrame(video: HTMLVideoElement, w: number = 320, h: number = 240): Promise<ImageData> {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Could not get canvas context");
  }
  ctx.drawImage(video, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h);
}

/**
 * Test camera feed to ensure it's real (not black/frozen)
 * Returns rejection reason if camera fails tests
 * Never throws - always returns { ok, reason }
 */
async function testCameraFeed(stream: MediaStream): Promise<{ ok: boolean; reason?: string }> {
  try {
    const video = document.createElement("video");
    video.playsInline = true;
    video.muted = true;
    video.srcObject = stream;
    
    // Attempt to play video (may fail on some browsers/contexts)
    try {
      await video.play();
    } catch (playError) {
      return { ok: false, reason: "play-failed" };
    }
    
    // Wait for video dimensions to be available
    let tries = 0;
    while ((!video.videoWidth || !video.videoHeight) && tries < 20) {
      await sleep(100);
      tries++;
    }
    
    if (!video.videoWidth || !video.videoHeight) {
      return { ok: false, reason: "no-dimensions" };
    }
    
    // Sample 3 frames over ~300ms
    let f1, f2, f3;
    try {
      f1 = await grabFrame(video);
      await sleep(120);
      f2 = await grabFrame(video);
      await sleep(120);
      f3 = await grabFrame(video);
    } catch (frameError) {
      return { ok: false, reason: "frame-capture-failed" };
    }
    
    // Check if all frames are black
    const black1 = frameIsMostlyBlack(f1);
    const black2 = frameIsMostlyBlack(f2);
    const black3 = frameIsMostlyBlack(f3);
    
    if (black1 && black2 && black3) {
      return { ok: false, reason: "black-feed" };
    }
    
    // Check if frames are frozen (almost identical)
    const d12 = frameDiffScore(f1, f2);
    const d23 = frameDiffScore(f2, f3);
    const frozen = (d12 < 1.2 && d23 < 1.2);
    
    if (frozen) {
      return { ok: false, reason: "frozen-feed" };
    }
    
    return { ok: true };
  } catch (error) {
    // Catch any unexpected errors and return rejection
    return { ok: false, reason: "test-error" };
  }
}

/**
 * Build optimal constraints from settings and capabilities (Android-specific)
 */
function buildAndroidOptimalConstraints(
  settings: MediaTrackSettings,
  caps: MediaTrackCapabilities
): MediaStreamConstraints {
  const maxW = caps.width?.max ?? settings.width ?? 1920;
  const maxH = caps.height?.max ?? settings.height ?? 1080;
  const maxFPS = caps.frameRate?.max ?? 30;

  const optimal: MediaStreamConstraints = {
    audio: false,
    video: {
      // Lock to TRUTH deviceId if browser reports it
      ...(settings.deviceId ? { deviceId: { exact: settings.deviceId } } : {}),
      width: { ideal: Math.min(1920, maxW), max: maxW },
      height: { ideal: Math.min(1080, maxH), max: maxH },
      frameRate: { ideal: Math.min(30, maxFPS) },
      facingMode: "environment",
      advanced: []
    } as MediaTrackConstraints
  };

  // Continuous focus if supported (ensure advanced array exists and is mutable)
  if (Array.isArray((caps as any).focusMode) && (caps as any).focusMode.includes("continuous")) {
    if (Array.isArray((optimal.video as any).advanced)) {
      (optimal.video as any).advanced.push({ focusMode: "continuous" });
    }
  }

  // Widest FOV by default (zoom=min) if supported (ensure advanced array exists and is mutable)
  if ((caps as any).zoom && typeof (caps as any).zoom.min === "number") {
    if (Array.isArray((optimal.video as any).advanced)) {
      (optimal.video as any).advanced.push({ zoom: (caps as any).zoom.min });
    }
  }

  if (Array.isArray((optimal.video as any).advanced) && (optimal.video as any).advanced.length === 0) {
    delete (optimal.video as any).advanced;
  }

  return optimal;
}

/**
 * Probe a single Android camera device to get truth data
 * Tests camera feed to filter out fake/phantom cameras
 * Guarantees stream cleanup via try/finally
 */
async function probeAndroidDevice(dev: MediaDeviceInfo): Promise<AndroidCameraProbeResult> {
  // Android-friendly open: IDEAL deviceId, not exact
  const constraints: MediaStreamConstraints = {
    audio: false,
    video: { deviceId: { ideal: dev.deviceId } }
  };

  const stream = await navigator.mediaDevices.getUserMedia(constraints);
  
  try {
    const track = stream.getVideoTracks()[0];
    const settings = track.getSettings?.() || {};
    const caps = track.getCapabilities?.() || {};

    const truthId = settings.deviceId || dev.deviceId;
    const truthLabel = track.label || "(no track label)";

    // Collect ImageCapture photo capabilities (if API is available)
    let photoCapabilities: AndroidCameraProbeResult['photoCapabilities'] | undefined;
    if ('ImageCapture' in window) {
      try {
        const imageCapture = new (window as any).ImageCapture(track);
        const photoCaps = await imageCapture.getPhotoCapabilities();
        
        photoCapabilities = {
          imageWidth: photoCaps.imageWidth ? {
            min: photoCaps.imageWidth.min,
            max: photoCaps.imageWidth.max
          } : undefined,
          imageHeight: photoCaps.imageHeight ? {
            min: photoCaps.imageHeight.min,
            max: photoCaps.imageHeight.max
          } : undefined,
          aspectRatio: photoCaps.imageWidth?.max && photoCaps.imageHeight?.max
            ? photoCaps.imageWidth.max / photoCaps.imageHeight.max
            : undefined,
          raw: {
            imageWidth: photoCaps.imageWidth,
            imageHeight: photoCaps.imageHeight,
            fillLightMode: photoCaps.fillLightMode
          }
        };
        console.log(`[AndroidProbe] Photo capabilities for ${truthLabel}:`, photoCapabilities);
      } catch (icError) {
        console.warn(`[AndroidProbe] ImageCapture failed for ${truthLabel}:`, icError);
      }
    }

    // Test camera feed to ensure it's real (not black/frozen)
    const feedTest = await testCameraFeed(stream);

    // If feed test failed, mark camera as rejected
    if (!feedTest.ok) {
      return {
        index: -1, // Will be set by caller
        status: 'reject',
        rejectReason: feedTest.reason,
        enumeratedLabel: dev.label || "",
        enumeratedId: dev.deviceId,
        groupId: dev.groupId || "",
        truthLabel,
        truthId,
        constraintsUsedToOpen: constraints,
        settings,
        capabilities: caps,
        photoCapabilities
      };
    }

    // Camera passed validation
    return {
      index: -1, // Will be set by caller
      enumeratedLabel: dev.label || "",
      enumeratedId: dev.deviceId,
      groupId: dev.groupId || "",
      truthLabel,
      truthId,
      constraintsUsedToOpen: constraints,
      settings, // full truth settings
      capabilities: caps, // full truth capabilities
      optimalConstraints: buildAndroidOptimalConstraints(settings, caps),
      photoCapabilities, // ImageCapture photo capabilities
      status: 'ok'
    };
  } finally {
    // ALWAYS stop stream tracks, even if feed test throws
    stream.getTracks().forEach(t => t.stop());
  }
}

/**
 * Comprehensive Android camera discovery
 * Returns ground truth data for all cameras on Android devices
 */
export async function discoverAndroidCamerasComprehensive(): Promise<{
  env: AndroidProbeEnvironment;
  cameras: AndroidCameraProbeResult[];
}> {
  try {
    if (!window.isSecureContext) {
      throw new Error("Camera access requires HTTPS / secure context");
    }

    console.log("[AndroidProbe] Starting comprehensive camera discovery");

    // 1) Permission once
    await ensurePermissionOnce();
    console.log("[AndroidProbe] Permission granted");

    // 2) Prime ALL cameras (front and back) to ensure they appear in enumeration
    await primeAllCameras();
    console.log("[AndroidProbe] All cameras primed");

    // 3) Enumerate ALL cameras Chrome exposes
    const devices = (await navigator.mediaDevices.enumerateDevices())
      .filter(d => d.kind === "videoinput");

    console.log(`[AndroidProbe] Found ${devices.length} cameras`);

    const results: AndroidCameraProbeResult[] = [];
    const env: AndroidProbeEnvironment = {
      secureContext: window.isSecureContext,
      userAgent: navigator.userAgent,
      origin: location.origin,
      enumeratedCount: devices.length
    };

    // 4) Truth-probe every camera
    for (let i = 0; i < devices.length; i++) {
      const dev = devices[i];

      try {
        const result = await probeAndroidDevice(dev);
        result.index = i;
        results.push(result);
        console.log(`[AndroidProbe] Probed camera ${i}: ${result.truthLabel}`);
      } catch (e: any) {
        results.push({
          index: i,
          enumeratedLabel: dev.label || "",
          enumeratedId: dev.deviceId,
          groupId: dev.groupId || "",
          status: `fail: ${e.name || "error"}`,
          error: e.message || String(e)
        });
        console.warn(`[AndroidProbe] Failed to probe camera ${i}:`, e);
      }

      await sleep(250); // release delay helps Android multi-lens
    }

    console.log("[AndroidProbe] Comprehensive discovery complete");
    return { env, cameras: results };
  } catch (error) {
    console.error("[AndroidProbe] Fatal error:", error);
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
 * Sanitize camera capabilities by removing ALL individual camera identifiers
 * Used for device type storage to avoid storing device-specific identifiers
 * 
 * Removes:
 * - deviceId (unique camera identifier)
 * - label (varies per camera: "Camera 0", "camera2 0, facing back", etc.)
 * - rawSettings.deviceId (nested deviceId in settings)
 * - rawCapabilities.deviceId (nested deviceId in capabilities if present)
 * 
 * Keeps only generic capabilities that are shared across device types:
 * - Resolution ranges, focus modes, exposure settings, etc.
 */
export function sanitizeCameraCapabilities(capabilities: CameraCapabilities): Omit<CameraCapabilities, 'deviceId' | 'label' | 'rawSettings' | 'rawCapabilities'> {
  const { deviceId, label, rawSettings, rawCapabilities, ...rest } = capabilities;
  
  // EXCLUDE rawSettings and rawCapabilities entirely from device type fingerprint
  // These contain dynamic, session-specific values (current brightness, exposure, zoom, etc.)
  // that change between sessions and cause duplicate device types with different fingerprint hashes
  // 
  // Individual devices still store full camera data (including raw settings/capabilities)
  // for fraud detection purposes - this sanitization is ONLY for device TYPE grouping
  
  return rest;
}

/**
 * Sanitize optimal constraints by removing ALL deviceId references
 * Used for device type storage to avoid storing device-specific identifiers
 * 
 * Removes:
 * - Top-level deviceId
 * - video.deviceId (nested in video constraints)
 * - Any deviceId in advanced constraint arrays
 */
export function sanitizeOptimalConstraints(constraints: OptimalConstraints | Record<string, OptimalConstraints>): OptimalConstraints | Record<string, OptimalConstraints> {
  // Check if this is the new nested format (per-camera constraints)
  // New format: { cameraHash: { pdf417, ocrId, ocrCard } }
  // Old format: { pdf417, ocrId, ocrCard }
  
  // Look at ALL top-level keys to determine format
  const entries = Object.entries(constraints);
  if (entries.length === 0) return constraints;
  
  // Check if ANY value contains the nested structure (pdf417/ocrId/ocrCard keys)
  // If we find even one nested camera structure, treat entire object as nested format
  let hasNestedCameras = false;
  
  for (const [key, value] of entries) {
    if (value && typeof value === 'object') {
      // Check if this value has the nested structure (pdf417/ocrId/ocrCard keys)
      const hasUseCase = 'pdf417' in value || 'ocrId' in value || 'ocrCard' in value;
      // And doesn't have constraint properties (width/height/advanced)
      const hasConstraintProps = 'width' in value || 'height' in value || 'advanced' in value;
      
      if (hasUseCase && !hasConstraintProps) {
        hasNestedCameras = true;
        break;
      }
    }
  }
  
  if (hasNestedCameras) {
    // NEW FORMAT: Sanitize each camera's constraints separately
    const sanitized: Record<string, OptimalConstraints> = {};
    
    for (const [cameraHash, cameraConstraints] of entries) {
      if (cameraConstraints && typeof cameraConstraints === 'object') {
        // Check if this is actually a nested structure, not a legacy constraint
        const hasUseCase = 'pdf417' in cameraConstraints || 'ocrId' in cameraConstraints || 'ocrCard' in cameraConstraints;
        
        if (hasUseCase) {
          // Nested structure: sanitize the constraint set
          sanitized[cameraHash] = sanitizeConstraintSet(cameraConstraints as OptimalConstraints);
        } else {
          // This is a single constraint (mixed dataset edge case)
          // Sanitize it using the single constraint sanitizer
          sanitized[cameraHash] = sanitizeSingleConstraint(cameraConstraints);
        }
      }
    }
    
    return sanitized;
  } else {
    // OLD FORMAT: Sanitize as before (backward compatibility)
    return sanitizeConstraintSet(constraints as OptimalConstraints);
  }
}

// Helper function to sanitize a single set of constraints (pdf417, ocrId, ocrCard)
function sanitizeConstraintSet(constraints: OptimalConstraints): OptimalConstraints {
  const sanitized: OptimalConstraints = {};
  
  // Process each constraint type (pdf417, ocrId, ocrCard)
  for (const [key, value] of Object.entries(constraints)) {
    if (value && typeof value === 'object') {
      const constraintCopy = { ...value };
      
      // Remove top-level deviceId
      delete (constraintCopy as any).deviceId;
      
      // Remove video.deviceId and video.advanced deviceId entries if present
      if ((constraintCopy as any).video && typeof (constraintCopy as any).video === 'object') {
        const videoCopy = { ...(constraintCopy as any).video };
        delete videoCopy.deviceId;
        
        // Remove deviceId from video.advanced arrays
        if (Array.isArray(videoCopy.advanced)) {
          videoCopy.advanced = videoCopy.advanced.map((adv: any) => {
            if (adv && typeof adv === 'object') {
              const { deviceId, ...rest } = adv;
              return rest;
            }
            return adv;
          });
          
          // Clean up empty advanced arrays
          if (videoCopy.advanced.length === 0) {
            delete videoCopy.advanced;
          }
        }
        
        (constraintCopy as any).video = videoCopy;
      }
      
      // Remove deviceId from top-level advanced constraint arrays
      if (Array.isArray((constraintCopy as any).advanced)) {
        (constraintCopy as any).advanced = (constraintCopy as any).advanced.map((adv: any) => {
          if (adv && typeof adv === 'object') {
            const { deviceId, ...rest } = adv;
            return rest;
          }
          return adv;
        });
        
        // Clean up empty advanced arrays
        if ((constraintCopy as any).advanced.length === 0) {
          delete (constraintCopy as any).advanced;
        }
      }
      
      sanitized[key as keyof OptimalConstraints] = constraintCopy;
    }
  }
  
  return sanitized;
}

// Helper function to sanitize a single constraint (one of pdf417, ocrId, ocrCard values)
function sanitizeSingleConstraint(constraint: any): any {
  const constraintCopy = { ...constraint };
  
  // Remove top-level deviceId
  delete constraintCopy.deviceId;
  
  // Remove video.deviceId and video.advanced deviceId entries if present
  if (constraintCopy.video && typeof constraintCopy.video === 'object') {
    const videoCopy = { ...constraintCopy.video };
    delete videoCopy.deviceId;
    
    // Remove deviceId from video.advanced arrays
    if (Array.isArray(videoCopy.advanced)) {
      videoCopy.advanced = videoCopy.advanced.map((adv: any) => {
        if (adv && typeof adv === 'object') {
          const { deviceId, ...rest } = adv;
          return rest;
        }
        return adv;
      });
      
      // Clean up empty advanced arrays
      if (videoCopy.advanced.length === 0) {
        delete videoCopy.advanced;
      }
    }
    
    constraintCopy.video = videoCopy;
  }
  
  // Remove deviceId from top-level advanced constraint arrays
  if (Array.isArray(constraintCopy.advanced)) {
    constraintCopy.advanced = constraintCopy.advanced.map((adv: any) => {
      if (adv && typeof adv === 'object') {
        const { deviceId, ...rest } = adv;
        return rest;
      }
      return adv;
    });
    
    // Clean up empty advanced arrays
    if (constraintCopy.advanced.length === 0) {
      delete constraintCopy.advanced;
    }
  }
  
  return constraintCopy;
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
