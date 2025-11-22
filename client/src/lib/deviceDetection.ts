/**
 * Device detection utility for platform and browser identification
 */

export interface DeviceDetectionResult {
  platform: 'Android' | 'iOS' | 'Windows' | 'Linux' | 'Other';
  browser: 'Chrome' | 'Safari' | 'Firefox' | 'Edge' | 'Other';
  platformDetails: string;
  browserDetails: string;
}

/**
 * Detect the current platform (OS)
 */
export function detectPlatform(): { platform: 'Android' | 'iOS' | 'Windows' | 'Linux' | 'Other'; details: string } {
  const userAgent = navigator.userAgent;
  
  if (/iPhone|iPad|iPod/.test(userAgent)) {
    const versionMatch = userAgent.match(/OS (\d+[_\d]*)/);
    const version = versionMatch ? versionMatch[1].replace(/_/g, '.') : 'Unknown';
    return { platform: 'iOS', details: `iOS ${version}` };
  }
  
  if (/Android/.test(userAgent)) {
    const versionMatch = userAgent.match(/Android (\d+\.?\d*\.?\d*)/);
    const version = versionMatch ? versionMatch[1] : 'Unknown';
    return { platform: 'Android', details: `Android ${version}` };
  }
  
  if (/Windows/.test(userAgent)) {
    let version = 'Unknown';
    if (/Windows NT 10\.0/.test(userAgent)) version = '10/11';
    else if (/Windows NT 6\.3/.test(userAgent)) version = '8.1';
    else if (/Windows NT 6\.2/.test(userAgent)) version = '8';
    else if (/Windows NT 6\.1/.test(userAgent)) version = '7';
    return { platform: 'Windows', details: `Windows ${version}` };
  }
  
  if (/Linux/.test(userAgent) && !/Android/.test(userAgent)) {
    return { platform: 'Linux', details: 'Linux' };
  }
  
  if (/Mac/.test(userAgent) && !/iPhone|iPad|iPod/.test(userAgent)) {
    const versionMatch = userAgent.match(/Mac OS X (\d+[_\d]*)/);
    const version = versionMatch ? versionMatch[1].replace(/_/g, '.') : 'Unknown';
    return { platform: 'Other', details: `macOS ${version}` };
  }
  
  return { platform: 'Other', details: 'Unknown Platform' };
}

/**
 * Detect the current browser
 */
export function detectBrowser(): { browser: 'Chrome' | 'Safari' | 'Firefox' | 'Edge' | 'Other'; details: string } {
  const userAgent = navigator.userAgent;
  
  // Edge (Chromium-based)
  if (/Edg\//.test(userAgent)) {
    const versionMatch = userAgent.match(/Edg\/(\d+\.?\d*\.?\d*\.?\d*)/);
    const version = versionMatch ? versionMatch[1] : 'Unknown';
    return { browser: 'Edge', details: `Microsoft Edge ${version}` };
  }
  
  // Chrome (must check before Safari because Chrome includes Safari in UA)
  if (/Chrome\//.test(userAgent) && !/Edg\//.test(userAgent)) {
    const versionMatch = userAgent.match(/Chrome\/(\d+\.?\d*\.?\d*\.?\d*)/);
    const version = versionMatch ? versionMatch[1] : 'Unknown';
    return { browser: 'Chrome', details: `Google Chrome ${version}` };
  }
  
  // Safari
  if (/Safari\//.test(userAgent) && !/Chrome\//.test(userAgent) && !/Edg\//.test(userAgent)) {
    const versionMatch = userAgent.match(/Version\/(\d+\.?\d*\.?\d*)/);
    const version = versionMatch ? versionMatch[1] : 'Unknown';
    return { browser: 'Safari', details: `Safari ${version}` };
  }
  
  // Firefox
  if (/Firefox\//.test(userAgent)) {
    const versionMatch = userAgent.match(/Firefox\/(\d+\.?\d*\.?\d*)/);
    const version = versionMatch ? versionMatch[1] : 'Unknown';
    return { browser: 'Firefox', details: `Mozilla Firefox ${version}` };
  }
  
  return { browser: 'Other', details: 'Unknown Browser' };
}

/**
 * Get complete device detection information
 */
export function getDeviceDetection(): DeviceDetectionResult {
  const platformInfo = detectPlatform();
  const browserInfo = detectBrowser();
  
  return {
    platform: platformInfo.platform,
    browser: browserInfo.browser,
    platformDetails: platformInfo.details,
    browserDetails: browserInfo.details,
  };
}
