# Menu Application with Barcode Scanner

## Overview

This project is a React-based web application featuring a versatile menu system with both proprietary (Dynamsoft II) and open-source (ZXing) barcode scanning options. It supports real-time camera scanning and image uploads for various barcode formats, including PDF417, QR codes, and Data Matrix. The application integrates advanced features like driver's license field parsing, ID card text extraction (OpenAI Vision), and payment card data extraction (Gemini Vision). It collects comprehensive telemetry, persists data to a PostgreSQL database, and aims to be a robust, mobile-first scanning solution.

## User Preferences

Preferred communication style: Simple, everyday language.

**Terminology**: When user says "Zebra Crossing", they mean **ZXing PDF417** (the open-source driver's license scanner at `/zxing-pdf417`), NOT the multi-format scanner at `/zebra-crossing`.

## Recent Changes

**2025-11-22**:
- **Split Chrome Browser Detection into Two Tests**: Browser detection (Test 0.2) now has 17 tests total (was 16). Chrome detection split into Test 0.2.1 "Chrome with Client Hints" (detects real device info via Client Hints API, bypassing UA spoofing) and Test 0.2.2 "Chrome (Legacy Detection)" (basic user-agent string parsing). All subsequent tests renumbered: Safari (0.2.3), Firefox (0.2.4), Edge (0.2.5), Other (0.2.6). Master "Run All Foundation Tests" button now executes 17 tests (6 browser + 6 device type + 5 OS version).
- **Fixed Device Change Detection Bug**: Added useEffect hook to automatically clear cached test results when different device configuration detected. System now tracks `lastDeviceConfigId` and clears `deviceTestResults` state when device ID changes, preventing false positives from historical device sessions (e.g., iOS test results appearing when current device is Android).
- **Fixed OS Version Test Validation Bug**: OS version tests (0.4.1-0.4.5) now correctly validate platform before checking OS version. Each test first confirms the current device matches the platform being tested (e.g., Test 0.4.1 verifies device is Android before checking Android OS version). This prevents false positives where historical logs from different platforms would incorrectly show TRUE. Tests now return "NOT TESTED - Current device is not [platform]" when device doesn't match, ensuring accurate validation.
- **Implemented Master Foundation Test Button with Auto-Expand**: Added "Run All Foundation Tests" button at Rule 0 level that executes all foundation tests in one click. Button automatically expands all test result sections (0.2, 0.3, 0.4) when clicked, displaying all results immediately with color-coded badges (green checkmark for TRUE, red X for FALSE, yellow warning for NOT TESTED). 
- **Implemented Database-Backed Authentication Logging System**: Created persistent authentication log storage with automatic collection from all device authentications. System automatically saves logs to `authenticationLogs` PostgreSQL table capturing browserName, browserVersion, platform, model, make, osVersion, ipAddress, userAgent, and isNewDevice flag. Updated `/api/logs` endpoint to read from database instead of in-memory array, ensuring logs persist across server restarts. All devices going through authentication process automatically generate log entries without manual intervention.
- **Created Device Type Recognition Test Hierarchy**: Implemented Test 0.1 "Device Type Recognition" with 6 sub-tests (0.1.1 iOS, 0.1.2 Android, 0.1.3 Windows, 0.1.4 Linux, 0.1.5 macOS, 0.1.6 Other) that inspect authentication logs and report TRUE/FALSE/NOT TESTED results. Each device test compares detected platform from logs against expected platform type. UI displays individual test results with green checkmarks for TRUE, red X for FALSE, and yellow warning for NOT TESTED.
- Fixed dual camera ID collection and storage bug where enumeratedIds were collected but not persisted to database. Frontend now extracts both `cameraDeviceIds` (truthIds from track.getSettings().deviceId) and `cameraEnumeratedIds` (from enumerateDevices()) as separate arrays and sends them in /api/individual-device/update-capabilities payload. Backend prioritizes these direct arrays, with fallback extraction from cameraCapabilities for backward compatibility. Merging logic preserves historical IDs using Set deduplication.
- Implemented User-Agent Client Hints API to extract real device information from Chrome 90+ browsers. System now captures actual OS version and device model instead of spoofed values from reduced user agents (e.g., real "Android 16" and "SM-F936U1" instead of fake "Android 10" and "K"). Frontend collects high-entropy hints via `navigator.userAgentData.getHighEntropyValues()` and sends them in both authentication and device configuration payloads. Backend `parseUserAgent()` prioritizes Client Hints data with intelligent fallback to regex parsing only for fields not provided by hints. All fallback logic guards against overwriting Client Hints by checking `if (field === "Unknown")` before assignment.
- Implemented Common Name Backfill System with `/api/device-types/backfill-common-names` endpoint to automatically populate user-friendly device names. System maps technical model identifiers (e.g., "SM-F936U1", "iPhone 14,3") to friendly names (e.g., "Galaxy Z Fold 4", "iPhone 14 Pro") using `getCommonName()` function with pattern matching for Samsung, Apple, and Google devices. Fixed `upsertDeviceType()` storage method to properly update `commonName`, `make`, `model`, `browserName`, and `browserVersion` fields on existing records. Admin panel now displays separate "Technical Model" and "Common Name" columns for both device types and device configurations.
- Added Device Diagnostic Dialog that displays before each scan, showing detected platform (Android, iOS, Windows, Linux, or Other) and browser (Chrome, Safari, Firefox, Edge, or Other) with detailed version information. Users must click "Continue to Scan" button to proceed. Implemented using `deviceDetection.ts` helper library with detection logic that parses `navigator.userAgent` and separate `DeviceDiagnosticDialog` component. Applied to all demos in Scan ID II page for troubleshooting device configuration processes.

## System Architecture

### Frontend Architecture

**Frameworks & Libraries**: React 18 with TypeScript and Vite, Wouter for routing, shadcn/ui (New York variant) with Radix UI and Tailwind CSS for UI/UX, and React Query for server state.
**UI/UX**: Mobile-first responsive design, custom color system with light/dark themes, Inter font for UI, Roboto Mono for barcode values, and an elevation system.
**Barcode Scanning**: Utilizes ZXing JavaScript library for multi-format detection and Dynamsoft SDK for proprietary scanning, optimized for sub-2-second camera initialization.
**Key Pages**: Includes a Menu (`/`), proprietary DynamsoftII (`/dynamsoft-ii`) and Dynamsoft 30 (`/dynamsoft-30`) scanners, a multi-use ZXingPDF417 (`/zxing-pdf417`) scanner with Vision API integrations, a Scan ID II (`/scan-id-ii`) menu with camera scanning and secure device authentication (featuring Demo 16 "Card Scan - Android (pdf417)" using pdf417 constraints), and an Admin Panel (`/admin`) for scan history and device tracking.
**PDF417 Confirmation Workflow**: Post-scan review interface with parsed data, image, and telemetry, requiring explicit user actions.
**Camera Configuration System**: Database-driven, storing and reusing optimal camera constraints per device and use case. It employs a dual-storage approach for sanitized device type capabilities and full individual device capabilities for fraud detection. When multiple cameras are detected on Android, the system selects the "Back" camera with the lowest number after the first word in the label (e.g., "Back Camera 0" over "Back Camera 1") for saving to cookies/localStorage; if no "Back" camera is found, defaults to the first camera.
**Device Authentication System**: Encrypted token-based identification (AES-256-CBC + HMAC-SHA256), collects comprehensive device fingerprints, stores data in PostgreSQL, and verifies hardware changes. Device type fingerprints are based on stable platform characteristics (OS version, browser version, hardware specs, camera count) and do NOT include camera capabilities to prevent duplicates when permissions change. Individual devices retain full camera capabilities (including deviceId) for fraud detection.
**User-Agent Client Hints**: Leverages the User-Agent Client Hints API (Chrome 90+) to extract high-entropy device data (platform, platformVersion, model, brands, uaFullVersion) that bypasses Chrome's reduced user agent privacy feature. Frontend collects hints via `navigator.userAgentData.getHighEntropyValues()` and sends them in authentication and device configuration requests. Backend parser prioritizes Client Hints over standard user agent parsing, with intelligent fallback only for fields that remain "Unknown". This ensures real device information (e.g., "Android 16", "SM-F936U1") is captured instead of spoofed values (e.g., "Android 10", "K").
**Camera Capability Sanitization**: The `sanitizeCameraCapabilities` function strips device-specific identifiers before storing to device TYPE records. Removed fields: deviceId (truthId), label, rawSettings, rawCapabilities. **Preserved fields**: enumeratedId (needed for individual device tracking). Individual device records store FULL camera capabilities including both deviceId (truthId from track.getSettings()) and enumeratedId (from enumerateDevices()) for fraud detection and camera identification.
**Camera Configuration Cookies**: Encrypted HTTP-only cookies (`camera_capabilities`, `optimal_constraints`) store camera data for performance, with 7-day expiration, Secure, and SameSite=Strict flags.
**iOS Optimizations**: Features iOS-specific instructions, active autofocus re-triggering, streamlined auto-save workflows, and Vision API fallback for failed PDF417 scans.
**Device-Specific Camera Handling**: Device Type 422 uses DynamSoft Barcode Reader SDK (CaptureVisionRouter + CameraEnhancer + CameraView) to address iOS WebKit issues, while other devices use standard getUserMedia with canvas overlays and ZXing.

### Backend Architecture

**Framework**: Express.js with TypeScript on Node.js.
**API Structure**: RESTful API for OCR, scan records, device tracking, logging, and fraud analysis, with Zod validation.
**Transaction Tracking**: Full lifecycle tracking of scans from initiation to completion, failure, or cancellation.
**Camera Fingerprinting**: Collects detailed camera telemetry (device ID, group ID, capabilities) for fraud detection.
**Fraud Detection System**: Analyzes scans for anomalies using weighted risk scoring across Emulator Detection, Location Verification, User Agent Spoofing, Hardware Anomalies, and Camera Fingerprint Anomalies.

### Data Storage Solutions

**Database**: PostgreSQL via Neon serverless driver with Drizzle ORM.
**Schema Design**: 
- `Scans` table: Comprehensive scan data with telemetry and transaction tracking
- `TrackedDeviceTypes` table: Grouped device configurations by hardware/software fingerprint, now enhanced with make, model, browserName, and browserVersion fields parsed from user agents
- `IndividualDevices` table: Unique physical device tracking with camera fingerprinting
- `Platforms` table: Device type metadata (iOS, Android, Windows, macOS, Linux) including camera discovery strategies, ordering algorithms, WebKit-specific quirks, and platform-specific configuration notes. Browser and browser version information is tracked at the device type level
- `DeviceConfigurations` table: Unique device configurations identified by composite key (make, model, platform, browserVersion, osVersion), with foreign key to Platforms for discovery strategy inheritance and per-device camera optimization overrides
**User Agent Parser**: Server-side parser with dual data source support: (1) Prioritizes User-Agent Client Hints API data when available (Chrome 90+) to extract real device information (platform, osVersion, model, make, browser) that bypasses Chrome's reduced user agent privacy feature; (2) Falls back to regex-based user agent string parsing for unsupported browsers or when Client Hints fields remain "Unknown". Intelligent fallback logic only overwrites fields that weren't successfully parsed from Client Hints. Extracts make (Apple, Samsung, Google, etc.), model (iPhone 14 Pro, Pixel 7, SM-F936U1, etc.), browser info, and OS version with fallback to "Unknown" and needsManualReview flag for unrecognized devices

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