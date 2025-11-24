# Device Config 0.0 - Data Collection & Mapping Documentation

## Overview
Device Config 0.0 collects comprehensive device information **without requesting camera permissions**. All collected data is stored in the `individual_devices` table with dual storage: raw JSON in `permission_free_snapshot` and extracted fields in `individual_fingerprint` JSONB column plus dedicated schema columns.

---

## Data Collection & Database Mapping

### 1. WebGL Graphics Information

| Collected Field | Source Path | Database Column | Database Field Path |
|----------------|-------------|-----------------|-------------------|
| GPU Renderer | `permissionFreeData.webgl.renderer` | `individual_fingerprint` | `individualFingerprint.webglRenderer` |
| GPU Vendor | `permissionFreeData.webgl.vendor` | `individual_fingerprint` | `individualFingerprint.webglVendor` |
| WebGL Version | `permissionFreeData.webgl.version` | `individual_fingerprint` | `individualFingerprint.webglVersion` |
| Max Texture Size | `permissionFreeData.webgl.maxTextureSize` | `individual_fingerprint` | `individualFingerprint.webglMaxTextureSize` |

**Example Values:**
- `webglRenderer`: "Adreno (TM) 730"
- `webglVendor`: "Qualcomm"
- `webglVersion`: "WebGL 1.0 (OpenGL ES 2.0 Chromium)"
- `webglMaxTextureSize`: 8192

**Note:** WebGL may be `null` in headless/sandbox environments (CI servers, Linux containers). Mobile devices typically have WebGL available.

---

### 2. Battery Information

| Collected Field | Source Path | Database Column | Database Field Path |
|----------------|-------------|-----------------|-------------------|
| Battery Level | `permissionFreeData.battery.level` | `individual_fingerprint` | `individualFingerprint.batteryLevel` |
| Charging Status | `permissionFreeData.battery.charging` | `individual_fingerprint` | `individualFingerprint.batteryCharging` |
| Charging Time | `permissionFreeData.battery.chargingTime` | `individual_fingerprint` | `individualFingerprint.batteryChargingTime` |
| Discharging Time | `permissionFreeData.battery.dischargingTime` | `individual_fingerprint` | `individualFingerprint.batteryDischargingTime` |

**Example Values:**
- `batteryLevel`: 0.79 (79%)
- `batteryCharging`: false
- `batteryChargingTime`: null
- `batteryDischargingTime`: 42849600 (seconds)

---

### 3. Hardware Capabilities

| Collected Field | Source Path | Database Column | Database Field Path |
|----------------|-------------|-----------------|-------------------|
| CPU Cores | `permissionFreeData.navigator.hardwareConcurrency` | `individual_fingerprint` | `individualFingerprint.hardwareConcurrency` |
| Touch Points | `permissionFreeData.navigator.maxTouchPoints` | `individual_fingerprint` | `individualFingerprint.maxTouchPoints` |
| Device Memory | `permissionFreeData.navigator.deviceMemory` | `individual_fingerprint` | `individualFingerprint.deviceMemory` |

**Example Values:**
- `hardwareConcurrency`: 8 (8 CPU cores)
- `maxTouchPoints`: 5 (5-finger multitouch)
- `deviceMemory`: 8 (8 GB RAM)

---

### 4. Screen Information

| Collected Field | Source Path | Database Column | Database Field Path |
|----------------|-------------|-----------------|-------------------|
| Screen Width | `permissionFreeData.screen.width` | `individual_fingerprint` | `individualFingerprint.screenWidth` |
| Screen Height | `permissionFreeData.screen.height` | `individual_fingerprint` | `individualFingerprint.screenHeight` |
| Pixel Ratio | `permissionFreeData.screen.devicePixelRatio` | `individual_fingerprint` | `individualFingerprint.devicePixelRatio` |
| Orientation | `permissionFreeData.screen.orientation` | `individual_fingerprint` | `individualFingerprint.orientation` |

**Example Values:**
- `screenWidth`: 345 pixels
- `screenHeight`: 883 pixels
- `devicePixelRatio`: 2.625
- `orientation`: "portrait-primary"

---

### 5. Browser Information

| Collected Field | Source Path | Database Column | Notes |
|----------------|-------------|-----------------|-------|
| Browser Name | Parsed from User Agent + Client Hints | `browser_name` | Direct column (VARCHAR) |
| Browser Version | Parsed from User Agent + Client Hints | `browser_version` | Direct column (VARCHAR) |

**Example Values:**
- `browser_name`: "Chrome"
- `browser_version`: "142.0.7444.171"

**Parser Priority:** User-Agent Client Hints API → Fallback to regex parsing

---

### 6. IP Geolocation (Server-Side)

| Collected Field | Source | Database Column | Notes |
|----------------|--------|-----------------|-------|
| IP Address | `req.headers['x-forwarded-for']` or `req.socket.remoteAddress` | `current_ip_address` | Direct column (VARCHAR) |
| City | ipinfo.io API lookup | `ip_city` | Direct column (VARCHAR) |
| Region | ipinfo.io API lookup | `ip_region` | Direct column (VARCHAR) |
| Country | ipinfo.io API lookup | `ip_country` | Direct column (VARCHAR) |
| IP History | Tracked over time | `ip_addresses_seen` | Array column (TEXT[]) |

**Example Values:**
- `current_ip_address`: "34.170.234.119"
- `ip_city`: "Council Bluffs"
- `ip_region`: "Iowa"
- `ip_country`: "US"

**Note:** IP geolocation uses ipinfo.io free tier (1,000 requests/day, no authentication required)

---

### 7. Complete Raw Data Storage

| Collected Field | Source Path | Database Column | Type |
|----------------|-------------|-----------------|------|
| Complete Snapshot | Entire `permissionFreeData` object | `permission_free_snapshot` | JSONB |

**Contains ALL collected data including:**
- `webgl` (complete object)
- `screen` (complete object)
- `window` (innerWidth, outerWidth, etc.)
- `battery` (complete object)
- `navigator` (complete object with all properties)
- `clientHints` (User-Agent Client Hints API data)
- `connection` (network info: rtt, downlink, effectiveType)
- `computed` (browser, osVersion, deviceType)
- `timestamp`

---

## Database Schema Reference

### Individual Devices Table Columns

```typescript
individualDevices = pgTable("individual_devices", {
  // Primary identification
  id: serial("id").primaryKey(),
  deviceFingerprintHash: varchar("device_fingerprint_hash", { length: 64 }).unique().notNull(),
  
  // Browser info (extracted)
  browserName: varchar("browser_name", { length: 100 }),
  browserVersion: varchar("browser_version", { length: 100 }),
  
  // Fingerprint data (extracted & structured)
  individualFingerprint: jsonb("individual_fingerprint"),
  
  // Complete raw data (unmodified snapshot)
  permissionFreeSnapshot: jsonb("permission_free_snapshot"),
  
  // IP & Geolocation
  currentIpAddress: varchar("current_ip_address", { length: 45 }),
  ipAddressesSeen: text("ip_addresses_seen").array(),
  ipCity: varchar("ip_city", { length: 100 }),
  ipRegion: varchar("ip_region", { length: 100 }),
  ipCountry: varchar("ip_country", { length: 100 }),
  
  // ... other fields (camera data, risk scores, etc.)
});
```

---

## Data Flow

```
┌─────────────────────────────────────────┐
│ Frontend: Device Config 0.0 Button      │
│ client/src/pages/scan-id-ii.tsx         │
└────────────────┬────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────┐
│ collectPermissionFreeDeviceInfo()       │
│ client/src/lib/deviceFingerprint.ts     │
│ Collects: WebGL, Battery, Screen,       │
│           Navigator, Client Hints        │
└────────────────┬────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────┐
│ POST /api/device-config-00              │
│ server/routes.ts (line 2548+)           │
└────────────────┬────────────────────────┘
                 │
                 ├──► Parse User Agent + Client Hints
                 │
                 ├──► Extract individualFingerprint fields
                 │    - webglRenderer, webglVendor
                 │    - batteryLevel, batteryCharging
                 │    - hardwareConcurrency, maxTouchPoints
                 │    - screenWidth, screenHeight
                 │
                 ├──► Fetch IP Geolocation (ipinfo.io)
                 │
                 ▼
┌─────────────────────────────────────────┐
│ storage.upsertIndividualDevice()        │
│ server/storage.ts (line 419+)           │
│ Saves ALL fields to database            │
└────────────────┬────────────────────────┘
                 │
                 ▼
┌─────────────────────────────────────────┐
│ PostgreSQL individual_devices table     │
│ - permission_free_snapshot (raw JSON)   │
│ - individual_fingerprint (extracted)    │
│ - browser_name, browser_version         │
│ - current_ip_address, ip_city, etc.     │
└─────────────────────────────────────────┘
```

---

## Verification Query

To verify data mapping is working correctly:

```sql
SELECT 
  id,
  device_fingerprint_hash,
  browser_name,
  browser_version,
  current_ip_address,
  ip_city,
  ip_region,
  ip_country,
  jsonb_pretty(individual_fingerprint::jsonb) as extracted_fields,
  jsonb_pretty(permission_free_snapshot) as raw_snapshot
FROM individual_devices
WHERE permission_free_snapshot IS NOT NULL
ORDER BY last_seen DESC
LIMIT 1;
```

**Expected Result:**
- `individual_fingerprint` contains all extracted fields (webglRenderer, batteryLevel, etc.)
- `permission_free_snapshot` contains complete raw data
- `browser_name`, `browser_version` populated
- `current_ip_address` populated (if available)
- `ip_city`, `ip_region`, `ip_country` populated (if IP lookup succeeded)

---

## Known Limitations

1. **WebGL Availability**: Not available in headless browsers or sandboxed environments (Linux CI servers, Docker containers). Mobile devices typically support WebGL.

2. **IP Geolocation Rate Limits**: ipinfo.io free tier allows 1,000 requests/day. After that, IP data is still collected but city/region/country will be `null`.

3. **Battery API**: May return `null` values on desktop devices or when battery information is unavailable.

4. **Client Hints**: Only available in Chromium-based browsers (Chrome 90+, Edge 90+). Falls back to standard User Agent parsing in other browsers.

---

## Update History

- **2025-11-24**: Fixed `upsertIndividualDevice` to include `browserName`, `browserVersion`, `permissionFreeSnapshot`, and `individualFingerprint` in update clause
- **2025-11-24**: Added IP geolocation via ipinfo.io API
- **2025-11-24**: Implemented auto-save behavior (no manual "Save" button required)

---

## Complete JSON Structure → Database Mapping (Exact Order)

Below is the **exact structure** of the Device Config 0.0 JSON payload in the order it's collected, with precise database column mappings.

### JSON Payload Structure

```json
{
  "webgl": {
    "vendor": "Qualcomm",
    "version": "WebGL 1.0 (OpenGL ES 2.0 Chromium)",
    "renderer": "Adreno (TM) 730",
    "maxTextureSize": 8192,
    "maxViewportDims": {
      "0": 16384,
      "1": 16384
    },
    "shadingLanguageVersion": "WebGL GLSL ES 1.0 (OpenGL ES GLSL ES 1.0 Chromium)"
  },
  "screen": {
    "width": 345,
    "height": 883,
    "availWidth": 345,
    "colorDepth": 24,
    "pixelDepth": 24,
    "availHeight": 883,
    "orientation": "portrait-primary",
    "devicePixelRatio": 2.625
  },
  "window": {
    "innerWidth": 344,
    "outerWidth": 345,
    "innerHeight": 801,
    "outerHeight": 802,
    "isSecureContext": true
  },
  "battery": {
    "level": 0.79,
    "charging": false,
    "chargingTime": null,
    "dischargingTime": 42849600
  },
  "computed": {
    "browser": "Chrome",
    "osVersion": "10",
    "deviceType": "Android"
  },
  "navigator": {
    "onLine": true,
    "vendor": "Google Inc.",
    "appName": "Netscape",
    "language": "en-US",
    "platform": "Linux armv81",
    "languages": ["en-US", "en"],
    "userAgent": "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36...",
    "vendorSub": "",
    "appVersion": "5.0 (Linux; Android 10; K) AppleWebKit/537.36...",
    "doNotTrack": null,
    "productSub": "20030107",
    "appCodeName": "Mozilla",
    "deviceMemory": 8,
    "cookieEnabled": true,
    "maxTouchPoints": 5,
    "hardwareConcurrency": 8
  },
  "timestamp": "2025-11-24T13:05:35.154Z",
  "connection": {
    "rtt": 100,
    "downlink": 10,
    "saveData": false,
    "effectiveType": "4g"
  },
  "clientHints": {
    "model": "SM-F936U1",
    "brands": [
      { "brand": "Chromium", "version": "142" },
      { "brand": "Google Chrome", "version": "142" },
      { "brand": "Not_A Brand", "version": "99" }
    ],
    "mobile": true,
    "bitness": "",
    "platform": "Android",
    "architecture": "",
    "uaFullVersion": "142.0.7444.171",
    "fullVersionList": [
      { "brand": "Chromium", "version": "142.0.7444.171" },
      { "brand": "Google Chrome", "version": "142.0.7444.171" },
      { "brand": "Not_A Brand", "version": "99.0.0.0" }
    ],
    "platformVersion": "16.0.0"
  }
}
```

---

### Field-by-Field Database Mapping

| JSON Path | Database Column | Database Field Path | Extracted? |
|-----------|----------------|---------------------|-----------|
| **Complete JSON** | `permission_free_snapshot` | *(entire object stored as-is)* | ✅ Raw Storage |
| | | | |
| **webgl.vendor** | `individual_fingerprint` | `individualFingerprint.webglVendor` | ✅ Extracted |
| **webgl.version** | `individual_fingerprint` | `individualFingerprint.webglVersion` | ✅ Extracted |
| **webgl.renderer** | `individual_fingerprint` | `individualFingerprint.webglRenderer` | ✅ Extracted |
| **webgl.maxTextureSize** | `individual_fingerprint` | `individualFingerprint.webglMaxTextureSize` | ✅ Extracted |
| webgl.maxViewportDims | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| webgl.shadingLanguageVersion | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| | | | |
| **screen.width** | `individual_fingerprint` | `individualFingerprint.screenWidth` | ✅ Extracted |
| **screen.height** | `individual_fingerprint` | `individualFingerprint.screenHeight` | ✅ Extracted |
| screen.availWidth | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| screen.colorDepth | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| screen.pixelDepth | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| screen.availHeight | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| **screen.orientation** | `individual_fingerprint` | `individualFingerprint.orientation` | ✅ Extracted |
| **screen.devicePixelRatio** | `individual_fingerprint` | `individualFingerprint.devicePixelRatio` | ✅ Extracted |
| | | | |
| window.innerWidth | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| window.outerWidth | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| window.innerHeight | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| window.outerHeight | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| window.isSecureContext | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| | | | |
| **battery.level** | `individual_fingerprint` | `individualFingerprint.batteryLevel` | ✅ Extracted |
| **battery.charging** | `individual_fingerprint` | `individualFingerprint.batteryCharging` | ✅ Extracted |
| **battery.chargingTime** | `individual_fingerprint` | `individualFingerprint.batteryChargingTime` | ✅ Extracted |
| **battery.dischargingTime** | `individual_fingerprint` | `individualFingerprint.batteryDischargingTime` | ✅ Extracted |
| | | | |
| computed.browser | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| computed.osVersion | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| computed.deviceType | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| | | | |
| navigator.onLine | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.vendor | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.appName | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.language | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.platform | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.languages | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| **navigator.userAgent** | *(parsed separately)* | → `browser_name`, `browser_version` | ✅ Parsed & Extracted |
| navigator.vendorSub | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.appVersion | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.doNotTrack | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.productSub | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| navigator.appCodeName | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| **navigator.deviceMemory** | `individual_fingerprint` | `individualFingerprint.deviceMemory` | ✅ Extracted |
| navigator.cookieEnabled | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| **navigator.maxTouchPoints** | `individual_fingerprint` | `individualFingerprint.maxTouchPoints` | ✅ Extracted |
| **navigator.hardwareConcurrency** | `individual_fingerprint` | `individualFingerprint.hardwareConcurrency` | ✅ Extracted |
| | | | |
| timestamp | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| | | | |
| connection.rtt | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| connection.downlink | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| connection.saveData | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| connection.effectiveType | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| | | | |
| **clientHints** | *(parsed separately)* | → used for parsing `browser_name`, `browser_version` | ✅ Used for Parsing |
| clientHints.model | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| clientHints.brands | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| clientHints.mobile | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| clientHints.bitness | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| clientHints.platform | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| clientHints.architecture | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| clientHints.uaFullVersion | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| clientHints.fullVersionList | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |
| clientHints.platformVersion | `permission_free_snapshot` | *(raw storage only)* | ❌ Not Extracted |

---

### Server-Side Additions (Not in JSON Payload)

These fields are added by the server and stored in the database:

| Data Source | Database Column | Type | Notes |
|------------|----------------|------|-------|
| `req.headers['x-forwarded-for']` | `current_ip_address` | VARCHAR | Server IP address |
| ipinfo.io API lookup | `ip_city` | VARCHAR | City from IP geolocation |
| ipinfo.io API lookup | `ip_region` | VARCHAR | Region/State from IP |
| ipinfo.io API lookup | `ip_country` | VARCHAR | Country code (e.g., "US") |
| Server tracking | `ip_addresses_seen` | TEXT[] | Historical IP addresses |

---

### Summary

**Total Fields Collected:** ~50+ fields in JSON payload

**Extraction Strategy:**
- ✅ **16 fields extracted** to `individual_fingerprint` JSONB for fast querying
- ✅ **2 fields parsed** to direct columns (`browser_name`, `browser_version`)
- ✅ **4 fields added** by server (IP geolocation)
- ✅ **100% of raw data** stored in `permission_free_snapshot` for complete debugging/analysis

**Why Not Extract Everything?**
- Only **high-value fingerprinting fields** are extracted to `individual_fingerprint`
- Fields like `window.innerWidth`, `connection.rtt`, and `navigator.platform` are available in raw storage but not needed for quick database queries
- This keeps the extracted fingerprint focused on device identification while preserving complete data access
