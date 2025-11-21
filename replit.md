# Menu Application with Barcode Scanner

## Overview

This project is a React-based web application providing a versatile menu system with multiple barcode scanning options, including proprietary (Dynamsoft II) and open-source (ZXing) solutions. It supports real-time camera scanning and image uploads for various barcode formats like PDF417, QR codes, and Data Matrix. The application integrates advanced features such as driver's license field parsing, ID card text extraction (OpenAI Vision), and payment card data extraction (Gemini Vision). It collects comprehensive telemetry and persists data to a PostgreSQL database, aiming to deliver a robust, mobile-first scanning solution with a focus on utility and user experience.

## Recent Changes

### Device Token Cookie Persistence Fix (November 20, 2025)
Fixed issue where Device Configuration was re-triggering on every page load:
- **Root Cause**: Frontend was setting `device_token` cookie via JavaScript, which didn't persist properly in Chrome
- **Solution**: Backend now sets `device_token` as HTTP-only cookie with proper attributes (httpOnly, secure in production, SameSite=Strict, 7-day maxAge)
- **Frontend Update**: Removed redundant JavaScript cookie-setting code; frontend now relies on backend-set HTTP-only cookie
- **Auth Check**: Updated frontend auth check to call `/api/device/verify` API instead of checking `document.cookie` (HTTP-only cookies can't be read by JavaScript)
- **Result**: Device authentication now persists correctly across page navigations and browser sessions

### Card Scan - Android Autofocus Fix (November 21, 2025)
Fixed critical autofocus issues to match HTML reference demo behavior:
- **deviceId Lock**: Now locks to specific camera deviceId from `pdf417Caps` cookie, ensuring we use the exact camera configured during Device Configuration
- **Capability-Based Focus**: Only applies `focusMode: 'continuous'` when cookie confirms camera support (matches HTML reference)
- **Cookie-First Approach**: getUserMedia constraints built from cookie data (deviceId, width, height, frameRate, focusMode) before stream initialization
- **Android Enhancements**: Post-stream constraints only apply torch and zoom (if supported), never override focusMode from cookies
- **Removed Hardcoded Focus**: Eliminated hardcoded `focusMode: 'continuous'` that was forcing unsupported cameras into over-constrained state
- **Result**: Continuous autofocus now engages reliably when supported, matching HTML demo performance

### Card Scan - Android Frame Stability & Countdown (November 21, 2025)
Implemented HTML reference-based PDF417 scanner with stability detection and timeout:
- **Frame Stability Detection**: Orange scan box turns green after 1000ms of sustained stability (500ms settle + 500ms hold)
- **10-Second Countdown Timer**: Large countdown displayed above scan region, auto-closes scanner after timeout
- **Smaller Scan Region**: 30% height box (yTopFrac: 0.35, yBottomFrac: 0.6024) optimized for PDF417 barcode position
- **Timeout Message**: "No Barcode Detected. Ending Scan…" appears when timer expires, auto-closes after 2 seconds
- **ZXing PDF417 Decoding**: Scans PDF417 barcodes with frame stability gating for better accuracy
- **Clean Exit**: Scanning stops immediately when countdown expires, prevents late decode errors
- **Dialog Accessibility**: Fixed DialogContent missing DialogTitle/DialogDescription warnings with sr-only elements

### Auto-Triggered Device Configuration No-Reload Fix (November 20, 2025)
Fixed jarring page reload behavior when Device Configuration auto-triggers on first visit:
- **Auto-triggered flow**: No page reload after configuration - seamless transition to authenticated UI
- **Manual flow**: Still reloads to ensure clean state when user clicks "Device Configuration" card
- **Implementation**: `wasAutoTriggered` flag differentiates flows; auto uses React Query cache invalidation instead of reload
- **Result**: Smoother first-time user experience without sacrificing manual configuration reliability

### IP Geolocation Feature (November 20, 2025)
Added automatic IP geolocation to display city and state for device IP addresses in the admin dashboard:
- **Backend**: Created geolocation service using ipinfo.io free API (1000 requests/day limit)
- **Private IP filtering**: Comprehensive detection for RFC1918, IPv6 unique-local, link-local addresses to avoid wasting API quota
- **Data preservation**: Only updates location fields when successfully fetched; preserves existing data on API failures
- **UI**: Displays "City, State" below IP address in Individual Devices table when geolocation data available
- **Schema**: Added ipCity, ipRegion, ipCountry fields to individualDevices table
- **Note**: Geolocation fetched during device authentication; existing devices will get location data on next authentication

### Individual Devices Table Column Update (November 20, 2025)
Updated Admin Panel Individual Devices table to prioritize network tracking over historical metadata:
- **Removed columns**: "First Seen" (date device was first tracked) and "Scan Count" (number of scans from device)
- **Added column**: "Last IP Address" (displays current/presenting IP address for each device)
- Note: First Seen and Scan Count data remain accessible in the "View Details" dialog for each device

### OS Version Display Fix (November 20, 2025)
Fixed OS Version display in Admin Panel Individual Device "View Details" dialog. Previously showed raw/null data; now correctly parses user agent strings using `extractOsVersion` function to display human-readable OS versions (e.g., "iOS 17.2", "Windows 10", "Android 13", "Linux"). This ensures consistency across all device information displays: individual device table, view details dialog, and Scan ID II registered device panel.

### Device Type Fingerprint Fix (November 19, 2025)
Fixed critical issue where devices were showing "Unknown" labels and failing to link to device types. Root causes addressed:
1. **Frontend**: Added `userAgent` to `individualFingerprint` during authentication (scan-id-ii.tsx line 225) to enable device type detection
2. **Fingerprint Update Flow**: Frontend sends recalculated `deviceTypeFingerprintHash` (with camera capabilities) to `/api/individual-device/update-capabilities` endpoint; backend accepts and uses it for linking
3. **Re-Authentication Preservation**: Authentication endpoint preserves existing `deviceTypeFingerprintHash` for returning devices instead of recalculating it, preventing unlinking on re-auth

Result: Devices now properly link to device types with correct labels (iOS, Android, Windows, Linux, macOS) instead of "Unknown". Linking persists across re-authentication sessions.

## User Preferences

Preferred communication style: Simple, everyday language.

**Terminology**: When user says "Zebra Crossing", they mean **ZXing PDF417** (the open-source driver's license scanner at `/zxing-pdf417`), NOT the multi-format scanner at `/zebra-crossing`.

## System Architecture

### Frontend Architecture

**Frameworks & Libraries**: React 18 with TypeScript and Vite, Wouter for routing, shadcn/ui (New York variant) with Radix UI and Tailwind CSS for UI/UX, and React Query for server state.
**UI/UX**: Mobile-first responsive design, custom color system with light/dark themes, Inter font for UI, Roboto Mono for barcode values, and an elevation system.
**Barcode Scanning**: Utilizes ZXing JavaScript library for multi-format detection and Dynamsoft SDK for proprietary scanning. Optimized for sub-2-second camera initialization.
**Key Pages**:
- **Menu** (`/`): Landing page for scanner selection with QR code for mobile access.
- **DynamsoftII** (`/dynamsoft-ii`): Proprietary PDF417 driver's license scanner with automatic field parsing.
- **Dynamsoft 30** (`/dynamsoft-30`): Advanced multi-format barcode scanner with continuous scanning, deduplication, and database persistence.
- **ZXingPDF417** (`/zxing-pdf417` - "Scan ID or Card"): Multi-use-case scanner supporting PDF417 barcode parsing (with AAMVA fields), ID card text extraction via OpenAI GPT-4o Vision API, and payment card data extraction via Gemini Vision API. Includes a two-step example workflow for driver's licenses and comprehensive telemetry collection.
- **Scan ID II** (`/scan-id-ii`): Menu page with options for camera scanning, image upload, device authentication, and help. Features include:
  - Camera scanner at `/scan-id-ii/scan` with Dynamsoft II architecture
  - Device Configuration system with encrypted token-based authentication (AES-256-CBC + HMAC-SHA256)
  - Secure cookie storage for device identification (7-day expiration)
  - Automatic device fingerprint collection and verification
  - Device information display showing device type, platform/OS version, and device ID for registered devices
- **Admin Panel** (`/admin`): Provides interfaces for Scan History (with fraud detection details), Device Tracking, Individual Device details (including hardware capabilities and camera configurations), and Fraud Detection analysis.
**PDF417 Confirmation Workflow**: Post-scan review interface with parsed data, captured image, and telemetry preview, requiring explicit "Save & Continue" or "Discard" actions.
**Camera Configuration System**: Database-driven, stores and reuses optimal camera constraints per device and use case. Uses a dual-storage approach with complete sanitization:
  - **Device Types**: Store sanitized camera capabilities (deviceId removed, label and all other features retained) AND sanitized optimal constraints (deviceId removed from all constraint objects) for device type fingerprinting, ensuring devices with different camera hardware are treated as distinct types
  - **Individual Devices**: Store full camera capabilities (including deviceId) AND full optimal constraints (including deviceId references) for unique device tracking and fraud detection
**Device Authentication System**: Implements encrypted token-based device identification using AES-256-CBC encryption with SESSION_SECRET. Collects comprehensive device fingerprints (WebGL info, camera IDs, hardware specs), stores device data in PostgreSQL, generates secure tokens saved as HTTP-only cookies with 7-day expiration, and verifies device data on subsequent authentications to detect hardware changes. Device type fingerprints include sanitized camera capabilities to differentiate device types by their hardware features, while individual devices retain full camera information including deviceId for security tracking.
**Camera Configuration Cookies**: Upon device configuration, the system creates two encrypted HTTP-only cookies (`camera_capabilities` and `optimal_constraints`) using AES-256-CBC + HMAC-SHA256 encryption. These cookies store camera capabilities and optimal constraints for faster access without backend roundtrips, reducing API calls and improving camera initialization performance. Cookies have 7-day expiration matching the device token and include Secure and SameSite=Strict flags for security.
**iOS Optimizations**: Includes iOS-specific instructions, active autofocus re-triggering, streamlined auto-save workflows for success/failure with visual overlays, and Vision API fallback for failed PDF417 scans. 
**Device-Specific Camera Handling**: Device Type 422 uses DynamSoft Barcode Reader SDK (complete Dynamsoft II architecture: CaptureVisionRouter + CameraEnhancer + CameraView) to work around iOS WebKit compositor black screen bug. The router automatically decodes barcodes via continuous scanning with result callbacks. All other devices use standard getUserMedia flow with canvas overlays and ZXing library. The system conditionally renders appropriate UI elements (CameraView container for 422, video element for others) and handles initialization, barcode detection, cleanup, and resource disposal per device type.

### Backend Architecture

**Framework**: Express.js with TypeScript on Node.js.
**API Structure**: RESTful API for OCR, scan records, device tracking, logging, and fraud analysis, with Zod validation.
**Transaction Tracking**: Full lifecycle tracking of scans from initiation to completion, failure, or cancellation, enabling abandonment analysis.
**Camera Fingerprinting**: Collects detailed camera telemetry (device ID, group ID, capabilities) stored in `cameraFingerprints` for fraud detection, handling platform-specific behaviors (e.g., iOS Safari). Device fingerprinting uses stable `deviceId` values.
**Performance Optimization**: `getRecentScans()` method excludes large data fields to prevent response limit errors.
**Fraud Detection System**: Analyzes scans for anomalies using weighted risk scoring across categories like Emulator Detection, Location Verification, User Agent Spoofing, Hardware Anomalies, and Camera Fingerprint Anomalies. Flags high-risk scans while minimizing false positives.

### Data Storage Solutions

**Database**: PostgreSQL via Neon serverless driver with Drizzle ORM.
**Schema Design**:
- **Scans Table**: Stores comprehensive scan data including raw text, parsed fields, OCR results, and various telemetry (device, camera, motion, location, network, image metrics).
- **DeviceInfo Table**: Tracks unique devices by user agent, including type, platform, instructional text, and access metadata.

## External Dependencies

### Third-Party Services

- **Dynamsoft SDK**: Proprietary library for advanced barcode scanning.
- **Neon Database**: Serverless PostgreSQL provider.
- **OpenAI GPT-4o Vision API**: Used for ID card text extraction.
- **Gemini Vision API**: Used for payment card information extraction.

### Key NPM Packages

- **Barcode Scanning**: `@zxing/library`, `@zxing/browser`.
- **Database**: `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`.
- **UI & Styling**: `@radix-ui/*`, `tailwindcss`, `shadcn/ui`.
- **State Management**: `@tanstack/react-query`.
- **Routing**: `wouter`.