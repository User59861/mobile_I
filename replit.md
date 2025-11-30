# Menu Application with Barcode Scanner

## Overview

This project is a React-based web application providing a comprehensive menu system with robust barcode scanning capabilities. It integrates both proprietary (Dynamsoft) and open-source (ZXing) solutions for real-time camera and image-based scanning of various barcode formats including PDF417, QR codes, and Data Matrix. Key features include driver's license field parsing, ID card text extraction via OpenAI Vision, and payment card data extraction via Gemini Vision. The application is designed to be mobile-first, collects extensive telemetry, and persists data to a PostgreSQL database, aiming for a reliable and secure scanning experience.

## User Preferences

Preferred communication style: Simple, everyday language.

**Terminology**: When user says "Zebra Crossing", they mean **ZXing PDF417** (the open-source driver's license scanner at `/zxing-pdf417`), NOT the multi-format scanner at `/zebra-crossing`.

## System Architecture

### Frontend Architecture

**Frameworks & Libraries**: React 18 with TypeScript and Vite, Wouter for routing, shadcn/ui (New York variant) with Radix UI and Tailwind CSS for UI/UX, and React Query for server state.
**UI/UX**: Mobile-first responsive design, custom color system with light/dark themes, Inter font for UI, Roboto Mono for barcode values, and an elevation system.
**Barcode Scanning**: Utilizes ZXing JavaScript library for multi-format detection and Dynamsoft SDK for proprietary scanning, optimized for sub-2-second camera initialization.
**Key Pages**: Includes a Menu (`/`), proprietary DynamsoftII (`/dynamsoft-ii`) and Dynamsoft 30 (`/dynamsoft-30`) scanners, a multi-use ZXingPDF417 (`/zxing-pdf417`) scanner with Vision API integrations, a Scan ID II (`/scan-id-ii`) menu with camera scanning, secure device authentication, and "All Images" button to view all scanned images in a gallery, and an Admin Panel (`/admin`) for scan history and device tracking with detailed device type information including device model and OS version columns.
**Admin Panel Organization**: The admin dashboard is organized into two distinct sections: (1) **Scan Records** - featuring the Scan History tab for viewing actual scan data, and (2) **Device Management** - containing Individual Devices, Device Types, Platforms, Device Configurations, Fraud Detection, and Testing tabs. This separation ensures scan history is prominently accessible and clearly distinguished from device configuration tools.
**PDF417 Confirmation Workflow**: Post-scan review interface with parsed data, image, and telemetry, requiring explicit user actions.
**Camera Configuration System**: Database-driven, storing and reusing optimal camera constraints per device and use case. Employs a dual-storage approach for sanitized device type capabilities and full individual device capabilities for fraud detection.
**Device Authentication System**: Encrypted token-based identification, collects comprehensive device fingerprints, stores data in PostgreSQL, and verifies hardware changes. Device type fingerprints are based on stable platform characteristics and do NOT include camera capabilities. Individual devices retain full camera capabilities for fraud detection.
**iOS Duplicate Device Prevention**: The system uses a two-tier fingerprint approach to prevent duplicate device records:
  - **Stable Fingerprint Hash**: Permission-free components only (WebGL, screen, navigator) - does NOT include camera IDs. Used to identify the same physical device across sessions even when camera permissions change.
  - **Device Fingerprint Hash**: Full fingerprint including camera device IDs. Changes when camera permissions are granted/revoked.
  - **Lookup Priority**: Both `/api/device-config-00` and `/api/device/authenticate` first lookup by stable fingerprint, then fall back to full fingerprint.
  - **Upsert Fix**: When device found by stable fingerprint, use the EXISTING `deviceFingerprintHash` for upsert to trigger conflict update mechanism, preventing new record creation.
  - **Race Condition Protection**: Database-level UNIQUE constraints on both `stable_fingerprint_hash` and `device_fingerprint_hash` columns prevent duplicate devices during concurrent requests.
  - **CRITICAL**: Do NOT modify the Android WebRTC query collection code without explicit user confirmation.
**User-Agent Client Hints**: Leverages the User-Agent Client Hints API (Chrome 90+) to extract high-entropy device data, bypassing Chrome's reduced user agent privacy feature. Frontend collects hints and sends them in authentication and device configuration requests. Backend parser prioritizes Client Hints over standard user agent parsing.
**Android Camera Enumeration Fix**: Requests permission for BOTH front (`facingMode: 'user'`) and back (`facingMode: 'environment'`) cameras before calling `enumerateDevices()`. On Android, the WebRTC API only returns cameras for which permission has been explicitly granted, so requesting only back camera permission would exclude front cameras from enumeration.
**Android Logical Camera Limitation**: On modern Android devices (API 28+), the platform uses "logical cameras" that group multiple physical lenses. WebRTC's `enumerateDevices()` only returns 2 logical cameras (1 front, 1 back), even when 4+ physical camera sensors exist (wide, ultra-wide, telephoto, macro). Individual physical lenses are hidden by Android's Camera2 API and cannot be accessed through browser WebRTC. Some Samsung devices may temporarily expose physical cameras on first permission grant before reverting to logical cameras.
**Camera Feed Validation**: Android camera discovery includes frame-based validation to filter out phantom/fake cameras. Each camera stream is tested by capturing 3 frames over ~300ms and analyzing them for: (1) black feeds (avg brightness <12), (2) frozen feeds (frame diff <1.2 between consecutive frames). Cameras failing validation are marked as "rejected" with specific reasons (black-feed, frozen-feed, play-failed, frame-capture-failed, no-dimensions) and excluded from device configuration. Rejected camera data is preserved in rawWebRtcResponse for debugging. Stream cleanup is guaranteed via try/finally to prevent resource leaks.
**Camera Capability Sanitization**: The `sanitizeCameraCapabilities` function strips device-specific identifiers (deviceId, label, rawSettings, rawCapabilities) before storing to device TYPE records, while preserving `enumeratedId`. Individual device records store FULL camera capabilities.
**Camera Configuration Cookies**: Client-readable cookies (`pdf417Caps`, `pdf417Constraints`) store camera data for the SELECTED camera only:
  - `pdf417Caps` contains: `caps` (rawCapabilities), `settings` (rawSettings), `label`, `enumeratedId`, `truthId`, `timestamp`
  - `pdf417Constraints` contains: `constraints` array for ALL cameras
  - Cookie's `caps` is identical to database's `rawCapabilities`; cookie's `settings` is identical to database's `rawSettings`
  - The database stores ALL cameras with both raw data AND extracted/flattened fields for querying, while cookies store only the selected camera's raw data
**iOS Optimizations**: Features iOS-specific instructions, active autofocus re-triggering, streamlined auto-save workflows, and Vision API fallback for failed PDF417 scans.
**Device-Specific Camera Handling**: Device Type 422 uses DynamSoft Barcode Reader SDK to address iOS WebKit issues, while other devices use standard getUserMedia with canvas overlays and ZXing.

### Critical Scan Function Implementation (DO NOT MODIFY)

**Demo18 Scan ID II - Dual Scanner Architecture**:
- **ZXing Primary**: Runs first for 10 seconds attempting PDF417 decode
- **Dynamsoft Fallback**: Automatically switches after ZXing timeout
- **DO NOT TOUCH ZXing code** - User explicitly demanded this constraint

**Dynamsoft Property Access Pattern** (LOCKED - DO NOT CHANGE):
```javascript
// CORRECT - Dynamsoft returns barcode data in decodedBarcodesResult.items
const decodedResult = (captureResult as any).decodedBarcodesResult;
const barcodeItems = decodedResult?.items || (captureResult as any).items;

// WRONG - barcodeResultItems does NOT exist on capture result
const items = (captureResult as any).barcodeResultItems; // BROKEN - DO NOT USE
```

**Torch Management**: Torch is DISABLED for Dynamsoft mode to prevent `applyConstraints` errors. Only enabled for ZXing mode.

**Canvas Scan Region**: 1080x360 (25% of 1080x1920 frame) for both ZXing and Dynamsoft.

### Backend Architecture

**Framework**: Express.js with TypeScript on Node.js.
**API Structure**: RESTful API for OCR, scan records, device tracking, logging, and fraud analysis, with Zod validation.
**Transaction Tracking**: Full lifecycle tracking of scans.
**Camera Fingerprinting**: Collects detailed camera telemetry for fraud detection.
**Fraud Detection System**: Analyzes scans for anomalies using weighted risk scoring across Emulator Detection, Location Verification, User Agent Spoofing, Hardware Anomalies, and Camera Fingerprint Anomalies.

### Data Storage Solutions

**Database**: PostgreSQL via Neon serverless driver with Drizzle ORM.
**Schema Design**: Includes `Scans` for comprehensive scan data, `TrackedDeviceTypes` for grouped device configurations, `IndividualDevices` for unique physical device tracking, `IndividualDevicesHistory` for audit trails tracking all device changes over time, `Platforms` for device-specific platform tracking, `DeviceConfigurations` for unique device configurations, `AuthenticationLogs` for tracking all device authentication events with browser, device model, and OS version details, and six normalized device capability tables (`DeviceWebgl`, `DeviceScreen`, `DeviceBattery`, `DeviceNavigator`, `DeviceWindow`, `DeviceCameras`) that store current device state in structured format. Platforms and device types are automatically created during device authentication.
**Normalized Device Data Tables**: Device fingerprinting data is stored in six normalized tables, each with a foreign key to `IndividualDevices` using CASCADE delete: (1) `DeviceWebgl` - WebGL vendor, renderer, version, texture size, viewport dimensions, shading language version, (2) `DeviceScreen` - width, height, available dimensions, color depth, pixel depth, orientation, device pixel ratio, (3) `DeviceBattery` - level, charging status, charging time, discharging time, (4) `DeviceNavigator` - hardware concurrency, device memory, max touch points, platform, user agent, language, languages, vendor, online status, (5) `DeviceWindow` - inner/outer dimensions, secure context flag, (6) `DeviceCameras` - detailed camera capabilities including resolution, frame rate, focus modes, exposure settings, ISO, white balance, zoom, brightness, contrast, saturation, sharpness with min/max/step values for each. These normalized tables store current device state while JSON snapshots in `IndividualDevices` (permissionFreeSnapshot, cameraCapabilities) and `IndividualDevicesHistory` tables maintain complete audit trails. Data is automatically populated via helper functions during device authentication and camera configuration updates.
**Device History Tracking**: The `IndividualDevicesHistory` table automatically records complete snapshots of device state whenever a device is created, updated, or deleted. Each history record includes: the operation type (insert/update/delete), list of changed fields, reason for change, and a full snapshot of all device data at that point in time. This enables comprehensive audit trails, fraud detection pattern analysis, and device behavior tracking. History recording is automatic and handled transparently by the storage layer. The foreign key uses CASCADE delete, so when a device is deleted from `IndividualDevices`, all its history records (including the deletion record itself) are automatically removed by the database. The Change History view extracts normalized data from these JSON snapshots and displays it in a horizontal spreadsheet-style table with all database columns visible.
**Platform Definition**: A platform is defined as the unique combination of Browser Type + Browser Version + Device Type + Device Model + OS Version (e.g., "Safari 16.3 on iPhone 14 Pro mobile running iOS 17.1"). Each unique combination creates a separate platform record in the database with a composite unique constraint on all identifying fields. The platforms table includes camera discovery strategies inherited from base OS metadata (iOS, Android, etc.) and detailed device information for precise platform tracking.
**User Agent Parser**: Server-side parser that prioritizes User-Agent Client Hints API data for real device information extraction, falling back to regex-based parsing for unsupported browsers or when Client Hints fields are "Unknown".
**Operating System Classification**: The database now clearly distinguishes between three critical system layers: (1) **Operating System** (user-facing OS like Android, iOS, Windows, macOS) - the system users interact with, (2) **OS Kernel** (underlying kernel like Linux, NT, Darwin) - the core that manages hardware, and (3) **CPU Architecture** (instruction set like armv8l, aarch64, x86_64) - the processor type. This distinction ensures Android devices running on Linux ARM64 are correctly classified as "Android (Linux kernel, armv8l architecture)" rather than incorrectly grouping them with generic Linux desktops. All three fields are populated across scans, tracked_device_types, individual_devices, and individual_devices_history tables.

## External Dependencies

### Third-Party Services

- **Dynamsoft SDK**: Proprietary library for advanced barcode scanning.
- **Neon Database**: Serverless PostgreSQL provider.
- **OpenAI GPT-4o Vision API**: Used for ID card text extraction.
- **Gemini Vision API**: Used for payment card information extraction.
- **ipinfo.io**: Used for IP geolocation.

### Key NPM Packages

- **Barcode Scanning**: `@zxing/library`, `@zxing/browser`.
- **Database**: `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`.
- **UI & Styling**: `@radix-ui/*`, `tailwindcss`, `shadcn/ui`.
- **State Management**: `@tanstack/react-query`.
- **Routing**: `wouter`.