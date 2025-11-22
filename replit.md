# Menu Application with Barcode Scanner

## Overview

This project is a React-based web application featuring a versatile menu system with both proprietary (Dynamsoft II) and open-source (ZXing) barcode scanning options. It supports real-time camera scanning and image uploads for various barcode formats, including PDF417, QR codes, and Data Matrix. The application integrates advanced features like driver's license field parsing, ID card text extraction (OpenAI Vision), and payment card data extraction (Gemini Vision). It collects comprehensive telemetry, persists data to a PostgreSQL database, and aims to be a robust, mobile-first scanning solution.

## User Preferences

Preferred communication style: Simple, everyday language.

**Terminology**: When user says "Zebra Crossing", they mean **ZXing PDF417** (the open-source driver's license scanner at `/zxing-pdf417`), NOT the multi-format scanner at `/zebra-crossing`.

## Recent Changes

**2025-11-22**: Fixed dual camera ID collection and storage bug where enumeratedIds were collected but not persisted to database. Frontend now extracts both `cameraDeviceIds` (truthIds from track.getSettings().deviceId) and `cameraEnumeratedIds` (from enumerateDevices()) as separate arrays and sends them in /api/individual-device/update-capabilities payload. Backend prioritizes these direct arrays, with fallback extraction from cameraCapabilities for backward compatibility. Merging logic preserves historical IDs using Set deduplication.

## System Architecture

### Frontend Architecture

**Frameworks & Libraries**: React 18 with TypeScript and Vite, Wouter for routing, shadcn/ui (New York variant) with Radix UI and Tailwind CSS for UI/UX, and React Query for server state.
**UI/UX**: Mobile-first responsive design, custom color system with light/dark themes, Inter font for UI, Roboto Mono for barcode values, and an elevation system.
**Barcode Scanning**: Utilizes ZXing JavaScript library for multi-format detection and Dynamsoft SDK for proprietary scanning, optimized for sub-2-second camera initialization.
**Key Pages**: Includes a Menu (`/`), proprietary DynamsoftII (`/dynamsoft-ii`) and Dynamsoft 30 (`/dynamsoft-30`) scanners, a multi-use ZXingPDF417 (`/zxing-pdf417`) scanner with Vision API integrations, a Scan ID II (`/scan-id-ii`) menu with camera scanning and secure device authentication (featuring Demo 16 "Card Scan - Android (pdf417)" using pdf417 constraints), and an Admin Panel (`/admin`) for scan history and device tracking.
**PDF417 Confirmation Workflow**: Post-scan review interface with parsed data, image, and telemetry, requiring explicit user actions.
**Camera Configuration System**: Database-driven, storing and reusing optimal camera constraints per device and use case. It employs a dual-storage approach for sanitized device type capabilities and full individual device capabilities for fraud detection. When multiple cameras are detected on Android, the system selects the "Back" camera with the lowest number after the first word in the label (e.g., "Back Camera 0" over "Back Camera 1") for saving to cookies/localStorage; if no "Back" camera is found, defaults to the first camera.
**Device Authentication System**: Encrypted token-based identification (AES-256-CBC + HMAC-SHA256), collects comprehensive device fingerprints, stores data in PostgreSQL, and verifies hardware changes. Device type fingerprints are based on stable platform characteristics (OS version, browser version, hardware specs, camera count) and do NOT include camera capabilities to prevent duplicates when permissions change. Individual devices retain full camera capabilities (including deviceId) for fraud detection.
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
- `Platforms` table: Operating system platform metadata including camera discovery strategies, ordering algorithms, WebKit-specific quirks, platform-specific configuration notes, and OS version coverage (iOS 15.0+, Android 11.0+, Windows 10+, macOS 11.0+, Linux)
- `DeviceConfigurations` table: Unique device configurations identified by composite key (make, model, platform, browserVersion, osVersion), with foreign key to Platforms for discovery strategy inheritance and per-device camera optimization overrides
**User Agent Parser**: Server-side parser extracts make (Apple, Samsung, Google, etc.), model (iPhone 14 Pro, Pixel 7, etc.), browser info, and OS version from user agent strings with fallback to "Unknown" and needsManualReview flag for unrecognized devices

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