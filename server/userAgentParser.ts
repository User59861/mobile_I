export interface UserAgentClientHints {
  brands?: { brand: string; version: string }[];
  mobile?: boolean;
  platform?: string;
  platformVersion?: string;
  architecture?: string;
  bitness?: string;
  model?: string;
  uaFullVersion?: string;
  fullVersionList?: { brand: string; version: string }[];
}

export interface ParsedUserAgent {
  make: string;
  model: string;
  commonName: string;
  platform: string; // DEPRECATED: Use operatingSystem instead
  browserName: string;
  browserVersion: string;
  osVersion: string;
  needsManualReview: boolean;
  // NEW: Clear distinction between OS, Kernel, and Architecture
  operatingSystem: string; // User-facing OS: 'Android', 'iOS', 'iPadOS', 'Windows', 'macOS', 'ChromeOS', 'Linux'
  osKernel: string; // Underlying kernel: 'Linux', 'NT', 'Darwin', 'BSD'
  cpuArchitecture: string; // CPU instruction set: 'armv8l', 'aarch64', 'x86_64', 'x86', 'arm64'
}

/**
 * Infer Samsung Galaxy model name from model code using pattern recognition
 */
function inferSamsungModel(modelCode: string): string {
  // Remove "Galaxy " prefix if present
  const code = modelCode.replace(/^Galaxy\s+/i, '').trim();
  
  // Z Fold series (SM-F9##)
  if (code.match(/SM-F9[3-5]\d[A-Z0-9]*/i)) {
    const seriesNum = code.charAt(5); // 3=Fold3, 4=Fold4, 5=Fold5, 6=Fold6
    return `Galaxy Z Fold ${parseInt(seriesNum) - 2}`;
  }
  
  // Z Flip series (SM-F7##)
  if (code.match(/SM-F7[0-9]\d[A-Z0-9]*/i)) {
    const seriesNum = code.charAt(5); // 0=Flip, 2=Flip3, 3=Flip4, 4=Flip5
    if (seriesNum === '0') return 'Galaxy Z Flip';
    return `Galaxy Z Flip ${parseInt(seriesNum) - 1}`;
  }
  
  // S series (SM-S9##, SM-G9##)
  if (code.match(/SM-S9[0-2]\d[A-Z0-9]*/i)) {
    const variant = code.substring(5, 6);
    const size = code.substring(6, 7);
    let seriesNum = 20 + parseInt(variant); // 0=S20, 1=S21, 2=S22
    
    if (code.match(/SM-S9[0-2]8/)) return `Galaxy S${seriesNum} Ultra`;
    if (code.match(/SM-S9[0-2]6/)) return `Galaxy S${seriesNum}+`;
    return `Galaxy S${seriesNum}`;
  }
  
  // S series (SM-G98#, SM-G97#, SM-G96#, SM-G95#)
  if (code.match(/SM-G9[5-8]\d[A-Z0-9]*/i)) {
    const seriesCode = code.substring(4, 6);
    if (seriesCode === '98') {
      if (code.includes('8')) return 'Galaxy S20 Ultra';
      if (code.includes('6')) return 'Galaxy S20+';
      return 'Galaxy S20';
    }
    if (seriesCode === '97') return code.includes('5') ? 'Galaxy S10+' : 'Galaxy S10';
    if (seriesCode === '96') return 'Galaxy S9+';
    if (seriesCode === '95') return 'Galaxy S8+';
    if (seriesCode === '93') return 'Galaxy S7';
  }
  
  // A series (SM-A###)
  if (code.match(/SM-A[0-9]{3}[A-Z0-9]*/i)) {
    const modelNum = code.substring(4, 6);
    return `Galaxy A${modelNum}`;
  }
  
  // Note series (SM-N9##)
  if (code.match(/SM-N9[0-9]\d[A-Z0-9]*/i)) {
    const noteNum = code.substring(5, 6);
    return `Galaxy Note${parseInt(noteNum) + 10}`;
  }
  
  return '';
}

/**
 * Map technical model names to common/marketing names
 */
export function getCommonName(make: string, model: string): string {
  // Samsung Galaxy models - comprehensive mapping
  const samsungModels: Record<string, string> = {
    // Z Fold series
    'SM-F956U': 'Galaxy Z Fold 6', 'SM-F956B': 'Galaxy Z Fold 6', 'SM-F956N': 'Galaxy Z Fold 6',
    'SM-F946U': 'Galaxy Z Fold 5', 'SM-F946B': 'Galaxy Z Fold 5', 'SM-F946N': 'Galaxy Z Fold 5',
    'SM-F936U': 'Galaxy Z Fold 4', 'SM-F936U1': 'Galaxy Z Fold 4', 'SM-F936B': 'Galaxy Z Fold 4', 'SM-F936N': 'Galaxy Z Fold 4',
    'SM-F926U': 'Galaxy Z Fold 3', 'SM-F926B': 'Galaxy Z Fold 3', 'SM-F926N': 'Galaxy Z Fold 3',
    'SM-F916U': 'Galaxy Z Fold 2', 'SM-F916B': 'Galaxy Z Fold 2', 'SM-F916N': 'Galaxy Z Fold 2',
    
    // Z Flip series
    'SM-F741U': 'Galaxy Z Flip 5', 'SM-F741B': 'Galaxy Z Flip 5', 'SM-F741N': 'Galaxy Z Flip 5',
    'SM-F731U': 'Galaxy Z Flip 4', 'SM-F731B': 'Galaxy Z Flip 4', 'SM-F731N': 'Galaxy Z Flip 4',
    'SM-F721U': 'Galaxy Z Flip 3', 'SM-F721B': 'Galaxy Z Flip 3', 'SM-F721N': 'Galaxy Z Flip 3',
    'SM-F700F': 'Galaxy Z Flip', 'SM-F700U': 'Galaxy Z Flip', 'SM-F700W': 'Galaxy Z Flip',
    
    // S24 series
    'SM-S928U': 'Galaxy S24 Ultra', 'SM-S928B': 'Galaxy S24 Ultra', 'SM-S928N': 'Galaxy S24 Ultra',
    'SM-S926U': 'Galaxy S24+', 'SM-S926B': 'Galaxy S24+', 'SM-S926N': 'Galaxy S24+',
    'SM-S921U': 'Galaxy S24', 'SM-S921B': 'Galaxy S24', 'SM-S921N': 'Galaxy S24',
    
    // S23 series
    'SM-S918U': 'Galaxy S23 Ultra', 'SM-S918B': 'Galaxy S23 Ultra', 'SM-S918N': 'Galaxy S23 Ultra',
    'SM-S916U': 'Galaxy S23+', 'SM-S916B': 'Galaxy S23+', 'SM-S916N': 'Galaxy S23+',
    'SM-S911U': 'Galaxy S23', 'SM-S911B': 'Galaxy S23', 'SM-S911N': 'Galaxy S23',
    
    // S22 series
    'SM-S908U': 'Galaxy S22 Ultra', 'SM-S908B': 'Galaxy S22 Ultra', 'SM-S908N': 'Galaxy S22 Ultra',
    'SM-S906U': 'Galaxy S22+', 'SM-S906B': 'Galaxy S22+', 'SM-S906N': 'Galaxy S22+',
    'SM-S901U': 'Galaxy S22', 'SM-S901B': 'Galaxy S22', 'SM-S901N': 'Galaxy S22',
    
    // S21 series
    'SM-G998U': 'Galaxy S21 Ultra', 'SM-G998B': 'Galaxy S21 Ultra', 'SM-G998N': 'Galaxy S21 Ultra',
    'SM-G996U': 'Galaxy S21+', 'SM-G996B': 'Galaxy S21+', 'SM-G996N': 'Galaxy S21+',
    'SM-G991U': 'Galaxy S21', 'SM-G991B': 'Galaxy S21', 'SM-G991N': 'Galaxy S21',
    
    // S20 series
    'SM-G988U': 'Galaxy S20 Ultra', 'SM-G988U1': 'Galaxy S20 Ultra', 'SM-G988B': 'Galaxy S20 Ultra', 'SM-G988W': 'Galaxy S20 Ultra',
    'SM-G986U': 'Galaxy S20+', 'SM-G986B': 'Galaxy S20+', 'SM-G986W': 'Galaxy S20+',
    'SM-G981U': 'Galaxy S20', 'SM-G981B': 'Galaxy S20', 'SM-G981W': 'Galaxy S20',
    
    // S10 series
    'SM-G977U': 'Galaxy S10 5G', 'SM-G977B': 'Galaxy S10 5G',
    'SM-G975U': 'Galaxy S10+', 'SM-G975F': 'Galaxy S10+', 'SM-G975N': 'Galaxy S10+',
    'SM-G973U': 'Galaxy S10', 'SM-G973F': 'Galaxy S10', 'SM-G973N': 'Galaxy S10',
    'SM-G970U': 'Galaxy S10e', 'SM-G970F': 'Galaxy S10e', 'SM-G970N': 'Galaxy S10e',
    
    // S9 series
    'SM-G965U': 'Galaxy S9+', 'SM-G965F': 'Galaxy S9+', 'SM-G965N': 'Galaxy S9+',
    'SM-G960U': 'Galaxy S9', 'SM-G960F': 'Galaxy S9', 'SM-G960N': 'Galaxy S9',
    
    // S8 series
    'SM-G955U': 'Galaxy S8+', 'SM-G955U1': 'Galaxy S8+', 'SM-G955F': 'Galaxy S8+', 'SM-G955N': 'Galaxy S8+',
    'SM-G950U': 'Galaxy S8', 'SM-G950U1': 'Galaxy S8', 'SM-G950F': 'Galaxy S8', 'SM-G950N': 'Galaxy S8',
    
    // S7 series
    'SM-G935U': 'Galaxy S7 Edge', 'SM-G935F': 'Galaxy S7 Edge', 'SM-G935A': 'Galaxy S7 Edge',
    'SM-G930U': 'Galaxy S7', 'SM-G930F': 'Galaxy S7', 'SM-G930A': 'Galaxy S7',
    
    // Note series
    'SM-N986U': 'Galaxy Note 20 Ultra', 'SM-N986B': 'Galaxy Note 20 Ultra',
    'SM-N981U': 'Galaxy Note 20', 'SM-N981B': 'Galaxy Note 20',
    'SM-N976U': 'Galaxy Note 10+', 'SM-N976B': 'Galaxy Note 10+',
    'SM-N971U': 'Galaxy Note 10', 'SM-N971B': 'Galaxy Note 10',
    'SM-N960U': 'Galaxy Note 9', 'SM-N960F': 'Galaxy Note 9',
    'SM-N950U': 'Galaxy Note 8', 'SM-N950F': 'Galaxy Note 8',
    
    // A series (popular models)
    'SM-A546U': 'Galaxy A54', 'SM-A546B': 'Galaxy A54',
    'SM-A536U': 'Galaxy A53', 'SM-A536B': 'Galaxy A53',
    'SM-A526U': 'Galaxy A52', 'SM-A526B': 'Galaxy A52',
    'SM-A515U': 'Galaxy A51', 'SM-A515F': 'Galaxy A51',
    'SM-A505U': 'Galaxy A50', 'SM-A505F': 'Galaxy A50',
    'SM-A326U': 'Galaxy A32', 'SM-A326B': 'Galaxy A32',
    'SM-A135U': 'Galaxy A13', 'SM-A135F': 'Galaxy A13',
  };
  
  // Google Pixel models
  const googleModels: Record<string, string> = {
    'Pixel 9 Pro XL': 'Pixel 9 Pro XL', 'Pixel 9 Pro': 'Pixel 9 Pro', 'Pixel 9': 'Pixel 9',
    'Pixel 8a': 'Pixel 8a', 'Pixel 8 Pro': 'Pixel 8 Pro', 'Pixel 8': 'Pixel 8',
    'Pixel 7a': 'Pixel 7a', 'Pixel 7 Pro': 'Pixel 7 Pro', 'Pixel 7': 'Pixel 7',
    'Pixel 6a': 'Pixel 6a', 'Pixel 6 Pro': 'Pixel 6 Pro', 'Pixel 6': 'Pixel 6',
    'Pixel 5a': 'Pixel 5a', 'Pixel 5': 'Pixel 5',
    'Pixel 4a 5G': 'Pixel 4a 5G', 'Pixel 4a': 'Pixel 4a', 'Pixel 4 XL': 'Pixel 4 XL', 'Pixel 4': 'Pixel 4',
  };
  
  // Apple iPhone models (technical identifiers)
  const appleModels: Record<string, string> = {
    // iPhone 16 series
    'iPhone17,1': 'iPhone 16 Pro', 'iPhone17,2': 'iPhone 16 Pro Max',
    'iPhone17,3': 'iPhone 16', 'iPhone17,4': 'iPhone 16 Plus',
    // iPhone 15 series
    'iPhone16,1': 'iPhone 15 Pro', 'iPhone16,2': 'iPhone 15 Pro Max',
    'iPhone15,4': 'iPhone 15', 'iPhone15,5': 'iPhone 15 Plus',
    // iPhone 14 series
    'iPhone15,2': 'iPhone 14 Pro', 'iPhone15,3': 'iPhone 14 Pro Max',
    'iPhone14,7': 'iPhone 14', 'iPhone14,8': 'iPhone 14 Plus',
    // iPhone 13 series
    'iPhone14,2': 'iPhone 13 Pro', 'iPhone14,3': 'iPhone 13 Pro Max',
    'iPhone14,4': 'iPhone 13 mini', 'iPhone14,5': 'iPhone 13',
    // iPhone 12 series
    'iPhone13,1': 'iPhone 12 mini', 'iPhone13,2': 'iPhone 12',
    'iPhone13,3': 'iPhone 12 Pro', 'iPhone13,4': 'iPhone 12 Pro Max',
    // iPhone 11 series
    'iPhone12,1': 'iPhone 11', 'iPhone12,3': 'iPhone 11 Pro', 'iPhone12,5': 'iPhone 11 Pro Max',
    // iPhone SE
    'iPhone14,6': 'iPhone SE (3rd gen)', 'iPhone12,8': 'iPhone SE (2nd gen)',
    // iPhone X/XS/XR
    'iPhone11,2': 'iPhone XS', 'iPhone11,4': 'iPhone XS Max', 'iPhone11,6': 'iPhone XS Max',
    'iPhone11,8': 'iPhone XR', 'iPhone10,3': 'iPhone X', 'iPhone10,6': 'iPhone X',
    // iPad models
    'iPad14,1': 'iPad Pro 11" (4th gen)', 'iPad14,2': 'iPad Pro 11" (4th gen)',
    'iPad13,18': 'iPad (10th gen)', 'iPad13,19': 'iPad (10th gen)',
  };
  
  // Check Samsung models (handle both "SM-F936U1" and "Galaxy SM-F936U1" patterns)
  if (make === 'Samsung') {
    // Try exact match first
    if (samsungModels[model]) {
      return samsungModels[model];
    }
    // Try without "Galaxy " prefix
    const modelWithoutGalaxy = model.replace(/^Galaxy\s+/i, '');
    if (samsungModels[modelWithoutGalaxy]) {
      return samsungModels[modelWithoutGalaxy];
    }
    // Try pattern inference as fallback
    const inferred = inferSamsungModel(model);
    if (inferred) {
      return inferred;
    }
  }
  
  // Check Google models
  if (make === 'Google' && googleModels[model]) {
    return googleModels[model];
  }
  
  // Check Apple models
  if (make === 'Apple' && appleModels[model]) {
    return appleModels[model];
  }
  
  // Check if model already contains "iPhone" or "iPad"
  if (make === 'Apple' && (model.includes('iPhone') || model.includes('iPad'))) {
    return model;
  }
  
  // Check if model already looks like a common name (contains spaces or common keywords)
  if (model.includes('Galaxy') || model.includes('Pixel') || model.includes('iPhone') || model.includes('iPad')) {
    return model;
  }
  
  // Return empty string if no mapping found (will be shown as "Not set" in UI)
  return '';
}

/**
 * Extract Operating System, Kernel, and CPU Architecture from user agent and client hints
 * This creates clear distinctions between:
 * - Operating System (Android, iOS, Windows) - The user-facing OS
 * - OS Kernel (Linux, NT, Darwin) - The underlying kernel
 * - CPU Architecture (armv8l, aarch64, x86_64) - The instruction set
 */
function extractOsKernelArchitecture(
  userAgent: string,
  platform: string,
  clientHints?: UserAgentClientHints | null
): { operatingSystem: string; osKernel: string; cpuArchitecture: string } {
  const ua = userAgent.toLowerCase();
  let operatingSystem = 'Unknown';
  let osKernel = 'Unknown';
  let cpuArchitecture = 'Unknown';
  
  // PRIORITY 1: Use Client Hints for architecture if available
  if (clientHints?.architecture) {
    cpuArchitecture = clientHints.architecture; // e.g., "x86", "arm", "x86_64", "arm64"
  }
  
  // Extract from user agent if not already determined
  
  // Android detection
  if (ua.includes('android') || platform === 'Android') {
    operatingSystem = 'Android';
    osKernel = 'Linux';
    
    // Extract architecture from user agent
    if (cpuArchitecture === 'Unknown') {
      if (ua.includes('armv8l') || ua.includes('aarch64') || ua.includes('arm64')) {
        cpuArchitecture = ua.includes('armv8l') ? 'armv8l' : 
                          ua.includes('aarch64') ? 'aarch64' : 'arm64';
      } else if (ua.includes('armv7')) {
        cpuArchitecture = 'armv7l';
      } else if (ua.includes('x86_64') || ua.includes('x86-64')) {
        cpuArchitecture = 'x86_64';
      } else if (ua.includes('i686') || ua.includes('x86')) {
        cpuArchitecture = 'x86';
      }
    }
  }
  // iOS/iPadOS detection
  else if (ua.includes('iphone') || platform === 'iPhone') {
    operatingSystem = 'iOS';
    osKernel = 'Darwin';
    cpuArchitecture = 'arm64'; // All modern iPhones are arm64
  }
  else if (ua.includes('ipad') || platform === 'iPad') {
    operatingSystem = 'iPadOS';
    osKernel = 'Darwin';
    cpuArchitecture = 'arm64'; // All modern iPads are arm64
  }
  // macOS detection
  else if (ua.includes('mac os x') || ua.includes('macintosh') || platform === 'macOS') {
    operatingSystem = 'macOS';
    osKernel = 'Darwin';
    
    // macOS can be Intel (x86_64) or Apple Silicon (arm64)
    if (cpuArchitecture === 'Unknown') {
      if (ua.includes('arm64')) {
        cpuArchitecture = 'arm64'; // Apple Silicon
      } else {
        cpuArchitecture = 'x86_64'; // Intel Mac (default assumption)
      }
    }
  }
  // Windows detection
  else if (ua.includes('windows') || platform === 'Windows') {
    operatingSystem = 'Windows';
    osKernel = 'NT';
    
    // Windows architecture detection
    if (cpuArchitecture === 'Unknown') {
      if (ua.includes('win64') || ua.includes('x64') || ua.includes('amd64')) {
        cpuArchitecture = 'x86_64';
      } else if (ua.includes('wow64')) {
        cpuArchitecture = 'x86_64'; // 32-bit app on 64-bit Windows
      } else if (ua.includes('arm64')) {
        cpuArchitecture = 'arm64'; // Windows on ARM
      } else {
        cpuArchitecture = 'x86'; // 32-bit Windows
      }
    }
  }
  // ChromeOS detection
  else if (ua.includes('cros')) {
    operatingSystem = 'ChromeOS';
    osKernel = 'Linux';
    
    if (cpuArchitecture === 'Unknown') {
      if (ua.includes('x86_64')) {
        cpuArchitecture = 'x86_64';
      } else if (ua.includes('armv7') || ua.includes('arm')) {
        cpuArchitecture = 'armv7l';
      } else {
        cpuArchitecture = 'x86_64'; // Most Chromebooks are x86_64
      }
    }
  }
  // Generic Linux detection (not Android or ChromeOS)
  else if (ua.includes('linux')) {
    operatingSystem = 'Linux';
    osKernel = 'Linux';
    
    if (cpuArchitecture === 'Unknown') {
      if (ua.includes('x86_64') || ua.includes('amd64')) {
        cpuArchitecture = 'x86_64';
      } else if (ua.includes('i686') || ua.includes('i386')) {
        cpuArchitecture = 'x86';
      } else if (ua.includes('armv8l') || ua.includes('aarch64') || ua.includes('arm64')) {
        cpuArchitecture = ua.includes('armv8l') ? 'armv8l' :
                          ua.includes('aarch64') ? 'aarch64' : 'arm64';
      } else if (ua.includes('armv7')) {
        cpuArchitecture = 'armv7l';
      }
    }
  }
  
  // Normalize architecture values from Client Hints
  if (cpuArchitecture === 'arm') {
    cpuArchitecture = 'arm64'; // Client Hints "arm" typically means arm64
  } else if (cpuArchitecture === 'x86') {
    // Check if it's actually 64-bit
    if (ua.includes('x86_64') || ua.includes('win64') || ua.includes('wow64')) {
      cpuArchitecture = 'x86_64';
    }
  }
  
  return { operatingSystem, osKernel, cpuArchitecture };
}

/**
 * Parse user agent string with support for User-Agent Client Hints
 * @param userAgent - Standard user agent string
 * @param clientHints - Optional User-Agent Client Hints from Chrome 90+ (provides REAL device info)
 * @returns Parsed device information with prioritization of client hints over user agent string
 */
export function parseUserAgent(userAgent: string, clientHints?: UserAgentClientHints | null): ParsedUserAgent {
  const ua = userAgent.toLowerCase();
  
  let make = "Unknown";
  let model = "Unknown";
  let platform = "Unknown";
  let browserName = "Unknown";
  let browserVersion = "Unknown";
  let osVersion = "Unknown";
  let needsManualReview = false;

  // PRIORITY 1: Use Client Hints if available (Chrome 90+, provides REAL device info)
  if (clientHints) {
    console.log('[UserAgentParser] Using Client Hints for enhanced device detection');
    
    // Extract OS Version from platformVersion (e.g., "13.0.0" instead of fake "10")
    if (clientHints.platformVersion) {
      osVersion = clientHints.platformVersion.split('.')[0]; // Get major version
      console.log(`[UserAgentParser] Real OS version from client hints: ${osVersion}`);
    }
    
    // Extract Platform (e.g., "Android", "Windows", "macOS")
    if (clientHints.platform) {
      platform = clientHints.platform;
      console.log(`[UserAgentParser] Platform from client hints: ${platform}`);
    }
    
    // Extract Real Device Model (e.g., "SM-G988U" instead of fake "K")
    if (clientHints.model && clientHints.model.trim() !== '' && clientHints.model !== 'K') {
      model = clientHints.model;
      console.log(`[UserAgentParser] Real model from client hints: ${model}`);
      
      // Determine make from model for Samsung devices
      if (model.startsWith('SM-')) {
        make = 'Samsung';
        // Convert model code to friendly name (e.g., SM-G988U -> Galaxy S20 Ultra)
        model = `Galaxy ${model}`;
      } else if (model.toLowerCase().includes('pixel')) {
        make = 'Google';
      }
    }
    
    // Extract Browser Info - PRIORITY ORDER:
    // 1. fullVersionList (has full version like "142.0.7444.171")
    // 2. uaFullVersion (has full version like "87.0.4280.101") 
    // 3. brands (has major version only like "87")
    
    if (clientHints.fullVersionList && clientHints.fullVersionList.length > 0) {
      // Priority 1: fullVersionList has full version numbers
      for (const item of clientHints.fullVersionList) {
        const brand = item.brand.toLowerCase();
        if (brand.includes('chrome') && !brand.includes('chromium')) {
          browserName = 'Chrome';
          browserVersion = item.version;
          break;
        } else if (brand.includes('edge')) {
          browserName = 'Edge';
          browserVersion = item.version;
          break;
        }
      }
    } else if (clientHints.uaFullVersion) {
      // Priority 2: uaFullVersion has full version (e.g., "87.0.4280.101")
      browserVersion = clientHints.uaFullVersion;
      // Still need to get browser name from brands
      if (clientHints.brands && clientHints.brands.length > 0) {
        for (const item of clientHints.brands) {
          const brand = item.brand.toLowerCase();
          if (brand.includes('chrome') && !brand.includes('chromium')) {
            browserName = 'Chrome';
            break;
          } else if (brand.includes('edge')) {
            browserName = 'Edge';
            break;
          }
        }
      }
    } else if (clientHints.brands && clientHints.brands.length > 0) {
      // Priority 3: brands only has major version (e.g., "87")
      for (const item of clientHints.brands) {
        const brand = item.brand.toLowerCase();
        if (brand.includes('chrome') && !brand.includes('chromium')) {
          browserName = 'Chrome';
          browserVersion = item.version;
          break;
        } else if (brand.includes('edge')) {
          browserName = 'Edge';
          browserVersion = item.version;
          break;
        }
      }
    }
  }

  // PRIORITY 2: Fall back to standard User Agent parsing ONLY for fields not provided by Client Hints
  // Only parse from user agent if Client Hints didn't already populate the field
  // Platform and OS Version detection
  if (platform === "Unknown" && ua.includes("iphone")) {
    platform = "iOS";
  }
  
  if (make === "Unknown" && ua.includes("iphone")) {
    make = "Apple";
  }
  
  if (model === "Unknown" && ua.includes("iphone")) {
    const iphoneMatch = userAgent.match(/iPhone(\d+[,\d]*)?/);
    if (iphoneMatch) {
      const modelNumber = iphoneMatch[1]?.replace(',', '.');
      model = modelNumber ? `iPhone ${modelNumber}` : "iPhone";
    } else {
      model = "iPhone";
      needsManualReview = true;
    }
  }
  
  if (osVersion === "Unknown" && ua.includes("iphone")) {
    const iosVersionMatch = userAgent.match(/OS (\d+[_\d]*)/);
    if (iosVersionMatch) {
      osVersion = iosVersionMatch[1].replace(/_/g, '.');
    }
  }
  
  // iPad fallback
  if (platform === "Unknown" && ua.includes("ipad")) {
    platform = "iOS";
  }
  
  if (make === "Unknown" && ua.includes("ipad")) {
    make = "Apple";
  }
  
  if (model === "Unknown" && ua.includes("ipad")) {
    model = "iPad";
  }
  
  if (osVersion === "Unknown" && ua.includes("ipad")) {
    const iosVersionMatch = userAgent.match(/OS (\d+[_\d]*)/);
    if (iosVersionMatch) {
      osVersion = iosVersionMatch[1].replace(/_/g, '.');
    }
  }
  
  // Android fallback
  if (platform === "Unknown" && ua.includes("android")) {
    platform = "Android";
  }
  
  if (osVersion === "Unknown" && ua.includes("android")) {
    const androidVersionMatch = userAgent.match(/Android (\d+\.?\d*\.?\d*)/);
    if (androidVersionMatch) {
      osVersion = androidVersionMatch[1];
    }
  }
  
  // Only try to detect make and model from UA if Client Hints didn't provide them
  if ((make === "Unknown" || model === "Unknown") && ua.includes("android")) {
    // Samsung patterns
    if (ua.includes("samsung") || /sm-[a-z0-9]+/.test(ua)) {
      if (make === "Unknown") {
        make = "Samsung";
      }
      if (model === "Unknown") {
        const modelMatch = userAgent.match(/SM-([A-Z0-9]+)/i);
        if (modelMatch) {
          model = `Galaxy ${modelMatch[1]}`;
        } else {
          model = "Galaxy";
          needsManualReview = true;
        }
      }
    }
    // Google Pixel patterns
    else if (ua.includes("pixel")) {
      if (make === "Unknown") {
        make = "Google";
      }
      if (model === "Unknown") {
        const pixelMatch = userAgent.match(/Pixel (\d+[a-z\s]*)/i);
        if (pixelMatch) {
          model = `Pixel ${pixelMatch[1]}`;
        } else {
          model = "Pixel";
          needsManualReview = true;
        }
      }
    }
    // OnePlus patterns
    else if (ua.includes("oneplus")) {
      if (make === "Unknown") {
        make = "OnePlus";
      }
      if (model === "Unknown") {
        const onePlusMatch = userAgent.match(/ONEPLUS ([A-Z0-9]+)/i);
        if (onePlusMatch) {
          model = onePlusMatch[1];
        } else {
          model = "Unknown";
          needsManualReview = true;
        }
      }
    }
    // Motorola patterns
    else if (ua.includes("moto")) {
      if (make === "Unknown") {
        make = "Motorola";
      }
      if (model === "Unknown") {
        const motoMatch = userAgent.match(/moto ([a-z0-9\s]+)/i);
        if (motoMatch) {
          model = motoMatch[1].trim();
        } else {
          model = "Unknown";
          needsManualReview = true;
        }
      }
    }
    // Generic Android
    else {
      if (make === "Unknown") {
        make = "Unknown";
        needsManualReview = true;
      }
      if (model === "Unknown") {
        model = "Unknown";
        needsManualReview = true;
      }
    }
  }
  
  // Windows fallback
  if (platform === "Unknown" && ua.includes("windows")) {
    platform = "Windows";
  }
  
  if (make === "Unknown" && ua.includes("windows")) {
    make = "PC";
  }
  
  if (model === "Unknown" && ua.includes("windows")) {
    model = "Desktop";
  }
  
  if (osVersion === "Unknown" && ua.includes("windows")) {
    if (ua.includes("windows nt 10.0")) {
      osVersion = "10";
    } else if (ua.includes("windows nt 11.0")) {
      osVersion = "11";
    } else if (ua.includes("windows nt 6.3")) {
      osVersion = "8.1";
    } else if (ua.includes("windows nt 6.2")) {
      osVersion = "8";
    } else if (ua.includes("windows nt 6.1")) {
      osVersion = "7";
    }
  }
  
  // macOS fallback
  if (platform === "Unknown" && (ua.includes("mac os x") || ua.includes("macintosh"))) {
    platform = "macOS";
  }
  
  if (make === "Unknown" && (ua.includes("mac os x") || ua.includes("macintosh"))) {
    make = "Apple";
  }
  
  if (model === "Unknown" && (ua.includes("mac os x") || ua.includes("macintosh"))) {
    model = "Mac";
  }
  
  if (osVersion === "Unknown" && (ua.includes("mac os x") || ua.includes("macintosh"))) {
    const macVersionMatch = userAgent.match(/Mac OS X (\d+[_\d]*)/);
    if (macVersionMatch) {
      osVersion = macVersionMatch[1].replace(/_/g, '.');
    }
  }
  
  // Linux fallback
  if (platform === "Unknown" && ua.includes("linux") && !ua.includes("android")) {
    platform = "Linux";
  }
  
  if (make === "Unknown" && ua.includes("linux") && !ua.includes("android")) {
    make = "PC";
  }
  
  if (model === "Unknown" && ua.includes("linux") && !ua.includes("android")) {
    model = "Desktop";
    needsManualReview = true;
  }

  // Browser detection - only if not already detected from Client Hints
  if (browserName === "Unknown" || browserVersion === "Unknown") {
    if (ua.includes("edg/")) {
      if (browserName === "Unknown") browserName = "Edge";
      if (browserVersion === "Unknown") {
        const edgeMatch = userAgent.match(/Edg\/(\d+\.?\d*\.?\d*\.?\d*)/);
        if (edgeMatch) {
          browserVersion = edgeMatch[1];
        }
      }
    } else if (ua.includes("chrome/") && !ua.includes("edg")) {
      if (browserName === "Unknown") browserName = "Chrome";
      if (browserVersion === "Unknown") {
        const chromeMatch = userAgent.match(/Chrome\/(\d+\.?\d*\.?\d*\.?\d*)/);
        if (chromeMatch) {
          browserVersion = chromeMatch[1];
        }
      }
    } else if (ua.includes("safari/") && !ua.includes("chrome")) {
      if (browserName === "Unknown") browserName = "Safari";
      if (browserVersion === "Unknown") {
        const safariMatch = userAgent.match(/Version\/(\d+\.?\d*\.?\d*)/);
        if (safariMatch) {
          browserVersion = safariMatch[1];
        }
      }
    } else if (ua.includes("firefox/")) {
      if (browserName === "Unknown") browserName = "Firefox";
      if (browserVersion === "Unknown") {
        const firefoxMatch = userAgent.match(/Firefox\/(\d+\.?\d*\.?\d*)/);
        if (firefoxMatch) {
          browserVersion = firefoxMatch[1];
        }
      }
    } else if (ua.includes("opera/") || ua.includes("opr/")) {
      if (browserName === "Unknown") browserName = "Opera";
      if (browserVersion === "Unknown") {
        const operaMatch = userAgent.match(/(?:Opera|OPR)\/(\d+\.?\d*\.?\d*\.?\d*)/);
        if (operaMatch) {
          browserVersion = operaMatch[1];
        }
      }
    }
  }

  // Generate common name from make and model
  const commonName = getCommonName(make, model);
  
  // Extract Operating System, Kernel, and CPU Architecture
  const { operatingSystem, osKernel, cpuArchitecture } = extractOsKernelArchitecture(
    userAgent,
    platform,
    clientHints
  );
  
  return {
    make,
    model,
    commonName,
    platform,
    browserName,
    browserVersion,
    osVersion,
    needsManualReview,
    // NEW: Clear OS/Kernel/Architecture distinction
    operatingSystem,
    osKernel,
    cpuArchitecture,
  };
}

// Helper function to test the parser
export function testUserAgentParser() {
  const testCases = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_1_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Linux; Android 13; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/119.0.0.0 Safari/537.36",
  ];

  console.log("User Agent Parser Test Results:");
  console.log("=".repeat(80));
  testCases.forEach((ua, index) => {
    console.log(`\nTest ${index + 1}:`);
    console.log(`UA: ${ua}`);
    const result = parseUserAgent(ua);
    console.log(`Result:`, result);
  });
  console.log("=".repeat(80));
}
