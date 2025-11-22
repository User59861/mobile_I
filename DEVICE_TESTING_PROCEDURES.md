# Device Testing Procedures

## Overview
This document outlines testing procedures for the Individual Device tracking system, which includes device fingerprinting, camera capability collection, platform detection, and browser tracking.

## Core Components to Test

### 1. Device Authentication & Fingerprinting

#### Purpose
Verify that unique devices are correctly identified, authenticated, and tracked across sessions using encrypted tokens.

#### Test Procedures

**Test 1.1: New Device Registration**
- [ ] Navigate to any scan page (e.g., `/scan-id-ii`)
- [ ] Start a demo scan for the first time
- [ ] **Expected**: Device token created and stored in cookies
- [ ] **Verify**: Check browser cookies for encrypted device token
- [ ] **Verify**: Check database for new entry in `IndividualDevices` table
- [ ] **Verify**: Device assigned to correct `DeviceType` via `platformId`

**Test 1.2: Returning Device Recognition**
- [ ] Complete Test 1.1 first
- [ ] Refresh the page or navigate away and return
- [ ] Start another scan
- [ ] **Expected**: Same device token reused
- [ ] **Expected**: No duplicate device entry created
- [ ] **Verify**: Database `IndividualDevices` count unchanged
- [ ] **Verify**: `lastSeen` timestamp updated

**Test 1.3: Device Token Validation**
- [ ] Complete Test 1.1
- [ ] Manually corrupt the device token in cookies
- [ ] Start a scan
- [ ] **Expected**: New device token generated
- [ ] **Expected**: New device entry created (old token invalid)
- [ ] **Verify**: No authentication errors in console

---

### 2. Camera Capability Collection

#### Purpose
Verify that camera device IDs (both truthId and enumeratedId) and capabilities are correctly collected and stored.

#### Test Procedures

**Test 2.1: Camera Enumeration - Multi-Camera Device**
- [ ] Use device with multiple cameras (e.g., Android phone with 4 cameras)
- [ ] Grant camera permissions
- [ ] Start a scan that triggers camera access
- [ ] **Expected**: All cameras enumerated
- [ ] **Verify**: `cameraDeviceIds` array contains truthIds from `track.getSettings().deviceId`
- [ ] **Verify**: `cameraEnumeratedIds` array contains IDs from `enumerateDevices()`
- [ ] **Verify**: Both arrays have same length
- [ ] **Verify**: Camera count matches actual device cameras

**Test 2.2: Camera Capability Sanitization (Device Types)**
- [ ] Complete Test 2.1
- [ ] Check database `TrackedDeviceTypes` table
- [ ] **Verify**: `cameraCapabilities` field does NOT contain:
  - `deviceId` (truthId)
  - `label` fields
  - `rawSettings`
  - `rawCapabilities`
- [ ] **Verify**: `cameraCapabilities` DOES contain:
  - `enumeratedId` (needed for tracking)
  - Supported constraints
  - Camera facing mode

**Test 2.3: Full Camera Data (Individual Devices)**
- [ ] Complete Test 2.1
- [ ] Check database `IndividualDevices` table
- [ ] **Verify**: `cameraCapabilities` contains ALL data including:
  - `deviceId` (truthId)
  - `enumeratedId`
  - `label`
  - Full capabilities
- [ ] **Verify**: Used for fraud detection and camera identification

**Test 2.4: Camera Permission Denied**
- [ ] Navigate to scan page
- [ ] Deny camera permissions when prompted
- [ ] **Expected**: Graceful error handling
- [ ] **Expected**: Camera count = 0
- [ ] **Verify**: Device still created with `cameraDeviceIds: []`
- [ ] **Verify**: No application crash

---

### 3. Platform Detection & User-Agent Client Hints

#### Purpose
Verify accurate platform, browser, and device model detection using both User-Agent Client Hints API and fallback parsing.

#### Test Procedures

**Test 3.1: Chrome 90+ with Client Hints (Preferred)**
- [ ] Use Chrome 90+ browser
- [ ] Start a scan
- [ ] Open browser console
- [ ] Check network request to `/api/auth/device` or device configuration endpoint
- [ ] **Verify**: Request payload includes `userAgentData` object with:
  - `platform` (e.g., "Windows", "Android")
  - `platformVersion` (e.g., "19", "16")
  - `model` (e.g., "SM-F936U1")
  - `brands` array
  - `uaFullVersion`
- [ ] **Verify**: Database stores real values (not spoofed):
  - Real Android version (e.g., "16" not "10")
  - Real device model (e.g., "SM-F936U1" not "K")

**Test 3.2: Non-Chrome or Older Browser (Fallback)**
- [ ] Use Firefox, Safari, or Chrome <90
- [ ] Start a scan
- [ ] **Expected**: User-Agent Client Hints unavailable
- [ ] **Expected**: System falls back to regex parsing
- [ ] **Verify**: Platform still detected (may be less accurate)
- [ ] **Verify**: Browser name and version extracted
- [ ] **Verify**: No errors in console about missing hints

**Test 3.3: Platform-Specific Detection**

**iOS Testing:**
- [ ] Use iOS device (iPhone/iPad)
- [ ] Start scan with Safari
- [ ] **Verify**: Platform detected as "iOS"
- [ ] **Verify**: OS version extracted (e.g., "16.3.1")
- [ ] **Verify**: Make = "Apple"
- [ ] **Verify**: Model extracted (e.g., "iPhone 14 Pro")
- [ ] **Verify**: Browser = "Safari"

**Android Testing:**
- [ ] Use Android device
- [ ] Start scan with Chrome
- [ ] **Verify**: Platform detected as "Android"
- [ ] **Verify**: OS version from Client Hints if available
- [ ] **Verify**: Make extracted (e.g., "Samsung", "Google")
- [ ] **Verify**: Model extracted (e.g., "SM-F936U1", "Pixel 7")
- [ ] **Verify**: Browser = "Chrome"

**Windows Testing:**
- [ ] Use Windows PC
- [ ] Start scan with Chrome/Edge/Firefox
- [ ] **Verify**: Platform detected as "Windows"
- [ ] **Verify**: OS version detected (e.g., "10", "11")
- [ ] **Verify**: Browser name and version accurate

---

### 4. Device Type & Configuration Management

#### Purpose
Verify that device types are created, linked, and managed correctly with proper hierarchical relationships.

#### Test Procedures

**Test 4.1: Device Type Creation**
- [ ] Use a new device/browser combination
- [ ] Start a scan
- [ ] **Expected**: New entry in `TrackedDeviceTypes` table
- [ ] **Verify**: Device type includes:
  - `make` (e.g., "Samsung", "Apple")
  - `model` (e.g., "SM-F936U1", "iPhone 14 Pro")
  - `commonName` (e.g., "Galaxy Z Fold 4", "iPhone 14 Pro")
  - `browserName` (e.g., "Chrome", "Safari")
  - `browserVersion` (e.g., "142.0.0.0")
  - `osVersion` (e.g., "16", "19")
  - `cameraCount`
  - Sanitized `cameraCapabilities`

**Test 4.2: Device Type Fingerprint Matching**
- [ ] Complete Test 4.1
- [ ] Close browser completely
- [ ] Clear device token cookies
- [ ] Reopen and start scan on same device/browser
- [ ] **Expected**: Matches existing device type (no duplicate)
- [ ] **Verify**: New individual device created
- [ ] **Verify**: Linked to same `platformId` (device type)

**Test 4.3: Device Configuration Relationship**
- [ ] Complete Test 4.1
- [ ] Check `DeviceConfigurations` table
- [ ] **Verify**: Configuration exists with composite key:
  - make + model + platform + browserVersion + osVersion
- [ ] **Verify**: Configuration linked to correct Platform via `platformId`
- [ ] **Verify**: Configuration may have device-specific camera overrides

**Test 4.4: Platform Relationship**
- [ ] Complete Test 4.1
- [ ] Check `Platforms` table
- [ ] **Verify**: Device type's platform referenced (e.g., "Android", "iOS", "Windows")
- [ ] **Verify**: Platform has correct:
  - Discovery strategy
  - Camera ordering algorithm
  - Permission requirements

---

### 5. Device Diagnostic Dialog

#### Purpose
Verify that the diagnostic dialog displays correct platform and browser detection before scans.

#### Test Procedures

**Test 5.1: Dialog Appearance**
- [ ] Navigate to `/scan-id-ii`
- [ ] Click any "Start Demo" button
- [ ] **Expected**: Diagnostic dialog appears immediately
- [ ] **Verify**: Dialog shows before camera permissions requested
- [ ] **Verify**: Dialog is modal (blocks interaction)

**Test 5.2: Platform Detection Display**
- [ ] Complete Test 5.1
- [ ] **Verify**: Platform field shows one of:
  - "Android"
  - "iOS"
  - "Windows"
  - "Linux"
  - "Other"
- [ ] **Verify**: Platform details show OS version (e.g., "Windows 10/11", "Android 16")

**Test 5.3: Browser Detection Display**
- [ ] Complete Test 5.1
- [ ] **Verify**: Browser field shows one of:
  - "Chrome"
  - "Safari"
  - "Firefox"
  - "Edge"
  - "Other"
- [ ] **Verify**: Browser details show version (e.g., "Google Chrome 142.0.0.0")

**Test 5.4: Continue to Scan Flow**
- [ ] Complete Test 5.1
- [ ] Click "Continue to Scan" button
- [ ] **Expected**: Dialog closes
- [ ] **Expected**: Scan initialization begins
- [ ] **Expected**: Camera permissions requested (if not already granted)

---

### 6. Database Integrity & Orphaned Devices

#### Purpose
Verify database relationships are maintained and orphaned devices can be repaired.

#### Test Procedures

**Test 6.1: Check Device Relationships**
- [ ] Create several scans from different devices
- [ ] Navigate to Admin Panel (`/admin`)
- [ ] Click "Individual Devices" tab
- [ ] **Verify**: All devices have valid `platformId`
- [ ] **Verify**: Device Type column shows name (not "Unknown")
- [ ] **Verify**: Platform shows correct OS
- [ ] **Verify**: Browser name and version displayed

**Test 6.2: Identify Orphaned Devices**
- [ ] In Admin Panel, check Individual Devices
- [ ] Look for devices with:
  - Device Type = "Unknown"
  - Missing platformId
- [ ] **Expected**: Normally should be none (or very few)

**Test 6.3: Repair Orphaned Devices**
- [ ] In Admin Panel, Individual Devices tab
- [ ] Click "Repair Orphaned Devices" button
- [ ] **Expected**: Button shows "Repairing..." during process
- [ ] **Expected**: Success toast appears with repair summary
- [ ] **Verify**: Toast shows counts:
  - Device types created
  - Devices linked
  - Devices processed
- [ ] **Verify**: Previously orphaned devices now have platformId
- [ ] **Verify**: Device Type column updated

**Test 6.4: Device Type Count Accuracy**
- [ ] Navigate to Admin Panel "Device Types" tab
- [ ] Note the count in card title (e.g., "Tracked Device Types (15)")
- [ ] Count visible rows in table
- [ ] **Verify**: Numbers match
- [ ] **Verify**: Each device type shows:
  - Technical model
  - Common name
  - Camera count
  - OS version
  - Browser name/version

---

### 7. Camera Selection & Constraints

#### Purpose
Verify optimal camera selection and constraint storage/reuse.

#### Test Procedures

**Test 7.1: Android Multi-Camera Selection**
- [ ] Use Android device with multiple rear cameras
- [ ] Start scan (e.g., Demo 16)
- [ ] **Expected**: System selects "Back Camera 0" or lowest numbered rear camera
- [ ] **Verify**: Check cookies for `camera_capabilities`
- [ ] **Verify**: Selected camera saved for reuse
- [ ] **Verify**: Camera deviceId (truthId) stored in individual device record

**Test 7.2: Constraint Reuse**
- [ ] Complete Test 7.1
- [ ] Close and reopen browser
- [ ] Start same scan type again
- [ ] **Expected**: Saved constraints loaded from cookies
- [ ] **Expected**: Same camera selected automatically
- [ ] **Expected**: Faster initialization (constraints already optimal)
- [ ] **Verify**: No camera enumeration needed

**Test 7.3: Fallback on Invalid Constraints**
- [ ] Complete Test 7.1
- [ ] Manually edit cookie to reference non-existent deviceId
- [ ] Start scan
- [ ] **Expected**: "Requested device not found" error
- [ ] **Expected**: System falls back to enumerating cameras
- [ ] **Expected**: Selects best available camera
- [ ] **Verify**: New constraints saved to cookies

---

### 8. Common Name Backfill

#### Purpose
Verify device types have user-friendly common names populated.

#### Test Procedures

**Test 8.1: Check Existing Common Names**
- [ ] Navigate to Admin Panel "Device Types" tab
- [ ] Review "Common Name" column
- [ ] **Verify**: Known devices show friendly names:
  - "Galaxy Z Fold 4" (not just "SM-F936U1")
  - "iPhone 14 Pro" (not just "iPhone14,3")
  - "Pixel 7" (not just model code)
- [ ] **Verify**: Unknown devices show "—" or blank

**Test 8.2: Run Backfill Operation**
- [ ] In Admin Panel
- [ ] Run backfill endpoint: `POST /api/device-types/backfill-common-names`
- [ ] **Expected**: Success response with update count
- [ ] **Verify**: Previously missing common names now populated
- [ ] **Verify**: Technical model column unchanged
- [ ] **Verify**: Make, model fields properly populated

**Test 8.3: New Device Auto-Population**
- [ ] Use a recognizable device (iPhone, Galaxy, Pixel)
- [ ] Start first scan from this device
- [ ] Check Admin Panel "Device Types" tab
- [ ] **Verify**: New device type created with:
  - Technical model (e.g., "SM-F936U1")
  - Common name (e.g., "Galaxy Z Fold 4")
  - Make (e.g., "Samsung")
  - Model (e.g., "Galaxy Z Fold 4")

---

## Cross-Platform Test Matrix

Test each major feature across multiple platforms:

| Test Scenario | Android | iOS | Windows | Linux | macOS |
|--------------|---------|-----|---------|-------|-------|
| Device Registration | ✓ | ✓ | ✓ | ✓ | ✓ |
| Camera Enumeration | ✓ | ✓ | ✓ | ✓ | ✓ |
| Client Hints (Chrome 90+) | ✓ | ✗ | ✓ | ✓ | ✓ |
| Multi-Camera Selection | ✓ | ✓ | ✗ | ✗ | ✗ |
| Diagnostic Dialog | ✓ | ✓ | ✓ | ✓ | ✓ |
| Constraint Reuse | ✓ | ✓ | ✓ | ✓ | ✓ |

---

## Regression Testing Checklist

After making changes to device tracking code, verify:

### Critical Path Tests
- [ ] New device registration works
- [ ] Returning device recognized
- [ ] Camera enumeration succeeds
- [ ] Platform detection accurate
- [ ] Device type created/matched correctly
- [ ] No orphaned devices created
- [ ] Admin Panel displays all data correctly
- [ ] Diagnostic dialog appears and functions

### Data Integrity Tests
- [ ] No duplicate individual devices
- [ ] No duplicate device types
- [ ] All devices have valid platformId
- [ ] Camera counts accurate
- [ ] Browser versions tracked
- [ ] OS versions tracked
- [ ] Common names populated

### Edge Cases
- [ ] Camera permission denied
- [ ] No cameras available
- [ ] Invalid device token
- [ ] Corrupted cookies
- [ ] Multiple tabs/windows
- [ ] Browser refresh mid-scan
- [ ] Network failure during auth

---

## Performance Benchmarks

Track these metrics to ensure changes don't degrade performance:

| Metric | Target | Measurement Method |
|--------|--------|-------------------|
| Device Auth Time | < 500ms | Network tab timing |
| Camera Enumeration | < 2s | Console timestamp logs |
| First Scan Init | < 3s | Time to video preview |
| Returning Device Init | < 1.5s | Time to video preview |
| Database Query Time | < 200ms | Server logs |

---

## Debugging Tools

When tests fail, use these tools:

### Browser Console
```javascript
// Check device token
document.cookie

// Check User-Agent Client Hints
await navigator.userAgentData?.getHighEntropyValues([
  'platform', 'platformVersion', 'model', 'brands', 'uaFullVersion'
])

// Check camera devices
await navigator.mediaDevices.enumerateDevices()
```

### Database Queries
```sql
-- Check for orphaned devices
SELECT * FROM individual_devices WHERE platform_id IS NULL;

-- Check device type counts
SELECT platform_id, COUNT(*) FROM individual_devices GROUP BY platform_id;

-- Check camera data
SELECT id, camera_count, array_length(camera_device_ids, 1) 
FROM individual_devices;
```

### Admin Panel
- Individual Devices tab: Check device linking
- Device Types tab: Verify fingerprint grouping
- Platforms tab: Review platform configurations
- Scan History: Check telemetry data

---

## Test Automation Recommendations

Consider automating these high-priority tests:

1. **Device Registration Flow** - Playwright test for new device creation
2. **Platform Detection** - Unit tests for parser with various user agents
3. **Camera Enumeration** - Mock mediaDevices API and test selection logic
4. **Database Integrity** - Automated checks for orphaned devices
5. **Admin Panel Loading** - E2E test verifying no JavaScript errors

---

## Post-Deployment Verification

After deploying changes to production:

1. [ ] Monitor error logs for device auth failures
2. [ ] Check for spike in orphaned devices
3. [ ] Verify camera initialization success rates
4. [ ] Review platform detection accuracy
5. [ ] Validate common names populated
6. [ ] Check Admin Panel loads without errors

---

## Version History

- **v1.0** (2025-11-22): Initial testing procedures document
  - Device authentication and fingerprinting
  - Camera capability collection
  - Platform detection with Client Hints
  - Device type management
  - Diagnostic dialog testing
  - Database integrity checks
  - Common name backfill
