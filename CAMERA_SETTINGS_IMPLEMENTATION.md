# Camera Settings Implementation - Programmatic Device Configuration

## Overview

This document explains the programmatic camera API settings system that discovers device capabilities and applies optimal constraints for scanning.

## Database Schema ✅ COMPLETED

Added to `device_info` table:
```typescript
cameraCapabilities: jsonb("camera_capabilities")  // Full MediaTrackCapabilities from device
optimalConstraints: jsonb("optimal_constraints")   // Optimal settings per scan type
```

**Status:** Database schema migrated successfully ✅

## Camera Configuration Utility ✅ COMPLETED

Created: `client/src/lib/cameraConfig.ts`

### Key Functions:

1. **`discoverCameraCapabilities(deviceId)`**
   - Queries full camera capabilities from device
   - Returns: resolution ranges, focus modes, exposure settings, ISO, white balance, torch support, zoom, etc.

2. **`generateOptimalConstraints(capabilities, deviceType)`**
   - Generates device-specific constraints for each use case
   - Returns optimal settings for: PDF417, ID OCR, Payment Card OCR

3. **`getCapabilitiesSummary(capabilities)`**
   - Human-readable summary of camera features

### Device-Specific Optimizations:

#### PDF417 Barcode Scanning:
- **Resolution:** 1920x1080 (Full HD)
- **Focus Mode:** Continuous autofocus
- **Exposure:** Continuous (Android), avoid manual
- **Torch:** OFF (prevents glare)
- **Frame Rate:** 30 FPS ideal

#### ID Card OCR (OpenAI Vision):
- **Resolution:** Up to 3840x2160 (4K if supported)
- **Focus Mode:** Continuous autofocus
- **Sharpness:** Maximized for text clarity
- **Torch:** As needed for lighting
- **Frame Rate:** 30 FPS

#### Payment Card OCR (Gemini Vision):
- **Resolution:** Up to 3840x2160 (4K if supported)
- **Focus Mode:** Single-shot (macro) or continuous
- **Sharpness:** Maximum
- **Contrast:** Maximum (for number recognition)
- **Torch:** ON (iOS), recommended (Android)
- **Frame Rate:** 30 FPS

## Current Camera Initialization Flow

**File:** `client/src/pages/zxing-pdf417.tsx` (lines ~950-1050)

### Existing Logic:

1. **Enumerate cameras** via `navigator.mediaDevices.enumerateDevices()`
2. **Test each camera** for:
   - Continuous autofocus support
   - Torch/flash capability
3. **Select main camera** (has both continuous focus + torch)
4. **Apply basic constraints:**
   ```typescript
   {
     deviceId: { exact: selectedDeviceId },
     width: { ideal: 1920 },
     height: { ideal: 1080 },
     facingMode: 'environment'
   }
   ```
5. **Enable continuous autofocus** if supported

## Recommended Integration Steps

### Step 1: Discover Capabilities on Camera Start

When camera initializes, after selecting device ID:

```typescript
// After finding selectedDeviceId...
try {
  // Discover full capabilities
  const capabilities = await discoverCameraCapabilities(selectedDeviceId);
  
  // Generate optimal constraints
  const deviceType = /Android/.test(navigator.userAgent) ? 'Android' : 
                    /iPhone/.test(navigator.userAgent) ? 'iOS' : 'Other';
  const optimalConstraints = generateOptimalConstraints(capabilities, deviceType);
  
  // Store in database
  await fetch('/api/devices/capabilities', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userAgent: navigator.userAgent,
      cameraCapabilities: capabilities,
      optimalConstraints
    })
  });
  
  remoteLogger.info("Camera capabilities discovered", {
    summary: getCapabilitiesSummary(capabilities)
  });
} catch (error) {
  console.error("Failed to discover camera capabilities:", error);
}
```

### Step 2: Apply Use-Case-Specific Constraints

When requesting camera stream:

```typescript
// Select constraints based on current use case
let constraints: MediaStreamConstraints;

switch (selectedUseCase) {
  case 'pdf417':
    constraints = { video: optimalConstraints.pdf417 };
    break;
  case 'ocr-id':
    constraints = { video: optimalConstraints.ocrId };
    break;
  case 'ocr-card':
    constraints = { video: optimalConstraints.ocrCard };
    break;
}

const stream = await navigator.mediaDevices.getUserMedia(constraints);
```

### Step 3: Create API Endpoint

**File:** `server/routes.ts`

```typescript
// PATCH /api/devices/capabilities - Update camera capabilities
app.patch("/api/devices/capabilities", async (req, res) => {
  try {
    const { userAgent, cameraCapabilities, optimalConstraints } = req.body;
    
    const updated = await storage.updateDeviceCapabilities(
      userAgent,
      cameraCapabilities,
      optimalConstraints
    );
    
    if (updated) {
      res.json({ success: true, device: updated });
    } else {
      res.status(404).json({ error: "Device not found" });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

**File:** `server/storage.ts`

```typescript
async updateDeviceCapabilities(
  userAgent: string,
  cameraCapabilities: any,
  optimalConstraints: any
): Promise<DeviceInfo | undefined> {
  const [device] = await db
    .update(deviceInfo)
    .set({ cameraCapabilities, optimalConstraints })
    .where(eq(deviceInfo.userAgent, userAgent))
    .returning();
  return device;
}
```

### Step 4: Display in Admin Interface

**File:** `client/src/pages/admin.tsx`

Add columns to device table:

```typescript
<TableHead>Camera Capabilities</TableHead>
<TableHead>Optimal Settings</TableHead>

// In table row:
<TableCell>
  {device.cameraCapabilities ? (
    <Button 
      size="sm" 
      variant="ghost"
      onClick={() => showCapabilitiesDialog(device.cameraCapabilities)}
    >
      View Capabilities
    </Button>
  ) : (
    <span className="text-muted-foreground">Not discovered</span>
  )}
</TableCell>
```

## Android Device Current Settings

**Device ID:** 3  
**Platform:** Linux armv81  
**User Agent:** Mozilla/5.0 (Linux; Android...)

### Expected Camera Capabilities (To Be Discovered):

```json
{
  "width": { "min": 640, "max": 3840 },
  "height": { "min": 480, "max": 2160 },
  "focusMode": ["manual", "single-shot", "continuous"],
  "exposureMode": ["manual", "continuous"],
  "torch": true,
  "zoom": { "min": 1, "max": 4, "step": 0.1 },
  "iso": { "min": 100, "max": 1600 },
  "sharpness": { "min": 0, "max": 100 }
}
```

### Optimal Constraints (To Be Applied):

**PDF417:**
```json
{
  "width": { "ideal": 1920, "max": 1920 },
  "height": { "ideal": 1080, "max": 1080 },
  "frameRate": { "ideal": 30 },
  "advanced": [
    { "focusMode": "continuous" },
    { "exposureMode": "continuous" }
  ]
}
```

**ID OCR:**
```json
{
  "width": { "ideal": 1920, "max": 3840 },
  "height": { "ideal": 1080, "max": 2160 },
  "advanced": [
    { "focusMode": "continuous" },
    { "sharpness": 100 }
  ]
}
```

**Payment Card OCR:**
```json
{
  "width": { "ideal": 1920, "max": 3840 },
  "height": { "ideal": 1080, "max": 2160 },
  "advanced": [
    { "focusMode": "single-shot" },
    { "sharpness": 100 },
    { "contrast": 100 }
  ]
}
```

## Benefits

✅ **Device-Aware:** Queries actual hardware capabilities, not assumptions  
✅ **Use-Case-Optimized:** Different settings for barcode vs OCR vs card scanning  
✅ **Platform-Specific:** Android vs iOS optimizations  
✅ **Stored & Reusable:** Capabilities cached in database per device  
✅ **Admin Visibility:** View discovered settings in admin interface  
✅ **Fraud Detection:** Track which camera settings were used for each scan

## Next Steps

1. **Integrate discovery** into camera initialization (Step 1 above)
2. **Add API endpoint** for storing capabilities (Step 3 above)
3. **Apply use-case constraints** when starting camera (Step 2 above)
4. **Display in admin** interface (Step 4 above)
5. **Test on Android** device to verify discovered capabilities

## Technical References

- [MediaDevices.getUserMedia()](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
- [MediaStreamTrack.getCapabilities()](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/getCapabilities)
- [MediaStreamTrack.applyConstraints()](https://developer.mozilla.org/en-US/docs/Web/API/MediaStreamTrack/applyConstraints)
- [MediaTrackConstraints](https://developer.mozilla.org/en-US/docs/Web/API/MediaTrackConstraints)
