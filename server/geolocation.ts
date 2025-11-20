/**
 * IP Geolocation Service
 * 
 * Fetches geolocation data for IP addresses using ipinfo.io free API
 */

interface GeolocationData {
  city: string;
  region: string;
  country: string;
}

/**
 * Check if IP is a private/local address (RFC1918, loopback, link-local)
 */
function isPrivateIp(ipAddress: string): boolean {
  if (!ipAddress || ipAddress === 'localhost') {
    return true;
  }
  
  // Normalize to lowercase for case-insensitive IPv6 matching
  const ip = ipAddress.toLowerCase();
  
  // IPv4 loopback
  if (ip === '127.0.0.1' || ip.startsWith('127.')) {
    return true;
  }
  
  // IPv6 loopback
  if (ip === '::1') {
    return true;
  }
  
  // IPv6 link-local (fe80::/10) - matches fe80:: through febf::
  if (/^fe[89ab][0-9a-f]:/i.test(ip)) {
    return true;
  }
  
  // IPv6 unique local addresses (fc00::/7) - covers fc00:: through fdff::
  if (ip.startsWith('fc') || ip.startsWith('fd')) {
    return true;
  }
  
  // IPv4-mapped IPv6 addresses with private IPv4 (::ffff:x.x.x.x)
  if (ip.startsWith('::ffff:')) {
    const ipv4Part = ip.substring(7); // Remove "::ffff:" prefix
    // Check if the IPv4 part is private
    if (ipv4Part.startsWith('127.') || 
        ipv4Part.startsWith('10.') || 
        ipv4Part.startsWith('192.168.') || 
        ipv4Part.startsWith('169.254.')) {
      return true;
    }
    // Check 172.16.0.0/12
    const match = ipv4Part.match(/^172\.(\d+)\./);
    if (match) {
      const secondOctet = parseInt(match[1], 10);
      if (secondOctet >= 16 && secondOctet <= 31) {
        return true;
      }
    }
  }
  
  // RFC1918 private ranges (IPv4)
  if (ip.startsWith('192.168.') || ip.startsWith('10.')) {
    return true;
  }
  
  // RFC1918 172.16.0.0/12 range (172.16.0.0 to 172.31.255.255)
  const match = ip.match(/^172\.(\d+)\./);
  if (match) {
    const secondOctet = parseInt(match[1], 10);
    if (secondOctet >= 16 && secondOctet <= 31) {
      return true;
    }
  }
  
  // Link-local 169.254.0.0/16
  if (ip.startsWith('169.254.')) {
    return true;
  }
  
  return false;
}

/**
 * Fetch geolocation data for an IP address
 * Uses ipinfo.io free tier (1000 requests/day without API key)
 * 
 * Returns geolocation data on success, undefined on failure to preserve existing data
 */
export async function getIpGeolocation(ipAddress: string): Promise<GeolocationData | undefined> {
  try {
    // Skip geolocation for localhost and private IPs
    if (isPrivateIp(ipAddress)) {
      console.log(`[Geolocation] Skipping private IP: ${ipAddress}`);
      return undefined;
    }

    const response = await fetch(`https://ipinfo.io/${ipAddress}/json`, {
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      console.error(`[Geolocation] API error: ${response.status}`);
      return undefined;
    }

    const data = await response.json();
    
    // Verify we got real data (not bogon)
    if (!data.city && !data.region && !data.country) {
      console.log(`[Geolocation] No location data returned for ${ipAddress}`);
      return undefined;
    }

    return {
      city: data.city || '',
      region: data.region || '',
      country: data.country || '',
    };
  } catch (error) {
    console.error('[Geolocation] Error fetching IP geolocation:', error);
    return undefined;
  }
}
