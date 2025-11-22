/**
 * Log Analyzer Utility
 * Parses server logs to extract device configuration and authentication events
 * for test validation purposes
 */

export interface DeviceLogEntry {
  timestamp: string;
  platform?: string;
  osVersion?: string;
  model?: string;
  make?: string;
  browserName?: string;
  browserVersion?: string;
  deviceFingerprint?: string;
  deviceTypeFingerprint?: string;
  isNewDevice?: boolean;
  cameraCount?: number;
  rawLogLine: string;
}

export interface LogSearchPattern {
  // Required patterns - test fails if not found
  required?: RegExp[];
  // Optional patterns - test warns if not found
  optional?: RegExp[];
  // Specific field extractors
  extractors?: {
    platform?: RegExp;
    osVersion?: RegExp;
    model?: RegExp;
    make?: RegExp;
    browserName?: RegExp;
    browserVersion?: RegExp;
    deviceFingerprint?: RegExp;
    deviceTypeFingerprint?: RegExp;
    isNewDevice?: RegExp;
    cameraCount?: RegExp;
  };
}

/**
 * Parse server logs and extract device-related events
 */
export function parseDeviceLogs(logContent: string, pattern?: LogSearchPattern): DeviceLogEntry[] {
  const lines = logContent.split('\n');
  const entries: DeviceLogEntry[] = [];
  
  for (const line of lines) {
    // Skip empty lines
    if (!line.trim()) continue;
    
    // Look for device authentication or configuration events
    if (
      line.includes('[Auth]') || 
      line.includes('[UserAgentParser]') ||
      line.includes('[Device') ||
      line.includes('POST /api/device/authenticate') ||
      line.includes('POST /api/individual-device/update-capabilities')
    ) {
      const entry = extractDeviceData(line, pattern);
      if (entry) {
        entries.push(entry);
      }
    }
  }
  
  return entries;
}

/**
 * Extract device data from a single log line
 */
function extractDeviceData(line: string, pattern?: LogSearchPattern): DeviceLogEntry | null {
  const entry: DeviceLogEntry = {
    timestamp: extractTimestamp(line),
    rawLogLine: line
  };
  
  // Extract platform (Android, iOS, Windows, etc.)
  const platformMatch = line.match(/Platform from client hints: (\w+)/i) ||
                       line.match(/Platform: (\w+)/i) ||
                       line.match(/platform[":]+\s*["']?(\w+)/i);
  if (platformMatch) {
    entry.platform = platformMatch[1];
  }
  
  // Extract OS version
  const osVersionMatch = line.match(/Real OS version from client hints: ([\d.]+)/i) ||
                        line.match(/OS version: ([\d.]+)/i) ||
                        line.match(/osVersion[":]+\s*["']?([\d.]+)/i);
  if (osVersionMatch) {
    entry.osVersion = osVersionMatch[1];
  }
  
  // Extract model
  const modelMatch = line.match(/Real model from client hints: ([A-Z0-9-]+)/i) ||
                    line.match(/Model: ([A-Z0-9-]+)/i) ||
                    line.match(/model[":]+\s*["']?([A-Z0-9-]+)/i);
  if (modelMatch) {
    entry.model = modelMatch[1];
  }
  
  // Extract make (Samsung, Apple, Google, etc.)
  const makeMatch = line.match(/Make: (\w+)/i) ||
                   line.match(/make[":]+\s*["']?(\w+)/i);
  if (makeMatch) {
    entry.make = makeMatch[1];
  }
  
  // Extract browser name - handle various log formats including [Auth] Device parsed
  const browserNameMatch = line.match(/Browser: ([A-Za-z\s]+?)(?:\s+[\d.]|$)/i) ||
                          line.match(/browserName[":]+\s*["']?([A-Za-z\s]+?)["']?[,}]/i) ||
                          line.match(/browser:\s+([A-Za-z\s]+?)\s+[\d.]/i) ||
                          line.match(/Browser\s+([A-Za-z\s]+?)\s+[\d.]/i);
  if (browserNameMatch) {
    entry.browserName = browserNameMatch[1].trim();
  }
  
  // Extract browser version - handle various log formats including [Auth] Device parsed
  const browserVersionMatch = line.match(/Browser version: ([\d.]+)/i) ||
                             line.match(/browserVersion[":]+\s*["']?([\d.]+)/i) ||
                             line.match(/browser:\s+\w+\s+([\d.]+)/i) ||
                             line.match(/Browser\s+\w+\s+([\d.]+)/i);
  if (browserVersionMatch) {
    entry.browserVersion = browserVersionMatch[1];
  }
  
  // Extract device fingerprints
  const deviceFingerprintMatch = line.match(/deviceFingerprint[":]+\s*["']?([a-f0-9]+)/i);
  if (deviceFingerprintMatch) {
    entry.deviceFingerprint = deviceFingerprintMatch[1];
  }
  
  const deviceTypeFingerprintMatch = line.match(/deviceTypeFingerprint[":]+\s*["']?([a-f0-9]+)/i);
  if (deviceTypeFingerprintMatch) {
    entry.deviceTypeFingerprint = deviceTypeFingerprintMatch[1];
  }
  
  // Extract isNewDevice flag
  const isNewDeviceMatch = line.match(/isNewDevice[":]+\s*(true|false)/i);
  if (isNewDeviceMatch) {
    entry.isNewDevice = isNewDeviceMatch[1].toLowerCase() === 'true';
  }
  
  // Extract camera count
  const cameraCountMatch = line.match(/cameraCount[":]+\s*(\d+)/i) ||
                          line.match(/cameras found: (\d+)/i);
  if (cameraCountMatch) {
    entry.cameraCount = parseInt(cameraCountMatch[1]);
  }
  
  // Apply custom extractors if provided
  if (pattern?.extractors) {
    for (const [field, regex] of Object.entries(pattern.extractors)) {
      const match = line.match(regex);
      if (match) {
        (entry as any)[field] = match[1];
      }
    }
  }
  
  // Only return if we extracted at least one meaningful field
  const hasData = entry.platform || entry.osVersion || entry.model || 
                  entry.browserName || entry.deviceFingerprint || 
                  entry.isNewDevice !== undefined;
  
  return hasData ? entry : null;
}

/**
 * Extract timestamp from log line
 */
function extractTimestamp(line: string): string {
  // Try to match various timestamp formats
  const timestampMatch = line.match(/(\d{1,2}:\d{2}:\d{2}\s+[AP]M)/) ||
                        line.match(/(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})/);
  
  return timestampMatch ? timestampMatch[1] : new Date().toISOString();
}

/**
 * Group log entries by device fingerprint
 */
export function groupLogEntriesByDevice(entries: DeviceLogEntry[]): Map<string, DeviceLogEntry[]> {
  const grouped = new Map<string, DeviceLogEntry[]>();
  
  for (const entry of entries) {
    const key = entry.deviceFingerprint || entry.deviceTypeFingerprint || 'unknown';
    const existing = grouped.get(key) || [];
    existing.push(entry);
    grouped.set(key, existing);
  }
  
  return grouped;
}

/**
 * Get the most complete device entry from a group
 * (the one with the most fields populated)
 */
export function getMostCompleteEntry(entries: DeviceLogEntry[]): DeviceLogEntry | null {
  if (entries.length === 0) return null;
  
  return entries.reduce((best, current) => {
    const bestScore = countPopulatedFields(best);
    const currentScore = countPopulatedFields(current);
    return currentScore > bestScore ? current : best;
  });
}

function countPopulatedFields(entry: DeviceLogEntry): number {
  let count = 0;
  if (entry.platform) count++;
  if (entry.osVersion) count++;
  if (entry.model) count++;
  if (entry.make) count++;
  if (entry.browserName) count++;
  if (entry.browserVersion) count++;
  if (entry.deviceFingerprint) count++;
  if (entry.deviceTypeFingerprint) count++;
  if (entry.isNewDevice !== undefined) count++;
  if (entry.cameraCount !== undefined) count++;
  return count;
}

/**
 * Validate that required patterns are present in logs
 */
export function validateLogPatterns(logContent: string, pattern: LogSearchPattern): {
  success: boolean;
  missingRequired: string[];
  missingOptional: string[];
} {
  const missingRequired: string[] = [];
  const missingOptional: string[] = [];
  
  // Check required patterns
  if (pattern.required) {
    for (const regex of pattern.required) {
      if (!regex.test(logContent)) {
        missingRequired.push(regex.source);
      }
    }
  }
  
  // Check optional patterns
  if (pattern.optional) {
    for (const regex of pattern.optional) {
      if (!regex.test(logContent)) {
        missingOptional.push(regex.source);
      }
    }
  }
  
  return {
    success: missingRequired.length === 0,
    missingRequired,
    missingOptional
  };
}
