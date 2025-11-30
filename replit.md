# Menu Application with Barcode Scanner

## Overview

This project is a React-based web application providing a comprehensive menu system with robust barcode scanning capabilities. It integrates both proprietary (Dynamsoft) and open-source (ZXing) solutions for real-time camera and image-based scanning of various barcode formats including PDF417, QR codes, and Data Matrix. Key features include driver's license field parsing, ID card text extraction via OpenAI Vision, and payment card data extraction via Gemini Vision. The application is designed to be mobile-first, collects extensive telemetry, and persists data to a PostgreSQL database, aiming for a reliable and secure scanning experience.

## User Preferences

Preferred communication style: Simple, everyday language.

**Terminology**: When user says "Zebra Crossing", they mean **ZXing PDF417** (the open-source driver's license scanner at `/zxing-pdf417`), NOT the multi-format scanner at `/zebra-crossing`.

**CRITICAL**: Do NOT modify the Android WebRTC query collection code without explicit user confirmation.

**CRITICAL Scan Function Implementation**:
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

## System Architecture

### Frontend Architecture

**Frameworks & Libraries**: React 18 with TypeScript and Vite, Wouter for routing, shadcn/ui (New York variant) with Radix UI and Tailwind CSS for UI/UX, and React Query for server state.
**UI/UX**: Mobile-first responsive design, custom color system with light/dark themes, Inter font for UI, Roboto Mono for barcode values, and an elevation system.
**Barcode Scanning**: Utilizes ZXing JavaScript library for multi-format detection and Dynamsoft SDK for proprietary scanning, optimized for sub-2-second camera initialization.
**Key Pages**: Includes a Menu (`/`), proprietary DynamsoftII (`/dynamsoft-ii`) and Dynamsoft 30 (`/dynamsoft-30`) scanners, a multi-use ZXingPDF417 (`/zxing-pdf417`) scanner with Vision API integrations, a Scan ID II (`/scan-id-ii`) menu with camera scanning, secure device authentication, and an Admin Panel (`/admin`) for scan history and device tracking. The Admin Panel is organized into "Scan Records" (Scan History) and "Device Management" (Individual Devices, Device Types, Platforms, Device Configurations, Fraud Detection, Testing).
**PDF417 Confirmation Workflow**: Post-scan review interface with parsed data, image, and telemetry, requiring explicit user actions.
**Camera Configuration System**: Database-driven, storing and reusing optimal camera constraints per device and use case. Employs a dual-storage approach for sanitized device type capabilities and full individual device capabilities for fraud detection.
**Device Authentication System**: Encrypted token-based identification, collects comprehensive device fingerprints, stores data in PostgreSQL, and verifies hardware changes. Device type fingerprints are based on stable platform characteristics and do NOT include camera capabilities. Individual devices retain full camera capabilities for fraud detection.
**iOS Duplicate Device Prevention**: Uses a two-tier fingerprint approach: a Stable Fingerprint Hash (permission-free components) and a full Device Fingerprint Hash (including camera device IDs). Lookup prioritizes the stable fingerprint. Database-level UNIQUE constraints prevent duplicates during concurrent requests.
**User-Agent Client Hints**: Leverages the User-Agent Client Hints API (Chrome 90+) to extract high-entropy device data. Frontend collects hints and sends them in authentication and device configuration requests. Backend parser prioritizes Client Hints over standard user agent parsing.
**Android Camera Handling**: Requests permission for both front and back cameras before `enumerateDevices()`. On Android, `enumerateDevices()` only returns cameras for which permission has been granted. Android logical cameras (API 28+) limit `enumerateDevices()` to 2 logical cameras (1 front, 1 back) even with multiple physical lenses.
**Camera Feed Validation**: Android camera discovery includes frame-based validation to filter out black, frozen, or otherwise invalid camera feeds. Cameras failing validation are marked "rejected" and excluded from device configuration but preserved for debugging.
**Camera Capability Sanitization**: `sanitizeCameraCapabilities` strips device-specific identifiers (`deviceId`, `label`, `rawSettings`, `rawCapabilities`) before storing to device TYPE records, while preserving `enumeratedId`. Individual device records store FULL camera capabilities.
**Camera Configuration Cookies**: Client-readable cookies (`pdf417Caps`, `pdf417Constraints`) store raw camera data for the SELECTED camera only, matching database `rawCapabilities` and `rawSettings`.
**iOS Optimizations**: Features iOS-specific instructions, active autofocus re-triggering, streamlined auto-save workflows, and Vision API fallback for failed PDF417 scans.
**Device-Specific Camera Handling**: Device Type 422 uses DynamSoft Barcode Reader SDK for iOS WebKit issues; other devices use standard `getUserMedia` with canvas overlays and ZXing.
**Torch Management**: Torch is DISABLED for Dynamsoft mode to prevent `applyConstraints` errors. Only enabled for ZXing mode.
**Canvas Scan Region**: 1080x360 (25% of 1080x1920 frame) for both ZXing and Dynamsoft.
**ImageCapture API Photo Capabilities**: 
- **Safari/iOS**: Does NOT support ImageCapture API - photo resolution fields will always be NULL/N/A for iOS devices
- **Chrome/Android**: Full support for ImageCapture API via `getPhotoCapabilities()` - can collect photo resolution data (width, height, aspect ratio)
- **Photo Data Storage**: `device_cameras` table stores `photo_width_min/max`, `photo_height_min/max`, `photo_aspect_ratio`, `raw_photo_capabilities` columns
- **Admin Panel**: Camera Resolution Details section shows side-by-side comparison of Video Stream vs Photo Capture resolution, with Safari-specific message for unavailable data

### Backend Architecture

**Framework**: Express.js with TypeScript on Node.js.
**API Structure**: RESTful API for OCR, scan records, device tracking, logging, and fraud analysis, with Zod validation.
**Transaction Tracking**: Full lifecycle tracking of scans.
**Camera Fingerprinting**: Collects detailed camera telemetry for fraud detection.
**Fraud Detection System**: Analyzes scans for anomalies using weighted risk scoring across Emulator Detection, Location Verification, User Agent Spoofing, Hardware Anomalies, and Camera Fingerprint Anomalies.

### Data Storage Solutions

**Database**: PostgreSQL via Neon serverless driver with Drizzle ORM.
**Schema Design**: Includes `Scans`, `TrackedDeviceTypes`, `IndividualDevices`, `IndividualDevicesHistory`, `Platforms`, `DeviceConfigurations`, `AuthenticationLogs`, and six normalized device capability tables (`DeviceWebgl`, `DeviceScreen`, `DeviceBattery`, `DeviceNavigator`, `DeviceWindow`, `DeviceCameras`). These normalized tables store current device state with foreign keys to `IndividualDevices`. Platforms and device types are automatically created during device authentication.
**Device History Tracking**: The `IndividualDevicesHistory` table automatically records complete snapshots of device state (creation, updates, deletions) including operation type, changed fields, reason, and full data snapshot, enabling comprehensive audit trails and fraud detection.
**Platform Definition**: A platform is defined as the unique combination of Browser Type + Browser Version + Device Type + Device Model + OS Version (e.g., "Safari 16.3 on iPhone 14 Pro mobile running iOS 17.1"), creating a unique platform record.
**User Agent Parser**: Server-side parser prioritizes User-Agent Client Hints API data, falling back to regex-based parsing.
**Operating System Classification**: Distinguishes between Operating System (user-facing), OS Kernel (underlying core), and CPU Architecture (processor type) for precise classification across all relevant tables.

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