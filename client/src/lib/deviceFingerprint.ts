/**
 * Generate device fingerprint hash on the frontend
 * Mirrors server/fraudDetection.ts generateIndividualDeviceFingerprintHash logic
 */

export interface UserAgentClientHints {
  brands?: { brand: string; version: string }[];
  mobile?: boolean;
  platform?: string; // e.g., "Android", "Windows"
  platformVersion?: string; // e.g., "13.0.0" (real version from Chrome)
  architecture?: string; // e.g., "arm", "x86"
  bitness?: string; // e.g., "64"
  model?: string; // e.g., "SM-G988U" (real model from Chrome)
  uaFullVersion?: string; // Full browser version
  fullVersionList?: { brand: string; version: string }[];
}

export interface FingerprintComponents {
  userAgent?: string;
  webglRenderer?: string;
  webglVendor?: string;
  hardwareConcurrency?: number;
  maxTouchPoints?: number;
  cameraDeviceIds?: string[]; // truthIds from track.getSettings().deviceId (Android)
  cameraEnumeratedIds?: string[]; // enumeratedIds from enumerateDevices()
  clientHints?: UserAgentClientHints; // Modern User-Agent Client Hints from Chrome
}

export interface DeviceTypeComponents {
  userAgent: string;
  cameraCount?: number;
  hardwareConcurrency?: number;
  maxTouchPoints?: number;
  cameraCapabilities?: any; // Sanitized camera capabilities (no deviceId/label)
  osVersion?: string; // OS version from Client Hints (e.g., "16", "13")
  deviceModel?: string; // Device model from Client Hints (e.g., "SM-F936U1", "SM-G988U")
}

export async function generateDeviceFingerprintHash(components: FingerprintComponents): Promise<string | null> {
  const parts: string[] = [];
  
  if (components.userAgent) {
    parts.push(`ua:${components.userAgent}`);
  }
  
  if (components.webglRenderer) {
    parts.push(`gpu:${components.webglRenderer}`);
  }
  
  if (components.webglVendor) {
    parts.push(`vendor:${components.webglVendor}`);
  }
  
  if (components.hardwareConcurrency !== null && components.hardwareConcurrency !== undefined) {
    parts.push(`cores:${components.hardwareConcurrency}`);
  }
  
  if (components.maxTouchPoints !== null && components.maxTouchPoints !== undefined) {
    parts.push(`touch:${components.maxTouchPoints}`);
  }
  
  if (components.cameraDeviceIds && components.cameraDeviceIds.length > 0) {
    const sortedIds = [...components.cameraDeviceIds].filter(Boolean).sort();
    if (sortedIds.length > 0) {
      parts.push(`cameraTruthIds:${sortedIds.join(',')}`);
    }
  }
  
  if (components.cameraEnumeratedIds && components.cameraEnumeratedIds.length > 0) {
    const sortedIds = [...components.cameraEnumeratedIds].filter(Boolean).sort();
    if (sortedIds.length > 0) {
      parts.push(`cameraEnumIds:${sortedIds.join(',')}`);
    }
  }
  
  // Require minimum 3 components for reliable fingerprinting
  if (parts.length < 3) {
    return null;
  }
  
  const fingerprintString = parts.sort().join('|');
  
  // Generate SHA-256 hash using Web Crypto API
  const encoder = new TextEncoder();
  const data = encoder.encode(fingerprintString);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  
  return hashHex;
}

export async function getCurrentDeviceId(fingerprintHash: string): Promise<number | null> {
  try {
    const response = await fetch('/api/current-device', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fingerprintHash })
    });
    
    if (!response.ok) {
      console.error("Failed to get current device ID");
      return null;
    }
    
    const data = await response.json();
    return data.individualDeviceId;
  } catch (error) {
    console.error("Error fetching device ID:", error);
    return null;
  }
}

/**
 * Collect User-Agent Client Hints from modern browsers (Chrome 90+, Edge 90+)
 * Returns enhanced device information including real OS version and model
 * Falls back gracefully for browsers that don't support the API
 */
export async function collectUserAgentClientHints(): Promise<UserAgentClientHints | null> {
  try {
    // Check if User-Agent Client Hints API is available (Chrome 90+, Edge 90+)
    if ('userAgentData' in navigator && (navigator as any).userAgentData) {
      const uaData = (navigator as any).userAgentData;
      
      // Request high entropy values (requires user permission in some cases)
      // These provide the REAL device information that Chrome hides from the standard user agent
      const hints = await uaData.getHighEntropyValues([
        'platform',
        'platformVersion', // Real OS version (e.g., "13.0.0" instead of "10")
        'architecture',
        'model', // Real device model (e.g., "SM-G988U" instead of "K")
        'uaFullVersion',
        'bitness',
        'fullVersionList',
      ]);
      
      console.log('[ClientHints] Successfully collected User-Agent Client Hints:', hints);
      
      return {
        brands: uaData.brands,
        mobile: uaData.mobile,
        platform: hints.platform,
        platformVersion: hints.platformVersion,
        architecture: hints.architecture,
        bitness: hints.bitness,
        model: hints.model,
        uaFullVersion: hints.uaFullVersion,
        fullVersionList: hints.fullVersionList,
      };
    } else {
      console.log('[ClientHints] User-Agent Client Hints API not available (older browser)');
      return null;
    }
  } catch (error) {
    console.warn('[ClientHints] Failed to collect User-Agent Client Hints:', error);
    return null;
  }
}

export async function collectFingerprintComponents(): Promise<FingerprintComponents> {
  const components: FingerprintComponents = {
    userAgent: navigator.userAgent,
    hardwareConcurrency: navigator.hardwareConcurrency,
    maxTouchPoints: navigator.maxTouchPoints,
  };
  
  // Get WebGL info
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') as WebGLRenderingContext | null;
    if (gl) {
      const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
      if (debugInfo) {
        components.webglRenderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
        components.webglVendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
      }
    }
  } catch (e) {
    console.warn("Could not get WebGL info:", e);
  }
  
  // Get User-Agent Client Hints (Chrome 90+) for real device information
  try {
    const clientHints = await collectUserAgentClientHints();
    if (clientHints) {
      components.clientHints = clientHints;
    }
  } catch (e) {
    console.warn("Could not get User-Agent Client Hints:", e);
  }
  
  // Get camera enumerated device IDs (from enumerateDevices)
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const cameras = devices.filter(d => d.kind === 'videoinput');
    const enumeratedIds = cameras.map(c => c.deviceId).filter(Boolean);
    
    // For non-Android devices (or fallback), use enumeratedIds as truthIds
    // Android devices will overwrite these with actual truthIds during probing
    components.cameraEnumeratedIds = enumeratedIds;
    components.cameraDeviceIds = enumeratedIds; // Fallback: use enumeratedIds as truthIds
    
    // Note: Android probing will replace cameraDeviceIds with actual truthIds
    // from track.getSettings().deviceId
  } catch (e) {
    console.warn("Could not enumerate cameras:", e);
  }
  
  return components;
}

/**
 * Generate device TYPE fingerprint hash
 * This distinguishes device TYPES by stable platform characteristics:
 * - User Agent (OS version, browser, browser version)
 * - OS Version (from Client Hints - e.g., "16", "13")
 * - Device Model (from Client Hints - e.g., "SM-F936U1", "SM-G988U")
 * - Hardware specs (CPU cores, max touch points)
 * - Camera count (number of cameras)
 * 
 * NOTE: Camera capabilities are NOT included because they can change when
 * permissions change (denied → granted), causing duplicate device types.
 * Camera capabilities belong to individual devices, not device types.
 */
export async function generateDeviceTypeFingerprint(components: DeviceTypeComponents): Promise<string> {
  const parts: string[] = [];
  
  // Always include userAgent (contains OS version, browser, browser version)
  parts.push(`ua:${components.userAgent}`);
  
  // Include OS version from Client Hints (critical for distinguishing device types)
  // Skip if empty or "Unknown" to avoid false collisions
  if (components.osVersion && components.osVersion !== 'Unknown' && components.osVersion.trim() !== '') {
    parts.push(`os:${components.osVersion}`);
  }
  
  // Include device model from Client Hints (critical for distinguishing device types)
  // Skip if empty or "Unknown" to avoid false collisions
  if (components.deviceModel && components.deviceModel !== 'Unknown' && components.deviceModel.trim() !== '') {
    parts.push(`model:${components.deviceModel}`);
  }
  
  // Include camera count if available
  if (components.cameraCount !== null && components.cameraCount !== undefined) {
    parts.push(`cameras:${components.cameraCount}`);
  }
  
  // Include hardware concurrency (CPU cores)
  if (components.hardwareConcurrency !== null && components.hardwareConcurrency !== undefined) {
    parts.push(`cores:${components.hardwareConcurrency}`);
  }
  
  // Include max touch points
  if (components.maxTouchPoints !== null && components.maxTouchPoints !== undefined) {
    parts.push(`touch:${components.maxTouchPoints}`);
  }
  
  // DO NOT include camera capabilities - they can change when permissions change
  // This would create duplicate device types for the same physical device configuration
  
  const fingerprintString = parts.sort().join('|');
  
  // Generate SHA-256 hash using Web Crypto API
  const encoder = new TextEncoder();
  const data = encoder.encode(fingerprintString);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  
  return hashHex;
}

export async function collectDeviceTypeComponents(cameraCount?: number): Promise<DeviceTypeComponents> {
  const components: DeviceTypeComponents = {
    userAgent: navigator.userAgent,
    cameraCount,
    hardwareConcurrency: navigator.hardwareConcurrency,
    maxTouchPoints: navigator.maxTouchPoints,
  };
  
  // Collect Client Hints for OS version and device model
  try {
    const clientHints = await collectUserAgentClientHints();
    if (clientHints) {
      // Extract OS version from platformVersion (e.g., "16.0.0" → "16")
      if (clientHints.platformVersion) {
        components.osVersion = clientHints.platformVersion.split('.')[0];
      }
      // Extract device model (e.g., "SM-F936U1", "SM-G988U")
      if (clientHints.model) {
        components.deviceModel = clientHints.model;
      }
    }
  } catch (e) {
    console.warn("Could not collect Client Hints for device type fingerprint:", e);
  }
  
  return components;
}
