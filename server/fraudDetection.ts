import type { Scan } from "@shared/schema";

export interface FraudFlag {
  type: 'emulator' | 'gps_mismatch' | 'hardware_inconsistent' | 'motion_anomaly' | 'user_agent_spoof' | 'camera_mismatch';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  details?: Record<string, any>;
}

export interface FraudAnalysis {
  scanId: string;
  riskScore: number;
  flags: FraudFlag[];
  deviceFingerprint: string;
  isHighRisk: boolean;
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
  return parts.filter(p => p).join('|');
}

export function analyzeScan(scan: Scan): FraudAnalysis {
  const flags: FraudFlag[] = [];
  let riskScore = 0;

  const deviceFingerprint = generateDeviceFingerprint(scan);

  if (scan.batteryLevel !== null && scan.batteryChargingTime !== null && scan.batteryDischargingTime !== null) {
    const batteryLevel = parseFloat(scan.batteryLevel);
    if (
      batteryLevel === 1.0 &&
      scan.batteryChargingTime === 0 &&
      scan.batteryDischargingTime === 0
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
      riskScore += 35;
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
    riskScore += 45;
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
        riskScore += severity === 'critical' ? 40 : severity === 'high' ? 25 : 15;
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
    riskScore += 50;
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
    riskScore += 30;
  }

  if (!scan.initialDeviceOrientation && !scan.finalDeviceOrientation && (scan.platform === 'iOS' || scan.platform === 'Android')) {
    flags.push({
      type: 'motion_anomaly',
      severity: 'medium',
      description: 'Mobile device with no orientation sensors - possible emulator or desktop spoof',
      details: {
        platform: scan.platform,
        hasOrientationData: false,
      },
    });
    riskScore += 20;
  }

  if (scan.isDeviceStable && scan.finalAcceleration) {
    const accel = scan.finalAcceleration as { x?: number; y?: number; z?: number };
    if (
      typeof accel.x === 'number' &&
      typeof accel.y === 'number' &&
      typeof accel.z === 'number' &&
      Math.abs(accel.x) < 0.01 &&
      Math.abs(accel.y) < 0.01 &&
      Math.abs(accel.z) < 0.01
    ) {
      flags.push({
        type: 'motion_anomaly',
        severity: 'medium',
        description: 'Unrealistically stable device - possible emulator (zero acceleration)',
        details: {
          acceleration: accel,
          isDeviceStable: scan.isDeviceStable,
        },
      });
      riskScore += 15;
    }
  }

  if (!scan.hasLocalStorage || !scan.hasSessionStorage) {
    flags.push({
      type: 'hardware_inconsistent',
      severity: 'low',
      description: 'Missing browser storage APIs - unusual configuration',
      details: {
        hasLocalStorage: scan.hasLocalStorage,
        hasSessionStorage: scan.hasSessionStorage,
        hasIndexedDB: scan.hasIndexedDB,
      },
    });
    riskScore += 5;
  }

  riskScore = Math.min(100, riskScore);

  return {
    scanId: scan.scanId,
    riskScore,
    flags,
    deviceFingerprint,
    isHighRisk: riskScore >= 50,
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

  for (const [fingerprint, groupScans] of groups) {
    const inconsistencies: string[] = [];
    
    const uniqueUserAgents = new Set(groupScans.map(s => s.userAgent).filter(Boolean));
    if (uniqueUserAgents.size > 1) {
      inconsistencies.push(`Multiple user agents for same device: ${uniqueUserAgents.size} different UA strings`);
    }

    const uniqueGPUs = new Set(groupScans.map(s => s.webglRenderer).filter(Boolean));
    if (uniqueGPUs.size > 1) {
      inconsistencies.push(`GPU changed: ${Array.from(uniqueGPUs).join(', ')}`);
    }

    const analyses = groupScans.map(analyzeScan);

    result.push({
      fingerprint,
      scanCount: groupScans.length,
      scans: groupScans.map((scan, idx) => ({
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
