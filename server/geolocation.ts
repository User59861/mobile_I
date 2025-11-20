/**
 * IP Geolocation Service
 * 
 * Fetches geolocation data for IP addresses using ipinfo.io free API
 */

interface GeolocationData {
  city: string | null;
  region: string | null;
  country: string | null;
}

/**
 * Fetch geolocation data for an IP address
 * Uses ipinfo.io free tier (up to 50k requests/month without API key)
 */
export async function getIpGeolocation(ipAddress: string): Promise<GeolocationData> {
  try {
    // Skip geolocation for localhost and private IPs
    if (
      !ipAddress ||
      ipAddress === '127.0.0.1' ||
      ipAddress === 'localhost' ||
      ipAddress === '::1' ||
      ipAddress.startsWith('192.168.') ||
      ipAddress.startsWith('10.') ||
      ipAddress.startsWith('172.16.') ||
      ipAddress.startsWith('172.31.')
    ) {
      return { city: null, region: null, country: null };
    }

    const response = await fetch(`https://ipinfo.io/${ipAddress}/json`, {
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      console.error(`Geolocation API error: ${response.status}`);
      return { city: null, region: null, country: null };
    }

    const data = await response.json();

    return {
      city: data.city || null,
      region: data.region || null,
      country: data.country || null,
    };
  } catch (error) {
    console.error('Error fetching IP geolocation:', error);
    return { city: null, region: null, country: null };
  }
}
