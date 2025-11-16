# ID Card Scanner Library

A TypeScript/React library for scanning and processing driver's licenses, ID cards, and payment cards using ZXing (barcode scanning), OpenAI Vision (ID OCR), and Gemini Vision (payment card OCR).

## Features

- **PDF417 Barcode Scanning**: Decode driver's license barcodes with automatic AAMVA field parsing
- **Automatic Retry Logic**: Up to 5 retry attempts with 3-second autofocus between each attempt
- **ID Card OCR**: Extract text from ID card fronts using OpenAI Vision API
- **Payment Card OCR**: Extract card numbers, expiration dates, and names using Gemini Vision API
- **Camera Utilities**: Region-of-interest scanning, autofocus delay, success beep sounds
- **QR Code Generation**: Create page-specific QR codes for mobile access
- **TypeScript Support**: Fully typed for excellent IDE support

## Installation

### 1. Add to Your Replit Project

In your Replit project's `package.json`, add the dependency:

```json
{
  "dependencies": {
    "@yourname/id-card-scanner": "git+https://YOUR_GITHUB_TOKEN@github.com/yourusername/id-card-scanner.git"
  }
}
```

Replace:
- `@yourname` with your npm/GitHub username
- `YOUR_GITHUB_TOKEN` with your GitHub Personal Access Token
- `yourusername/id-card-scanner` with your repository path

### 2. Install Dependencies

This library requires the following peer dependencies:

```bash
npm install @zxing/browser @zxing/library react react-dom lucide-react
```

Or use Replit's package manager tool to install them.

## Usage

### Basic PDF417 Barcode Scanning

```typescript
import { createCodeReader, parseAAMVA, generateScanId } from '@yourname/id-card-scanner';
import { BarcodeFormat } from '@zxing/library';

// Create ZXing code reader
const codeReader = createCodeReader();

// Decode barcode from video element
const result = await codeReader.decodeOnceFromVideoDevice(undefined, 'video-element-id');

if (result && result.getBarcodeFormat() === BarcodeFormat.PDF_417) {
  // Parse AAMVA driver's license fields
  const fields = parseAAMVA(result.getText());
  
  if (fields) {
    console.log('License Number:', fields['License Number']);
    console.log('Name:', fields['First Name'], fields['Last Name']);
    console.log('DOB:', fields['DOB']);
    console.log('Expiration:', fields['Expiration Date']);
  }
}
```

### Drawing Scan Region Overlay

```typescript
import { drawScanRegion } from '@yourname/id-card-scanner';

const canvas = document.getElementById('overlay-canvas') as HTMLCanvasElement;
const video = document.getElementById('camera-video') as HTMLVideoElement;

// Draw scan region with overlay
drawScanRegion(canvas, video, 'Position PDF417 barcode here');
```

### Capturing Image from Video

```typescript
import { captureImageFromVideo } from '@yourname/id-card-scanner';

const video = document.getElementById('camera-video') as HTMLVideoElement;

// Capture image from scan region
const imageDataUrl = captureImageFromVideo(video);

// Use for OCR processing
if (imageDataUrl) {
  const response = await fetch('/api/ocr/id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageDataUrl }),
  });
  
  const data = await response.json();
  console.log('Extracted text:', data.text);
}
```

### Playing Success Beep

```typescript
import { playSuccessBeep } from '@yourname/id-card-scanner';

// Create audio context once
const audioContext = new AudioContext();

// Play beep on successful scan
playSuccessBeep(audioContext);
```

### Generating QR Codes

```typescript
import { generatePageQRCode } from '@yourname/id-card-scanner';

// Generate QR code for current page + path
const qrDataUrl = await generatePageQRCode('/zxing-pdf417');

// Display in image element
document.getElementById('qr-code').src = qrDataUrl;
```

### Complete Example with Retry Logic

```typescript
import {
  createCodeReader,
  parseAAMVA,
  captureImageFromVideo,
  playSuccessBeep,
  generateScanId,
  type ScanResult,
} from '@yourname/id-card-scanner';

async function scanWithRetry(
  video: HTMLVideoElement,
  maxAttempts: number = 5
): Promise<ScanResult | null> {
  const codeReader = createCodeReader();
  const audioContext = new AudioContext();

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    console.log(`Attempt ${attempt}/${maxAttempts}`);

    // Wait for autofocus
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Capture image
    const imageDataUrl = captureImageFromVideo(video);
    if (!imageDataUrl) continue;

    try {
      // Attempt to decode
      const imageElement = new Image();
      imageElement.src = imageDataUrl;
      await new Promise(resolve => imageElement.onload = resolve);

      const result = await (codeReader as any).decodeFromImageElement(imageElement);
      
      if (result) {
        // Success!
        playSuccessBeep(audioContext);
        
        const fields = parseAAMVA(result.getText());
        
        return {
          id: generateScanId(),
          timestamp: Date.now(),
          useCase: 'pdf417',
          rawText: result.getText(),
          parsedFields: fields,
        };
      }
    } catch (error) {
      console.log(`Attempt ${attempt} failed, retrying...`);
    }
  }

  console.error('All retry attempts exhausted');
  return null;
}
```

## API Reference

### Functions

#### `createCodeReader(): BrowserMultiFormatReader`
Creates a configured ZXing barcode reader supporting multiple formats.

#### `parseAAMVA(text: string): AAMVAFields | undefined`
Parses PDF417 barcode text according to AAMVA standard.

**Returns**: Object with fields like `First Name`, `Last Name`, `DOB`, `License Number`, etc.

#### `drawScanRegion(canvas, video, overlayText?): void`
Draws scan region overlay on canvas with corner brackets and darkened outside area.

#### `captureImageFromVideo(video): string | null`
Captures image from video's scan region as base64 data URL.

#### `playSuccessBeep(audioContext): void`
Plays a short success beep sound.

#### `generateScanId(): string`
Generates unique scan result ID.

#### `generateQRCode(url, options?): Promise<string>`
Generates QR code data URL for given URL.

#### `generatePageQRCode(pagePath): Promise<string>`
Generates QR code for current origin + page path.

#### `stopMediaStream(stream): void`
Stops all tracks in a MediaStream.

### Types

```typescript
type UseCase = 'pdf417' | 'ocr-id' | 'ocr-card';

interface AAMVAFields {
  'Last Name'?: string;
  'First Name'?: string;
  'Middle Name'?: string;
  'License Number'?: string;
  'DOB'?: string;
  'Sex'?: string;
  'Eye Color'?: string;
  'Height'?: string;
  'Address'?: string;
  'City'?: string;
  'State'?: string;
  'ZIP'?: string;
  'Issue Date'?: string;
  'Expiration Date'?: string;
}

interface ScanResult {
  id: string;
  timestamp: number;
  useCase: UseCase;
  rawText?: string;
  parsedFields?: AAMVAFields;
  ocrText?: string;
  cardData?: {
    number?: string;
    expiration?: string;
    name?: string;
  };
}
```

## Building the Library

```bash
cd scanner-lib
npm install
npm run build
```

This compiles TypeScript to JavaScript in the `dist` directory.

## Publishing to Private GitHub

1. Initialize git repository:
```bash
cd scanner-lib
git init
git add .
git commit -m "Initial commit"
```

2. Create private GitHub repository at `github.com/yourusername/id-card-scanner`

3. Push to GitHub:
```bash
git remote add origin https://github.com/yourusername/id-card-scanner.git
git branch -M main
git push -u origin main
```

4. Use in other projects by adding to `package.json`:
```json
{
  "dependencies": {
    "@yourname/id-card-scanner": "git+https://YOUR_TOKEN@github.com/yourusername/id-card-scanner.git"
  }
}
```

## License

MIT

## Support

For issues or questions, please open an issue on GitHub.
