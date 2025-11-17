# Menu Application with Barcode Scanner

## Overview

A React-based web application providing a menu system with multiple barcode scanning options, including proprietary (Dynamsoft II) and open-source (ZXing) solutions. The application supports real-time camera scanning and image uploads for various barcode formats, including PDF417, QR codes, Data Matrix, and linear barcodes. It integrates advanced features like driver's license field parsing, ID card text extraction (OpenAI Vision), and payment card data extraction (Gemini Vision), all while collecting comprehensive telemetry and persisting data to a PostgreSQL database. The project aims to deliver a robust, mobile-first scanning solution with a focus on utility and user experience.

## User Preferences

Preferred communication style: Simple, everyday language.

**Terminology**: When user says "Zebra Crossing", they mean **ZXing PDF417** (the open-source driver's license scanner at `/zxing-pdf417`), NOT the multi-format scanner at `/zebra-crossing`.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript and Vite.
**Routing**: Wouter for lightweight client-side routing, defining main pages for menu, Dynamsoft II scanner, and ZXing PDF417 scanner.
**UI/UX**: shadcn/ui (New York variant) with Radix UI and Tailwind CSS. Employs a mobile-first responsive design, custom color system with light/dark themes, Inter font for UI, Roboto Mono for barcode values, and a subtle elevation system.
**State Management**: React Query for server state, local component state for UI, and custom toast notifications.
**Barcode Scanning**: Utilizes ZXing JavaScript library (`@zxing/library`, `@zxing/browser`) for multi-format barcode detection (QR, PDF417, Data Matrix, etc.) from camera feeds or uploaded images. Includes robust resource management and device selection/torch control. Dynamsoft SDK is used for the proprietary Dynamsoft II scanner.
**Key Pages**:
-   **Menu**: Landing page for scanner selection with three scanner options displayed in a responsive grid.
-   **DynamsoftII** (`/dynamsoft-ii`): Proprietary PDF417 driver's license scanner with automatic field parsing, image upload, and error handling.
-   **Dynamsoft 30** (`/dynamsoft-30`): Advanced barcode scanner using Dynamsoft Foundational API (v11.2.4000) with transparent canvas strategy (iOS ID #273). Features continuous scanning with event callbacks, multi-format barcode detection (QR, PDF417, Data Matrix, linear barcodes), scan deduplication, database persistence, sound toggle, and proper resource cleanup. Implements CameraView/CameraEnhancer/CaptureVisionRouter pattern with transparent background styling for iOS compatibility.
-   **ZXingPDF417** (`/zxing-pdf417` - "Scan ID or Card"): Multi-use-case scanner with 3-second autofocus, supporting:
    1.  **PDF417 Barcode**: Driver's license back scanning with AAMVA field parsing and automatic retry logic. **Two-Step Example Workflow**: When camera starts, displays example Texas DL image inside green scan region with "OK - Start Scanning" button overlay. After clicking OK, normal 5-retry scanning begins with automatic field parsing.
    2.  **ID Card Text**: Displays captured image with green checkmark immediately, processes OCR extraction in background using OpenAI GPT-4o Vision API, and auto-saves to database upon completion.
    3.  **Payment Card**: Extracts card data using Gemini Vision API.
    Features include camera configuration, fullscreen view, sound feedback, historical scans, and comprehensive telemetry collection (device, motion, location, network, image metrics) persisted to PostgreSQL.
-   **Admin Panel** (`/admin`): Comprehensive administrative interface with four main tabs:
    -   **Scan History**: Browse, search, and view all scans with detailed tabs (Parsed Fields, Raw Data, Image, Telemetry, Fraud Detection). Device column displays platform badge and extracted OS version (e.g., "iOS 17.2.1", "Android 13"). Fraud Detection tab shows device information (manufacturer, model, OS, browser), risk assessment with color-coded scores (0-100), anomaly flags with severity levels, and device fingerprint.
    -   **Device Tracking**: Monitor unique devices with table columns for Device Type, Platform, OS Version (extracted from user agent), Access Count, First Seen, Last Seen, and custom Instructions. OS version serves as a distinguishing element to identify different device versions (e.g., "iOS 17.2.1" vs "iOS 18.0").
    -   **Individual Devices**: Track unique physical devices with detailed metadata and camera configurations. Each row shows fingerprint hash, device type, camera count, IP addresses, scan count, risk score, and first/last seen timestamps. "View Details" button opens comprehensive dialog displaying:
        - **Device Identification**: User agent, device type, platform, OS version, camera count, presenting IP (current IP address)
        - **Device Fingerprint & Tracking**: Full fingerprint hash, device type ID, risk score, scan count, first/last seen
        - **Hardware Capabilities**: Complete device type fingerprint (CPU cores, RAM, touch points, screen resolution, WebGL renderer)
        - **Camera Unique Identifiers**: Individual camera device IDs and group IDs for each camera
        - **Camera Capabilities**: Device type camera capabilities (resolution ranges, focus modes, facing modes)
        - **IP Addresses**: All IP addresses seen from this device (historical)
    -   **Fraud Detection**: Displays fraud analysis for all scans with summary stats, risk scoring (weighted categories with caps), color-coded badges, detailed anomaly flags, and device fingerprint grouping.
    
**PDF417 Confirmation Workflow**: After successful barcode decode, displays a tabbed review interface with:
- **Parsed Data Tab**: Shows extracted driver's license fields for verification
- **Captured Image Tab**: Displays the captured photo with quality metrics
- **Device Data Tab**: Preview of all telemetry data being saved (device info, scan metadata, camera settings, orientation, GPS, network info, image metrics)
Users must explicitly choose "Save & Continue" to persist to database or "Discard" to reject the scan.

**Camera Configuration System**: Database-driven approach where optimal camera constraints are discovered on first use, stored in PostgreSQL, and automatically reused on subsequent sessions. Scanner fetches device config from `/api/devices/:userAgent` and uses stored constraints for the selected use case (PDF417, OCR-ID, or OCR-Card), including resolution, aspect ratio, and advanced settings (focusMode, exposureMode). Falls back to platform-based defaults for new devices. Admin interface allows viewing and editing device-specific configurations.

**iOS Optimizations**:
- **iOS-Specific Instructions**: When scanning PDF417 barcodes on iOS devices, displays custom overlay text "Hold barcode close to frame and slowly move backwards" to help users compensate for iOS's lack of continuous autofocus.
- **Active Autofocus Re-triggering**: Since iOS only supports `single-shot` autofocus (not continuous), the scanner actively re-triggers autofocus before each capture attempt by re-applying focus constraints and waiting 500ms for focus to engage. This ensures sharp focus for each capture, unlike Android which has continuous autofocus running constantly.
- **Auto-Save with Success Overlay**: On successful PDF417 barcode scan on iOS, the app automatically saves to the database and displays a simplified success screen showing the captured image with a green checkmark overlay and an "OK" button to dismiss. This streamlined workflow skips the manual confirmation step used on other platforms.
- **Auto-Save Failed Scans with Red X Overlay**: When PDF417 barcode scanning ultimately fails on iOS (after 5 attempts and Vision API fallback), the last captured image is saved to the database and a red X overlay is displayed on a black viewfinder-style background with a "Try Again" button, allowing users to retry while preserving the failed attempt for review.
- **Vision API Fallback**: After 5 failed PDF417 barcode decode attempts on iOS, automatically switches to OpenAI GPT-4o Vision API with a specialized barcode extraction prompt. Provides seamless fallback for challenging iOS scanning scenarios. Logs cost tracking (~$0.01 per fallback).
- **Device-Specific Transparent Canvas (iOS ID #273)**: Implements device fingerprint detection system that identifies individual devices by SHA-256 hash (computed from userAgent, GPU renderer, hardware cores, touch points, camera IDs). When scanner detects device with `individualDeviceId === 273`, automatically applies transparent canvas background instead of black, optimizing scanner visibility for that specific device. Fingerprint generation mirrors backend logic using Web Crypto API and `/api/current-device` endpoint lookup.

### Backend Architecture

**Framework**: Express.js with TypeScript on Node.js.
**Server Setup**: HTTP server with JSON parsing, logging middleware, and development tooling.
**Storage Interface**: PostgreSQL via Drizzle ORM for type-safe CRUD operations, storing scan data and telemetry.
**API Structure**: RESTful API endpoints under `/api` for OCR (ID card, payment card), scan record creation/retrieval, device tracking, remote logging, and fraud analysis. Zod validation is used for API requests.
**Transaction Tracking**: Full lifecycle tracking from scan initiation through completion or cancellation. When camera starts, POST to `/api/scans/initiate` creates initial record with status='initiated'. Upon scan completion/failure/cancellation, PATCH to `/api/scans/:scanId` updates the record with full telemetry and final status. Transaction statuses: 'initiated', 'completed', 'failed', 'cancelled'. This enables accurate session tracking and abandonment analysis.
**Camera Fingerprinting**: Enhanced device fingerprinting collects detailed camera telemetry for all cameras on device. For each camera, collects `deviceId`, `groupId`, `label`, `kind`, `capabilities` (facingMode, resolution ranges, focus modes), and `settings` (actual values during use). Data stored in `cameraFingerprints` JSONB field and used for fraud detection. System handles platform-specific behavior (iOS Safari intentionally redacts groupId and often returns empty capabilities - not flagged as fraud).
**Performance Optimization**: The `getRecentScans()` method excludes `imageDataUrl` and other large text fields when fetching scan lists to prevent 64MB response limit errors. Full data available via `/api/scans/:scanId`. Camera fingerprints are included in list view for fraud detection analysis.
**Fraud Detection System**: Analyzes scans for anomalies using weighted risk scoring (0-100 scale) with five categories: Emulator Detection (max 50 pts - battery patterns, touch support), Location Verification (max 30 pts - GPS/IP geolocation mismatch), User Agent Spoofing (max 50 pts - platform/GPU inconsistencies), Hardware Anomalies (max 25 pts - missing sensors/APIs), and Camera Fingerprint Anomalies (max 20 pts - duplicate deviceIds, inconsistent capabilities). System generates device fingerprints from 40+ telemetry fields including camera data and flags high-risk scans (score >50) while minimizing false positives through category caps, evidence-based rules, and platform-specific exemptions (e.g., iOS Safari camera behavior). Admin panel displays suspicious scans, risk scores, anomaly flags, and device fingerprint grouping via `/admin` Fraud Detection tab.

### Data Storage Solutions

**Database**: PostgreSQL via Neon serverless driver with Drizzle ORM. Stores all scan data and telemetry.
**Schema Design**:
-   **Scans Table**: Comprehensive fields for scan data (`rawText`, `parsedFields`, `ocrText`, `cardData`), device telemetry (user agent, screen info), camera telemetry (resolution, facing, autofocus duration), motion telemetry (orientation, stability), location telemetry (GPS, IP geolocation), network telemetry, and scan metrics (retry attempts, duration, image size).
-   **DeviceInfo Table**: Tracks unique devices by user agent, including `deviceType`, `platform`, `instructionText`, `firstSeen`, `lastSeen`, and `accessCount`. Used for analytics and device-specific instructions.

## External Dependencies

### Third-Party Services

-   **ZXing Barcode Reader Library**: `@zxing/library` and `@zxing/browser` for multi-format barcode detection and camera integration.
-   **Dynamsoft SDK**: Proprietary SDK for advanced PDF417 scanning and parsing.
-   **Neon Database**: Serverless PostgreSQL provider for data persistence.
-   **OpenAI GPT-4o Vision API**: Integrated via Replit AI Integrations for ID card text extraction.
-   **Gemini Vision API**: Integrated via Replit AI Integrations for payment card information extraction.

### Key NPM Packages

-   **UI & Styling**: `@radix-ui/*`, `tailwindcss`, `class-variance-authority`, `lucide-react`.
-   **Data & State**: `@tanstack/react-query`, `react-hook-form`, `@hookform/resolvers`, `zod`, `drizzle-zod`.
-   **Database**: `drizzle-orm`, `drizzle-kit`, `@neondatabase/serverless`.
-   **Development**: `vite`, `@vitejs/plugin-react`, `tsx`, `esbuild`.
-   **Barcode Scanning**: `@zxing/library`, `@zxing/browser`.
-   **QR Code Generation**: `qrcode`.
-   **Utilities**: `date-fns`, `wouter`, `nanoid`, `clsx`, `tailwind-merge`.