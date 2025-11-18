import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { Camera, CameraOff, Upload, ArrowLeft, Loader2, Volume2, VolumeX, ScanLine, CreditCard, IdCard, QrCode, ImageIcon, FileText, Activity, CheckCircle, XCircle } from "lucide-react";
import { MobileQR } from "@/components/mobile-qr";
import { BrowserMultiFormatReader, DecodeHintType, BarcodeFormat } from "@zxing/library";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView,
  type CapturedResultReceiver
} from "dynamsoft-barcode-reader-bundle";
import { initLicense } from "@/lib/barcode";
import { remoteLogger } from "@/lib/remoteLogger";
import { TelemetryCollector } from "@/lib/telemetry";
import { discoverCameraCapabilities, generateOptimalConstraints, getCapabilitiesSummary, type CameraCapabilities, type OptimalConstraints } from "@/lib/cameraConfig";
import { uploadScanImage } from "@/lib/imageUpload";
import { collectFingerprintComponents, generateDeviceFingerprintHash, getCurrentDeviceId } from "@/lib/deviceFingerprint";
import exampleTexasDL from "@assets/BackTexasDL_1763353203258.jpg";

type UseCase = "pdf417" | "pdf417-2" | "ocr-id" | "ocr-card";

interface UseCaseConfig {
  id: UseCase;
  label: string;
  description: string;
  icon: any;
  overlayText: string;
}

const USE_CASES: UseCaseConfig[] = [
  {
    id: "pdf417",
    label: "PDF417 Barcode",
    description: "Decode barcode on back of ID",
    icon: ScanLine,
    overlayText: "Align barcode within frame"
  },
  {
    id: "pdf417-2",
    label: "PDF417-2 Barcode",
    description: "Decode barcode on back of ID",
    icon: ScanLine,
    overlayText: "Align barcode within frame"
  },
  {
    id: "ocr-id",
    label: "ID Card Text",
    description: "Extract text from front of ID",
    icon: IdCard,
    overlayText: "Position ID front here"
  },
  {
    id: "ocr-card",
    label: "Payment Card",
    description: "Extract card number and expiration",
    icon: CreditCard,
    overlayText: "Position card here"
  }
];

interface ScanResult {
  text: string;
  format?: string;
  timestamp: number;
  fields?: Record<string, string>;
  scanId?: string; // ID for fetching full telemetry from database
}

export default function ZXingPDF417() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const processingVideoRef = useRef<HTMLVideoElement | null>(null); // Device 422: separate video for processing
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const containerRef = useRef<HTMLDivElement>(null); // For DynamSoft CameraView
  const cameraViewRef = useRef<CameraView | null>(null); // Device 422: DynamSoft camera view
  const cameraEnhancerRef = useRef<CameraEnhancer | null>(null); // Device 422: DynamSoft camera enhancer
  const routerRef = useRef<CaptureVisionRouter | null>(null); // Device 422: DynamSoft router
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [liveData, setLiveData] = useState<string>("");
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [captureCount, setCaptureCount] = useState(0);
  const [selectedUseCase, setSelectedUseCase] = useState<UseCase>("pdf417");
  const [isProcessing, setIsProcessing] = useState(false);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [showCaptureFlash, setShowCaptureFlash] = useState(false);
  const [currentTransactionId, setCurrentTransactionId] = useState<string | null>(null);
  const [pendingScan, setPendingScan] = useState<{
    imageDataUrl: string;
    text: string;
    format?: string;
    parsedFields?: Record<string, string>;
    ocrText?: string;
    cardData?: any;
    apiResponse?: any;
    apiProvider?: string;
    useCase: UseCase;
    attempt: number;
    telemetryData?: any;
  } | null>(null);
  
  // iOS auto-save success overlay (different from confirmation workflow)
  const [iosAutoSaveSuccess, setIosAutoSaveSuccess] = useState<{
    imageDataUrl: string;
    parsedFields?: Record<string, string>;
  } | null>(null);
  
  // iOS auto-save failure overlay (shows red X when scan fails)
  const [iosAutoSaveFailure, setIosAutoSaveFailure] = useState<{
    imageDataUrl: string;
    errorMessage: string;
  } | null>(null);
  
  // OCR-ID processing overlay (shows green check while processing in background)
  const [ocrIdProcessing, setOcrIdProcessing] = useState<{
    imageDataUrl: string;
  } | null>(null);
  
  // Example mode - show sample image before starting scan
  const [showExampleMode, setShowExampleMode] = useState(false);
  
  // Device TYPE ID for transparent canvas strategy (iOS ID #273)
  const [deviceTypeId, setDeviceTypeId] = useState<number | null>(null);
  
  const { toast } = useToast();

  const codeReaderRef = useRef<BrowserMultiFormatReader | null>(null);
  const controlsRef = useRef<any>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const isDecodingRef = useRef<boolean>(false);
  const lastDetectionRef = useRef<number>(0);
  const lastFocusCheckRef = useRef<number>(0);
  const telemetryCollectorRef = useRef<TelemetryCollector | null>(null);
  const scanStartTimeRef = useRef<number>(0);
  const deviceTrackedRef = useRef<boolean>(false);
  
  // Track last failed attempt data for saving failed scans to database
  const lastFailedAttemptRef = useRef<{
    imageDataUrl: string;
    telemetryData: any;
    attempt: number;
    errorMessage: string;
  } | null>(null);

  useEffect(() => {
    // Create reader configured for PDF417
    const hints = new Map();
    hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.PDF_417]);
    hints.set(DecodeHintType.TRY_HARDER, true);
    
    codeReaderRef.current = new BrowserMultiFormatReader(hints);

    return () => {
      // Critical: Stop camera resources IMMEDIATELY when unmounting
      try {
        // Stop still-frame capture interval
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      } catch (e) {
        console.error("Error stopping interval:", e);
      }

      try {
        // Stop animation frame
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
          animationFrameRef.current = null;
        }
      } catch (e) {
        console.error("Error stopping animation:", e);
      }

      try {
        // Stop ZXing controls
        if (controlsRef.current) {
          controlsRef.current.stop();
          controlsRef.current = null;
        }
      } catch (e) {
        console.error("Error stopping controls:", e);
      }

      try {
        // Reset ZXing reader
        if (codeReaderRef.current) {
          codeReaderRef.current.reset();
        }
      } catch (e) {
        console.error("Error resetting reader:", e);
      }

      try {
        // CRITICAL: Stop all MediaStream tracks immediately
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(track => {
            track.stop();
            console.log("Stopped track:", track.label);
          });
          streamRef.current = null;
        }
      } catch (e) {
        console.error("Error stopping stream:", e);
      }

      try {
        // Clear video element
        if (videoRef.current) {
          videoRef.current.srcObject = null;
        }
      } catch (e) {
        console.error("Error clearing video:", e);
      }

      try {
        // Close AudioContext on unmount
        if (audioContextRef.current) {
          audioContextRef.current.close();
          audioContextRef.current = null;
        }
      } catch (e) {
        console.error("Error closing audio context:", e);
      }

      try {
        // Cleanup telemetry collector
        if (telemetryCollectorRef.current) {
          telemetryCollectorRef.current.cleanup();
          telemetryCollectorRef.current = null;
        }
      } catch (e) {
        console.error("Error cleaning up telemetry:", e);
      }
    };
  }, []);

  // Track device information on mount
  // Note: Ref guard persists across StrictMode remounts to prevent double tracking
  useEffect(() => {
    // Prevent double execution (guards against React StrictMode)
    if (deviceTrackedRef.current) return;
    deviceTrackedRef.current = true;
    
    const trackDevice = async () => {
      try {
        const userAgent = navigator.userAgent;
        
        // Detect device type
        const deviceType = /iPhone|iPad|iPod/.test(userAgent) ? 'iOS' :
          /Android/.test(userAgent) ? 'Android' :
          /Windows/.test(userAgent) ? 'Windows' :
          /Mac/.test(userAgent) ? 'macOS' :
          /Linux/.test(userAgent) ? 'Linux' : 'Unknown';
        
        // Platform details
        const platform = navigator.platform || 'Unknown';
        
        // Get camera count and hardware info for fingerprinting
        let cameraCount = 0;
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          cameraCount = devices.filter(d => d.kind === 'videoinput').length;
        } catch (err) {
          console.warn("Could not enumerate cameras:", err);
        }
        
        const hardwareConcurrency = navigator.hardwareConcurrency || 0;
        const maxTouchPoints = navigator.maxTouchPoints || 0;
        
        // Generate device type fingerprint hash
        const fingerprintComponents = [
          userAgent,
          String(cameraCount),
          String(hardwareConcurrency),
          String(maxTouchPoints),
        ];
        const fingerprintString = fingerprintComponents.join('|');
        
        const encoder = new TextEncoder();
        const data = encoder.encode(fingerprintString);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        const deviceTypeFingerprintHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        
        // Track device (will upsert if already exists)
        const response = await fetch('/api/devices', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userAgent,
            deviceType,
            platform,
            cameraCount,
            hardwareConcurrency,
            maxTouchPoints,
            deviceTypeFingerprintHash,
          }),
        });
        
        if (response.ok) {
          const device = await response.json();
          console.log('Device tracked:', device);
          // Store device type ID for device-specific camera handling
          setDeviceTypeId(device.id);
          remoteLogger.info("Device Type ID stored", { deviceTypeId: device.id });
        }
      } catch (error) {
        console.error('Failed to track device:', error);
        // Non-critical, don't show error to user
      }
    };
    
    trackDevice();
    
    // DON'T reset flag - it should persist to prevent StrictMode double execution
  }, []);

  // Draw scan region box on canvas and process ROI
  const drawScanRegionAndDecode = () => {
    // Device 422: This function shouldn't run at all - skip entirely
    if (deviceTypeId === 422) {
      return;
    }
    
    const canvas = canvasRef.current;
    const video = videoRef.current;
    const codeReader = codeReaderRef.current;
    
    if (!canvas || !video || !codeReader) return;
    
    // Set canvas size to match video
    canvas.width = video.videoWidth || video.clientWidth;
    canvas.height = video.videoHeight || video.clientHeight;
    
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    
    // Clear canvas
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    
    // Define scan region (matching Dynamsoft's zonal scan)
    const region = {
      x: canvas.width * 0.05,
      y: canvas.height * 0.30,
      width: canvas.width * 0.90,
      height: canvas.height * 0.40 - 10
    };
    
    // Draw semi-transparent overlay outside scan region
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, canvas.width, region.y); // Top
    ctx.fillRect(0, region.y, region.x, region.height); // Left
    ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height); // Right
    ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height)); // Bottom
    
    // Draw scan region border
    ctx.strokeStyle = '#00ff00';
    ctx.lineWidth = 6;
    ctx.strokeRect(region.x, region.y, region.width, region.height);
    
    // Draw corner brackets
    const cornerLength = 30;
    ctx.strokeStyle = '#00ff00';
    ctx.lineWidth = 8;
    
    // Top-left corner
    ctx.beginPath();
    ctx.moveTo(region.x, region.y + cornerLength);
    ctx.lineTo(region.x, region.y);
    ctx.lineTo(region.x + cornerLength, region.y);
    ctx.stroke();
    
    // Top-right corner
    ctx.beginPath();
    ctx.moveTo(region.x + region.width - cornerLength, region.y);
    ctx.lineTo(region.x + region.width, region.y);
    ctx.lineTo(region.x + region.width, region.y + cornerLength);
    ctx.stroke();
    
    // Bottom-left corner
    ctx.beginPath();
    ctx.moveTo(region.x, region.y + region.height - cornerLength);
    ctx.lineTo(region.x, region.y + region.height);
    ctx.lineTo(region.x + cornerLength, region.y + region.height);
    ctx.stroke();
    
    // Bottom-right corner
    ctx.beginPath();
    ctx.moveTo(region.x + region.width - cornerLength, region.y + region.height);
    ctx.lineTo(region.x + region.width, region.y + region.height);
    ctx.lineTo(region.x + region.width, region.y + region.height - cornerLength);
    ctx.stroke();
    
    // Add text hint
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#00ff00';
    ctx.textAlign = 'center';
    ctx.fillText('Position PDF417 barcode here', canvas.width / 2, region.y - 20);
    
    // CRITICAL: Crop video frame to ROI and decode ONLY that region
    if (!isDecodingRef.current && video.readyState === video.HAVE_ENOUGH_DATA) {
      isDecodingRef.current = true;
      
      // Create or reuse offscreen canvas for cropped region
      if (!offscreenCanvasRef.current) {
        offscreenCanvasRef.current = document.createElement('canvas');
      }
      
      const offscreenCanvas = offscreenCanvasRef.current;
      offscreenCanvas.width = region.width;
      offscreenCanvas.height = region.height;
      
      const offscreenCtx = offscreenCanvas.getContext('2d');
      if (offscreenCtx) {
        // Device 422: Use processing video to avoid black screen
        const sourceVideo = (deviceTypeId === 422 && processingVideoRef.current) ? processingVideoRef.current : video;
        
        // Draw only the ROI from video to offscreen canvas
        offscreenCtx.drawImage(
          sourceVideo,
          region.x, region.y, region.width, region.height,  // Source region from video
          0, 0, region.width, region.height                  // Destination (full offscreen canvas)
        );
        
        // Decode from the cropped canvas - use async pattern
        (async () => {
          try {
            // Cast to access decode method (TypeScript workaround)
            const result = await (codeReader as any).decodeFromImageElement(offscreenCanvas);
            
            if (result) {
              const text = result.getText();
              const format = result.getBarcodeFormat().toString();
              
              remoteLogger.info("ZXing PDF417: Barcode detected in ROI!", {
                format,
                textLength: text.length,
                region
              });
              
              // Note: Results will be added only after user confirms via Save & Continue
              // For now, just show the data overlay for quick visual feedback
              setLiveData(text);
              playBeep();
            }
          } catch (error) {
            // Silent fail - no barcode found in this frame
          } finally {
            isDecodingRef.current = false;
          }
        })();
      } else {
        isDecodingRef.current = false;
      }
    }
    
    // Continue animation loop
    if (isScanning) {
      animationFrameRef.current = requestAnimationFrame(drawScanRegionAndDecode);
    }
  };

  const audioContextRef = useRef<AudioContext | null>(null);

  const playBeep = () => {
    if (!soundEnabled) return;
    
    // Reuse or create AudioContext
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    
    const audioContext = audioContextRef.current;
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    
    oscillator.frequency.value = 520;
    oscillator.type = 'sine';
    
    gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);
    
    oscillator.start(audioContext.currentTime);
    oscillator.stop(audioContext.currentTime + 0.1);
  };

  // Initiate a transaction when camera starts
  const initiateTransaction = async (useCase: UseCase): Promise<string | null> => {
    try {
      if (!telemetryCollectorRef.current) return null;

      // Collect basic telemetry at transaction start
      const basicTelemetry = await telemetryCollectorRef.current.collectAllTelemetry(0);

      const response = await fetch('/api/scans/initiate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          useCase,
          ...basicTelemetry, // Send ALL telemetry data for fingerprinting
        }),
      });

      if (response.ok) {
        const data = await response.json();
        remoteLogger.info("Transaction initiated", { scanId: data.scanId, useCase });
        return data.scanId;
      } else {
        remoteLogger.error("Failed to initiate transaction", {
          status: response.status,
          statusText: response.statusText
        });
        return null;
      }
    } catch (error) {
      remoteLogger.error("Error initiating transaction", { error });
      return null;
    }
  };

  // Update a transaction when scan completes, fails, or is cancelled
  const updateTransaction = async (
    scanId: string,
    status: 'completed' | 'failed' | 'cancelled',
    additionalData?: any
  ): Promise<void> => {
    try {
      const response = await fetch(`/api/scans/${scanId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status,
          ...additionalData,
        }),
      });

      if (response.ok) {
        remoteLogger.info("Transaction updated", { scanId, status });
      } else {
        remoteLogger.error("Failed to update transaction", {
          scanId,
          status: response.status,
          statusText: response.statusText
        });
      }
    } catch (error) {
      remoteLogger.error("Error updating transaction", { scanId, error });
    }
  };

  // Save scan data with comprehensive telemetry to database
  const saveScanToDatabase = async (
    useCase: UseCase,
    imageDataUrl: string,
    rawText: string,
    parsedFields: Record<string, string> | undefined,
    ocrText: string | undefined,
    cardData: any | undefined,
    apiResponse: any | undefined,
    apiProvider: string,
    retryAttempts: number,
    isSuccessful: boolean = true
  ): Promise<string | null> => {
    try {
      if (!telemetryCollectorRef.current || !videoRef.current) return null;

      // Upload image to App Storage first
      remoteLogger.info("Uploading image to App Storage");
      const imageUrl = await uploadScanImage(imageDataUrl);
      remoteLogger.info("Image uploaded successfully", { imageUrl });

      // Collect comprehensive telemetry
      const telemetry = await telemetryCollectorRef.current.collectAllTelemetry(retryAttempts);
      
      // DEBUG: Log camera fingerprints
      console.log("📸 Camera Fingerprints:", {
        cameraCount: telemetry.cameraCount,
        cameraFingerprints: telemetry.cameraFingerprints,
        fingerprintCount: telemetry.cameraFingerprints?.length
      });
      
      // Add camera metadata
      const cameraMetadata = telemetryCollectorRef.current.collectCameraMetadata(
        videoRef.current,
        'environment',
        3000 // 3-second autofocus delay
      );
      
      // Add image metrics (await since it's async now)
      const imageMetrics = await telemetryCollectorRef.current.collectImageMetrics(imageDataUrl);
      
      // Use existing transaction ID or generate new one
      const scanId = currentTransactionId || `scan-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      const isUpdating = !!currentTransactionId;
      
      // Prepare scan data with image URL (not base64)
      const scanData = {
        scanId,
        useCase,
        status: isSuccessful ? 'completed' : 'failed',
        rawText: rawText || null,
        imageUrl: imageUrl || null, // Store GCS URL instead of base64
        parsedFields: parsedFields || null, // JSONB expects object, not string
        ocrText: ocrText || null,
        cardData: cardData || null, // JSONB expects object, not string
        apiResponse: apiResponse || null, // JSONB expects object, not string
        apiProvider,
        isSuccessful,
        // retryAttempts already included in telemetry from collectAllTelemetry(retryAttempts)
        
        // Device telemetry
        ...telemetry,
        ...cameraMetadata,
        ...imageMetrics,
      };
      
      // DEBUG: Log final scanData before sending
      console.log("📦 Scan Data before sending:", {
        hasCameraCount: 'cameraCount' in scanData,
        hasCameraFingerprints: 'cameraFingerprints' in scanData,
        cameraCount: scanData.cameraCount,
        fingerprintCount: (scanData as any).cameraFingerprints?.length
      });
      
      // Update existing transaction or create new record
      const url = isUpdating ? `/api/scans/${scanId}` : '/api/scans';
      const method = isUpdating ? 'PATCH' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(scanData),
      });
      
      if (response.ok) {
        remoteLogger.info(`Scan ${isUpdating ? 'updated' : 'saved'} in database`, { scanId, isUpdating });
        
        // Clear transaction ID after successful save
        if (isUpdating) {
          setCurrentTransactionId(null);
        }
        
        return scanId; // Return scanId for storing in results
      } else {
        remoteLogger.error("Failed to save scan to database", {
          status: response.status,
          statusText: response.statusText
        });
        return null;
      }
    } catch (error) {
      remoteLogger.error("Error saving scan to database", { error });
      return null;
    }
  };

  // Processing handlers for each use case
  const processPDF417 = async (imageDataUrl: string, attempt: number = 1): Promise<boolean> => {
    const codeReader = codeReaderRef.current;
    if (!codeReader) return false;

    setIsProcessing(true);
    remoteLogger.info(`Processing: PDF417 Barcode decode (Attempt ${attempt}/5)`);

    try {
      const img = new Image();
      img.src = imageDataUrl;
      
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      
      remoteLogger.info("Image loaded, attempting PDF417 decode...");
      
      const result = await (codeReader as any).decodeFromImageElement(img);
      
      if (result) {
        const text = result.getText();
        const format = result.getBarcodeFormat().toString();
        
        remoteLogger.info("✅ PDF417 DECODED!", {
          format,
          textLength: text.length,
          attempt
        });
        
        setLiveData(text);
        
        // ZXing returns format code "10" for PDF417 barcodes
        const parsedFields = (format === "PDF_417" || format === "10") ? parsePDF417Data(text) : undefined;
        
        // Collect telemetry IMMEDIATELY while telemetryCollector is still available
        let telemetryData = {};
        if (telemetryCollectorRef.current && videoRef.current) {
          try {
            const telemetry = await telemetryCollectorRef.current.collectAllTelemetry(attempt - 1);
            const cameraMetadata = telemetryCollectorRef.current.collectCameraMetadata(
              videoRef.current,
              'environment',
              3000
            );
            const imageMetrics = await telemetryCollectorRef.current.collectImageMetrics(imageDataUrl);
            
            telemetryData = {
              ...telemetry,
              ...cameraMetadata,
              ...imageMetrics,
            };
          } catch (e) {
            console.error("Error collecting telemetry:", e);
          }
        }
        
        // iOS-specific: Auto-save immediately and show success overlay
        const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
        
        if (isIOS && (selectedUseCase === 'pdf417' || selectedUseCase === 'pdf417-2')) {
          // Auto-save to database immediately for iOS barcode scans
          playBeep();
          
          // Save to database
          const scanId = await saveScanToDatabase(
            selectedUseCase,
            imageDataUrl,
            text,
            parsedFields,
            undefined,
            undefined,
            undefined,
            'zxing',
            attempt - 1,
            true
          );
          
          if (scanId) {
            remoteLogger.info("iOS: Auto-saved barcode scan", { scanId });
            
            // Show iOS success overlay with image and green checkmark
            setIosAutoSaveSuccess({
              imageDataUrl,
              parsedFields
            });
            
            toast({
              title: "✅ Saved!",
              description: parsedFields 
                ? `License for ${parsedFields['First Name'] || ''} ${parsedFields['Last Name'] || ''}`.trim()
                : "Barcode saved successfully",
            });
          }
          
          setRetryAttempt(0);
          setIsProcessing(false);
          stopCamera();
          
          return true;
        } else {
          // Non-iOS: Use confirmation workflow
          setPendingScan({
            imageDataUrl,
            text,
            format,
            parsedFields,
            useCase: 'pdf417',
            attempt: attempt - 1,
            telemetryData
          });
          
          playBeep();
          
          toast({
            title: "✅ Barcode Decoded!",
            description: parsedFields 
              ? `License for ${parsedFields['First Name'] || ''} ${parsedFields['Last Name'] || ''}`.trim()
              : text.substring(0, 50),
          });
          
          setRetryAttempt(0);
          setIsProcessing(false);
          
          // SUCCESS - stop camera and show confirmation screen
          stopCamera();
          
          return true;
        }
      }
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      remoteLogger.error(`❌ PDF417 decode failed (Attempt ${attempt}/5)`, {
        error: errorMsg
      });
      
      // Store failed attempt data in case all 5 attempts fail
      // Collect telemetry for failed attempt
      let telemetryData = {};
      if (telemetryCollectorRef.current && videoRef.current) {
        try {
          const telemetry = await telemetryCollectorRef.current.collectAllTelemetry(attempt - 1);
          const cameraMetadata = telemetryCollectorRef.current.collectCameraMetadata(
            videoRef.current,
            'environment',
            3000
          );
          const imageMetrics = await telemetryCollectorRef.current.collectImageMetrics(imageDataUrl);
          
          telemetryData = {
            ...telemetry,
            ...cameraMetadata,
            ...imageMetrics,
          };
        } catch (e) {
          console.error("Error collecting telemetry for failed attempt:", e);
        }
      }
      
      // Store last failed attempt data
      lastFailedAttemptRef.current = {
        imageDataUrl,
        telemetryData,
        attempt: attempt - 1,
        errorMessage: errorMsg
      };
      
      setIsProcessing(false);
      return false;
    }
    
    setIsProcessing(false);
    return false;
  };

  const processPDF417Background = async (
    imageDataUrl: string,
    telemetrySnapshot?: {
      telemetry: any;
      cameraMetadata: any;
      imageMetrics: any;
    }
  ): Promise<boolean> => {
    setIsProcessing(true);
    remoteLogger.info("Processing: PDF417-2 Barcode decode (background)");

    try {
      // Load image into Image element for ZXing
      const img = new Image();
      img.src = imageDataUrl;
      
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
      });
      
      remoteLogger.info("Image loaded, attempting PDF417 decode...");
      
      // Decode using ZXing
      if (!codeReaderRef.current) {
        codeReaderRef.current = new BrowserMultiFormatReader();
      }
      
      const result = await codeReaderRef.current.decodeFromImageElement(img);
      const text = result.getText();
      const format = result.getBarcodeFormat();
      
      remoteLogger.info("✅ PDF417-2 DECODED!", {
        format: format.toString(),
        textLength: text.length,
      });
      
      // Parse AAMVA fields
      let parsedFields: Record<string, string> | undefined;
      try {
        parsedFields = parsePDF417Data(text);
      } catch (e) {
        remoteLogger.warn("Could not parse AAMVA fields", { error: e });
      }
      
      setLiveData(text);
      
      // Use telemetry snapshot if provided
      let telemetry, cameraMetadata, imageMetrics;
      
      if (telemetrySnapshot) {
        telemetry = telemetrySnapshot.telemetry;
        cameraMetadata = telemetrySnapshot.cameraMetadata;
        imageMetrics = telemetrySnapshot.imageMetrics;
      } else {
        // Minimal telemetry if not provided
        telemetry = {};
        cameraMetadata = {};
        imageMetrics = {};
      }
      
      // Auto-save to database
      const scanData = {
        useCase: 'pdf417-2' as UseCase,
        status: 'completed',
        rawText: text,
        parsedFields: parsedFields || null,
        ocrText: null,
        cardData: null,
        imageDataUrl: imageDataUrl,
        format: format.toString(),
        apiResponse: { format: format.toString(), text: text.substring(0, 200) },
        apiProvider: 'zxing',
        ...telemetry,
        ...cameraMetadata,
        ...imageMetrics,
        retryAttempts: 0,
      };
      
      const saveResponse = await fetch("/api/scans", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(scanData),
      });

      if (!saveResponse.ok) {
        throw new Error("Failed to save scan to database");
      }

      remoteLogger.info("PDF417-2 scan saved to database");
      
      // Clear the processing overlay and show success
      setOcrIdProcessing(null);
      playBeep();
      toast({
        title: "✅ Barcode Decoded!",
        description: parsedFields 
          ? `License for ${parsedFields['First Name'] || ''} ${parsedFields['Last Name'] || ''}`.trim()
          : "Barcode decoded successfully",
      });
      
      return true; // Success
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      remoteLogger.error("❌ PDF417-2 decode failed", {
        error: errorMessage,
        errorType: error?.constructor?.name
      });
      
      // Save failed scan if telemetry available
      if (telemetrySnapshot) {
        try {
          lastFailedAttemptRef.current = {
            imageDataUrl,
            telemetryData: {
              ...telemetrySnapshot.telemetry,
              ...telemetrySnapshot.cameraMetadata,
              ...telemetrySnapshot.imageMetrics,
            },
            attempt: 0,
            errorMessage
          };
          
          await saveFailedScan('pdf417-2', errorMessage);
        } catch (e) {
          console.error("Error saving failed PDF417-2 scan:", e);
        }
      }
      
      // Clear processing overlay
      setOcrIdProcessing(null);
      
      toast({
        title: "❌ Decode Failed",
        description: errorMessage || "Could not decode barcode",
        variant: "destructive",
      });
      
      return false; // Failure
    } finally {
      setIsProcessing(false);
    }
  };

  const processOCRID = async (
    imageDataUrl: string, 
    isBarcodeFallback = false, 
    autoSave = false,
    telemetrySnapshot?: {
      telemetry: any;
      cameraMetadata: any;
      imageMetrics: any;
    }
  ): Promise<boolean> => {
    setIsProcessing(true);
    const mode = isBarcodeFallback ? "PDF417 Barcode Vision Fallback" : "OCR ID Card text extraction";
    remoteLogger.info(`Processing: ${mode}`);
    
    // Log Vision fallback activation for cost tracking
    if (isBarcodeFallback) {
      remoteLogger.info("Vision API Fallback Activated (Cost: ~$0.01)", {
        reason: "PDF417 decode failed after 5 attempts",
        estimatedCost: "$0.01",
        provider: "OpenAI GPT-4o Vision"
      });
    }

    try {
      const response = await fetch("/api/ocr/id", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ 
          imageDataUrl,
          isBarcodeFallback // Pass to backend for specialized prompt
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        remoteLogger.error("OCR ID API error", {
          status: response.status,
          errorData,
          wasBarcodeFallback: isBarcodeFallback
        });
        throw new Error(errorData.error || "Failed to extract text from ID");
      }

      const data = await response.json();
      const extractedText = data.text || "";
      
      remoteLogger.info("OCR ID response received", {
        textLength: extractedText.length,
        preview: extractedText.substring(0, 100),
        wasBarcodeFallback: isBarcodeFallback
      });
      
      if (isBarcodeFallback) {
        remoteLogger.info("✅ Vision API Fallback SUCCESS!", {
          textLength: extractedText.length,
          provider: "OpenAI GPT-4o Vision"
        });
      } else {
        remoteLogger.info("✅ ID OCR SUCCESS!", {
          textLength: extractedText.length
        });
      }

      setLiveData(extractedText);
      
      // Use telemetry snapshot if provided, otherwise collect fresh (for backward compatibility)
      let telemetry, cameraMetadata, imageMetrics;
      
      if (telemetrySnapshot) {
        telemetry = telemetrySnapshot.telemetry;
        cameraMetadata = telemetrySnapshot.cameraMetadata;
        imageMetrics = telemetrySnapshot.imageMetrics;
      } else {
        // Fallback: collect telemetry if available
        if (!telemetryCollectorRef.current || !videoRef.current) {
          throw new Error("Telemetry collector not available");
        }
        
        telemetry = await telemetryCollectorRef.current.collectAllTelemetry(0);
        cameraMetadata = telemetryCollectorRef.current.collectCameraMetadata(
          videoRef.current,
          'environment',
          3000
        );
        imageMetrics = await telemetryCollectorRef.current.collectImageMetrics(imageDataUrl);
      }
      
      // If autoSave is enabled, save directly to database
      if (autoSave) {
        // Generate unique scan ID
        const scanId = `scan-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
        
        // Upload image to App Storage
        remoteLogger.info("Uploading image to App Storage");
        const imageUrl = await uploadScanImage(imageDataUrl);
        remoteLogger.info("Image uploaded successfully", { imageUrl });
        
        // Save to database with imageUrl
        const scanData = {
          scanId,
          useCase: 'ocr-id' as UseCase,
          status: 'completed',
          rawText: null,
          parsedFields: null,
          ocrText: extractedText,
          cardData: null,
          imageUrl: imageUrl,
          apiResponse: data,
          apiProvider: 'openai',
          isSuccessful: true,
          ...telemetry,
          ...cameraMetadata,
          ...imageMetrics,
          retryAttempts: 0,
        };
        
        const saveResponse = await fetch("/api/scans", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(scanData),
        });

        if (!saveResponse.ok) {
          throw new Error("Failed to save scan to database");
        }

        remoteLogger.info("OCR ID scan saved to database");
        
        // Clear the processing overlay and show success
        setOcrIdProcessing(null);
        playBeep();
        toast({
          title: "✅ ID Scan Complete!",
          description: "Text extracted and saved",
        });
      } else {
        // Set pending scan for user confirmation (old behavior)
        setPendingScan({
          imageDataUrl,
          text: extractedText,
          ocrText: extractedText,
          apiResponse: data,
          apiProvider: 'openai',
          useCase: 'ocr-id',
          attempt: 0,
          telemetryData: {
            ...telemetry,
            ...cameraMetadata,
            ...imageMetrics,
          }
        });
        
        playBeep();
        
        toast({
          title: "✅ ID Text Extracted!",
          description: "Review and save the extracted information",
        });
      }
      
      return true; // Success
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      if (isBarcodeFallback) {
        remoteLogger.error("❌ Vision API Fallback FAILED", {
          error: errorMessage,
          errorType: error?.constructor?.name,
          provider: "OpenAI GPT-4o Vision"
        });
      } else {
        remoteLogger.error("❌ ID OCR failed", {
          error: errorMessage,
          errorType: error?.constructor?.name
        });
      }
      
      // Collect telemetry and save failed OCR attempt
      // Use telemetry snapshot if provided, otherwise try to collect
      if (telemetrySnapshot || (telemetryCollectorRef.current && videoRef.current)) {
        try {
          let telemetry, cameraMetadata, imageMetrics;
          
          if (telemetrySnapshot) {
            telemetry = telemetrySnapshot.telemetry;
            cameraMetadata = telemetrySnapshot.cameraMetadata;
            imageMetrics = telemetrySnapshot.imageMetrics;
          } else {
            telemetry = await telemetryCollectorRef.current!.collectAllTelemetry(0);
            cameraMetadata = telemetryCollectorRef.current!.collectCameraMetadata(
              videoRef.current!,
              'environment',
              3000
            );
            imageMetrics = await telemetryCollectorRef.current!.collectImageMetrics(imageDataUrl);
          }
          
          lastFailedAttemptRef.current = {
            imageDataUrl,
            telemetryData: {
              ...telemetry,
              ...cameraMetadata,
              ...imageMetrics,
            },
            attempt: 0,
            errorMessage
          };
          
          await saveFailedScan(isBarcodeFallback ? 'pdf417' : 'ocr-id', errorMessage);
        } catch (e) {
          console.error("Error saving failed OCR scan:", e);
        }
      }
      
      // Clear processing overlay if auto-save was enabled
      if (autoSave) {
        setOcrIdProcessing(null);
      }
      
      toast({
        title: "❌ OCR Failed",
        description: errorMessage || "Could not extract text from ID",
        variant: "destructive",
      });
      
      return false; // Failure
    } finally {
      setIsProcessing(false);
    }
  };

  const processOCRCard = async (imageDataUrl: string) => {
    setIsProcessing(true);
    remoteLogger.info("Processing: OCR Payment Card extraction");

    try {
      const response = await fetch("/api/ocr/card", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ imageDataUrl }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        remoteLogger.error("OCR Card API error", {
          status: response.status,
          errorData
        });
        throw new Error(errorData.error || "Failed to extract card information");
      }

      const data = await response.json();
      const extractedText = data.text || "";
      
      remoteLogger.info("OCR Card response received", {
        textLength: extractedText.length,
        preview: extractedText.substring(0, 100)
      });
      
      remoteLogger.info("✅ CARD OCR SUCCESS!", {
        textLength: extractedText.length
      });

      setLiveData(extractedText);
      
      // Collect telemetry for pending scan
      if (!telemetryCollectorRef.current || !videoRef.current) {
        throw new Error("Telemetry collector not available");
      }
      
      const telemetry = await telemetryCollectorRef.current.collectAllTelemetry(0);
      const cameraMetadata = telemetryCollectorRef.current.collectCameraMetadata(
        videoRef.current,
        'environment',
        3000
      );
      const imageMetrics = await telemetryCollectorRef.current.collectImageMetrics(imageDataUrl);
      
      // Set pending scan for user confirmation
      setPendingScan({
        imageDataUrl,
        text: extractedText,
        cardData: { cardInfo: extractedText },
        apiResponse: data,
        apiProvider: 'gemini',
        useCase: 'ocr-card',
        attempt: 0,
        telemetryData: {
          ...telemetry,
          ...cameraMetadata,
          ...imageMetrics,
        }
      });
      
      playBeep();
      
      toast({
        title: "✅ Card Info Extracted!",
        description: "Review and save the extracted information",
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      remoteLogger.error("❌ Card OCR failed", {
        error: errorMessage,
        errorType: error?.constructor?.name
      });
      
      // Collect telemetry and save failed OCR attempt
      if (telemetryCollectorRef.current && videoRef.current) {
        try {
          const telemetry = await telemetryCollectorRef.current.collectAllTelemetry(0);
          const cameraMetadata = telemetryCollectorRef.current.collectCameraMetadata(
            videoRef.current,
            'environment',
            3000
          );
          const imageMetrics = await telemetryCollectorRef.current.collectImageMetrics(imageDataUrl);
          
          lastFailedAttemptRef.current = {
            imageDataUrl,
            telemetryData: {
              ...telemetry,
              ...cameraMetadata,
              ...imageMetrics,
            },
            attempt: 0,
            errorMessage
          };
          
          await saveFailedScan('ocr-card', errorMessage);
        } catch (e) {
          console.error("Error saving failed OCR Card scan:", e);
        }
      }
      
      toast({
        title: "❌ OCR Failed",
        description: errorMessage || "Could not extract card information",
        variant: "destructive",
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const parsePDF417Data = (text: string): Record<string, string> | undefined => {
    const lines = text.split('\n');
    if (lines.length < 5) return undefined;

    const fields: Record<string, string> = {};
    
    const fieldPatterns = [
      { key: 'Last Name', regex: /^DCS(.+)/ },
      { key: 'First Name', regex: /^DAC(.+)/ },
      { key: 'Middle Name', regex: /^DAD(.+)/ },
      { key: 'License Number', regex: /^DAQ(.+)/ },
      { key: 'DOB', regex: /^DBB(.+)/ },
      { key: 'Sex', regex: /^DBC(.+)/ },
      { key: 'Eye Color', regex: /^DAY(.+)/ },
      { key: 'Height', regex: /^DAU(.+)/ },
      { key: 'Address', regex: /^DAG(.+)/ },
      { key: 'City', regex: /^DAI(.+)/ },
      { key: 'State', regex: /^DAJ(.+)/ },
      { key: 'ZIP', regex: /^DAK(.+)/ },
      { key: 'Issue Date', regex: /^DBD(.+)/ },
      { key: 'Expiration Date', regex: /^DBA(.+)/ },
    ];

    for (const line of lines) {
      for (const { key, regex } of fieldPatterns) {
        const match = line.match(regex);
        if (match) {
          fields[key] = match[1].trim();
        }
      }
    }

    return Object.keys(fields).length > 0 ? fields : undefined;
  };

  // Save failed scan to database with telemetry
  const saveFailedScan = async (useCase: UseCase, errorMessage: string) => {
    if (!lastFailedAttemptRef.current) {
      remoteLogger.warn("No failed attempt data to save");
      return;
    }

    const { imageDataUrl, telemetryData, attempt } = lastFailedAttemptRef.current;
    
    // Use existing transaction ID or generate new one
    const scanId = currentTransactionId || `scan-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
    const isUpdating = !!currentTransactionId;
    
    const scanData = {
      scanId,
      useCase,
      status: 'failed',
      imageDataUrl,
      rawText: null,
      isSuccessful: false,
      errorMessage,
      retryAttempts: attempt,
      apiProvider: (useCase === 'pdf417' || useCase === 'pdf417-2') ? 'zxing' : useCase === 'ocr-id' ? 'openai' : 'gemini',
      ...telemetryData,
    };

    try {
      remoteLogger.info("Saving FAILED scan to database", {
        scanId,
        useCase,
        attempts: attempt,
        errorMessage,
        isUpdating
      });

      // Update existing transaction or create new record
      const url = isUpdating ? `/api/scans/${scanId}` : "/api/scans";
      const method = isUpdating ? 'PATCH' : 'POST';

      const response = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(scanData),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || "Failed to save scan");
      }

      remoteLogger.info(`Failed scan ${isUpdating ? 'updated' : 'saved'} successfully`, { scanId, useCase, isUpdating });
      
      // Clear transaction ID after successful save
      if (isUpdating) {
        setCurrentTransactionId(null);
      }
    } catch (error) {
      remoteLogger.error("Error saving failed scan to database", {
        error: error instanceof Error ? error.message : String(error)
      });
    }
  };

  /**
   * Fetch stored device configuration from database
   */
  const fetchDeviceConfig = async (): Promise<OptimalConstraints | null> => {
    try {
      const userAgent = encodeURIComponent(navigator.userAgent);
      const response = await fetch(`/api/devices/${userAgent}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          remoteLogger.info("No stored device config found - will use defaults");
          return null;
        }
        throw new Error(`Failed to fetch device config: ${response.status}`);
      }
      
      const device = await response.json();
      
      if (device.optimalConstraints) {
        remoteLogger.info("Loaded device config from database", {
          hasPdf417: !!device.optimalConstraints.pdf417,
          hasOcrId: !!device.optimalConstraints.ocrId,
          hasOcrCard: !!device.optimalConstraints.ocrCard
        });
        return device.optimalConstraints;
      }
      
      return null;
    } catch (error) {
      remoteLogger.warn("Failed to fetch device config", {
        error: error instanceof Error ? error.message : String(error)
      });
      return null;
    }
  };

  /**
   * Track device camera capabilities in database
   * Collects ALL camera fingerprints (not just active camera) for complete device profiling
   */
  const trackDeviceCapabilities = async (videoTrack: MediaStreamTrack, deviceId?: string) => {
    try {
      remoteLogger.info("trackDeviceCapabilities: Starting");
      
      const capabilities: any = videoTrack.getCapabilities();
      remoteLogger.info("trackDeviceCapabilities: Got capabilities", {
        hasWidth: !!capabilities.width,
        hasHeight: !!capabilities.height,
        hasFocusMode: !!capabilities.focusMode,
        hasTorch: !!capabilities.torch
      });
      
      // Convert capabilities to CameraCapabilities format (for active camera)
      const activeCameraCapabilities: CameraCapabilities = {
        deviceId: deviceId,
        label: videoTrack.label,
        width: capabilities.width,
        height: capabilities.height,
        aspectRatio: capabilities.aspectRatio,
        frameRate: capabilities.frameRate,
        focusMode: capabilities.focusMode,
        focusDistance: capabilities.focusDistance,
        exposureMode: capabilities.exposureMode,
        exposureCompensation: capabilities.exposureCompensation,
        exposureTime: capabilities.exposureTime,
        iso: capabilities.iso,
        whiteBalanceMode: capabilities.whiteBalanceMode,
        colorTemperature: capabilities.colorTemperature,
        torch: capabilities.torch,
        zoom: capabilities.zoom,
        brightness: capabilities.brightness,
        contrast: capabilities.contrast,
        saturation: capabilities.saturation,
        sharpness: capabilities.sharpness,
      };
      
      // Detect device type
      const userAgent = navigator.userAgent;
      let deviceType = 'Unknown';
      if (/iPhone|iPad|iPod/.test(userAgent)) deviceType = 'iOS';
      else if (/Android/.test(userAgent)) deviceType = 'Android';
      else if (/Windows/.test(userAgent)) deviceType = 'Windows';
      else if (/Mac/.test(userAgent)) deviceType = 'macOS';
      else if (/Linux/.test(userAgent)) deviceType = 'Linux';
      
      remoteLogger.info("trackDeviceCapabilities: Device type detected", { deviceType });
      
      // Generate optimal constraints for this device
      const optimalConstraints = generateOptimalConstraints(activeCameraCapabilities, deviceType);
      remoteLogger.info("trackDeviceCapabilities: Generated optimal constraints", {
        hasPdf417: !!optimalConstraints.pdf417,
        hasOcrId: !!optimalConstraints.ocrId,
        hasOcrCard: !!optimalConstraints.ocrCard
      });
      
      // Collect ALL camera fingerprints (like we do in scans) for comprehensive device type profiling
      let cameraCount = 1;
      let allCameraCapabilities: any[] = [];
      
      try {
        // iOS Safari needs a moment after camera permission to enumerate all cameras
        // Without this delay, it often returns only 1 camera instead of the full list
        if (deviceType === 'iOS') {
          await new Promise(resolve => setTimeout(resolve, 500));
        }
        
        const allDevices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = allDevices.filter(d => d.kind === 'videoinput');
        cameraCount = videoInputs.length;
        
        remoteLogger.info("trackDeviceCapabilities: Enumerating all cameras", { 
          totalCameras: cameraCount,
          isIOS: deviceType === 'iOS',
          usedDelay: deviceType === 'iOS'
        });
        
        // For each camera, collect full fingerprint data (deviceId, groupId, label, kind)
        // Note: We can't get capabilities without opening streams, so we'll collect what's available from enumeration
        allCameraCapabilities = videoInputs.map(device => ({
          deviceId: device.deviceId,
          groupId: device.groupId,
          label: device.label,
          kind: device.kind,
          // Mark which camera is currently active
          isActive: device.deviceId === deviceId
        }));
        
        remoteLogger.info("trackDeviceCapabilities: Collected camera list", { 
          cameraCount,
          activeCameraId: deviceId 
        });
      } catch (enumError) {
        remoteLogger.warn("Failed to enumerate all cameras", { error: String(enumError) });
      }
      
      // Generate device type fingerprint hash (same logic as server)
      const hardwareConcurrency = navigator.hardwareConcurrency || 0;
      const maxTouchPoints = navigator.maxTouchPoints || 0;
      
      const fingerprintComponents = [
        navigator.userAgent,
        String(cameraCount),
        String(hardwareConcurrency),
        String(maxTouchPoints),
      ];
      const fingerprintString = fingerprintComponents.join('|');
      
      // Use SubtleCrypto to generate SHA-256 hash
      const encoder = new TextEncoder();
      const data = encoder.encode(fingerprintString);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      const deviceTypeFingerprintHash = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
      
      // Send to backend with ALL camera info
      const deviceData = {
        userAgent: navigator.userAgent,
        deviceType,
        platform: navigator.platform,
        cameraCount,
        hardwareConcurrency,
        maxTouchPoints,
        deviceTypeFingerprintHash,
        cameraCapabilities: allCameraCapabilities, // Send array of all cameras
        optimalConstraints,
      };
      
      remoteLogger.info("trackDeviceCapabilities: Sending to backend", {
        deviceType,
        fingerprintHash: deviceTypeFingerprintHash.substring(0, 16) + '...',
        dataSize: JSON.stringify(deviceData).length
      });
      
      const response = await fetch("/api/devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(deviceData),
      });
      
      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`Failed to track device: ${response.status} - ${errorText}`);
      }
      
      const result = await response.json();
      remoteLogger.info("Device capabilities tracked successfully", {
        deviceId: result.id,
        hasCapabilitiesInResult: !!result.cameraCapabilities,
        hasConstraintsInResult: !!result.optimalConstraints
      });
    } catch (error) {
      // Non-critical error - log but don't block camera
      remoteLogger.error("Failed to track device capabilities", {
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined
      });
    }
  };

  const startCamera = async () => {
    if (!codeReaderRef.current) {
      remoteLogger.error("ZXing PDF417: Code reader not available");
      return;
    }

    setIsInitializing(true);
    remoteLogger.info("ZXing PDF417: Starting camera initialization", {
      deviceTypeId: deviceTypeId,
      useDynamSoft: deviceTypeId === 422
    });
    
    // Initialize telemetry collector BEFORE camera init (so we can collect data even if camera fails)
    telemetryCollectorRef.current = new TelemetryCollector();
    scanStartTimeRef.current = Date.now();
    
    // Start motion tracking and IP geolocation in background (non-blocking)
    telemetryCollectorRef.current.startMotionTracking().catch(error => {
      remoteLogger.warn("ZXing PDF417: Could not start motion tracking", { error });
    });
    telemetryCollectorRef.current.fetchIPGeolocation();
    
    try {
      // Device 422: Use DynamSoft (Dynamsoft II approach) to avoid iOS black screen bug
      if (deviceTypeId === 422) {
        remoteLogger.info("Device 422: Using Dynamsoft II approach with CaptureVisionRouter");
        
        // Initialize DynamSoft license
        await initLicense();
        
        // Create CameraView
        if (!cameraViewRef.current && containerRef.current) {
          cameraViewRef.current = await CameraView.createInstance(containerRef.current);
          await new Promise(resolve => setTimeout(resolve, 500));
          remoteLogger.info("Device 422: CameraView created");
        }
        
        // Create CameraEnhancer
        if (!cameraEnhancerRef.current && cameraViewRef.current) {
          cameraEnhancerRef.current = await CameraEnhancer.createInstance(cameraViewRef.current);
          
          // Set resolution
          try {
            await cameraEnhancerRef.current.setResolution({ width: 1920, height: 1080 });
            remoteLogger.info("Device 422: Resolution set to 1920x1080");
          } catch (e) {
            remoteLogger.warn("Device 422: Resolution setting not supported");
          }
          
          // Configure scan region for PDF417 (middle-left area where driver's license barcodes appear)
          cameraEnhancerRef.current.setScanRegion({
            x: 5,
            y: 30,
            width: 90,
            height: 40,
            isMeasuredInPercentage: true
          });
          remoteLogger.info("Device 422: Scan region configured");
        }
        
        // Create CaptureVisionRouter (the actual barcode decoder)
        if (!routerRef.current) {
          routerRef.current = await CaptureVisionRouter.createInstance();
          
          if (cameraEnhancerRef.current) {
            routerRef.current.setInput(cameraEnhancerRef.current);
            remoteLogger.info("Device 422: Router input set to CameraEnhancer");
          }

          // Set up result receiver to handle decoded barcodes
          const resultReceiver: CapturedResultReceiver = {
            onDecodedBarcodesReceived: (result) => {
              const items = (result as any).barcodeResultItems;
              if (!items || items.length === 0) {
                setLiveData("");
                return;
              }

              // Process the first PDF417 barcode found
              const pdf417 = items.find((item: any) => item.formatString === "PDF417");
              if (pdf417 && pdf417.text) {
                remoteLogger.info("Device 422: PDF417 detected by Dynamsoft router", {
                  textLength: pdf417.text.length
                });
                
                // Stop capturing to prevent multiple detections
                if (routerRef.current) {
                  routerRef.current.stopCapturing();
                }
                
                // Process the barcode result through our existing PDF417 handler
                const imageDataUrl = ""; // Dynamsoft doesn't provide image, we'll capture it separately if needed
                processPDF417(imageDataUrl, 1).catch(error => {
                  remoteLogger.error("Device 422: Error processing PDF417", { error });
                });
              }
            }
          };

          routerRef.current.addResultReceiver(resultReceiver);
          remoteLogger.info("Device 422: Result receiver configured");
        }
        
        // Open camera
        if (cameraEnhancerRef.current) {
          try {
            await cameraEnhancerRef.current.open();
            remoteLogger.info("Device 422: Camera opened");
          } catch (openError) {
            remoteLogger.warn("Device 422: Camera open error, retrying", { error: openError });
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            try {
              await cameraEnhancerRef.current.open();
              remoteLogger.info("Device 422: Camera opened on retry");
            } catch (retryError) {
              remoteLogger.error("Device 422: Camera open retry failed", { error: retryError });
              throw new Error("Failed to open camera after retry. Please check permissions and try again.");
            }
          }
        }
        
        // Start capturing barcodes
        if (routerRef.current) {
          await routerRef.current.startCapturing("ReadBarcodes_Balance");
          remoteLogger.info("Device 422: Started capturing with Dynamsoft router");
        }
        
        setIsInitializing(false);
        setIsScanning(true);
        
        // Track transaction
        initiateTransaction(selectedUseCase).then(transactionId => {
          if (transactionId) {
            setCurrentTransactionId(transactionId);
            remoteLogger.info("Transaction initiated for scan", { transactionId, useCase: selectedUseCase });
          }
        }).catch(error => {
          remoteLogger.error("Failed to initiate transaction", { error });
        });
        
        return; // Exit early for device 422
      }
      
      // All other devices: Use standard getUserMedia approach
      if (!videoRef.current) {
        remoteLogger.error("ZXing PDF417: Video ref not available");
        return;
      }
      
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
      
      // Default constraints (good enough for most devices)
      const defaultConstraints: MediaStreamConstraints = {
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          aspectRatio: isIOS ? { ideal: 16/9 } : undefined,
          facingMode: 'environment'
        }
      };

      remoteLogger.info("ZXing PDF417: Requesting camera with default constraints");
      const stream = await navigator.mediaDevices.getUserMedia(defaultConstraints);
      remoteLogger.info("ZXing PDF417: Camera stream obtained");

      // Store the MediaStream for cleanup
      streamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      
      // Set the stream to the video element IMMEDIATELY (show UI)
      if (videoRef.current) {
        remoteLogger.info("ZXing PDF417: Setting stream to video element");
        videoRef.current.srcObject = stream;
        
        // iOS Safari requires waiting for metadata before playing
        await new Promise<void>((resolve) => {
          const video = videoRef.current!;
          if (video.readyState >= 2) {
            // Metadata already loaded
            resolve();
          } else {
            video.addEventListener('loadedmetadata', () => resolve(), { once: true });
          }
        });
        
        await videoRef.current.play();
        
        // iOS Safari fix: Force video dimensions after metadata loads
        if (videoRef.current.videoWidth > 0 && videoRef.current.videoHeight > 0) {
          videoRef.current.style.width = '100%';
          videoRef.current.style.height = '100%';
          videoRef.current.setAttribute('width', String(videoRef.current.videoWidth));
          videoRef.current.setAttribute('height', String(videoRef.current.videoHeight));
        }
        
        // Force a small delay to ensure rendering
        await new Promise(resolve => setTimeout(resolve, 100));
        
        remoteLogger.info("ZXing PDF417: Video element playing", {
          videoWidth: videoRef.current.videoWidth,
          videoHeight: videoRef.current.videoHeight,
          readyState: videoRef.current.readyState,
          paused: videoRef.current.paused
        });
      }

      // Get camera capabilities for autofocus setup
      const capabilities: any = videoTrack.getCapabilities();
      const settings: any = videoTrack.getSettings();
      
      console.log("[ZXing PDF417] Camera capabilities:", capabilities);
      console.log("[ZXing PDF417] Initial settings:", settings);
      
      // Apply optimal constraints for barcode scanning
      const advancedConstraints: any[] = [];
      
      // Continuous autofocus is critical for barcode scanning
      if (capabilities.focusMode && capabilities.focusMode.includes('continuous')) {
        advancedConstraints.push({ focusMode: 'continuous' });
        remoteLogger.info("ZXing PDF417: Enabling continuous autofocus for Android");
      } else if (capabilities.focusMode && capabilities.focusMode.includes('single-shot')) {
        advancedConstraints.push({ focusMode: 'single-shot' });
        remoteLogger.info("ZXing PDF417: Enabling single-shot autofocus for iOS");
      }
      
      // Enable torch (flashlight) support for low-light scanning (off by default)
      if (capabilities.torch) {
        advancedConstraints.push({ torch: false });
        remoteLogger.info("ZXing PDF417: Torch capability available");
      }
      
      // Apply all constraints at once
      if (advancedConstraints.length > 0) {
        try {
          await videoTrack.applyConstraints({ advanced: advancedConstraints });
          const newSettings = videoTrack.getSettings();
          remoteLogger.info("ZXing PDF417: Camera constraints applied successfully", {
            focusMode: newSettings.focusMode,
            torch: newSettings.torch,
            zoom: newSettings.zoom
          });
          console.log("[ZXing PDF417] Camera settings after constraints:", newSettings);
        } catch (error) {
          remoteLogger.error("ZXing PDF417: Failed to apply camera constraints", {
            error: error instanceof Error ? error.message : String(error),
            requestedConstraints: advancedConstraints
          });
          console.error("[ZXing PDF417] Failed to apply constraints:", error);
        }
      } else {
        remoteLogger.warn("ZXing PDF417: No autofocus modes available", {
          supportedModes: capabilities.focusMode
        });
      }
      
      // Device 422 Fix: Clone track for processing to avoid black screen bug
      // When canvas reads from video element, Safari detaches it from compositor
      // Only apply this fix for deviceTypeId 422 (specific iOS device with known bug)
      // All other devices (including other iOS devices) use normal video element
      if (deviceTypeId === 422) {
        remoteLogger.info("Device 422 detected: Applying processing video clone fix");
        const clonedTrack = videoTrack.clone();
        const processingStream = new MediaStream([clonedTrack]);
        
        // Create hidden video for processing
        if (!processingVideoRef.current) {
          processingVideoRef.current = document.createElement('video');
          processingVideoRef.current.playsInline = true;
          processingVideoRef.current.muted = true;
          processingVideoRef.current.style.display = 'none';
          document.body.appendChild(processingVideoRef.current);
        }
        
        processingVideoRef.current.srcObject = processingStream;
        
        // Wait for metadata before playing
        await new Promise<void>((resolve) => {
          const pVideo = processingVideoRef.current!;
          if (pVideo.readyState >= 2) {
            resolve();
          } else {
            pVideo.addEventListener('loadedmetadata', () => resolve(), { once: true });
          }
        });
        
        await processingVideoRef.current.play();
        
        // Extra delay to ensure processing video is fully initialized
        await new Promise(resolve => setTimeout(resolve, 200));
        
        remoteLogger.info("Device 422: Processing video clone created successfully", {
          processingWidth: processingVideoRef.current.videoWidth,
          processingHeight: processingVideoRef.current.videoHeight,
          readyState: processingVideoRef.current.readyState
        });
      } else {
        remoteLogger.info("Not device 422: Using normal video element", {
          deviceTypeId: deviceTypeId,
          reason: deviceTypeId === null ? "Device type not yet determined" : "Different device type"
        });
      }
      
      // Show UI immediately - camera is ready!
      setIsInitializing(false);
      
      // IMPORTANT: Set isScanning AFTER a delay to ensure video renders first on iOS
      setTimeout(() => {
        setIsScanning(true);
      }, 500);
      
      // Track device capabilities in background (non-blocking)
      trackDeviceCapabilities(videoTrack, undefined).catch(err => {
        remoteLogger.warn("Failed to track device capabilities", {
          error: err instanceof Error ? err.message : String(err)
        });
      });
      
      // Initiate transaction in background (non-blocking)
      initiateTransaction(selectedUseCase).then(transactionId => {
        if (transactionId) {
          setCurrentTransactionId(transactionId);
          remoteLogger.info("Transaction initiated for scan", { transactionId, useCase: selectedUseCase });
        }
      }).catch(error => {
        remoteLogger.error("Failed to initiate transaction", { error });
      });
      
      // Telemetry collector already initialized at start of startCamera()
      
      // Draw scan region box on canvas
      const drawScanRegion = () => {
        // Device 422: Skip ALL canvas operations to avoid compositor issues
        if (deviceTypeId === 422) {
          // Continue animation loop for safety but don't touch canvas at all
          if (isScanning && streamRef.current && videoRef.current?.srcObject) {
            animationFrameRef.current = requestAnimationFrame(drawScanRegion);
          }
          return;
        }
        
        const canvas = canvasRef.current;
        const video = videoRef.current;
        
        if (!canvas || !video) return;
        
        // Set canvas size to match video
        canvas.width = video.videoWidth || video.clientWidth;
        canvas.height = video.videoHeight || video.clientHeight;
        
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Define scan region (matching Dynamsoft's zonal scan)
        const region = {
          x: canvas.width * 0.05,
          y: canvas.height * 0.30,
          width: canvas.width * 0.90,
          height: canvas.height * 0.40 - 10
        };
        
        // Draw semi-transparent overlay outside scan region
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.fillRect(0, 0, canvas.width, region.y); // Top
        ctx.fillRect(0, region.y, region.x, region.height); // Left
        ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height); // Right
        ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height)); // Bottom
        
        // Draw scan region border
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 12;
        ctx.strokeRect(region.x, region.y, region.width, region.height);
        
        // Draw corner brackets
        const cornerLength = 30;
        ctx.strokeStyle = '#00ff00';
        ctx.lineWidth = 16;
        
        // Top-left corner
        ctx.beginPath();
        ctx.moveTo(region.x, region.y + cornerLength);
        ctx.lineTo(region.x, region.y);
        ctx.lineTo(region.x + cornerLength, region.y);
        ctx.stroke();
        
        // Top-right corner
        ctx.beginPath();
        ctx.moveTo(region.x + region.width - cornerLength, region.y);
        ctx.lineTo(region.x + region.width, region.y);
        ctx.lineTo(region.x + region.width, region.y + cornerLength);
        ctx.stroke();
        
        // Bottom-left corner
        ctx.beginPath();
        ctx.moveTo(region.x, region.y + region.height - cornerLength);
        ctx.lineTo(region.x, region.y + region.height);
        ctx.lineTo(region.x + cornerLength, region.y + region.height);
        ctx.stroke();
        
        // Bottom-right corner
        ctx.beginPath();
        ctx.moveTo(region.x + region.width - cornerLength, region.y + region.height);
        ctx.lineTo(region.x + region.width, region.y + region.height);
        ctx.lineTo(region.x + region.width, region.y + region.height - cornerLength);
        ctx.stroke();
        
        // Add text hint - iOS-specific instruction for PDF417
        ctx.font = '16px sans-serif';
        ctx.fillStyle = '#00ff00';
        ctx.textAlign = 'center';
        const currentUseCase = USE_CASES.find(uc => uc.id === selectedUseCase);
        const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
        
        let instructionText = currentUseCase?.overlayText || 'Position item here';
        if (isIOS && (selectedUseCase === 'pdf417' || selectedUseCase === 'pdf417-2')) {
          instructionText = 'Hold barcode close to frame and slowly move backwards';
        }
        
        ctx.fillText(instructionText, canvas.width / 2, region.y - 20);
        
        // Continue animation loop - with safety check
        // Check both isScanning flag and that video stream is still active
        if (isScanning && streamRef.current && videoRef.current?.srcObject) {
          animationFrameRef.current = requestAnimationFrame(drawScanRegion);
        }
      };
      
      // Start drawing immediately
      setTimeout(() => {
        drawScanRegion();
      }, 100);
      
      // Disable example mode - it blocks the video on iOS
      // Start scanning immediately for all use cases
      remoteLogger.info("ZXing PDF417: Starting normal scanning process");
      
      // Capture and process function with retry support
      const captureAndProcess = async (attemptNumber: number) => {
        remoteLogger.info(`ZXing PDF417: Taking snapshot (Attempt ${attemptNumber}/5, after 3s focus delay)`);

        // Device 422: Skip manual capture - CaptureVisionRouter handles everything automatically
        if (deviceTypeId === 422) {
          remoteLogger.info("Device 422: Using Dynamsoft CaptureVisionRouter - no manual capture needed");
          return;
        }

        // All other devices: Standard video capture approach
        const canvas = canvasRef.current;
        const video = videoRef.current;
        
        if (canvas && video && video.readyState === video.HAVE_ENOUGH_DATA) {
          const region = {
            x: canvas.width * 0.05,
            y: canvas.height * 0.30,
            width: canvas.width * 0.90,
            height: canvas.height * 0.40 - 10
          };
          
          if (!offscreenCanvasRef.current) {
            offscreenCanvasRef.current = document.createElement('canvas');
          }
          
          const offscreenCanvas = offscreenCanvasRef.current;
          
          // CRITICAL FIX: Capture at FULL camera resolution, not CSS-scaled size
          // Get actual track settings for true camera resolution
          const stream = streamRef.current;
          let captureWidth = region.width;
          let captureHeight = region.height;
          let scaleX = 1;
          let scaleY = 1;
          
          if (stream) {
            const videoTrack = stream.getVideoTracks()[0];
            const settings = videoTrack.getSettings();
            
            // Calculate scale factor between video element and actual camera resolution
            scaleX = (settings.width || video.videoWidth) / video.videoWidth;
            scaleY = (settings.height || video.videoHeight) / video.videoHeight;
            
            // Scale the ROI to match full camera resolution
            captureWidth = Math.floor(region.width * scaleX);
            captureHeight = Math.floor(region.height * scaleY);
            
            remoteLogger.info("ZXing PDF417: Capture resolution scaling", {
              videoElementSize: `${video.videoWidth}x${video.videoHeight}`,
              cameraResolution: `${settings.width}x${settings.height}`,
              roiSize: `${region.width}x${region.height}`,
              scaledROI: `${captureWidth}x${captureHeight}`,
              scaleFactors: `${scaleX.toFixed(2)}x, ${scaleY.toFixed(2)}y`
            });
          }
          
          offscreenCanvas.width = captureWidth;
          offscreenCanvas.height = captureHeight;
          
          const offscreenCtx = offscreenCanvas.getContext('2d');
          if (offscreenCtx) {
            // Draw the ROI region at FULL camera resolution
            offscreenCtx.drawImage(
              video,
              region.x, region.y, region.width, region.height,
              0, 0, captureWidth, captureHeight
            );
            
            const imageDataUrl = offscreenCanvas.toDataURL('image/png');
            
            // Show yellow flash overlay for 150ms to indicate capture
            setShowCaptureFlash(true);
            setTimeout(() => setShowCaptureFlash(false), 150);
            
            // DO NOT show captured image - keep viewfinder running
            // Process in background silently
            
            remoteLogger.info("ZXing PDF417: Processing capture in background", {
              imageSize: `${offscreenCanvas.width}x${offscreenCanvas.height}`,
              dataUrlLength: imageDataUrl.length,
              attempt: attemptNumber
            });
            
            // Route to the appropriate processing handler based on selected use case
            let success = false;
            
            switch (selectedUseCase as UseCase) {
              case "pdf417":
                success = await processPDF417(imageDataUrl, attemptNumber);
                
                // If PDF417 failed and we have attempts left, retry SILENTLY
                if (!success && attemptNumber < 5) {
                  setRetryAttempt(attemptNumber);
                  
                  // NO toast notification - silent retry
                  remoteLogger.info(`PDF417 decode failed - silent retry ${attemptNumber}/5`);
                  
                  // Wait 3 seconds for autofocus, then try again
                  setTimeout(() => {
                    captureAndProcess(attemptNumber + 1);
                  }, 3000);
                  return; // Don't stop camera - keep viewfinder running
                } else if (!success && attemptNumber >= 5) {
                  // All attempts exhausted
                  
                  // iOS FALLBACK: Try Vision API for PDF417 extraction
                  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
                  if (isIOS) {
                    remoteLogger.info("PDF417 failed on iOS - attempting Vision API fallback");
                    toast({
                      title: "Trying Alternative Method",
                      description: "Switching to AI vision analysis",
                    });
                    
                    // Use OpenAI Vision with barcode-specific prompt
                    const fallbackSuccess = await processOCRID(imageDataUrl, true);
                    if (fallbackSuccess) {
                      // Vision API succeeded - stop here
                      stopCamera();
                      return;
                    } else {
                      remoteLogger.error("Vision API fallback also failed");
                      // Fall through to error below
                    }
                  }
                  
                  // Save failed scan to database
                  const errorMsg = "Could not decode PDF417 barcode after 5 attempts" + (isIOS ? " (Vision API fallback also failed)" : "");
                  await saveFailedScan(selectedUseCase, errorMsg);
                  
                  // iOS: Show red X overlay with saved image
                  if (isIOS) {
                    setIosAutoSaveFailure({
                      imageDataUrl: imageDataUrl,
                      errorMessage: errorMsg
                    });
                    setRetryAttempt(0);
                    stopCamera();
                  } else {
                    // Non-iOS: Show error toast
                    toast({
                      title: "❌ Decode Failed",
                      description: "Could not decode barcode after 5 attempts. Please ensure barcode is clear and well-lit.",
                      variant: "destructive",
                    });
                    setRetryAttempt(0);
                    stopCamera();
                  }
                }
                break;
              case "pdf417-2":
                // PDF417-2: Use OCR-ID style capture (instant green check, background processing)
                // but submit to ZXing barcode decoder instead of Vision API
                
                // Collect telemetry snapshot BEFORE stopping camera
                const telemetrySnapshotPDF417_2 = telemetryCollectorRef.current && videoRef.current ? {
                  telemetry: await telemetryCollectorRef.current.collectAllTelemetry(0),
                  cameraMetadata: telemetryCollectorRef.current.collectCameraMetadata(
                    videoRef.current,
                    'environment',
                    3000
                  ),
                  imageMetrics: await telemetryCollectorRef.current.collectImageMetrics(imageDataUrl)
                } : undefined;
                
                // Show green check immediately
                setOcrIdProcessing({ imageDataUrl });
                stopCamera(); // Stop camera immediately (cleans up telemetry)
                
                // Process barcode in background with ZXing decoder
                processPDF417Background(imageDataUrl, telemetrySnapshotPDF417_2).catch((error) => {
                  console.error("Background PDF417-2 processing error:", error);
                  setOcrIdProcessing(null);
                });
                break;
              case "ocr-id":
                // Collect telemetry snapshot BEFORE stopping camera
                const telemetrySnapshot = telemetryCollectorRef.current && videoRef.current ? {
                  telemetry: await telemetryCollectorRef.current.collectAllTelemetry(0),
                  cameraMetadata: telemetryCollectorRef.current.collectCameraMetadata(
                    videoRef.current,
                    'environment',
                    3000
                  ),
                  imageMetrics: await telemetryCollectorRef.current.collectImageMetrics(imageDataUrl)
                } : undefined;
                
                // Show green check immediately
                setOcrIdProcessing({ imageDataUrl });
                stopCamera(); // Stop camera immediately (cleans up telemetry)
                
                // Process OCR in background with pre-collected telemetry
                processOCRID(imageDataUrl, false, true, telemetrySnapshot).catch((error) => {
                  console.error("Background OCR processing error:", error);
                  setOcrIdProcessing(null);
                });
                break;
              case "ocr-card":
                await processOCRCard(imageDataUrl);
                stopCamera(); // Only stop for OCR scans
                break;
            }
            
            // For PDF417, camera is stopped in success/failure handlers
            // For OCR, camera is stopped after processing
          }
        }
      };
      
      // Wait 3 seconds for camera autofocus to lock on and stabilize, then take first picture
      setTimeout(() => {
        setRetryAttempt(0); // Reset retry counter
        captureAndProcess(1); // Start with attempt 1
      }, 3000);
      
      setTimeout(() => {
        // Initial draw (not used anymore but keep structure)
      }, 100);
      
      remoteLogger.info("ZXing PDF417: Camera started with region-restricted scanning");
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : "Failed to start camera";
      console.error("Failed to start camera:", error);
      remoteLogger.error("ZXing PDF417: Camera start failed", {
        error: errorMsg,
        stack: error instanceof Error ? error.stack : undefined
      });
      
      // Save camera initialization failure to database with FULL telemetry
      const scanId = `scan-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
      
      // Collect full telemetry including camera enumeration (even though camera failed)
      let telemetry: any = {};
      if (telemetryCollectorRef.current) {
        try {
          telemetry = await telemetryCollectorRef.current.collectAllTelemetry(0);
          remoteLogger.info("Collected telemetry for camera init failure", {
            hasTelemetryCollector: !!telemetryCollectorRef.current,
            hasCameraCount: telemetry.cameraCount !== undefined,
            cameraCount: telemetry.cameraCount,
            hasAvailableCameras: !!telemetry.availableCameras,
            availableCamerasLength: telemetry.availableCameras?.length,
            telemetryKeys: Object.keys(telemetry).length,
          });
        } catch (telemetryError) {
          remoteLogger.error("Failed to collect telemetry for camera init failure", {
            error: telemetryError instanceof Error ? telemetryError.message : String(telemetryError),
            stack: telemetryError instanceof Error ? telemetryError.stack : undefined,
          });
        }
      } else {
        remoteLogger.error("Telemetry collector is NULL during camera init failure!");
      }
      
      // Ensure camera fields are NEVER null (set defaults if not collected)
      if (telemetry.cameraCount === undefined || telemetry.cameraCount === null) {
        telemetry.cameraCount = 0;
      }
      if (!telemetry.availableCameras) {
        telemetry.availableCameras = [];
      }
      
      const scanData = {
        scanId,
        useCase: selectedUseCase,
        imageDataUrl: null,
        rawText: null,
        isSuccessful: false,
        errorMessage: `Camera initialization failed: ${errorMsg}`,
        retryAttempts: 0,
        apiProvider: (selectedUseCase === 'pdf417' || selectedUseCase === 'pdf417-2') ? 'zxing' : selectedUseCase === 'ocr-id' ? 'openai' : 'gemini',
        ...telemetry, // Include ALL telemetry fields (camera count, available cameras, GPS, battery, etc.)
      };
      
      try {
        remoteLogger.info("Saving camera initialization failure to database", { scanId });
        const response = await fetch("/api/scans", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(scanData),
        });
        if (response.ok) {
          remoteLogger.info("Camera failure saved to database", { scanId });
        }
      } catch (e) {
        remoteLogger.error("Error saving camera failure", {
          error: e instanceof Error ? e.message : String(e)
        });
      }
      
      toast({
        title: "Camera Error",
        description: errorMsg,
        variant: "destructive",
      });
      setIsInitializing(false);
    }
  };

  // Function to start normal scanning process (after OK is clicked in example mode)
  const startNormalScanning = () => {
    remoteLogger.info("ZXing PDF417: Starting normal scanning process");
    setShowExampleMode(false);
    
    // Now start the normal capture and process flow
    const captureAndProcess = async (attemptNumber: number) => {
      remoteLogger.info(`ZXing PDF417: Taking snapshot (Attempt ${attemptNumber}/5, after 3s focus delay)`);

      // Device 422: Use processing video to avoid black screen bug
      const video = (deviceTypeId === 422 && processingVideoRef.current) ? processingVideoRef.current : videoRef.current;
      const canvas = canvasRef.current;

      if (video && canvas && video.readyState === video.HAVE_ENOUGH_DATA) {
        // Create offscreen canvas
        const offscreenCanvas = document.createElement('canvas');
        offscreenCanvas.width = video.videoWidth;
        offscreenCanvas.height = video.videoHeight;
        const offscreenCtx = offscreenCanvas.getContext('2d');

        if (offscreenCtx) {
          offscreenCtx.drawImage(video, 0, 0);
          const imageDataUrl = offscreenCanvas.toDataURL('image/jpeg', 0.95);
          
          // Show capture flash
          setShowCaptureFlash(true);
          setTimeout(() => setShowCaptureFlash(false), 150);
          
          remoteLogger.info("ZXing PDF417: Processing capture in background", {
            imageSize: `${offscreenCanvas.width}x${offscreenCanvas.height}`,
            dataUrlLength: imageDataUrl.length,
            attempt: attemptNumber
          });
          
          // Process PDF417
          const success = await processPDF417(imageDataUrl, attemptNumber);
          
          // If PDF417 failed and we have attempts left, retry SILENTLY
          if (!success && attemptNumber < 5) {
            setRetryAttempt(attemptNumber);
            remoteLogger.info(`PDF417 decode failed - silent retry ${attemptNumber}/5`);
            
            // Wait 3 seconds for autofocus, then try again
            setTimeout(() => {
              captureAndProcess(attemptNumber + 1);
            }, 3000);
            return;
          } else if (!success && attemptNumber >= 5) {
            // All attempts exhausted - handle failure
            const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
            if (isIOS) {
              remoteLogger.info("PDF417 failed on iOS - attempting Vision API fallback");
              toast({
                title: "Trying Alternative Method",
                description: "Switching to AI vision analysis",
              });
              
              const fallbackSuccess = await processOCRID(imageDataUrl, true);
              if (fallbackSuccess) {
                stopCamera();
                return;
              } else {
                remoteLogger.error("Vision API fallback also failed");
              }
            }
            
            const errorMsg = "Could not decode PDF417 barcode after 5 attempts" + (isIOS ? " (Vision API fallback also failed)" : "");
            await saveFailedScan(selectedUseCase, errorMsg);
            
            if (isIOS) {
              setIosAutoSaveFailure({
                imageDataUrl: imageDataUrl,
                errorMessage: errorMsg
              });
              setRetryAttempt(0);
              stopCamera();
            } else {
              toast({
                title: "❌ Decode Failed",
                description: "Could not decode barcode after 5 attempts. Please ensure barcode is clear and well-lit.",
                variant: "destructive",
              });
              setRetryAttempt(0);
              stopCamera();
            }
          }
        }
      }
    };
    
    // Wait 3 seconds for camera autofocus to lock on and stabilize, then take first picture
    setTimeout(() => {
      setRetryAttempt(0);
      captureAndProcess(1);
    }, 3000);
  };
  
  const stopCamera = () => {
    // Mark transaction as cancelled if it exists and hasn't been completed
    if (currentTransactionId) {
      updateTransaction(currentTransactionId, 'cancelled').catch(err => {
        remoteLogger.warn("Failed to mark transaction as cancelled", { error: err });
      });
      setCurrentTransactionId(null);
    }
    
    // Stop scanning flag
    setIsScanning(false);
    isDecodingRef.current = false;

    // Stop still-frame capture interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    // Stop animation frame
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }

    // Stop ZXing controls
    if (controlsRef.current) {
      controlsRef.current.stop();
      controlsRef.current = null;
    }

    // Reset ZXing reader
    if (codeReaderRef.current) {
      codeReaderRef.current.reset();
    }

    // Stop MediaStream tracks
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }

    // Clear video element
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    // Device 422: Cleanup Dynamsoft (matching Dynamsoft II cleanup pattern)
    if (deviceTypeId === 422) {
      try {
        // Stop router first
        if (routerRef.current) {
          routerRef.current.stopCapturing();
          routerRef.current.dispose();
          routerRef.current = null;
          remoteLogger.info("Device 422: Router stopped and disposed");
        }
      } catch (error) {
        remoteLogger.error("Device 422: Error stopping router", {
          error: error instanceof Error ? error.message : String(error)
        });
      }
      
      try {
        // Close camera enhancer
        if (cameraEnhancerRef.current) {
          cameraEnhancerRef.current.close();
          cameraEnhancerRef.current = null;
          remoteLogger.info("Device 422: CameraEnhancer closed");
        }
      } catch (error) {
        remoteLogger.error("Device 422: Error closing CameraEnhancer", {
          error: error instanceof Error ? error.message : String(error)
        });
      }
      
      try {
        // Dispose camera view
        if (cameraViewRef.current) {
          cameraViewRef.current.dispose();
          cameraViewRef.current = null;
          remoteLogger.info("Device 422: CameraView disposed");
        }
      } catch (error) {
        remoteLogger.error("Device 422: Error disposing CameraView", {
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }

    // iOS: Clean up processing video (legacy approach for other devices)
    if (processingVideoRef.current) {
      const stream = processingVideoRef.current.srcObject as MediaStream;
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      processingVideoRef.current.srcObject = null;
      if (processingVideoRef.current.parentNode) {
        processingVideoRef.current.parentNode.removeChild(processingVideoRef.current);
      }
      processingVideoRef.current = null;
    }

    // Clear canvases
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      }
    }

    if (offscreenCanvasRef.current) {
      offscreenCanvasRef.current = null;
    }

    // CRITICAL: Cleanup telemetry collector to remove event listeners
    // This prevents "plugin errors" on mobile after scan completes
    if (telemetryCollectorRef.current) {
      try {
        telemetryCollectorRef.current.cleanup();
        telemetryCollectorRef.current = null;
        remoteLogger.info("ZXing PDF417: Telemetry cleanup completed");
      } catch (e) {
        console.error("Error cleaning up telemetry:", e);
      }
    }
  };

  const handleSaveAndContinue = async () => {
    if (!pendingScan) return;

    try {
      // Upload image to App Storage first
      remoteLogger.info("Uploading image to App Storage");
      const imageUrl = await uploadScanImage(pendingScan.imageDataUrl);
      remoteLogger.info("Image uploaded successfully", { imageUrl });
      
      // Generate unique scan ID
      const scanId = `scan-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      
      // Prepare scan data based on use case
      const scanData = {
        scanId,
        useCase: pendingScan.useCase,
        rawText: (pendingScan.useCase === 'pdf417' || pendingScan.useCase === 'pdf417-2') ? (pendingScan.text || null) : null,
        imageUrl: imageUrl || null, // Use App Storage URL instead of base64
        parsedFields: pendingScan.parsedFields || null,
        ocrText: pendingScan.ocrText || null,
        cardData: pendingScan.cardData || null,
        apiResponse: pendingScan.apiResponse || { format: pendingScan.format, result: pendingScan.text.substring(0, 200) },
        apiProvider: pendingScan.apiProvider || 'zxing',
        isSuccessful: true,
        retryAttempts: pendingScan.attempt,
        
        // Use the telemetry data we collected when the scan was processed
        ...pendingScan.telemetryData,
      };
      
      // Send to API
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(scanData),
      });
      
      if (response.ok) {
        remoteLogger.info("Scan saved to database", { scanId, useCase: pendingScan.useCase });
        
        // Add to results history
        const scanResult: ScanResult = {
          text: pendingScan.text,
          format: pendingScan.format,
          timestamp: Date.now(),
          fields: pendingScan.parsedFields,
          scanId: scanId
        };
        
        setResults(prev => [scanResult, ...prev].slice(0, 50));
        
        toast({
          title: "✅ Scan Saved!",
          description: "Ready to scan another",
        });

        // Reset for next scan
        setPendingScan(null);
        setLiveData("");
        setCapturedImage(null);
      } else {
        remoteLogger.error("Failed to save scan to database", {
          status: response.status,
          statusText: response.statusText
        });
        throw new Error("Failed to save scan");
      }
    } catch (error) {
      remoteLogger.error("Error in handleSaveAndContinue", { error });
      toast({
        title: "Save Failed",
        description: "Could not save scan to database",
        variant: "destructive",
      });
    }
  };

  const handleDiscardScan = () => {
    setPendingScan(null);
    setLiveData("");
    setCapturedImage(null);
    
    toast({
      title: "Scan Discarded",
      description: "Ready to scan another ID",
    });
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !codeReaderRef.current) return;

    setIsInitializing(true);

    try {
      const result = await codeReaderRef.current.decodeFromImageUrl(URL.createObjectURL(file));
      const text = result.getText();
      const format = result.getBarcodeFormat().toString();

      const scanResult: ScanResult = {
        text,
        format,
        timestamp: Date.now(),
        fields: format === "PDF_417" ? parsePDF417Data(text) : undefined
      };

      setResults(prev => [scanResult, ...prev].slice(0, 50));

      toast({
        title: `${format} Detected`,
        description: scanResult.fields 
          ? `License for ${scanResult.fields['First Name'] || ''} ${scanResult.fields['Last Name'] || ''}`.trim()
          : text.substring(0, 50) + (text.length > 50 ? '...' : ''),
      });
    } catch (error) {
      console.error("Failed to process image:", error);
      toast({
        title: "No Barcode Found",
        description: "No PDF417 barcode detected in image",
        variant: "destructive",
      });
    } finally {
      setIsInitializing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className={`fixed inset-0 flex flex-col ${isScanning ? 'bg-black' : 'bg-background'}`}>
      {/* Fullscreen Camera View */}
      <div className="relative flex-1 flex flex-col overflow-hidden">
        {/* Camera Container - Takes full remaining height */}
        <div 
          className="absolute inset-0 bg-black"
          data-testid="video-container"
        >
          {/* DynamSoft CameraView container for device 422 */}
          <div 
            ref={containerRef} 
            className="dce-video-container"
            style={{ display: deviceTypeId === 422 ? 'block' : 'none' }}
          ></div>
          
          {/* Standard video element for all other devices (including null/unknown) */}
          <video
            ref={videoRef}
            playsInline
            autoPlay
            muted
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              backgroundColor: 'black',
              zIndex: 0,
              display: deviceTypeId === 422 ? 'none' : 'block'
            }}
            data-testid="video-element"
          />
          
          {/* Canvas overlay for scan region box - Hidden for device 422 to avoid compositor bug */}
          <canvas
            ref={canvasRef}
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
            style={{ 
              objectFit: 'cover', 
              background: 'transparent',
              display: deviceTypeId === 422 ? 'none' : 'block'
            }}
            data-testid="scan-region-canvas"
          />
          
          {/* Top Controls Overlay */}
          <div className={`absolute top-0 left-0 right-0 z-40 p-4 ${isScanning ? 'bg-gradient-to-b from-black/60 to-transparent' : 'bg-card/90 backdrop-blur-sm'}`}>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Link href="/">
                  <Button variant="ghost" size="icon" className={isScanning ? "text-white hover:bg-white/20" : ""} data-testid="button-back">
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                </Link>
                <div className={isScanning ? "text-white" : "text-foreground"}>
                  <h1 className="text-lg font-bold">Scan ID or Card</h1>
                  <p className={`text-xs ${isScanning ? 'text-white/80' : 'text-muted-foreground'}`}>Auto-capture when focused</p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className={isScanning ? "text-white hover:bg-white/20" : ""}
                  onClick={() => setSoundEnabled(!soundEnabled)}
                  data-testid="button-sound-toggle"
                >
                  {soundEnabled ? (
                    <Volume2 className="h-5 w-5" />
                  ) : (
                    <VolumeX className="h-5 w-5" />
                  )}
                </Button>
              </div>
            </div>
          </div>

          {/* Use Case Selector - Only show when not scanning */}
          {!isScanning && (
            <div className="absolute top-20 left-0 right-0 z-40 px-4">
              <div className="bg-black/70 backdrop-blur-sm rounded-lg p-3">
                <div className="grid grid-cols-3 gap-2">
                  {USE_CASES.map((useCase) => {
                    const Icon = useCase.icon;
                    const isSelected = selectedUseCase === useCase.id;
                    return (
                      <button
                        key={useCase.id}
                        onClick={() => setSelectedUseCase(useCase.id)}
                        className={`flex flex-col items-center gap-2 p-3 rounded-lg transition-all ${
                          isSelected
                            ? 'bg-green-600 text-white'
                            : 'bg-white/10 text-white/70 hover:bg-white/20'
                        }`}
                        data-testid={`button-usecase-${useCase.id}`}
                      >
                        <Icon className="h-6 w-6" />
                        <div className="text-xs font-semibold text-center leading-tight">
                          {useCase.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 text-center text-xs text-white/70">
                  {USE_CASES.find(uc => uc.id === selectedUseCase)?.description}
                </div>
              </div>
            </div>
          )}

          {/* Center Controls Overlay */}
          {!isScanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
              <ScanLine className="h-20 w-20 text-white/60" />
              <div className="text-center px-4">
                <p className="text-xl font-semibold mb-2 text-white">Ready to Scan</p>
                <p className="text-sm text-white/80">
                  Click Camera to start scanning driver's licenses
                </p>
              </div>
            </div>
          )}

          {/* Yellow Flash Overlay - Brief visual feedback when capturing image */}
          {showCaptureFlash && (
            <div 
              className="absolute inset-0 z-40 pointer-events-none bg-yellow-400/40"
            />
          )}

          {/* Live Data Overlay */}
          {liveData && !pendingScan && (
            <div className="absolute inset-0 flex items-end justify-center p-4 z-30 pointer-events-none">
              <div className="bg-black/80 backdrop-blur-sm text-white p-4 rounded-lg max-w-full overflow-auto max-h-[60%]">
                <div className="text-xs font-mono whitespace-pre-wrap break-all">
                  {liveData}
                </div>
              </div>
            </div>
          )}

          {/* Confirmation Overlay - Shows after successful PDF417 decode */}
          {pendingScan && (
            <div className="absolute inset-0 flex items-center justify-center p-4 z-50 bg-black/95 pointer-events-auto">
              <div className="max-w-4xl w-full bg-card rounded-lg shadow-2xl overflow-hidden">
                <div className="bg-green-600 text-white p-4">
                  <h2 className="text-2xl font-bold">
                    ✅ {(pendingScan.useCase === 'pdf417' || pendingScan.useCase === 'pdf417-2') ? 'Barcode Decoded!' : 
                        pendingScan.useCase === 'ocr-id' ? 'ID Card Scanned!' : 
                        'Payment Card Scanned!'}
                  </h2>
                  <p className="text-sm opacity-90">Review all information before saving</p>
                </div>
                
                <Tabs defaultValue="fields" className="w-full">
                  <TabsList className="w-full justify-start rounded-none border-b bg-muted/50">
                    <TabsTrigger value="fields" className="gap-2" data-testid="tab-fields">
                      <FileText className="h-4 w-4" />
                      Parsed Data
                    </TabsTrigger>
                    <TabsTrigger value="image" className="gap-2" data-testid="tab-image">
                      <ImageIcon className="h-4 w-4" />
                      Captured Image
                    </TabsTrigger>
                    <TabsTrigger value="telemetry" className="gap-2" data-testid="tab-telemetry">
                      <Activity className="h-4 w-4" />
                      Device Data
                    </TabsTrigger>
                  </TabsList>
                  
                  <TabsContent value="fields" className="p-6 max-h-[50vh] overflow-y-auto">
                    {(pendingScan.useCase === 'pdf417' || pendingScan.useCase === 'pdf417-2') && (
                      pendingScan.parsedFields ? (
                        <div className="space-y-3">
                          <h3 className="font-semibold text-lg mb-4">Driver's License Information</h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {Object.entries(pendingScan.parsedFields).map(([key, value]) => (
                              <div key={key} className="border-b pb-2">
                                <div className="text-xs text-muted-foreground uppercase">{key}</div>
                                <div className="font-mono text-sm">{value || 'N/A'}</div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ) : (
                        <div>
                          <h3 className="font-semibold text-lg mb-4">Raw Barcode Data</h3>
                          <div className="bg-muted p-4 rounded-lg">
                            <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                              {pendingScan.text}
                            </pre>
                          </div>
                        </div>
                      )
                    )}
                    
                    {pendingScan.useCase === 'ocr-id' && pendingScan.ocrText && (
                      <div className="space-y-3">
                        <h3 className="font-semibold text-lg mb-4">Extracted ID Card Text</h3>
                        <div className="bg-muted p-4 rounded-lg">
                          <pre className="text-sm font-mono whitespace-pre-wrap break-all">
                            {pendingScan.ocrText}
                          </pre>
                        </div>
                        <p className="text-xs text-muted-foreground mt-4">
                          Extracted using OpenAI Vision API
                        </p>
                      </div>
                    )}
                    
                    {pendingScan.useCase === 'ocr-card' && pendingScan.cardData && (
                      <div className="space-y-3">
                        <h3 className="font-semibold text-lg mb-4">Extracted Payment Card Information</h3>
                        <div className="bg-muted p-4 rounded-lg">
                          <pre className="text-sm font-mono whitespace-pre-wrap break-all">
                            {typeof pendingScan.cardData === 'string' 
                              ? pendingScan.cardData 
                              : pendingScan.cardData.cardInfo || JSON.stringify(pendingScan.cardData, null, 2)}
                          </pre>
                        </div>
                        <p className="text-xs text-muted-foreground mt-4">
                          Extracted using Gemini Vision API
                        </p>
                      </div>
                    )}
                  </TabsContent>
                  
                  <TabsContent value="image" className="p-6 max-h-[50vh] overflow-y-auto flex items-center justify-center">
                    <div className="space-y-4">
                      <h3 className="font-semibold text-lg">Captured Frame</h3>
                      <img 
                        src={pendingScan.imageDataUrl} 
                        alt="Captured barcode" 
                        className="max-w-full max-h-[40vh] object-contain border-2 border-green-500 rounded-lg"
                      />
                      <p className="text-xs text-muted-foreground text-center">
                        Image size: {Math.round(pendingScan.imageDataUrl.length / 1024)}KB
                      </p>
                    </div>
                  </TabsContent>
                  
                  <TabsContent value="telemetry" className="p-6 max-h-[50vh] overflow-y-auto">
                    <div className="space-y-4">
                      <div>
                        <h3 className="font-semibold mb-2">Device Information</h3>
                        <div className="bg-muted p-3 rounded-lg space-y-1 text-xs font-mono">
                          <div>User Agent: {navigator.userAgent.substring(0, 80)}...</div>
                          <div>Platform: {navigator.platform}</div>
                          <div>Screen: {window.screen.width}x{window.screen.height}</div>
                          <div>Viewport: {window.innerWidth}x{window.innerHeight}</div>
                        </div>
                      </div>
                      
                      <div>
                        <h3 className="font-semibold mb-2">Scan Metadata</h3>
                        <div className="bg-muted p-3 rounded-lg space-y-1 text-xs font-mono">
                          <div>Format: {pendingScan.format}</div>
                          <div>Data Length: {pendingScan.text.length} characters</div>
                          <div>Retry Attempts: {pendingScan.attempt}</div>
                          <div>Timestamp: {new Date().toLocaleString()}</div>
                        </div>
                      </div>
                      
                      <div>
                        <h3 className="font-semibold mb-2">What Will Be Saved</h3>
                        <div className="bg-muted p-3 rounded-lg text-xs">
                          <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                            <li>Parsed barcode fields</li>
                            <li>Captured image (Base64)</li>
                            <li>Device & browser details</li>
                            <li>Camera settings & resolution</li>
                            <li>Device orientation & motion data</li>
                            <li>GPS location (if permitted)</li>
                            <li>Network information</li>
                            <li>Image quality metrics</li>
                          </ul>
                        </div>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>

                <div className="border-t p-4 flex flex-col sm:flex-row gap-3 justify-end bg-muted/50">
                  <Button
                    onClick={handleDiscardScan}
                    variant="outline"
                    size="lg"
                    data-testid="button-discard"
                  >
                    Discard
                  </Button>
                  <Button
                    onClick={handleSaveAndContinue}
                    size="lg"
                    className="bg-green-600 hover:bg-green-700"
                    data-testid="button-save-continue"
                  >
                    Save & Continue
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* iOS Auto-Save Success Overlay - Shows after successful iOS barcode scan */}
          {iosAutoSaveSuccess && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 z-50 bg-black pointer-events-auto">
              {/* Captured Image with Green Checkmark Overlay */}
              <div className="relative w-full max-w-lg mb-8">
                <img 
                  src={iosAutoSaveSuccess.imageDataUrl} 
                  alt="Captured barcode" 
                  className="w-full h-auto rounded-sm"
                />
                {/* Green Checkmark Overlay */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="bg-green-500/95 rounded-full p-8 shadow-2xl backdrop-blur-sm">
                    <CheckCircle className="h-32 w-32 text-white" strokeWidth={3} />
                  </div>
                </div>
              </div>
              
              {/* Success Message */}
              <div className="text-center mb-8">
                <h2 className="text-4xl font-bold text-green-400 mb-3">
                  Scan Saved!
                </h2>
                {iosAutoSaveSuccess.parsedFields && (
                  <p className="text-xl text-white/80">
                    {iosAutoSaveSuccess.parsedFields['First Name'] || ''} {iosAutoSaveSuccess.parsedFields['Last Name'] || ''}
                  </p>
                )}
              </div>
              
              {/* OK Button */}
              <Button
                onClick={() => {
                  setIosAutoSaveSuccess(null);
                  setLiveData("");
                  setCapturedImage(null);
                  toast({
                    title: "Ready to Scan",
                    description: "Camera ready for next scan",
                  });
                }}
                size="lg"
                className="bg-green-500 hover:bg-green-600 text-white min-w-[240px] h-14 text-lg font-semibold rounded-full"
                data-testid="button-ios-ok"
              >
                OK
              </Button>
            </div>
          )}

          {/* iOS Auto-Save Failure Overlay - Shows after failed iOS barcode scan */}
          {iosAutoSaveFailure && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 z-50 bg-black pointer-events-auto">
              {/* Captured Image with Red X Overlay */}
              <div className="relative w-full max-w-lg mb-8">
                <img 
                  src={iosAutoSaveFailure.imageDataUrl} 
                  alt="Failed barcode capture" 
                  className="w-full h-auto rounded-sm opacity-80"
                />
                {/* Red X Overlay */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="bg-red-500/95 rounded-full p-8 shadow-2xl backdrop-blur-sm">
                    <XCircle className="h-32 w-32 text-white" strokeWidth={3} />
                  </div>
                </div>
              </div>
              
              {/* Failure Message */}
              <div className="text-center mb-8">
                <h2 className="text-4xl font-bold text-red-400 mb-3">
                  Scan Failed
                </h2>
                <p className="text-xl text-white/80 mb-2">
                  Could not decode barcode
                </p>
                <p className="text-sm text-white/60 max-w-md">
                  The scan was saved for review. You can try again with better lighting or a clearer view of the barcode.
                </p>
              </div>
              
              {/* Try Again Button */}
              <Button
                onClick={() => {
                  setIosAutoSaveFailure(null);
                  setLiveData("");
                  setCapturedImage(null);
                  toast({
                    title: "Ready to Scan",
                    description: "Camera ready for next scan",
                  });
                }}
                size="lg"
                className="bg-red-500 hover:bg-red-600 text-white min-w-[240px] h-14 text-lg font-semibold rounded-full"
                data-testid="button-ios-try-again"
              >
                Try Again
              </Button>
            </div>
          )}

          {/* Example Mode - Shows example image inside green scan region */}
          {showExampleMode && (selectedUseCase === 'pdf417' || selectedUseCase === 'pdf417-2') && (
            <div 
              className="absolute z-40 flex items-center justify-center"
              style={{
                left: '5%',
                top: '30%',
                width: '90%',
                height: '40%',
              }}
            >
              {/* Example Image - 98% size of container */}
              <img 
                src={exampleTexasDL}
                alt="Example Texas Driver License"
                className="object-contain"
                style={{
                  width: '98%',
                  height: '98%',
                }}
              />
              
              {/* Yellow instruction box - Positioned above "Hold barcode close" text */}
              <div 
                className="absolute z-50 pointer-events-none"
                style={{
                  left: '5%',
                  top: 'calc(30% - 180px)', // Position above the green box and instruction text
                  width: '90%',
                }}
              >
                <div className="w-full bg-yellow-400 py-4 px-6 pointer-events-auto">
                  <p className="text-black text-lg mb-1 font-semibold text-center">
                    Place the back of your ID in the box like the example
                  </p>
                  <p className="text-black text-base text-center">
                    Press OK to Begin
                  </p>
                </div>
              </div>
              
              {/* OK Button - Positioned at bottom of green frame */}
              <div 
                className="absolute z-50 pointer-events-none"
                style={{
                  left: '5%',
                  top: 'calc(30% + 40% + 45px)', // Position at bottom of green box (30% top + 40% height + 45px spacing)
                  width: '90%',
                }}
              >
                <div className="flex justify-center pointer-events-auto">
                  <Button
                    onClick={startNormalScanning}
                    size="lg"
                    className="bg-green-500 hover:bg-green-600 text-white min-w-[240px] h-16 text-xl font-semibold rounded-full shadow-2xl"
                    data-testid="button-start-scanning"
                  >
                    OK
                  </Button>
                </div>
              </div>
            </div>
          )}

          {/* OCR-ID Processing Overlay - Shows image with green check while processing */}
          {ocrIdProcessing && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 z-50 bg-black pointer-events-auto">
              {/* Captured Image with Green Checkmark Overlay */}
              <div className="relative w-full max-w-lg mb-8">
                <img 
                  src={ocrIdProcessing.imageDataUrl} 
                  alt="Captured ID card" 
                  className="w-full h-auto rounded-sm"
                />
                {/* Green Checkmark Overlay */}
                <div className="absolute inset-0 flex items-center justify-center">
                  <div className="bg-green-500/95 rounded-full p-8 shadow-2xl backdrop-blur-sm">
                    <CheckCircle className="h-32 w-32 text-white" strokeWidth={3} />
                  </div>
                </div>
              </div>
              
              {/* Processing Message */}
              <div className="text-center mb-8">
                <h2 className="text-4xl font-bold text-green-400 mb-3">
                  Processing...
                </h2>
                <p className="text-xl text-white/80">
                  Extracting text from ID card
                </p>
                <div className="mt-4">
                  <Loader2 className="h-8 w-8 animate-spin mx-auto text-green-400" />
                </div>
              </div>
            </div>
          )}

          {/* Bottom Controls Overlay */}
          <div className="absolute bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-black/60 to-transparent p-6">
            <div className="flex flex-col items-center gap-4">
              {/* Action Buttons */}
              <div className="flex flex-wrap gap-3 justify-center pointer-events-auto">
                {!isScanning ? (
                  <Button
                    onClick={startCamera}
                    disabled={isInitializing}
                    size="lg"
                    className="bg-primary hover:bg-primary/90"
                    data-testid="button-start-camera"
                  >
                    {isInitializing ? (
                      <>
                        <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                        Starting Camera...
                      </>
                    ) : (
                      <>
                        <Camera className="mr-2 h-5 w-5" />
                        Camera
                      </>
                    )}
                  </Button>
                ) : (
                  <Button
                    onClick={stopCamera}
                    size="lg"
                    variant="destructive"
                    data-testid="button-stop-camera"
                  >
                    <CameraOff className="mr-2 h-5 w-5" />
                    CANCEL
                  </Button>
                )}

                <Button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isInitializing}
                  size="lg"
                  variant="outline"
                  className="bg-white/10 text-white border-white/40 hover:bg-white/20"
                  data-testid="button-upload"
                >
                  <Upload className="mr-2 h-5 w-5" />
                  Upload Image
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                  data-testid="input-file"
                />
              </div>

              {/* QR Code - Hidden on mobile devices */}
              <div className="pointer-events-auto hidden md:block">
                <MobileQR path="/zxing-pdf417" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Results Panel - Slides up from bottom */}
      {results.length > 0 && (
        <div className="absolute bottom-0 left-0 right-0 max-h-[40vh] bg-background border-t overflow-hidden z-50">
          <div className="overflow-y-auto max-h-[40vh]">
            <div className="p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold">Scan Results ({results.length})</h3>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setResults([])}
                  data-testid="button-clear-results"
                >
                  Clear All
                </Button>
              </div>
              
              {results.map((result, index) => (
                <div key={index} className="border rounded-lg p-3 space-y-2 bg-card" data-testid={`result-${index}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary" data-testid={`badge-format-${index}`}>
                        {result.format}
                      </Badge>
                      {result.scanId && (
                        <Badge variant="outline" className="text-xs" data-testid={`badge-telemetry-${index}`}>
                          📊 Telemetry Saved
                        </Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">
                      {new Date(result.timestamp).toLocaleTimeString()}
                    </span>
                  </div>

                  {result.fields ? (
                    <div className="space-y-1">
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        {Object.entries(result.fields).map(([key, value]) => (
                          <div key={key}>
                            <span className="text-muted-foreground">{key}: </span>
                            <span className="font-mono">{value}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm font-mono break-all text-muted-foreground">
                      {result.text}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
