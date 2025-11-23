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
  platform: string;
  browserName: string;
  browserVersion: string;
  osVersion: string;
  needsManualReview: boolean;
}

/**
 * Map technical model names to common/marketing names
 */
export function getCommonName(make: string, model: string): string {
  // Samsung Galaxy models
  const samsungModels: Record<string, string> = {
    // Z Fold series
    'SM-F936U1': 'Galaxy Z Fold 4',
    'SM-F936U': 'Galaxy Z Fold 4',
    'SM-F936B': 'Galaxy Z Fold 4',
    'SM-F936N': 'Galaxy Z Fold 4',
    'SM-F946U': 'Galaxy Z Fold 5',
    'SM-F946B': 'Galaxy Z Fold 5',
    
    // S24 series
    'SM-S928U': 'Galaxy S24 Ultra',
    'SM-S928B': 'Galaxy S24 Ultra',
    
    // S23 series
    'SM-S918U': 'Galaxy S23 Ultra',
    'SM-S918B': 'Galaxy S23 Ultra',
    'SM-S911U': 'Galaxy S23',
    'SM-S911B': 'Galaxy S23',
    'SM-S916U': 'Galaxy S23+',
    'SM-S916B': 'Galaxy S23+',
    
    // S20 series
    'SM-G988U': 'Galaxy S20 Ultra 5G',
    'SM-G988U1': 'Galaxy S20 Ultra 5G',
    'SM-G988B': 'Galaxy S20 Ultra 5G',
    'SM-G988W': 'Galaxy S20 Ultra 5G',
    'SM-G981U': 'Galaxy S20 5G',
    'SM-G981B': 'Galaxy S20 5G',
    'SM-G986U': 'Galaxy S20+ 5G',
    'SM-G986B': 'Galaxy S20+ 5G',
    
    // S8 series
    'SM-G955U': 'Galaxy S8+',
    'SM-G955U1': 'Galaxy S8+',
    'SM-G955F': 'Galaxy S8+',
    'SM-G950U': 'Galaxy S8',
    'SM-G950U1': 'Galaxy S8',
    'SM-G950F': 'Galaxy S8',
    
    // A series
    'SM-A546U': 'Galaxy A54 5G',
    'SM-A536U': 'Galaxy A53 5G',
  };
  
  // Google Pixel models
  const googleModels: Record<string, string> = {
    'Pixel 8 Pro': 'Pixel 8 Pro',
    'Pixel 8': 'Pixel 8',
    'Pixel 7 Pro': 'Pixel 7 Pro',
    'Pixel 7': 'Pixel 7',
    'Pixel 6 Pro': 'Pixel 6 Pro',
    'Pixel 6': 'Pixel 6',
    'Pixel 5': 'Pixel 5',
  };
  
  // Apple iPhone models (technical identifiers)
  const appleModels: Record<string, string> = {
    'iPhone15,2': 'iPhone 14 Pro',
    'iPhone15,3': 'iPhone 14 Pro Max',
    'iPhone14,7': 'iPhone 14',
    'iPhone14,8': 'iPhone 14 Plus',
    'iPhone16,1': 'iPhone 15 Pro',
    'iPhone16,2': 'iPhone 15 Pro Max',
    'iPhone15,4': 'iPhone 15',
    'iPhone15,5': 'iPhone 15 Plus',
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
    
    // Extract Browser Info from fullVersionList or brands
    if (clientHints.fullVersionList && clientHints.fullVersionList.length > 0) {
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
    } else if (clientHints.brands && clientHints.brands.length > 0) {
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
    
    // Use uaFullVersion if available
    if (clientHints.uaFullVersion && !browserVersion) {
      browserVersion = clientHints.uaFullVersion;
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
  
  return {
    make,
    model,
    commonName,
    platform,
    browserName,
    browserVersion,
    osVersion,
    needsManualReview,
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
