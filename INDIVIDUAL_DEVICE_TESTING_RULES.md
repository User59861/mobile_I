# Individual Device Testing Rules

## Testing Philosophy: Configuration Starts with Recognition

**CRITICAL**: Device configuration testing begins with a two-step foundation:

1. **FIRST**: Recognize the device type and browser version
2. **THEN**: Collect device information based on those two data elements

All subsequent data collection depends on correctly identifying these two foundational pieces of information.

---

## Critical Distinction: Device TYPES vs Individual DEVICES

This testing guide focuses on the **Individual Devices** tracking system, which is separate from Device Types tracking.

### System Architecture

**TrackedDeviceTypes (Device TYPES)**
- Groups devices by stable platform characteristics
- Fingerprint: `userAgent + cameraCount + hardwareConcurrency + maxTouchPoints`
- Stores SANITIZED camera capabilities (strips identifiers)
- Does NOT include camera capabilities in fingerprint (prevents duplicates when permissions change)

**IndividualDevices (Individual DEVICES)** ← THIS IS WHAT WE TEST
- Tracks unique physical devices
- Stores FULL camera capabilities including device-specific identifiers
- Maintains TWO separate camera ID arrays: `cameraDeviceIds` (truthIds) and `cameraEnumeratedIds`
- Used for fraud detection and camera identification
- Links to Device Type via `deviceTypeId` foreign key

---

## Rule 0: Device Type & Browser Version Recognition (FOUNDATION)

### What to Test
Device configuration MUST begin by correctly identifying the device type and browser version. All subsequent data collection is based on these two foundational data elements.

### Implementation Requirements
- **Device Type Detection**: Identify platform (iOS, Android, Windows, Linux, macOS)
- **Browser Version Detection**: Identify browser name and version
- **User-Agent Client Hints**: Prioritize Chrome 90+ Client Hints API for accurate data
- **Fallback Parsing**: Use regex parsing when Client Hints unavailable
- **Detection Before Collection**: Device type and browser version must be known before collecting camera/hardware data

### Test 0.1: Verify Device Type Recognition
```
Given: Device visits application
When: Device authentication/configuration starts
Then:
  ✓ Platform identified (iOS, Android, Windows, Linux, macOS, or Other)
  ✓ Platform detection happens BEFORE camera enumeration
  ✓ Detection method logged (Client Hints vs fallback parsing)
  ✓ Platform stored in device record
```

**How to Verify:**
```javascript
// Check browser console logs - should show detection FIRST
console.log("Platform detected: Android"); // Appears early
console.log("Starting camera enumeration..."); // Appears after

// Check network request to /api/auth/device or device configuration
// Payload should include:
{
  platform: "Android",           // Detected device type
  browserName: "Chrome",         // Detected browser
  browserVersion: "142.0.0.0"    // Detected version
  // ... then other data collected based on above
}
```

**Database Verification:**
```sql
SELECT 
  id,
  browser_name,
  browser_version,
  device_type_id
FROM individual_devices
WHERE id = <device_id>;

-- Verify browser_name and browser_version populated
-- These must be present before other data
```

### Test 0.2: Verify Browser Version Detection
```
Given: Device using specific browser
When: Device configuration collected
Then:
  ✓ Browser name identified (Chrome, Safari, Firefox, Edge, Other)
  ✓ Browser version extracted (e.g., "142.0.0.0", "16.3")
  ✓ Version stored separately from user agent string
  ✓ Detection logged before capability collection
```

**How to Verify Chrome 90+ (Client Hints):**
```javascript
// Check that Client Hints API used
const hints = await navigator.userAgentData?.getHighEntropyValues([
  'platform',           // "Android", "Windows", etc.
  'platformVersion',    // "16", "11", etc.
  'model',             // "SM-F936U1", "iPhone14,3"
  'brands',            // Browser brand info
  'uaFullVersion'      // "142.0.0.0"
]);

console.log("Client Hints data:", hints);
// This should be sent to backend and prioritized over UA parsing
```

**How to Verify Fallback Parsing:**
```javascript
// For Firefox, Safari, older Chrome
// Check that parser extracts from navigator.userAgent
console.log(navigator.userAgent);
// Parser should extract browser name and version from this string
```

### Test 0.3: Verify Detection Drives Collection Strategy
```
Given: Device type and browser version identified as "Android" + "Chrome 142"
When: System proceeds to collect device data
Then:
  ✓ Android-specific camera enumeration strategy used
  ✓ Multi-camera handling enabled (Android feature)
  ✓ Camera ordering uses Android algorithm (prioritize "Back Camera 0")
  ✓ Client Hints API used (Chrome 90+ feature)
  ✓ Optimal constraints selected based on Android + Chrome capabilities
```

**Platform-Specific Collection Strategies:**

**iOS Detection → iOS-Specific Collection:**
```
If platform = "iOS" and browser = "Safari":
  → Require camera permission BEFORE enumerateDevices()
  → Use iOS camera label patterns ("Back Camera", "Front Camera")
  → Apply WebKit-specific workarounds
  → May use Dynamsoft SDK for certain device types
  → Expect fewer cameras (typically 1-2)
```

**Android Detection → Android-Specific Collection:**
```
If platform = "Android" and browser = "Chrome":
  → Can enumerate cameras without permission first
  → Handle multiple cameras (4+ common)
  → Select "Back Camera 0" or lowest numbered rear camera
  → Use Client Hints for accurate model/version
  → Apply Android camera ordering algorithm
```

**Windows Detection → Desktop-Specific Collection:**
```
If platform = "Windows" and browser = "Chrome":
  → Expect 1-2 webcams typically
  → No special camera ordering needed
  → Standard getUserMedia flow
  → Client Hints provide accurate Windows version
```

**How to Verify:**
```javascript
// Check console logs show detection-driven strategy selection
console.log("[Device Config] Platform: Android, Browser: Chrome 142");
console.log("[Camera Config] Using Android multi-camera strategy");
console.log("[Camera Config] Prioritizing Back Camera 0");
console.log("[Client Hints] Using high-entropy API for accurate data");
```

### Test 0.4: Verify Detection Stored Before Other Data
```
Given: New device being configured
When: Database records created
Then:
  Device Type Record (TrackedDeviceTypes):
    ✓ browserName populated first
    ✓ browserVersion populated first
    ✓ platform/deviceType populated first
    ✓ These fields NOT NULL
  
  Individual Device Record:
    ✓ browserName populated
    ✓ browserVersion populated
    ✓ Links to Device Type (which has platform info)
    ✓ Camera data collected AFTER these are known
```

**Database Verification:**
```sql
-- Check Device Type has browser info
SELECT 
  id,
  device_type as platform,
  browser_name,
  browser_version,
  make,
  model,
  camera_count
FROM tracked_device_types
WHERE id = <device_type_id>;

-- browser_name and device_type must NOT be NULL
-- These are foundational - collected first

-- Check Individual Device links properly
SELECT 
  id.id,
  id.browser_name,
  id.browser_version,
  dt.device_type as platform,
  dt.browser_name as type_browser
FROM individual_devices id
JOIN tracked_device_types dt ON id.device_type_id = dt.id
WHERE id.id = <individual_device_id>;

-- Verify consistency between individual device and device type
```

### Test 0.5: Verify Diagnostic Dialog Shows Detection
```
Given: Device starts any scan
When: Diagnostic dialog appears
Then:
  ✓ Dialog displays BEFORE camera access requested
  ✓ Platform shown (Android, iOS, Windows, Linux, Other)
  ✓ Platform details shown (e.g., "Android 16")
  ✓ Browser shown (Chrome, Safari, Firefox, Edge, Other)
  ✓ Browser details shown (e.g., "Google Chrome 142.0.0.0")
  ✓ User can verify detection is correct
```

**How to Verify:**
```
1. Navigate to /scan-id-ii
2. Click "Start Demo" on any demo
3. Diagnostic dialog appears IMMEDIATELY
4. Check displayed information:
   - Platform: Should match your device
   - Browser: Should match your browser
   - Versions: Should be accurate (not spoofed)
5. Click "Continue to Scan"
6. Camera access happens AFTER dialog dismissed
```

**Frontend Detection Code Location:**
```
client/src/lib/deviceDetection.ts - Detection logic
client/src/components/DeviceDiagnosticDialog.tsx - Display component
```

---

## Rule 1: Dual Camera ID Collection

### What to Test
Individual devices MUST store camera IDs in TWO separate arrays with proper collection and merging.

### Implementation Requirements (2025-11-22 Fix)
- **cameraDeviceIds**: Array of truthIds from `track.getSettings().deviceId`
- **cameraEnumeratedIds**: Array of IDs from `enumerateDevices()`
- Frontend extracts BOTH arrays separately and sends in `/api/individual-device/update-capabilities` payload
- Backend prioritizes direct arrays with fallback extraction from `cameraCapabilities`
- Merging logic preserves historical IDs using Set deduplication

### Test 1.1: Verify Dual Array Collection
```
Given: Device with multiple cameras (e.g., Android with 4 cameras)
When: Camera access granted and scan starts
Then:
  ✓ Frontend extracts cameraDeviceIds from track.getSettings().deviceId
  ✓ Frontend extracts cameraEnumeratedIds from enumerateDevices()
  ✓ Both arrays sent in update-capabilities payload
  ✓ Both arrays have same length
  ✓ Arrays stored in IndividualDevices table as separate columns
```

**How to Verify:**
```sql
-- Check individual device record
SELECT 
  id,
  device_fingerprint_hash,
  camera_device_ids,        -- truthIds array
  camera_enumerated_ids,    -- enumeratedIds array
  array_length(camera_device_ids, 1) as truth_count,
  array_length(camera_enumerated_ids, 1) as enum_count
FROM individual_devices
WHERE id = <device_id>;

-- Verify lengths match
-- Verify both arrays are populated
-- Verify no empty arrays when cameras detected
```

### Test 1.2: Verify Backend Prioritization
```
Given: Request with both direct arrays AND cameraCapabilities
When: Backend processes update-capabilities request
Then:
  ✓ Backend uses direct cameraDeviceIds array (not extracted from capabilities)
  ✓ Backend uses direct cameraEnumeratedIds array (not extracted from capabilities)
  ✓ Log shows: "Using N truthIds from request body"
  ✓ Log shows: "Using N enumeratedIds from request body"
```

**Check Server Logs:**
```
[Individual Device] Using 4 truthIds from request body
[Individual Device] Using 4 enumeratedIds from request body
```

### Test 1.3: Verify Backward Compatibility Fallback
```
Given: Old request without direct arrays (only cameraCapabilities)
When: Backend processes update-capabilities request
Then:
  ✓ Backend extracts deviceId from capabilities → cameraDeviceIds
  ✓ Backend extracts enumeratedId from capabilities → cameraEnumeratedIds
  ✓ Both arrays populated from fallback extraction
  ✓ Device record updated successfully
```

### Test 1.4: Verify Historical ID Merging
```
Given: Existing device with cameraDeviceIds: ["id1", "id2"]
  And: Existing device with cameraEnumeratedIds: ["enum1", "enum2"]
When: Update sent with new IDs: ["id2", "id3"] and ["enum2", "enum3"]
Then:
  ✓ Merged cameraDeviceIds: ["id1", "id2", "id3"] (Set deduplication)
  ✓ Merged cameraEnumeratedIds: ["enum1", "enum2", "enum3"]
  ✓ No duplicate IDs in either array
  ✓ Historical IDs preserved
```

**How to Verify:**
```sql
-- Before update
SELECT camera_device_ids, camera_enumerated_ids 
FROM individual_devices WHERE id = <device_id>;

-- Perform update (scan with new camera permissions or configuration)

-- After update
SELECT camera_device_ids, camera_enumerated_ids 
FROM individual_devices WHERE id = <device_id>;

-- Verify arrays contain union of old and new IDs
```

---

## Rule 2: Full Camera Capabilities Storage

### What to Test
Individual devices MUST store complete camera capabilities including device-specific identifiers (unlike Device Types which sanitize them).

### Implementation Requirements
- Individual devices store FULL `cameraCapabilities` with `deviceId` (truthId)
- Individual devices store `enumeratedId` in capabilities
- Individual devices store `label`, `rawSettings`, `rawCapabilities`
- NO sanitization applied to individual device records

### Test 2.1: Verify Full Capability Storage
```
Given: Device scans with camera access
When: Individual device record created/updated
Then:
  ✓ cameraCapabilities field contains deviceId (truthId)
  ✓ cameraCapabilities field contains enumeratedId
  ✓ cameraCapabilities field contains label (e.g., "Back Camera 0")
  ✓ cameraCapabilities field contains rawSettings
  ✓ cameraCapabilities field contains rawCapabilities
  ✓ NO fields stripped or sanitized
```

**How to Verify:**
```sql
SELECT 
  id,
  jsonb_array_length(camera_capabilities) as cam_count,
  camera_capabilities
FROM individual_devices
WHERE id = <device_id>;

-- Check first camera capability object
SELECT 
  camera_capabilities->0->>'deviceId' as truth_id,
  camera_capabilities->0->>'enumeratedId' as enum_id,
  camera_capabilities->0->>'label' as label,
  camera_capabilities->0->'rawSettings' as raw_settings,
  camera_capabilities->0->'rawCapabilities' as raw_capabilities
FROM individual_devices
WHERE id = <device_id>;

-- All fields should be present (NOT NULL)
```

### Test 2.2: Contrast with Device Type Sanitization
```
Given: Same device creates both Individual Device and Device Type records
When: Comparing camera capabilities between tables
Then:
  Individual Device:
    ✓ Contains deviceId (truthId)
    ✓ Contains label
    ✓ Contains rawSettings
    ✓ Contains rawCapabilities
  
  Device Type:
    ✗ deviceId removed (sanitized)
    ✗ label removed
    ✗ rawSettings removed
    ✗ rawCapabilities removed
    ✓ enumeratedId preserved (for individual device linking)
```

**How to Verify:**
```sql
-- Individual Device (FULL capabilities)
SELECT camera_capabilities
FROM individual_devices
WHERE id = <individual_device_id>;

-- Device Type (SANITIZED capabilities)
SELECT camera_capabilities
FROM tracked_device_types
WHERE id = <device_type_id>;

-- Compare: Individual should have more fields than Type
```

---

## Rule 3: Device Type Linking

### What to Test
Every individual device MUST be properly linked to a Device Type, with no orphaned devices.

### Implementation Requirements
- Individual devices have `deviceTypeId` foreign key
- Individual devices have `deviceTypeFingerprintHash` for matching
- Orphaned devices (missing `deviceTypeId`) can be repaired
- Device Type fingerprint does NOT include camera capabilities

### Test 3.1: Verify Device Type Linking on Creation
```
Given: New device performs first scan
When: Individual device record created
Then:
  ✓ Matching Device Type found or created
  ✓ Individual device has deviceTypeId populated
  ✓ Individual device has deviceTypeFingerprintHash populated
  ✓ deviceTypeFingerprintHash matches Device Type record
```

**How to Verify:**
```sql
SELECT 
  id.id as individual_id,
  id.device_type_id,
  id.device_type_fingerprint_hash,
  dt.id as device_type_id,
  dt.device_type_fingerprint_hash as type_hash
FROM individual_devices id
LEFT JOIN tracked_device_types dt ON id.device_type_id = dt.id
WHERE id.id = <device_id>;

-- device_type_id should NOT be NULL
-- Hashes should match
```

### Test 3.2: Verify No Orphaned Devices
```
Given: System running normally
When: Querying individual devices
Then:
  ✓ All devices have deviceTypeId (NOT NULL)
  ✓ All deviceTypeIds reference valid Device Type records
  ✓ Orphan count = 0
```

**How to Verify:**
```sql
-- Check for orphaned devices
SELECT COUNT(*) as orphan_count
FROM individual_devices
WHERE device_type_id IS NULL;

-- Should return 0 (or very few if recent scan)

-- Check for broken foreign keys
SELECT COUNT(*) as broken_fk_count
FROM individual_devices id
LEFT JOIN tracked_device_types dt ON id.device_type_id = dt.id
WHERE id.device_type_id IS NOT NULL AND dt.id IS NULL;

-- Should return 0
```

### Test 3.3: Verify Orphan Repair Function
```
Given: Orphaned devices exist (deviceTypeId = NULL)
When: Admin runs "Repair Orphaned Devices"
Then:
  ✓ Device Types created for orphaned devices
  ✓ Orphaned devices linked to Device Types
  ✓ Success toast shows counts: "Created N device types and linked M devices"
  ✓ All previously orphaned devices now have deviceTypeId
```

**How to Verify:**
```sql
-- Before repair
SELECT COUNT(*) FROM individual_devices WHERE device_type_id IS NULL;

-- Run repair: POST /api/individual-devices/repair-orphaned

-- After repair
SELECT COUNT(*) FROM individual_devices WHERE device_type_id IS NULL;
-- Should be 0

-- Check repair results in response
{
  "success": true,
  "results": {
    "deviceTypesCreated": 2,
    "devicesLinked": 5
  }
}
```

---

## Rule 4: Fraud Detection Data Requirements

### What to Test
Individual devices MUST store sufficient data for fraud detection analysis.

### Implementation Requirements
- Full camera capabilities (with deviceIds) for camera fingerprinting
- Historical camera ID arrays (both truthIds and enumeratedIds)
- IP address tracking (current + historical)
- Risk scoring and flagging capabilities

### Test 4.1: Verify Camera Fingerprint Data
```
Given: Device used for multiple scans
When: Fraud detection analysis performed
Then:
  ✓ cameraDeviceIds array contains all historical truthIds
  ✓ cameraEnumeratedIds array contains all historical enumeratedIds
  ✓ cameraCapabilities contains full camera data
  ✓ Data sufficient to detect camera hardware changes
```

**How to Verify:**
```sql
SELECT 
  id,
  device_fingerprint_hash,
  camera_device_ids,
  camera_enumerated_ids,
  camera_capabilities,
  scan_count,
  risk_score,
  is_flagged
FROM individual_devices
WHERE scan_count > 1;

-- For devices with multiple scans:
-- - Camera ID arrays should grow or stay consistent
-- - Risk scores should be calculated
-- - Anomalies should trigger flags
```

### Test 4.2: Verify IP Address Tracking
```
Given: Device scans from multiple locations
When: Individual device record updated
Then:
  ✓ currentIpAddress shows latest IP
  ✓ ipAddressesSeen array contains all historical IPs
  ✓ Geolocation data (city, region, country) stored
  ✓ Historical IPs preserved via Set deduplication
```

**How to Verify:**
```sql
SELECT 
  id,
  current_ip_address,
  ip_addresses_seen,
  ip_city,
  ip_region,
  ip_country,
  scan_count
FROM individual_devices
WHERE array_length(ip_addresses_seen, 1) > 1;

-- Verify:
-- - currentIpAddress is most recent
-- - ipAddressesSeen contains all unique IPs
-- - No duplicate IPs in array
```

### Test 4.3: Verify Risk Scoring
```
Given: Device exhibits suspicious behavior
When: Fraud detection analysis runs
Then:
  ✓ riskScore calculated (0-100)
  ✓ isFlagged set to true if risk high
  ✓ flagReason populated with explanation
  ✓ Device available for manual review in Admin Panel
```

**How to Verify:**
```sql
-- Check flagged devices
SELECT 
  id,
  device_fingerprint_hash,
  risk_score,
  is_flagged,
  flag_reason,
  scan_count
FROM individual_devices
WHERE is_flagged = true
ORDER BY risk_score DESC;

-- Verify:
-- - Flagged devices have risk_score > threshold
-- - flagReason explains why
-- - Admin can review in Fraud Detection tab
```

---

## Rule 5: Device Authentication & Token Management

### What to Test
Individual devices MUST have secure encrypted tokens for device recognition across sessions.

### Implementation Requirements
- Token encrypted using AES-256-CBC + HMAC-SHA256
- Token stored in HTTP-only secure cookies
- Token stored in `currentToken` field
- Token creation timestamp tracked

### Test 5.1: Verify Token Generation on First Visit
```
Given: New device visits for first time
When: Scan initiated (device authentication triggered)
Then:
  ✓ Device token generated
  ✓ Token encrypted with AES-256-CBC
  ✓ Token HMAC signed with SHA-256
  ✓ Token stored in HTTP-only cookie
  ✓ Token stored in individualDevices.currentToken
  ✓ tokenCreatedAt timestamp set
```

**How to Verify:**
```javascript
// Browser DevTools → Application → Cookies
// Look for device token cookie:
// - HttpOnly: true
// - Secure: true  
// - SameSite: Strict
// - Contains encrypted token

// Database verification:
```
```sql
SELECT 
  id,
  device_fingerprint_hash,
  current_token,
  token_created_at,
  first_seen
FROM individual_devices
WHERE id = <device_id>;

-- current_token should be populated (encrypted string)
-- token_created_at should match first_seen (approximately)
```

### Test 5.2: Verify Token Reuse on Return Visit
```
Given: Device with existing token
When: Device returns and initiates scan
Then:
  ✓ Token read from cookie
  ✓ Token decrypted and validated
  ✓ Existing device record retrieved
  ✓ NO new device record created
  ✓ lastSeen timestamp updated
  ✓ scanCount incremented
```

**How to Verify:**
```sql
-- Before return visit
SELECT id, scan_count, last_seen 
FROM individual_devices 
WHERE device_fingerprint_hash = '<hash>';

-- Perform return visit scan

-- After return visit
SELECT id, scan_count, last_seen 
FROM individual_devices 
WHERE device_fingerprint_hash = '<hash>';

-- Verify:
-- - Same id (no duplicate created)
-- - scan_count incremented by 1
-- - last_seen updated to recent timestamp
```

### Test 5.3: Verify Token Validation Failure Handling
```
Given: Corrupted or invalid token in cookie
When: Device attempts to authenticate
Then:
  ✓ Token validation fails gracefully
  ✓ New token generated
  ✓ New device record may be created (if fingerprint doesn't match)
  ✓ No authentication error exposed to user
```

**How to Verify:**
```javascript
// Manually corrupt token in browser cookies
document.cookie = "device_token=corrupted_data; path=/";

// Attempt scan

// Expected:
// - No JavaScript errors
// - New token generated
// - Scan proceeds normally
```

---

## Rule 6: Camera Constraint Optimization

### What to Test
Individual devices MUST store optimal camera constraints for performance.

### Implementation Requirements
- Individual devices store `optimalConstraints` per scan type (pdf417, ocrId, ocrCard)
- Constraints reused across sessions via encrypted cookies
- Fallback to enumeration if stored constraints invalid

### Test 6.1: Verify Constraint Storage
```
Given: Device completes successful scan with specific constraints
When: Constraints saved
Then:
  ✓ optimalConstraints stored in individualDevices table
  ✓ Constraints include deviceId for specific camera selection
  ✓ Constraints stored in encrypted cookie (7-day expiration)
  ✓ Multiple scan types supported (pdf417, ocrId, ocrCard)
```

**How to Verify:**
```sql
SELECT 
  id,
  optimal_constraints,
  optimal_constraints->'pdf417' as pdf417_constraints,
  optimal_constraints->'ocrId' as ocr_id_constraints
FROM individual_devices
WHERE id = <device_id>;

-- Verify:
-- - optimal_constraints is populated
-- - Contains nested objects for scan types
-- - Each object has deviceId specified
```

### Test 6.2: Verify Constraint Reuse
```
Given: Device with saved optimal constraints
When: Same device initiates scan of same type
Then:
  ✓ Constraints loaded from cookie (fast)
  ✓ Same camera selected automatically
  ✓ No camera enumeration needed
  ✓ Faster initialization (<1.5s vs ~2-3s)
```

**How to Verify:**
```javascript
// Check browser console for timing logs
// First scan (no constraints): ~2-3 seconds
// Return scan (with constraints): <1.5 seconds

// Check network timing in DevTools
// - Camera initialization should be faster
// - No enumerateDevices() call needed
```

### Test 6.3: Verify Fallback on Invalid Constraints
```
Given: Saved constraints reference non-existent camera deviceId
When: Device attempts to use saved constraints
Then:
  ✓ getUserMedia fails with "Requested device not found"
  ✓ System falls back to enumerateDevices()
  ✓ Best available camera selected
  ✓ New constraints saved (replacing invalid ones)
  ✓ User sees clear error message or automatic recovery
```

**How to Verify:**
```javascript
// Browser console should show:
// WARN: Failed with optimal constraints, using fallback: NotFoundError
// INFO: Enumerating cameras for fallback selection

// Database updated with new constraints after successful fallback
```

---

## Testing Checklist: After Code Changes

When modifying individual device tracking code, verify:

### Core Functionality
- [ ] Dual camera ID arrays (truthIds and enumeratedIds) collected and stored separately
- [ ] Backend prioritizes direct arrays over fallback extraction
- [ ] Historical IDs merged using Set deduplication (no duplicates)
- [ ] Full camera capabilities stored (including deviceId, label, rawSettings)
- [ ] Device Type linking works (no orphaned devices)
- [ ] Orphan repair function works correctly

### Data Integrity
- [ ] No orphaned devices (all have deviceTypeId)
- [ ] Camera ID array lengths match camera count
- [ ] Both truthIds and enumeratedIds populated
- [ ] Full capabilities NOT sanitized for individual devices
- [ ] IP addresses tracked and deduplicated
- [ ] Risk scores calculated when applicable

### Authentication & Security
- [ ] Device tokens generated and encrypted properly
- [ ] Tokens stored in HTTP-only secure cookies
- [ ] Token reuse works (no duplicate devices)
- [ ] Token validation failures handled gracefully

### Performance
- [ ] Optimal constraints saved and reused
- [ ] Constraint fallback works when needed
- [ ] Camera initialization time acceptable (<2s first, <1.5s return)

### Admin Panel Display
- [ ] Individual Devices tab shows all devices
- [ ] Device Type column populated (not "Unknown")
- [ ] Camera counts accurate
- [ ] Browser name/version displayed
- [ ] Repair Orphaned Devices button functional

---

## Database Verification Queries

### Check Individual Device Data Quality
```sql
-- Verify dual camera ID arrays populated
SELECT 
  id,
  CASE 
    WHEN camera_device_ids IS NULL THEN 'NULL truthIds'
    WHEN array_length(camera_device_ids, 1) IS NULL THEN 'EMPTY truthIds'
    WHEN camera_enumerated_ids IS NULL THEN 'NULL enumeratedIds'
    WHEN array_length(camera_enumerated_ids, 1) IS NULL THEN 'EMPTY enumeratedIds'
    WHEN array_length(camera_device_ids, 1) != array_length(camera_enumerated_ids, 1) THEN 'LENGTH MISMATCH'
    ELSE 'OK'
  END as camera_id_status,
  array_length(camera_device_ids, 1) as truth_count,
  array_length(camera_enumerated_ids, 1) as enum_count
FROM individual_devices
WHERE camera_id_status != 'OK';
```

### Check for Orphaned Devices
```sql
SELECT 
  COUNT(*) as orphan_count,
  ROUND(100.0 * COUNT(*) / (SELECT COUNT(*) FROM individual_devices), 2) as orphan_percentage
FROM individual_devices
WHERE device_type_id IS NULL;
```

### Verify Full Capabilities Stored
```sql
SELECT 
  id,
  jsonb_array_length(camera_capabilities) as capability_count,
  camera_capabilities->0 ? 'deviceId' as has_device_id,
  camera_capabilities->0 ? 'enumeratedId' as has_enumerated_id,
  camera_capabilities->0 ? 'label' as has_label,
  camera_capabilities->0 ? 'rawSettings' as has_raw_settings
FROM individual_devices
WHERE jsonb_array_length(camera_capabilities) > 0
LIMIT 10;

-- All boolean columns should be true
```

### Check Historical ID Accumulation
```sql
-- Devices that have accumulated multiple IDs over time
SELECT 
  id,
  device_fingerprint_hash,
  scan_count,
  array_length(camera_device_ids, 1) as truth_ids_count,
  array_length(camera_enumerated_ids, 1) as enum_ids_count,
  array_length(ip_addresses_seen, 1) as ip_count
FROM individual_devices
WHERE scan_count > 1
ORDER BY scan_count DESC
LIMIT 10;

-- Verify historical data preserved and growing appropriately
```

---

## Version History

- **v1.0** (2025-11-22): Initial individual device testing rules
  - Based on 2025-11-22 dual camera ID collection fix
  - Focused on distinction between Device Types vs Individual Devices
  - Emphasizes full capability storage for fraud detection
  - Covers device authentication, token management, and optimization
