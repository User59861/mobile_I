import type { Scan } from "@shared/schema";
import { createHash } from "crypto";

/**
 * Generate device TYPE fingerprint hash on server
 * This distinguishes device TYPES (e.g., iOS 16.3.1 with 2 cameras vs iOS 16.3.1 with 1 camera)
 */
export function generateDeviceTypeFingerprint(params: {
  userAgent: string;
  cameraCount?: number;
  hardwareConcurrency?: number;
  maxTouchPoints?: number;
  osVersion?: string;
  deviceModel?: string;
}): string {
  const parts: string[] = [];
  
  // Always include userAgent (OS version)
  parts.push(`ua:${params.userAgent}`);
  
  // Include OS version from Client Hints (critical for distinguishing device types)
  // Skip if empty or "Unknown" to avoid false collisions
  if (params.osVersion && params.osVersion !== 'Unknown' && params.osVersion.trim() !== '') {
    parts.push(`os:${params.osVersion}`);
  }
  
  // Include device model from Client Hints (critical for distinguishing device types)
  // Skip if empty or "Unknown" to avoid false collisions
  if (params.deviceModel && params.deviceModel !== 'Unknown' && params.deviceModel.trim() !== '') {
    parts.push(`model:${params.deviceModel}`);
  }
  
  // Include camera count if available
  if (params.cameraCount !== null && params.cameraCount !== undefined) {
    parts.push(`cameras:${params.cameraCount}`);
  }
  
  // Include hardware concurrency (CPU cores)
  if (params.hardwareConcurrency !== null && params.hardwareConcurrency !== undefined) {
    parts.push(`cores:${params.hardwareConcurrency}`);
  }
  
  // Include max touch points
  if (params.maxTouchPoints !== null && params.maxTouchPoints !== undefined) {
    parts.push(`touch:${params.maxTouchPoints}`);
  }
  
  const fingerprintString = parts.sort().join('|');
  
  // Generate SHA-256 hash
  return createHash('sha256').update(fingerprintString).digest('hex');
}

export interface FraudFlag {
  type: 'emulator' | 'gps_mismatch' | 'ip_mismatch' | 'hardware_inconsistent' | 'motion_anomaly' | 'user_agent_spoof' | 'camera_mismatch';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  details?: Record<string, any>;
}

export interface DeviceInfo {
  manufacturer: string;
  model: string;
  osVersion: string;
  browserName: string;
  browserVersion: string;
  formFactor: 'mobile' | 'tablet' | 'desktop' | 'unknown';
}

export interface FraudAnalysis {
  scanId: string;
  timestamp: string | null;
  riskScore: number;
  flags: FraudFlag[];
  deviceFingerprint: string;
  isHighRisk: boolean;
  deviceInfo: DeviceInfo;
}

function haversineDistance(
  lat1: number, lon1: number,
  lat2: number, lon2: number
): number {
  const R = 6371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function parseDeviceInfo(userAgent: string | null): DeviceInfo {
  if (!userAgent) {
    return {
      manufacturer: 'Unknown',
      model: 'Unknown',
      osVersion: 'Unknown',
      browserName: 'Unknown',
      browserVersion: 'Unknown',
      formFactor: 'unknown',
    };
  }

  const ua = userAgent;
  let manufacturer = 'Unknown';
  let model = 'Unknown';
  let osVersion = 'Unknown';
  let browserName = 'Unknown';
  let browserVersion = 'Unknown';
  let formFactor: 'mobile' | 'tablet' | 'desktop' | 'unknown' = 'unknown';

  // Detect iOS devices
  if (/iPhone/.test(ua)) {
    manufacturer = 'Apple';
    formFactor = 'mobile';
    
    // Extract iPhone model
    const iPhoneMatch = ua.match(/iPhone(\d+,\d+)/);
    if (iPhoneMatch) {
      const modelCode = iPhoneMatch[1];
      // Map iPhone model codes to names
      const iPhoneModels: Record<string, string> = {
        '15,2': 'iPhone 14 Pro',
        '15,3': 'iPhone 14 Pro Max',
        '15,4': 'iPhone 15',
        '15,5': 'iPhone 15 Plus',
        '16,1': 'iPhone 15 Pro',
        '16,2': 'iPhone 15 Pro Max',
        '14,7': 'iPhone 14',
        '14,8': 'iPhone 14 Plus',
        '14,2': 'iPhone 13 Pro',
        '14,3': 'iPhone 13 Pro Max',
        '14,4': 'iPhone 13 mini',
        '14,5': 'iPhone 13',
        '13,1': 'iPhone 12 mini',
        '13,2': 'iPhone 12',
        '13,3': 'iPhone 12 Pro',
        '13,4': 'iPhone 12 Pro Max',
        '12,1': 'iPhone 11',
        '12,3': 'iPhone 11 Pro',
        '12,5': 'iPhone 11 Pro Max',
      };
      model = iPhoneModels[modelCode] || `iPhone (${modelCode})`;
    } else {
      model = 'iPhone';
    }
    
    // Extract iOS version
    const iosVersionMatch = ua.match(/OS ([\d_]+)/);
    if (iosVersionMatch) {
      osVersion = 'iOS ' + iosVersionMatch[1].replace(/_/g, '.');
    }
    
    // Browser detection for iOS
    if (/CriOS/.test(ua)) {
      browserName = 'Chrome';
      const chromeVersion = ua.match(/CriOS\/([\d.]+)/);
      browserVersion = chromeVersion ? chromeVersion[1] : 'Unknown';
    } else if (/FxiOS/.test(ua)) {
      browserName = 'Firefox';
      const firefoxVersion = ua.match(/FxiOS\/([\d.]+)/);
      browserVersion = firefoxVersion ? firefoxVersion[1] : 'Unknown';
    } else {
      browserName = 'Safari';
      const safariVersion = ua.match(/Version\/([\d.]+)/);
      browserVersion = safariVersion ? safariVersion[1] : 'Unknown';
    }
  }
  
  // Detect iPad
  else if (/iPad/.test(ua)) {
    manufacturer = 'Apple';
    model = 'iPad';
    formFactor = 'tablet';
    
    const iosVersionMatch = ua.match(/OS ([\d_]+)/);
    if (iosVersionMatch) {
      osVersion = 'iPadOS ' + iosVersionMatch[1].replace(/_/g, '.');
    }
    
    browserName = 'Safari';
    const safariVersion = ua.match(/Version\/([\d.]+)/);
    browserVersion = safariVersion ? safariVersion[1] : 'Unknown';
  }
  
  // Detect Android devices
  else if (/Android/.test(ua)) {
    formFactor = /Mobile/.test(ua) ? 'mobile' : 'tablet';
    
    // Extract Android version
    const androidVersionMatch = ua.match(/Android ([\d.]+)/);
    if (androidVersionMatch) {
      osVersion = 'Android ' + androidVersionMatch[1];
    }
    
    // Detect manufacturer and model
    if (/Samsung/.test(ua) || /SM-/.test(ua)) {
      manufacturer = 'Samsung';
      const samsungModel = ua.match(/SM-([A-Z0-9]+)/);
      if (samsungModel) {
        const modelCode = samsungModel[1];
        // Map common Samsung model codes
        const samsungModels: Record<string, string> = {
          'S918': 'Galaxy S23 Ultra',
          'S916': 'Galaxy S23+',
          'S911': 'Galaxy S23',
          'S908': 'Galaxy S22 Ultra',
          'S906': 'Galaxy S22+',
          'S901': 'Galaxy S22',
          'G998': 'Galaxy S21 Ultra',
          'G996': 'Galaxy S21+',
          'G991': 'Galaxy S21',
          'N986': 'Galaxy Note 20 Ultra',
          'N981': 'Galaxy Note 20',
          'A546': 'Galaxy A54',
          'A536': 'Galaxy A53',
        };
        const prefix = modelCode.substring(0, 4);
        model = samsungModels[prefix] || `Galaxy ${modelCode}`;
      } else {
        model = 'Galaxy Device';
      }
    } else if (/Pixel/.test(ua)) {
      manufacturer = 'Google';
      const pixelModel = ua.match(/Pixel( \d+)?( Pro)?( XL)?/);
      model = pixelModel ? pixelModel[0] : 'Pixel';
    } else if (/OnePlus/.test(ua)) {
      manufacturer = 'OnePlus';
      const onePlusModel = ua.match(/OnePlus([A-Z0-9]+)/);
      model = onePlusModel ? onePlusModel[0] : 'OnePlus Device';
    } else if (/Xiaomi/.test(ua) || /Mi/.test(ua) || /Redmi/.test(ua)) {
      manufacturer = 'Xiaomi';
      const xiaomiModel = ua.match(/(Mi|Redmi)[\s]?([A-Z0-9\s]+)/);
      model = xiaomiModel ? xiaomiModel[0] : 'Xiaomi Device';
    } else if (/HUAWEI/.test(ua) || /HW-/.test(ua)) {
      manufacturer = 'Huawei';
      const huaweiModel = ua.match(/([A-Z]{3}-[A-Z0-9]+)/);
      model = huaweiModel ? huaweiModel[0] : 'Huawei Device';
    } else {
      manufacturer = 'Android Device';
      model = 'Unknown Model';
    }
    
    // Browser detection for Android
    if (/Chrome/.test(ua) && !/Edge/.test(ua)) {
      browserName = 'Chrome';
      const chromeVersion = ua.match(/Chrome\/([\d.]+)/);
      browserVersion = chromeVersion ? chromeVersion[1] : 'Unknown';
    } else if (/Firefox/.test(ua)) {
      browserName = 'Firefox';
      const firefoxVersion = ua.match(/Firefox\/([\d.]+)/);
      browserVersion = firefoxVersion ? firefoxVersion[1] : 'Unknown';
    } else if (/Edge/.test(ua)) {
      browserName = 'Edge';
      const edgeVersion = ua.match(/Edge\/([\d.]+)/);
      browserVersion = edgeVersion ? edgeVersion[1] : 'Unknown';
    }
  }
  
  // Detect Windows
  else if (/Windows/.test(ua)) {
    manufacturer = 'Microsoft';
    formFactor = 'desktop';
    
    if (/Windows NT 10/.test(ua)) {
      osVersion = 'Windows 10/11';
    } else if (/Windows NT 6.3/.test(ua)) {
      osVersion = 'Windows 8.1';
    } else if (/Windows NT 6.2/.test(ua)) {
      osVersion = 'Windows 8';
    } else if (/Windows NT 6.1/.test(ua)) {
      osVersion = 'Windows 7';
    } else {
      osVersion = 'Windows';
    }
    
    model = 'PC';
    
    // Browser detection
    if (/Edge/.test(ua) || /Edg/.test(ua)) {
      browserName = 'Edge';
      const edgeVersion = ua.match(/Edg\/([\d.]+)/);
      browserVersion = edgeVersion ? edgeVersion[1] : 'Unknown';
    } else if (/Chrome/.test(ua)) {
      browserName = 'Chrome';
      const chromeVersion = ua.match(/Chrome\/([\d.]+)/);
      browserVersion = chromeVersion ? chromeVersion[1] : 'Unknown';
    } else if (/Firefox/.test(ua)) {
      browserName = 'Firefox';
      const firefoxVersion = ua.match(/Firefox\/([\d.]+)/);
      browserVersion = firefoxVersion ? firefoxVersion[1] : 'Unknown';
    }
  }
  
  // Detect macOS
  else if (/Macintosh/.test(ua) || /Mac OS X/.test(ua)) {
    manufacturer = 'Apple';
    formFactor = 'desktop';
    
    const macVersionMatch = ua.match(/Mac OS X ([\d_]+)/);
    if (macVersionMatch) {
      osVersion = 'macOS ' + macVersionMatch[1].replace(/_/g, '.');
    } else {
      osVersion = 'macOS';
    }
    
    model = 'Mac';
    
    // Browser detection
    if (/Chrome/.test(ua) && !/Edge/.test(ua)) {
      browserName = 'Chrome';
      const chromeVersion = ua.match(/Chrome\/([\d.]+)/);
      browserVersion = chromeVersion ? chromeVersion[1] : 'Unknown';
    } else if (/Firefox/.test(ua)) {
      browserName = 'Firefox';
      const firefoxVersion = ua.match(/Firefox\/([\d.]+)/);
      browserVersion = firefoxVersion ? firefoxVersion[1] : 'Unknown';
    } else if (/Safari/.test(ua)) {
      browserName = 'Safari';
      const safariVersion = ua.match(/Version\/([\d.]+)/);
      browserVersion = safariVersion ? safariVersion[1] : 'Unknown';
    }
  }

  return {
    manufacturer,
    model,
    osVersion,
    browserName,
    browserVersion,
    formFactor,
  };
}

function generateDeviceFingerprint(scan: Scan): string {
  const parts = [
    scan.webglRenderer || '',
    scan.webglVendor || '',
    scan.hardwareConcurrency?.toString() || '',
    scan.deviceMemory?.toString() || '',
    scan.screenWidth?.toString() || '',
    scan.screenHeight?.toString() || '',
    scan.platform || '',
  ];
  
  // Add camera deviceIds to fingerprint (strongest identifier)
  if (scan.cameraFingerprints && Array.isArray(scan.cameraFingerprints)) {
    const cameraIds = scan.cameraFingerprints
      .map((cam: any) => cam.deviceId)
      .filter(Boolean)
      .sort()
      .join(',');
    
    if (cameraIds) {
      parts.push(cameraIds);
    }
  }
  
  return parts.filter(p => p).join('|');
}

export function generateIndividualDeviceFingerprintHash(scan: Scan): string | null {
  const components: string[] = [];
  
  if (scan.userAgent) {
    components.push(`ua:${scan.userAgent}`);
  }
  
  if (scan.webglRenderer) {
    components.push(`gpu:${scan.webglRenderer}`);
  }
  
  if (scan.webglVendor) {
    components.push(`vendor:${scan.webglVendor}`);
  }
  
  if (scan.hardwareConcurrency !== null && scan.hardwareConcurrency !== undefined) {
    components.push(`cores:${scan.hardwareConcurrency}`);
  }
  
  if (scan.maxTouchPoints !== null && scan.maxTouchPoints !== undefined) {
    components.push(`touch:${scan.maxTouchPoints}`);
  }
  
  if (scan.cameraFingerprints && Array.isArray(scan.cameraFingerprints)) {
    // Extract truthIds (from track.getSettings().deviceId)
    const cameraTruthIds = scan.cameraFingerprints
      .map((cam: any) => cam.deviceId)
      .filter(Boolean)
      .sort();
    
    if (cameraTruthIds.length > 0) {
      components.push(`cameraTruthIds:${cameraTruthIds.join(',')}`);
    }
    
    // Extract enumeratedIds (from enumerateDevices())
    // Note: For backward compatibility, we also check if enumeratedId exists
    // Older scans may not have this field
    const cameraEnumIds = scan.cameraFingerprints
      .map((cam: any) => cam.enumeratedId)
      .filter(Boolean)
      .sort();
    
    if (cameraEnumIds.length > 0) {
      components.push(`cameraEnumIds:${cameraEnumIds.join(',')}`);
    }
    
    // NOTE: groupId intentionally excluded from fingerprint (unstable, changes between sessions)
    // Browser can reassign groupIds on restart due to privacy protections
    // We use both truthIds and enumeratedIds for reliable device tracking
  }
  
  if (components.length < 3) {
    return null;
  }
  
  const fingerprintString = components.sort().join('|');
  
  const hash = createHash('sha256');
  hash.update(fingerprintString);
  return hash.digest('hex');
}

export function analyzeScan(scan: Scan): FraudAnalysis {
  const flags: FraudFlag[] = [];
  let riskScore = 0;
  
  let emulatorScore = 0;
  let locationScore = 0;
  let spoofScore = 0;
  let hardwareScore = 0;

  const deviceFingerprint = generateDeviceFingerprint(scan);
  const deviceInfo = parseDeviceInfo(scan.userAgent);

  if (scan.batteryLevel && scan.batteryChargingTime && scan.batteryDischargingTime) {
    // Trim and validate strings before parsing
    const levelStr = scan.batteryLevel.trim();
    const chargeTimeStr = scan.batteryChargingTime.trim();
    const dischargeTimeStr = scan.batteryDischargingTime.trim();
    
    if (levelStr.length > 0 && chargeTimeStr.length > 0 && dischargeTimeStr.length > 0) {
      const batteryLevel = Number(levelStr);
      const batteryChargingTime = Number(chargeTimeStr);
      const batteryDischargingTime = Number(dischargeTimeStr);
      
      if (
        Number.isFinite(batteryLevel) &&
        Number.isFinite(batteryChargingTime) &&
        Number.isFinite(batteryDischargingTime) &&
        batteryLevel === 1.0 &&
        batteryChargingTime === 0 &&
        batteryDischargingTime === 0
      ) {
        flags.push({
          type: 'emulator',
          severity: 'high',
          description: 'Battery always at 100% with infinite charge time - typical emulator behavior',
          details: {
            batteryLevel: scan.batteryLevel,
            chargingTime: scan.batteryChargingTime,
            dischargingTime: scan.batteryDischargingTime,
          },
        });
        emulatorScore += 35;
      }
    }
  }

  if (scan.maxTouchPoints === 0 && (scan.platform === 'iOS' || scan.platform === 'Android')) {
    flags.push({
      type: 'emulator',
      severity: 'critical',
      description: 'Mobile platform with no touch support - likely desktop spoofing mobile',
      details: {
        platform: scan.platform,
        maxTouchPoints: scan.maxTouchPoints,
      },
    });
    emulatorScore += 45;
  }

  if (scan.gpsLatitude && scan.gpsLongitude && scan.ipLatitude && scan.ipLongitude) {
    const gpsLat = parseFloat(scan.gpsLatitude);
    const gpsLon = parseFloat(scan.gpsLongitude);
    const ipLat = parseFloat(scan.ipLatitude);
    const ipLon = parseFloat(scan.ipLongitude);

    if (!isNaN(gpsLat) && !isNaN(gpsLon) && !isNaN(ipLat) && !isNaN(ipLon)) {
      const distance = haversineDistance(gpsLat, gpsLon, ipLat, ipLon);
      
      if (distance > 100) {
        const severity: 'medium' | 'high' | 'critical' = distance > 500 ? 'critical' : distance > 200 ? 'high' : 'medium';
        flags.push({
          type: 'gps_mismatch',
          severity,
          description: `GPS and IP geolocation mismatch: ${distance.toFixed(0)}km apart`,
          details: {
            gpsLocation: { lat: gpsLat, lon: gpsLon, city: scan.gpsCity, country: scan.gpsCountry },
            ipLocation: { lat: ipLat, lon: ipLon, city: scan.ipCity, country: scan.ipCountry },
            distanceKm: distance.toFixed(1),
          },
        });
        locationScore += severity === 'critical' ? 40 : severity === 'high' ? 25 : 15;
      }
    }
  }

  // IP Mismatch Detection: Compare server-side IP vs client-reported IP to detect proxy usage
  if (scan.serverIp && scan.ipAddress && scan.serverIp !== scan.ipAddress) {
    // Normalize IPs for comparison (remove IPv6 ::ffff: prefix if present)
    const normalizeIp = (ip: string) => ip.replace(/^::ffff:/i, '');
    const normalizedServerIp = normalizeIp(scan.serverIp);
    const normalizedClientIp = normalizeIp(scan.ipAddress);
    
    // Check if they're still different after normalization
    if (normalizedServerIp !== normalizedClientIp) {
      // Exclude iCloud Private Relay (IPv6 addresses starting with 2a09)
      const isICloudPrivateRelay = normalizedServerIp.startsWith('2a09') || normalizedClientIp.startsWith('2a09');
      
      // Also exclude common IPv4/IPv6 dual-stack scenarios (localhost, private ranges)
      const isLocalhost = normalizedServerIp.includes('127.0.0.1') || normalizedClientIp.includes('127.0.0.1') ||
                          normalizedServerIp.includes('::1') || normalizedClientIp.includes('::1');
      const isPrivateRange = /^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)/.test(normalizedServerIp) ||
                             /^(10\.|172\.(1[6-9]|2[0-9]|3[01])\.|192\.168\.)/.test(normalizedClientIp);
      
      if (!isICloudPrivateRelay && !isLocalhost && !isPrivateRange) {
        flags.push({
          type: 'ip_mismatch',
          severity: 'medium',
          description: 'Server-reported IP differs from client-reported IP - possible proxy or VPN usage',
          details: {
            serverIp: normalizedServerIp,
            clientIp: normalizedClientIp,
          },
        });
        locationScore += 20;
      }
    }
  }

  if (scan.platform === 'Android' && scan.webglRenderer?.includes('Apple')) {
    flags.push({
      type: 'user_agent_spoof',
      severity: 'critical',
      description: 'Android device reporting Apple GPU - spoofed user agent',
      details: {
        platform: scan.platform,
        webglRenderer: scan.webglRenderer,
        webglVendor: scan.webglVendor,
      },
    });
    spoofScore += 50;
  }

  if (scan.platform === 'iOS' && scan.webglRenderer && !scan.webglRenderer.includes('Apple')) {
    flags.push({
      type: 'user_agent_spoof',
      severity: 'high',
      description: 'iOS device reporting non-Apple GPU - possibly spoofed',
      details: {
        platform: scan.platform,
        webglRenderer: scan.webglRenderer,
        webglVendor: scan.webglVendor,
      },
    });
    spoofScore += 30;
  }

  if (!scan.initialDeviceOrientation && !scan.finalDeviceOrientation && (scan.platform === 'iOS' || scan.platform === 'Android')) {
    if (!scan.hasLocalStorage && !scan.hasSessionStorage) {
      flags.push({
        type: 'motion_anomaly',
        severity: 'medium',
        description: 'Mobile device with no orientation sensors AND no storage APIs - likely desktop spoofing mobile',
        details: {
          platform: scan.platform,
          hasOrientationData: false,
          hasLocalStorage: scan.hasLocalStorage,
          hasSessionStorage: scan.hasSessionStorage,
        },
      });
      hardwareScore += 20;
    }
  }

  if (!scan.hasLocalStorage && !scan.hasSessionStorage && !scan.hasIndexedDB) {
    flags.push({
      type: 'hardware_inconsistent',
      severity: 'low',
      description: 'All browser storage APIs disabled - unusual configuration',
      details: {
        hasLocalStorage: scan.hasLocalStorage,
        hasSessionStorage: scan.hasSessionStorage,
        hasIndexedDB: scan.hasIndexedDB,
      },
    });
    hardwareScore += 5;
  }

  if (scan.cameraCount === 0 && (scan.platform === 'iOS' || scan.platform === 'Android')) {
    flags.push({
      type: 'camera_mismatch',
      severity: 'critical',
      description: 'Mobile device with no cameras detected - likely desktop spoofing mobile',
      details: {
        platform: scan.platform,
        cameraCount: scan.cameraCount,
        cameraFingerprints: scan.cameraFingerprints,
      },
    });
    hardwareScore += 25;
  }

  if (scan.cameraCount && scan.cameraCount > 5) {
    flags.push({
      type: 'camera_mismatch',
      severity: 'medium',
      description: `Unusual camera count: ${scan.cameraCount} cameras detected`,
      details: {
        cameraCount: scan.cameraCount,
        cameraFingerprints: scan.cameraFingerprints,
      },
    });
    hardwareScore += 10;
  }

  if (scan.cameraFacing === 'user' && (scan.platform === 'iOS' || scan.platform === 'Android')) {
    flags.push({
      type: 'camera_mismatch',
      severity: 'low',
      description: 'Using front-facing camera for ID scanning - unusual behavior',
      details: {
        cameraFacing: scan.cameraFacing,
        platform: scan.platform,
      },
    });
    hardwareScore += 5;
  }
  
  // Enhanced camera fingerprint analysis
  if (scan.cameraFingerprints && Array.isArray(scan.cameraFingerprints)) {
    const fingerprints = scan.cameraFingerprints as any[];
    
    // Check for duplicate deviceIds (fraud attempt)
    // This works across all platforms and is a strong fraud indicator
    const deviceIds = fingerprints.map(cam => cam.deviceId).filter(Boolean);
    const uniqueDeviceIds = new Set(deviceIds);
    
    if (deviceIds.length > 0 && uniqueDeviceIds.size < deviceIds.length) {
      flags.push({
        type: 'camera_mismatch',
        severity: 'critical',
        description: 'Duplicate camera deviceIds detected - fraud attempt',
        details: {
          totalCameras: deviceIds.length,
          uniqueCameras: uniqueDeviceIds.size,
        },
      });
      hardwareScore += 25;
    }
    
    // INCONSISTENCY checks (only flag when SOME cameras have data but others don't)
    // This avoids false positives on iOS Safari which consistently lacks capabilities/groupId
    if (fingerprints.length > 1) {
      const camerasWithCapabilities = fingerprints.filter(cam => cam.capabilities && Object.keys(cam.capabilities).length > 0);
      const camerasWithoutCapabilities = fingerprints.filter(cam => !cam.capabilities || Object.keys(cam.capabilities).length === 0);
      
      // Only flag if there's INCONSISTENCY (some have capabilities, some don't)
      if (camerasWithCapabilities.length > 0 && camerasWithoutCapabilities.length > 0) {
        flags.push({
          type: 'camera_mismatch',
          severity: 'high',
          description: 'Inconsistent camera capabilities - some cameras report data while others do not',
          details: {
            platform: scan.platform,
            totalCameras: fingerprints.length,
            camerasWithCapabilities: camerasWithCapabilities.length,
            camerasWithoutCapabilities: camerasWithoutCapabilities.length,
          },
        });
        hardwareScore += 20;
      }
      
      // Similarly for groupId - only flag inconsistency
      const camerasWithGroupId = fingerprints.filter(cam => cam.groupId && cam.groupId !== '');
      const camerasWithoutGroupId = fingerprints.filter(cam => !cam.groupId || cam.groupId === '');
      
      if (camerasWithGroupId.length > 0 && camerasWithoutGroupId.length > 0) {
        flags.push({
          type: 'camera_mismatch',
          severity: 'medium',
          description: 'Inconsistent groupId metadata - some cameras have groupId while others do not',
          details: {
            totalCameras: fingerprints.length,
            camerasWithGroupId: camerasWithGroupId.length,
            camerasWithoutGroupId: camerasWithoutGroupId.length,
          },
        });
        hardwareScore += 10;
      }
    }
  }
  
  emulatorScore = Math.min(50, emulatorScore);
  locationScore = Math.min(30, locationScore);
  spoofScore = Math.min(50, spoofScore);
  hardwareScore = Math.min(25, hardwareScore);
  
  riskScore = emulatorScore + locationScore + spoofScore + hardwareScore;

  riskScore = Math.min(100, riskScore);

  return {
    scanId: scan.scanId,
    timestamp: scan.timestamp ? (typeof scan.timestamp === 'string' ? scan.timestamp : scan.timestamp.toISOString()) : null,
    riskScore,
    flags,
    deviceFingerprint,
    isHighRisk: riskScore >= 50,
    deviceInfo,
  };
}

export function analyzeScans(scans: Scan[]): FraudAnalysis[] {
  return scans.map(analyzeScan);
}

export interface DeviceFingerprintGroup {
  fingerprint: string;
  scanCount: number;
  scans: Array<{
    scanId: string;
    timestamp: Date | null;
    platform: string | null;
    riskScore: number;
  }>;
  hasInconsistencies: boolean;
  inconsistencies?: string[];
}

export function groupByDeviceFingerprint(scans: Scan[]): DeviceFingerprintGroup[] {
  const groups = new Map<string, Scan[]>();
  
  for (const scan of scans) {
    const fingerprint = generateDeviceFingerprint(scan);
    if (!groups.has(fingerprint)) {
      groups.set(fingerprint, []);
    }
    groups.get(fingerprint)!.push(scan);
  }

  const result: DeviceFingerprintGroup[] = [];

  for (const [fingerprint, groupScans] of Array.from(groups.entries())) {
    const inconsistencies: string[] = [];
    
    const uniqueUserAgents = new Set(groupScans.map((s: Scan) => s.userAgent).filter(Boolean));
    if (uniqueUserAgents.size > 1) {
      inconsistencies.push(`Multiple user agents for same device: ${uniqueUserAgents.size} different UA strings`);
    }

    const uniqueGPUs = new Set(groupScans.map((s: Scan) => s.webglRenderer).filter(Boolean));
    if (uniqueGPUs.size > 1) {
      inconsistencies.push(`GPU changed: ${Array.from(uniqueGPUs).join(', ')}`);
    }
    
    // Check for camera fingerprint inconsistencies
    const cameraCounts = groupScans
      .map((s: Scan) => s.cameraCount)
      .filter((count): count is number => typeof count === 'number');
    
    const uniqueCameraCounts = new Set(cameraCounts);
    if (uniqueCameraCounts.size > 1) {
      inconsistencies.push(`Camera count changed: ${Array.from(uniqueCameraCounts).join(', ')}`);
    }
    
    // Check for different camera deviceIds within same device fingerprint
    const cameraFingerprintSets = groupScans
      .filter((s: Scan) => s.cameraFingerprints && Array.isArray(s.cameraFingerprints))
      .map((s: Scan) => {
        const fingerprints = s.cameraFingerprints as any[];
        return fingerprints
          .map(cam => cam.deviceId)
          .filter(Boolean)
          .sort()
          .join(',');
      })
      .filter(Boolean);
    
    const uniqueCameraIdSets = new Set(cameraFingerprintSets);
    if (cameraFingerprintSets.length > 0 && uniqueCameraIdSets.size > 1) {
      inconsistencies.push(`Camera deviceIds changed: ${uniqueCameraIdSets.size} different camera configurations`);
    }

    const analyses = groupScans.map(analyzeScan);

    result.push({
      fingerprint,
      scanCount: groupScans.length,
      scans: groupScans.map((scan: Scan, idx: number) => ({
        scanId: scan.scanId,
        timestamp: scan.timestamp,
        platform: scan.platform,
        riskScore: analyses[idx].riskScore,
      })),
      hasInconsistencies: inconsistencies.length > 0,
      inconsistencies: inconsistencies.length > 0 ? inconsistencies : undefined,
    });
  }

  return result.sort((a, b) => b.scanCount - a.scanCount);
}
