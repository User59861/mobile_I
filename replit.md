# Menu Application with Barcode Scanner

## Overview

A React-based web application featuring a menu system with four barcode scanning options: Dynamsoft II (proprietary driver's license scanner), ZXing PDF417 (open-source driver's license scanner), ZXing Crossing (ZXing library scanner), and ZXing Browser (advanced scanner features). The scanners support real-time camera scanning and image upload for multiple formats including PDF417, QR codes, Data Matrix, and linear barcodes. Built with React, TypeScript, Dynamsoft SDK, ZXing library, and shadcn/ui components.

## User Preferences

Preferred communication style: Simple, everyday language.

**Terminology**: When user says "Zebra Crossing", they mean **ZXing PDF417** (the open-source driver's license scanner at `/zxing-pdf417`), NOT the multi-format scanner at `/zebra-crossing`.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript using Vite as the build tool and development server.

**Routing**: Wouter for lightweight client-side routing with main pages:
- `/` - Menu page with two scanner options: Dynamsoft II and Scan ID or Card
- `/dynamsoft-ii` - Dynamsoft II - Proprietary driver's license PDF417 scanner with field parsing
- `/zxing-pdf417` - Scan ID or Card - Multi-use-case scanner with 3-second autofocus and three processing modes:
  1. PDF417 Barcode (driver's license back using ZXing)
  2. ID Card Text (ID card front using OpenAI Vision)
  3. Payment Card (credit/debit card using Gemini Vision)

**UI Component Library**: shadcn/ui (New York variant) built on Radix UI primitives with Tailwind CSS for styling. Uses a comprehensive set of accessible, customizable components including buttons, cards, dialogs, toasts, and form elements.

**Design System**: 
- Material Design principles optimized for utility applications
- Mobile-first responsive design with consistent spacing units (4, 6, 8, 12)
- Custom color system supporting light and dark themes via CSS variables
- Typography using Inter for UI text and Roboto Mono for barcode values
- Elevation system with subtle shadows and borders for depth

**State Management**: React Query (TanStack Query) for server state with local component state for UI interactions. Toast notifications for user feedback via custom hook-based system.

**Barcode Scanning**: ZXing JavaScript library (`@zxing/library` and `@zxing/browser`) for reliable barcode detection:
- **SDK**: BrowserMultiFormatReader and BrowserQRCodeReader with configured decode hints
- **Supported Formats**: QR Code, PDF417, Data Matrix, Aztec, Code 128/39, EAN-13/8, UPC-A/E
- **Mobile Compatibility**: Video element configured with playsInline, autoPlay, muted for iOS Safari
- **Resource Management**: Comprehensive cleanup via:
  - controls.stop() for continuous scanning
  - codeReader.reset() to release ZXing resources
  - Manual MediaStream track stopping
  - Video srcObject clearing
  - Abort flag for pending single-shot promises
- **Real-time camera scanning**: Direct video device decoding with continuous frame analysis
- **Single-shot scanning**: decodeOnceFromVideoDevice for one-time capture
- **Image file upload**: Single image decoding from uploaded files via decodeFromImageUrl
- **Device selection**: listVideoInputDevices() for camera enumeration
- **Torch control**: switchTorch() for flash toggle (device-dependent)
- **Result Handling**: Duplicate filtering, timestamp tracking, toast notifications

**Key Pages**:
- `Menu`: Landing page with two scanner cards (Dynamsoft II, Scan ID or Card)
- `DynamsoftII` (route: `/dynamsoft-ii`): Proprietary driver's license scanner optimized for PDF417 barcodes
  - CameraView, CameraEnhancer, and CaptureVisionRouter from Dynamsoft SDK
  - Automatic parsing of AAMVA driver's license fields (Name, DOB, Address, License #, etc.)
  - Zonal scan vs Full image modes
  - Sound feedback on detection
  - Duplicate result filtering with 2-second window
  - Image upload support for offline scanning
  - Page-specific QR code for mobile access
  - Retry logic and error handling for camera initialization
- `ZXingPDF417` (route: `/zxing-pdf417`): **Scan ID or Card** - Multi-use-case scanner with automatic 3-second autofocus capture
  - **Three selectable use cases:**
    1. **PDF417 Barcode**: Scans driver's license back using ZXing's BrowserMultiFormatReader with automatic AAMVA field parsing. **Automatic retry logic**: Up to 5 attempts with 3-second autofocus delay between each attempt before failing
    2. **ID Card Text**: Extracts text from ID card front using OpenAI GPT-4o Vision API
    3. **Payment Card**: Extracts card number, expiration date, and cardholder name using Gemini Vision API
  - **Camera Features:**
    - 3-second autofocus delay for sharp image capture before processing
    - Camera configuration: 1920x1080 resolution, rear-facing camera
    - Fullscreen camera view with scan region overlay
    - Dynamic overlay text based on selected use case
    - Sound feedback on successful processing
  - **Processing Pipeline:**
    - Captures high-quality still image after autofocus delay
    - Routes to appropriate handler (PDF417 decode or OCR) based on selection
    - Displays captured image with processing indicator
    - Shows extracted data in overlay
  - **Results Panel:**
    - Historical scans with timestamps
    - Parsed fields for driver's licenses (PDF417 mode)
    - Raw extracted text for OCR modes
  - **Integration:**
    - ZXing library for barcode decoding
    - OpenAI integration via Replit AI Integrations for ID card OCR (no API key needed)
    - Gemini integration via Replit AI Integrations for payment card OCR (no API key needed)
  - **Telemetry Collection:**
    - TelemetryCollector captures comprehensive device and scan metrics
    - Motion sensors with iOS permission handling (DeviceMotion/DeviceOrientation)
    - GPS location (optional, requires user permission)
    - IP geolocation via ipapi.co (ISP, city, region, country)
    - Network Information API (connection type: 4g, wifi, etc.)
    - Image metrics (file size, dimensions via HTMLImageElement.decode())
    - Camera metadata (resolution, facing, autofocus duration)
    - Scan metrics (retry attempts, total duration, stability detection)
  - **Database Persistence:**
    - All scans saved to PostgreSQL with full telemetry
    - UI displays "Telemetry Saved" badge for scans with database IDs
    - API endpoint POST /api/scans with Zod validation
  - **Resource Management:**
    - Comprehensive cleanup (ZXing controls, MediaStream, AudioContext, TelemetryCollector, OpenAI client)
  - Page-specific QR code for mobile access

### Backend Architecture

**Framework**: Express.js with TypeScript running on Node.js.

**Server Setup**: HTTP server with middleware for JSON parsing, request logging, and development tooling. Custom logging middleware tracks API requests with timing and response data.

**Storage Interface**: Database storage using PostgreSQL via Drizzle ORM with type-safe CRUD operations. Stores scan data with comprehensive telemetry including device info, motion sensors, GPS, IP geolocation, camera metadata, and image metrics.

**Development Tools**: 
- Vite integration for HMR and development server
- Custom error overlay for runtime errors (Replit plugin)
- Source map support for debugging

**API Structure**: RESTful API endpoints prefixed with `/api`:
- `/api/ocr/id` - POST endpoint for ID card text extraction using OpenAI Vision
- `/api/ocr/card` - POST endpoint for payment card information extraction using Gemini Vision
- `/api/scans` - POST endpoint for creating scan records with comprehensive telemetry (Zod validation)
- `/api/scans` - GET endpoint for retrieving scans with pagination (limit/offset support)
- `/api/scans/:scanId` - GET endpoint for retrieving single scan with full telemetry
- `/api/logs` - Remote logging endpoints for mobile device debugging

### Data Storage Solutions

**Current Implementation**: PostgreSQL database via Neon serverless driver with Drizzle ORM for type-safe database operations. All scan data with comprehensive telemetry is persisted to the database.

**Database Configuration**: Drizzle ORM configured for PostgreSQL via Neon serverless driver. Database stores complete scan records with telemetry fields. Push schema changes with `npm run db:push` or `npm run db:push --force` for data-loss scenarios.

**Telemetry Storage**: Comprehensive scan telemetry persisted to `scans` table including:
- **Device Info**: User agent, screen dimensions, pixel ratio, language, timezone, platform
- **Camera Info**: Resolution, facing direction (front/back), autofocus duration, capture timestamp
- **Motion Sensors**: Device orientation (alpha, beta, gamma), motion data (x, y, z), stability detection
- **Location**: GPS coordinates (latitude/longitude/accuracy), IP geolocation (city/region/country)
- **Network**: Connection type (4g, wifi, slow-2g, ethernet), ISP from IP data
- **Scan Metrics**: Retry attempts, total duration, image file size, image dimensions
- **Scan Data**: Raw text, parsed fields (for PDF417), OCR text, card data, API responses

**Client-Side Storage**: Scan results maintained in React component state for UI display with real-time updates. Backend persists all data to database.

### Schema Design

**Scans Table** (PostgreSQL):
- **Core Fields**: `id` (serial), `scanId` (unique UUID), `useCase` (PDF417/OCR-ID/OCR-Card), `isSuccessful`, `timestamp`
- **Scan Data**: `rawText`, `imageDataUrl`, `parsedFields` (JSON), `ocrText`, `cardData` (JSON), `apiResponse` (JSON), `apiProvider`, `errorMessage`
- **Device Telemetry**: `userAgent`, `screenWidth`, `screenHeight`, `pixelRatio`, `language`, `timezone`, `platform`
- **Camera Telemetry**: `cameraResolution`, `cameraFacing`, `autofocusDuration`, `captureTimestamp`
- **Motion Telemetry**: `deviceOrientation` (JSON: alpha/beta/gamma), `deviceMotion` (JSON: x/y/z), `isDeviceStable`
- **Location Telemetry**: `gpsLatitude`, `gpsLongitude`, `gpsAccuracy`, `ipAddress`, `ipCity`, `ipRegion`, `ipCountry`, `ipLatitude`, `ipLongitude`
- **Network Telemetry**: `connectionType` (4g/wifi/ethernet), `isp` (from IP data)
- **Scan Metrics**: `retryAttempts`, `totalScanDuration`, `imageFileSize`, `imageWidth`, `imageHeight`

**insertScanSchema** (Zod): Validates POST /api/scans requests with all telemetry fields marked as optional (graceful degradation when sensors unavailable)

## External Dependencies

### Third-Party Services

**ZXing Barcode Reader Library**:
- JavaScript barcode scanning library from GitHub (https://github.com/zxing-js/library)
- **Packages**: `@zxing/library` (core), `@zxing/browser` (browser utilities)
- **License**: Apache 2.0 (open source)
- **Implementation**: BrowserMultiFormatReader for camera and image decoding
- **Capabilities**: Multi-format barcode detection (QR, PDF417, Data Matrix, Aztec, Code 128/39, EAN, UPC, etc.)
- **Configuration**: DecodeHintType.POSSIBLE_FORMATS and TRY_HARDER for optimal detection
- **Camera Integration**: Direct getUserMedia with HTMLVideoElement

**Neon Database**:
- Serverless PostgreSQL provider
- Connection via `@neondatabase/serverless` driver
- Configured through `DATABASE_URL` environment variable
- Used with Drizzle ORM for type-safe database access

### Key NPM Packages

**UI & Styling**:
- `@radix-ui/*`: Accessible component primitives (30+ packages)
- `tailwindcss`: Utility-first CSS framework
- `class-variance-authority`: Component variant management
- `lucide-react`: Icon library

**Data & State**:
- `@tanstack/react-query`: Server state management
- `react-hook-form`: Form handling with validation
- `@hookform/resolvers`: Schema validation integration
- `zod`: Runtime type validation and schema definition
- `drizzle-zod`: Integration between Drizzle ORM and Zod

**Database**:
- `drizzle-orm`: Type-safe ORM
- `drizzle-kit`: Database migration toolkit
- `@neondatabase/serverless`: Neon PostgreSQL client

**Development**:
- `vite`: Build tool and dev server
- `@vitejs/plugin-react`: React plugin for Vite
- `tsx`: TypeScript execution for Node.js
- `esbuild`: JavaScript bundler for production builds
- Replit plugins: Runtime error modal, cartographer, dev banner

**Barcode Scanning**:
- `@zxing/library`: Core ZXing barcode scanning functionality
- `@zxing/browser`: Browser-specific ZXing utilities and helpers

**QR Code Generation**:
- `qrcode`: QR code generation for mobile access links

**Utilities**:
- `date-fns`: Date manipulation
- `wouter`: Lightweight routing
- `nanoid`: Unique ID generation
- `clsx` & `tailwind-merge`: Conditional class name merging

### Build & Deployment

**Build Process**: 
1. Frontend: Vite builds React app to `dist/public`
2. Backend: esbuild bundles Express server to `dist/index.js`

**Development**: tsx runs server with Vite middleware for HMR

**Production**: Node.js serves static files and API from bundled output