# Design Guidelines: Dynamsoft Barcode Reader Demo

## Design Approach
**System**: Material Design principles - optimized for utility applications requiring clear visual hierarchy and functional clarity. This scanning tool prioritizes efficiency and immediate usability over aesthetic exploration.

## Core Design Principles
1. **Clarity First**: Every UI element serves a clear scanning or result-display function
2. **Instant Comprehension**: Users should understand scanning modes and controls immediately
3. **Visual Feedback**: Clear states for scanning, processing, success, and errors
4. **Mobile-Optimized**: Design assumes primary use on mobile devices with cameras

## Typography
- **Primary Font**: Inter or Roboto via Google Fonts CDN
- **Hierarchy**:
  - H1 (App Title): text-2xl font-semibold
  - H2 (Section Headers): text-xl font-medium
  - Body (Instructions/Results): text-base font-normal
  - Labels: text-sm font-medium uppercase tracking-wide
  - Scan Results: text-lg font-mono (for barcode values)

## Layout System
**Spacing Units**: Use Tailwind units of **4, 6, 8, 12** consistently
- Component padding: p-4 to p-8
- Section gaps: gap-6 to gap-8
- Button spacing: px-6 py-3
- Card padding: p-6

**Grid Structure**: Single-column layout optimized for mobile-first scanning

## Component Library

### Header
- Simple app branding with Dynamsoft logo/text (left aligned)
- Mode toggle buttons (Camera/Upload) - pill-style segmented control
- Settings icon (right aligned) for advanced options
- Height: h-16, sticky positioning

### Main Scanning Interface
**Camera Mode**:
- Full-width camera preview container with 16:9 or 4:3 aspect ratio
- Centered scanning reticle/guideline overlay (semi-transparent borders)
- Floating "Tap to Scan" or "Scanning..." status indicator
- Corner radius: rounded-lg for preview container

**Upload Mode**:
- Large drop zone with dashed border (border-2 border-dashed)
- Icon: Upload cloud icon (Heroicons) centered, size h-16 w-16
- "Click to upload or drag image here" text below icon
- File type indicators: "Supports: JPG, PNG, PDF"
- Hover state: background highlight

### Results Display
- Card-based results below scanning area
- Each result shows:
  - Barcode type badge (pill with icon, e.g., "QR Code", "EAN-13")
  - Barcode value in monospace font
  - Copy button (icon-only, right-aligned)
  - Timestamp (text-xs muted)
- Spacing: gap-4 between result cards
- Empty state: "No barcodes detected yet" with scanning tips icon

### Control Buttons
- Primary action: Large rounded button (rounded-full) for "Start Scan" / "Stop Scan"
- Secondary actions: Icon buttons (h-10 w-10) for flash toggle, camera switch
- Position: Fixed bottom bar on mobile, inline on desktop

### Footer
- Minimal: License info, "Powered by Dynamsoft", contact link
- Height: h-12, border-t with subtle background

## Responsive Behavior
- **Mobile (base)**: Full-screen camera preview, stacked controls
- **Desktop (lg:)**: Max-width container (max-w-4xl), side-by-side results grid (grid-cols-2)

## State Indicators
- **Scanning**: Pulsing animation on reticle border
- **Success**: Green checkmark overlay (0.5s fade)
- **Error**: Red border flash with error message
- **Processing**: Subtle spinner overlay

## Icons
**Library**: Heroicons (outline style) via CDN
- Camera, Upload Cloud, X Circle (error), Check Circle (success), Settings, Copy, Flash

## Images
No hero images required. This is a functional utility interface focused on camera/upload scanning workflow.