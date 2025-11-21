export interface ParsedUserAgent {
  make: string;
  model: string;
  platform: string;
  browserName: string;
  browserVersion: string;
  osVersion: string;
  needsManualReview: boolean;
}

export function parseUserAgent(userAgent: string): ParsedUserAgent {
  const ua = userAgent.toLowerCase();
  
  let make = "Unknown";
  let model = "Unknown";
  let platform = "Unknown";
  let browserName = "Unknown";
  let browserVersion = "Unknown";
  let osVersion = "Unknown";
  let needsManualReview = false;

  // Platform and OS Version detection
  if (ua.includes("iphone")) {
    platform = "iOS";
    make = "Apple";
    
    const iphoneMatch = userAgent.match(/iPhone(\d+[,\d]*)?/);
    if (iphoneMatch) {
      const modelNumber = iphoneMatch[1]?.replace(',', '.');
      model = modelNumber ? `iPhone ${modelNumber}` : "iPhone";
    } else {
      model = "iPhone";
      needsManualReview = true;
    }
    
    const iosVersionMatch = userAgent.match(/OS (\d+[_\d]*)/);
    if (iosVersionMatch) {
      osVersion = iosVersionMatch[1].replace(/_/g, '.');
    }
  } else if (ua.includes("ipad")) {
    platform = "iOS";
    make = "Apple";
    model = "iPad";
    
    const iosVersionMatch = userAgent.match(/OS (\d+[_\d]*)/);
    if (iosVersionMatch) {
      osVersion = iosVersionMatch[1].replace(/_/g, '.');
    }
  } else if (ua.includes("android")) {
    platform = "Android";
    
    const androidVersionMatch = userAgent.match(/Android (\d+\.?\d*\.?\d*)/);
    if (androidVersionMatch) {
      osVersion = androidVersionMatch[1];
    }
    
    // Try to detect make and model
    // Samsung patterns
    if (ua.includes("samsung") || /sm-[a-z0-9]+/.test(ua)) {
      make = "Samsung";
      const modelMatch = userAgent.match(/SM-([A-Z0-9]+)/i);
      if (modelMatch) {
        model = `Galaxy ${modelMatch[1]}`;
      } else {
        model = "Galaxy";
        needsManualReview = true;
      }
    }
    // Google Pixel patterns
    else if (ua.includes("pixel")) {
      make = "Google";
      const pixelMatch = userAgent.match(/Pixel (\d+[a-z\s]*)/i);
      if (pixelMatch) {
        model = `Pixel ${pixelMatch[1]}`;
      } else {
        model = "Pixel";
        needsManualReview = true;
      }
    }
    // OnePlus patterns
    else if (ua.includes("oneplus")) {
      make = "OnePlus";
      const onePlusMatch = userAgent.match(/ONEPLUS ([A-Z0-9]+)/i);
      if (onePlusMatch) {
        model = onePlusMatch[1];
      } else {
        model = "Unknown";
        needsManualReview = true;
      }
    }
    // Motorola patterns
    else if (ua.includes("moto")) {
      make = "Motorola";
      const motoMatch = userAgent.match(/moto ([a-z0-9\s]+)/i);
      if (motoMatch) {
        model = motoMatch[1].trim();
      } else {
        model = "Unknown";
        needsManualReview = true;
      }
    }
    // Generic Android
    else {
      make = "Unknown";
      model = "Unknown";
      needsManualReview = true;
    }
  } else if (ua.includes("windows")) {
    platform = "Windows";
    make = "PC";
    model = "Desktop";
    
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
  } else if (ua.includes("mac os x") || ua.includes("macintosh")) {
    platform = "macOS";
    make = "Apple";
    model = "Mac";
    
    const macVersionMatch = userAgent.match(/Mac OS X (\d+[_\d]*)/);
    if (macVersionMatch) {
      osVersion = macVersionMatch[1].replace(/_/g, '.');
    }
  } else if (ua.includes("linux") && !ua.includes("android")) {
    platform = "Linux";
    make = "PC";
    model = "Desktop";
    
    // Try to detect distribution from user agent (usually not available)
    needsManualReview = true;
  }

  // Browser detection
  if (ua.includes("edg/")) {
    browserName = "Edge";
    const edgeMatch = userAgent.match(/Edg\/(\d+\.?\d*\.?\d*\.?\d*)/);
    if (edgeMatch) {
      browserVersion = edgeMatch[1];
    }
  } else if (ua.includes("chrome/") && !ua.includes("edg")) {
    browserName = "Chrome";
    const chromeMatch = userAgent.match(/Chrome\/(\d+\.?\d*\.?\d*\.?\d*)/);
    if (chromeMatch) {
      browserVersion = chromeMatch[1];
    }
  } else if (ua.includes("safari/") && !ua.includes("chrome")) {
    browserName = "Safari";
    const safariMatch = userAgent.match(/Version\/(\d+\.?\d*\.?\d*)/);
    if (safariMatch) {
      browserVersion = safariMatch[1];
    }
  } else if (ua.includes("firefox/")) {
    browserName = "Firefox";
    const firefoxMatch = userAgent.match(/Firefox\/(\d+\.?\d*\.?\d*)/);
    if (firefoxMatch) {
      browserVersion = firefoxMatch[1];
    }
  } else if (ua.includes("opera/") || ua.includes("opr/")) {
    browserName = "Opera";
    const operaMatch = userAgent.match(/(?:Opera|OPR)\/(\d+\.?\d*\.?\d*\.?\d*)/);
    if (operaMatch) {
      browserVersion = operaMatch[1];
    }
  }

  return {
    make,
    model,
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
