# Menu Application with Barcode Scanner

## Overview

A React-based web application featuring a menu system with four barcode scanning options: Dynamsoft II (proprietary driver's license scanner), ZXing PDF417 (open-source driver's license scanner), ZXing Crossing (ZXing library scanner), and ZXing Browser (advanced scanner features). The scanners support real-time camera scanning and image upload for multiple formats including PDF417, QR codes, Data Matrix, and linear barcodes. Built with React, TypeScript, Dynamsoft SDK, ZXing library, and shadcn/ui components.

## User Preferences

Preferred communication style: Simple, everyday language.

**Terminology**: When user says "Zebra Crossing", they mean **ZXing PDF417** (the open-source driver's license scanner at `/zxing-pdf417`), NOT the multi-format scanner at `/zebra-crossing`.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript using Vite as the build tool and development server.

**Routing**: Wouter for lightweight client-side routing with five main pages:
- `/` - Menu page with four scanner options
- `/dynamsoft-ii` - Dynamsoft II - Proprietary driver's license PDF417 scanner with field parsing
- `/zxing-pdf417` - ZXing PDF417 - Open-source driver's license PDF417 scanner with identical UI for comparison
- `/zebra-crossing` - Barcode scanner using BrowserMultiFormatReader from @zxing/library
- `/zxing-browser` - Advanced scanner demo showcasing @zxing/browser features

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
- `Menu`: Landing page with four scanner cards (Dynamsoft II, ZXing PDF417, ZXing Crossing, ZXing Browser)
- `DynamsoftII` (route: `/dynamsoft-ii`): Proprietary driver's license scanner optimized for PDF417 barcodes
  - CameraView, CameraEnhancer, and CaptureVisionRouter from Dynamsoft SDK
  - Automatic parsing of AAMVA driver's license fields (Name, DOB, Address, License #, etc.)
  - Zonal scan vs Full image modes
  - Sound feedback on detection
  - Duplicate result filtering with 2-second window
  - Image upload support for offline scanning
  - Page-specific QR code for mobile access
  - Retry logic and error handling for camera initialization
- `ZXingPDF417` (route: `/zxing-pdf417`): Open-source driver's license scanner with identical UI to Dynamsoft II for side-by-side comparison
  - BrowserMultiFormatReader from @zxing/library configured specifically for PDF417 format
  - Camera configuration matching Dynamsoft: 1920x1080 resolution, rear-facing camera
  - Uses getUserMedia + decodeFromStream for explicit camera control
  - Automatic parsing of AAMVA driver's license fields (Name, DOB, Address, License #, etc.)
  - Fullscreen camera view with transparent overlay showing raw data
  - Sound feedback on detection with AudioContext reuse to prevent memory leaks
  - Duplicate result filtering with 2-second window
  - Image upload support for offline scanning
  - Results panel displaying historical scans with timestamps and parsed fields
  - Page-specific QR code for mobile access
  - Comprehensive resource cleanup (ZXing controls, MediaStream, AudioContext)
- `ZebraCrossing`: Multi-format barcode scanner with fullscreen camera view matching Dynamsoft II layout
  - Camera configuration matching Dynamsoft: 1920x1080 resolution, rear-facing camera
  - Uses getUserMedia + decodeFromStream for explicit camera control
  - Multi-format support (QR, PDF417, Data Matrix, Aztec, Code 128/39, EAN, UPC)
  - Fullscreen camera view with overlay controls
  - Results panel slides up from bottom
  - Comprehensive resource cleanup (ZXing controls, MediaStream)
  - Page-specific QR code for mobile access
- `ZXingBrowser`: Advanced scanner demo featuring:
  - Reader type selection (Multi-Format vs QR Code Only)
  - Camera device selection from available video inputs
  - Continuous scanning mode with real-time detection
  - Single-shot scanning mode for one-time capture
  - Image upload for scanning from files
  - Torch/flash toggle (when device supports it)
  - Comprehensive camera cleanup on unmount to prevent stream leaks
  - Abort mechanism for single-shot promises
  - Page-specific QR code for mobile access

### Backend Architecture

**Framework**: Express.js with TypeScript running on Node.js.

**Server Setup**: HTTP server with middleware for JSON parsing, request logging, and development tooling. Custom logging middleware tracks API requests with timing and response data.

**Storage Interface**: Abstracted storage layer with in-memory implementation (`MemStorage`) for user data. Interface designed for future database integration with methods for CRUD operations.

**Development Tools**: 
- Vite integration for HMR and development server
- Custom error overlay for runtime errors (Replit plugin)
- Source map support for debugging

**API Structure**: RESTful API endpoints prefixed with `/api` (currently minimal backend logic as scanning is client-side).

### Data Storage Solutions

**Current Implementation**: In-memory storage using JavaScript Maps for session-based data persistence. Suitable for development and demo purposes.

**Database Configuration**: Drizzle ORM configured for PostgreSQL via Neon serverless driver, though not actively used. Schema defines user model with UUID primary keys. Migration files stored in `/migrations` directory.

**Session Management**: Express-session with connect-pg-simple for PostgreSQL session storage (configured but not fully implemented).

**Client-Side Storage**: Scan results maintained in React component state with deduplication logic. Results limited to 50 most recent scans.

### Schema Design

**BarcodeResult Schema** (Zod):
- `id`: Unique identifier for each scan
- `text`: Decoded barcode content
- `format`: Barcode type (QR_CODE, EAN_13, etc.)
- `confidence`: Optional confidence score
- `timestamp`: Scan time in milliseconds

**ScanMode Type**: Union type for "camera" or "upload" modes.

**User Schema** (Database, not actively used):
- `id`: UUID primary key
- `username`: String identifier
- Additional fields as defined in schema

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