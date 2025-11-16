# Barcode Scanner Application

## Overview

A mobile-first barcode scanning web application powered by Dynamsoft Barcode Reader SDK. The application provides two scanning modes: real-time camera scanning and image upload scanning. It supports multiple barcode formats including QR codes, PDF417, Data Matrix, and various linear barcodes (Code 128, EAN, UPC, etc.). Built with React, TypeScript, and Material Design principles for optimal mobile usability.

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture

**Framework**: React 18 with TypeScript using Vite as the build tool and development server.

**Routing**: Wouter for lightweight client-side routing with a simple home page and 404 fallback.

**UI Component Library**: shadcn/ui (New York variant) built on Radix UI primitives with Tailwind CSS for styling. Uses a comprehensive set of accessible, customizable components including buttons, cards, dialogs, toasts, and form elements.

**Design System**: 
- Material Design principles optimized for utility applications
- Mobile-first responsive design with consistent spacing units (4, 6, 8, 12)
- Custom color system supporting light and dark themes via CSS variables
- Typography using Inter for UI text and Roboto Mono for barcode values
- Elevation system with subtle shadows and borders for depth

**State Management**: React Query (TanStack Query) for server state with local component state for UI interactions. Toast notifications for user feedback via custom hook-based system.

**Barcode Scanning**: Dynamsoft Barcode Reader JavaScript SDK v11 (`dynamsoft-barcode-reader-bundle`) with proper resource management:
- **SDK Configuration**: `CoreModule.engineResourcePaths.rootDirectory` set to CDN (`https://cdn.jsdelivr.net/npm/`) for WASM/worker file loading
- **Resource Management**: Helper function `cleanupResources()` ensures proper disposal of CaptureVisionRouter, CameraEnhancer, CameraView, and result receivers in both success and error paths
- **Real-time camera scanning**: Uses CameraEnhancer → CaptureVisionRouter → result receiver pattern
- **Image file upload**: Creates temporary router instances, disposes after scanning
- **Camera controls**: Flash/torch toggle, front/rear camera switching
- **Error handling**: Comprehensive cleanup on initialization failures, camera permission denials

**Key Components**:
- `BarcodeScanner`: Manages camera access, video streaming, and continuous scanning with overlay feedback
- `ImageUploader`: Handles drag-and-drop and file selection for image-based scanning
- `ResultsList`: Displays scan history with copy-to-clipboard functionality and result management
- `ScannerHeader`: Mode switching between camera and upload with theme toggle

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

**Dynamsoft Barcode Reader SDK**:
- JavaScript barcode scanning library v11 (`dynamsoft-barcode-reader-bundle`)
- **License**: Trial license (DLS2...) embedded in codebase, auto-initialized before scanner creation
- **Resource Path**: CDN-based (`https://cdn.jsdelivr.net/npm/`) for WASM and worker files
- **Capabilities**: Multi-format barcode detection (QR, PDF417, Data Matrix, Code 128, EAN, UPC, etc.)
- **Resource Lifecycle**: Strict disposal pattern with cleanupResources helper to prevent memory leaks
- **Camera Integration**: Uses CameraView and CameraEnhancer for live video streaming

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