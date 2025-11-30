import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ArrowLeft, Camera, CameraOff, Upload, Settings, HelpCircle, ScanBarcode, Loader2, CheckCircle, Check, X, XCircle, ScanLine, FileSearch, Save, RotateCcw, Images, Flashlight, Sun } from "lucide-react";
import { BrowserMultiFormatReader, DecodeHintType, BarcodeFormat } from "@zxing/library";
import { collectFingerprintComponents, generateDeviceFingerprintHash, generateStableFingerprintHash, collectDeviceTypeComponents, generateDeviceTypeFingerprint, collectUserAgentClientHints, collectPermissionFreeDeviceInfo } from "@/lib/deviceFingerprint";
import { discoverCameraCapabilities, generateOptimalConstraints, sanitizeCameraCapabilities, sanitizeOptimalConstraints, discoverAndroidCamerasComprehensive, type CameraCapabilities, type AndroidCameraProbeResult } from "@/lib/cameraConfig";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView,
  MultiFrameResultCrossFilter
} from "dynamsoft-barcode-reader-bundle";
import { initLicense, formatBarcodeType, createBarcodeRouter } from "@/lib/barcode";
import { useQuery } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { uploadScanImage } from "@/lib/imageUpload";
import type { CapturedResultReceiver } from "dynamsoft-barcode-reader-bundle";
import { DeviceDiagnosticDialog } from "@/components/DeviceDiagnosticDialog";
import samplePdf417Image from "@assets/SamplePDF417_1764453393275.png";

// TypeScript declaration for ImageCapture API (not in default lib)
declare class ImageCapture {
  constructor(track: MediaStreamTrack);
  takePhoto(photoSettings?: { fillLightMode?: string; imageHeight?: number; imageWidth?: number }): Promise<Blob>;
  getPhotoCapabilities(): Promise<{
    fillLightMode?: string[];
    imageHeight?: { min: number; max: number; step: number };
    imageWidth?: { min: number; max: number; step: number };
    redEyeReduction?: boolean;
  }>;
  getPhotoSettings(): Promise<{
    fillLightMode?: string;
    imageHeight?: number;
    imageWidth?: number;
    redEyeReduction?: boolean;
  }>;
  grabFrame(): Promise<ImageBitmap>;
}

// Polyfill for roundRect - not supported on older browsers (iOS Safari < 16)
function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
) {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, width, height, radius);
  } else {
    // Manual implementation for browsers without roundRect
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + width - radius, y);
    ctx.arcTo(x + width, y, x + width, y + radius, radius);
    ctx.lineTo(x + width, y + height - radius);
    ctx.arcTo(x + width, y + height, x + width - radius, y + height, radius);
    ctx.lineTo(x + radius, y + height);
    ctx.arcTo(x, y + height, x, y + height - radius, radius);
    ctx.lineTo(x, y + radius);
    ctx.arcTo(x, y, x + radius, y, radius);
  }
}

export default function ScanIdII() {
  const { toast } = useToast();
  
  // Device Diagnostic Dialog state
  const [showDiagnostic, setShowDiagnostic] = useState(false);
  const [pendingDemo, setPendingDemo] = useState<string | null>(null);
  
  const [showDeviceConfig, setShowDeviceConfig] = useState(false);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);
  const [authError, setAuthError] = useState<string>("");
  const [deviceInfo, setDeviceInfo] = useState<any>(null);
  const [showIosPermissionInfo, setShowIosPermissionInfo] = useState(false);
  const [permissionInfoAcknowledged, setPermissionInfoAcknowledged] = useState(false);
  const [isCheckingAuth, setIsCheckingAuth] = useState(true);
  const [isRegistered, setIsRegistered] = useState(false);
  const [authCheckComplete, setAuthCheckComplete] = useState(false);
  const [wasAutoTriggered, setWasAutoTriggered] = useState(false);
  
  // Device Config 0.0 state (permission-free device info)
  const [showDeviceConfig00, setShowDeviceConfig00] = useState(false);
  const [isCollectingConfig00, setIsCollectingConfig00] = useState(false);
  const [deviceConfig00Data, setDeviceConfig00Data] = useState<any>(null);
  const [isSavingConfig00, setIsSavingConfig00] = useState(false);
  const [config00Saved, setConfig00Saved] = useState(false);
  
  // Hello World Demo 1 state - Dynamsoft II
  const [showHelloWorldDemo, setShowHelloWorldDemo] = useState(false);
  const [demoError, setDemoError] = useState<string>("");
  const [isSavingDemo, setIsSavingDemo] = useState(false);
  const [demoCountdown, setDemoCountdown] = useState<number>(3);
  const [showFlash, setShowFlash] = useState(false);
  const demoContainerRef = useRef<HTMLDivElement>(null);
  const demoCameraViewRef = useRef<CameraView | null>(null);
  const demoCameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const demoRouterRef = useRef<CaptureVisionRouter | null>(null);

  // Hello World Demo 2 state - Dynamsoft II
  const [showDemo2, setShowDemo2] = useState(false);
  const [demo2Error, setDemo2Error] = useState<string>("");
  const [isSavingDemo2, setIsSavingDemo2] = useState(false);
  const demo2ContainerRef = useRef<HTMLDivElement>(null);
  const demo2CameraViewRef = useRef<CameraView | null>(null);
  const demo2CameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const demo2RouterRef = useRef<CaptureVisionRouter | null>(null);

  // Hello World Demo 3 state
  const [showDemo3, setShowDemo3] = useState(false);
  const [demo3Error, setDemo3Error] = useState<string>("");
  const [isSavingDemo3, setIsSavingDemo3] = useState(false);
  const demo3VideoRef = useRef<HTMLVideoElement>(null);
  const demo3StreamRef = useRef<MediaStream | null>(null);

  // Hello World Demo 4 state
  const [showDemo4, setShowDemo4] = useState(false);
  const [demo4Error, setDemo4Error] = useState<string>("");
  const [isSavingDemo4, setIsSavingDemo4] = useState(false);
  const demo4VideoRef = useRef<HTMLVideoElement>(null);
  const demo4StreamRef = useRef<MediaStream | null>(null);

  // Hello World Demo 5 state
  const [showDemo5, setShowDemo5] = useState(false);
  const [demo5Error, setDemo5Error] = useState<string>("");
  const [isSavingDemo5, setIsSavingDemo5] = useState(false);
  const demo5VideoRef = useRef<HTMLVideoElement>(null);
  const demo5StreamRef = useRef<MediaStream | null>(null);

  // Hello World Demo 6 state
  const [showDemo6, setShowDemo6] = useState(false);
  const [demo6Error, setDemo6Error] = useState<string>("");
  const [isSavingDemo6, setIsSavingDemo6] = useState(false);
  const demo6VideoRef = useRef<HTMLVideoElement>(null);
  const demo6StreamRef = useRef<MediaStream | null>(null);

  // Hello World Demo 10 state - Full Dynamsoft II with capture
  const [showDemo10, setShowDemo10] = useState(false);
  const [demo10Error, setDemo10Error] = useState<string>("");
  const [isDemo10Scanning, setIsDemo10Scanning] = useState(false);
  const [isDemo10Initializing, setIsDemo10Initializing] = useState(false);
  const [demo10SoundEnabled, setDemo10SoundEnabled] = useState(true);
  const [demo10ScanMode, setDemo10ScanMode] = useState<"zonal" | "full">("zonal");
  const [demo10Results, setDemo10Results] = useState<any[]>([]);
  const [demo10LiveData, setDemo10LiveData] = useState<string>("");
  const demo10ContainerRef = useRef<HTMLDivElement>(null);
  const demo10CameraViewRef = useRef<CameraView | null>(null);
  const demo10CameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const demo10RouterRef = useRef<CaptureVisionRouter | null>(null);
  const demo10FileInputRef = useRef<HTMLInputElement>(null);

  const [showDemo11, setShowDemo11] = useState(false);
  const [demo11Error, setDemo11Error] = useState<string>("");
  const [isSavingDemo11, setIsSavingDemo11] = useState(false);
  const [demo11Countdown, setDemo11Countdown] = useState<number | null>(null);
  const demo11ContainerRef = useRef<HTMLDivElement>(null);
  const demo11CameraViewRef = useRef<CameraView | null>(null);
  const demo11CameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const demo11RouterRef = useRef<CaptureVisionRouter | null>(null);
  const demo11CaptureTimerRef = useRef<NodeJS.Timeout | null>(null);

  const [showDemo12, setShowDemo12] = useState(false);
  const [demo12Error, setDemo12Error] = useState<string>("");
  const [isSavingDemo12, setIsSavingDemo12] = useState(false);
  const [demo12Countdown, setDemo12Countdown] = useState<number>(3);
  const demo12ContainerRef = useRef<HTMLDivElement>(null);
  const demo12CameraViewRef = useRef<CameraView | null>(null);
  const demo12CameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const demo12RouterRef = useRef<CaptureVisionRouter | null>(null);
  const demo12CaptureTimerRef = useRef<NodeJS.Timeout | null>(null);
  const demo12CountdownIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const [showDemo13, setShowDemo13] = useState(false);
  const [demo13Error, setDemo13Error] = useState<string>("");
  const [isSavingDemo13, setIsSavingDemo13] = useState(false);
  const [demo13ScanStatus, setDemo13ScanStatus] = useState<string>("Initializing camera...");
  const [demo13DecodedText, setDemo13DecodedText] = useState<string>("");
  const [demo13CapturedImage, setDemo13CapturedImage] = useState<string>("");
  const [demo13ShowResults, setDemo13ShowResults] = useState(false);
  const demo13VideoRef = useRef<HTMLVideoElement>(null);
  const demo13CanvasRef = useRef<HTMLCanvasElement>(null);
  const demo13OverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const demo13StreamRef = useRef<MediaStream | null>(null);
  const demo13ScanningRef = useRef<boolean>(false);
  const demo13AnimationFrameRef = useRef<number | null>(null);

  const [showDemo14, setShowDemo14] = useState(false);
  const [demo14Error, setDemo14Error] = useState<string>("");
  const [isSavingDemo14, setIsSavingDemo14] = useState(false);
  const [demo14ScanStatus, setDemo14ScanStatus] = useState<string>("Initializing camera...");
  const [demo14DecodedText, setDemo14DecodedText] = useState<string>("");
  const [demo14CapturedImage, setDemo14CapturedImage] = useState<string>("");
  const [demo14ShowResults, setDemo14ShowResults] = useState(false);
  const demo14VideoRef = useRef<HTMLVideoElement>(null);
  const demo14CanvasRef = useRef<HTMLCanvasElement>(null);
  const demo14OverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const demo14StreamRef = useRef<MediaStream | null>(null);
  const demo14ScanningRef = useRef<boolean>(false);
  const demo14AnimationFrameRef = useRef<number | null>(null);

  const [showDemo15, setShowDemo15] = useState(false);
  const [demo15Error, setDemo15Error] = useState<string>("");
  const [isSavingDemo15, setIsSavingDemo15] = useState(false);
  const [demo15ScanStatus, setDemo15ScanStatus] = useState<string>("Initializing camera...");
  const [demo15DecodedText, setDemo15DecodedText] = useState<string>("");
  const [demo15CapturedImage, setDemo15CapturedImage] = useState<string>("");
  const [demo15ShowResults, setDemo15ShowResults] = useState(false);
  const demo15VideoRef = useRef<HTMLVideoElement>(null);
  const demo15CanvasRef = useRef<HTMLCanvasElement>(null);
  const demo15OverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const demo15StreamRef = useRef<MediaStream | null>(null);
  const demo15ScanningRef = useRef<boolean>(false);
  const demo15AnimationFrameRef = useRef<number | null>(null);

  const [showDemo16, setShowDemo16] = useState(false);
  const [demo16Error, setDemo16Error] = useState<string>("");
  const [isSavingDemo16, setIsSavingDemo16] = useState(false);
  const [demo16ScanStatus, setDemo16ScanStatus] = useState<string>("Initializing camera...");
  const [demo16DecodedText, setDemo16DecodedText] = useState<string>("");
  const [demo16CapturedImage, setDemo16CapturedImage] = useState<string>("");
  const [demo16ShowResults, setDemo16ShowResults] = useState(false);
  const [demo16ShowConstraintsDialog, setDemo16ShowConstraintsDialog] = useState(false);
  const [demo16ConstraintsData, setDemo16ConstraintsData] = useState<any>(null);
  const demo16VideoRef = useRef<HTMLVideoElement>(null);
  const demo16CanvasRef = useRef<HTMLCanvasElement>(null);
  const demo16OverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const demo16StreamRef = useRef<MediaStream | null>(null);
  const demo16ScanningRef = useRef<boolean>(false);
  const demo16AnimationFrameRef = useRef<number | null>(null);
  
  // Demo 16 - Frame stability and countdown state
  const [demo16Countdown, setDemo16Countdown] = useState<number>(10);
  const [demo16IsStable, setDemo16IsStable] = useState<boolean>(false);
  const [demo16ShowTimeout, setDemo16ShowTimeout] = useState<boolean>(false);
  const demo16LastSampleRef = useRef<Float32Array | null>(null);
  const demo16LastUnstableTimeRef = useRef<number>(0);
  const demo16CountdownIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const [showDemo17, setShowDemo17] = useState(false);
  const [demo17Error, setDemo17Error] = useState<string>("");
  const [isSavingDemo17, setIsSavingDemo17] = useState(false);
  const [demo17ScanStatus, setDemo17ScanStatus] = useState<string>("Initializing camera...");
  const [demo17DecodedText, setDemo17DecodedText] = useState<string>("");
  const [demo17CapturedImage, setDemo17CapturedImage] = useState<string>("");
  const [demo17ShowResults, setDemo17ShowResults] = useState(false);
  const [demo17OcrGatePassed, setDemo17OcrGatePassed] = useState(false);
  const [demo17ShowConstraintsDialog, setDemo17ShowConstraintsDialog] = useState(false);
  const [demo17ConstraintsData, setDemo17ConstraintsData] = useState<any>(null);
  const demo17VideoRef = useRef<HTMLVideoElement>(null);
  const demo17CanvasRef = useRef<HTMLCanvasElement>(null);
  const demo17OverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const demo17StreamRef = useRef<MediaStream | null>(null);
  const demo17ScanningRef = useRef<boolean>(false);
  const demo17AnimationFrameRef = useRef<number | null>(null);
  
  // Demo 17 - Frame stability and countdown state
  const [demo17Countdown, setDemo17Countdown] = useState<number>(10);
  const [demo17IsStable, setDemo17IsStable] = useState<boolean>(false);
  const [demo17ShowTimeout, setDemo17ShowTimeout] = useState<boolean>(false);
  const [demo17DebugMode, setDemo17DebugMode] = useState<boolean>(false);
  const demo17LastSampleRef = useRef<Float32Array | null>(null);
  const demo17LastUnstableTimeRef = useRef<number>(0);
  const demo17CountdownIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const [showDemo18, setShowDemo18] = useState(false);
  const [demo18Error, setDemo18Error] = useState<string>("");
  const [isSavingDemo18, setIsSavingDemo18] = useState(false);
  const [demo18ScanStatus, setDemo18ScanStatus] = useState<string>("Initializing camera...");
  const [demo18DecodedText, setDemo18DecodedText] = useState<string>("");
  const [demo18CapturedImage, setDemo18CapturedImage] = useState<string>("");
  const [demo18ShowResults, setDemo18ShowResults] = useState(false);
  const [demo18ShowConstraintsDialog, setDemo18ShowConstraintsDialog] = useState(false);
  const [demo18ConstraintsData, setDemo18ConstraintsData] = useState<any>(null);
  const demo18VideoRef = useRef<HTMLVideoElement>(null);
  const demo18CanvasRef = useRef<HTMLCanvasElement>(null);
  const demo18OverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const demo18StreamRef = useRef<MediaStream | null>(null);
  const demo18ScanningRef = useRef<boolean>(false);
  const demo18AnimationFrameRef = useRef<number | null>(null);
  
  // Demo 18 - Frame stability and countdown state
  const [demo18Countdown, setDemo18Countdown] = useState<number>(0);
  const [demo18IsStable, setDemo18IsStable] = useState<boolean>(false);
  const [demo18ShowTimeout, setDemo18ShowTimeout] = useState<boolean>(false);
  const [demo18TorchOn, setDemo18TorchOn] = useState<boolean>(false);
  const [demo18LastFrameImage, setDemo18LastFrameImage] = useState<string>("");
  const [demo18ShowFailure, setDemo18ShowFailure] = useState<boolean>(false);
  const demo18LastSampleRef = useRef<Float32Array | null>(null);
  const demo18LastUnstableTimeRef = useRef<number>(0);
  const demo18CountdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const demo18TrackRef = useRef<MediaStreamTrack | null>(null);
  const demo18LastFrameCaptureTimeRef = useRef<number>(0);
  const [demo18UseDynamsoft, setDemo18UseDynamsoft] = useState<boolean>(false);
  const demo18DynamsoftRouterRef = useRef<CaptureVisionRouter | null>(null);
  const [demo18DebugMode, setDemo18DebugMode] = useState<boolean>(false);
  const [demo18ShowSuccess, setDemo18ShowSuccess] = useState<boolean>(false);
  const [demo18DecoderEngine, setDemo18DecoderEngine] = useState<'ZXing' | 'Dynamsoft'>('ZXing');
  const [demo18ParsedData, setDemo18ParsedData] = useState<{ name: string; cityState: string } | null>(null);

  // Demo 19 - Card Scan - Android (ocrII) with ImageCapture API
  const [showDemo19, setShowDemo19] = useState(false);
  const [demo19Error, setDemo19Error] = useState<string>("");
  const [isSavingDemo19, setIsSavingDemo19] = useState(false);
  const [demo19ScanStatus, setDemo19ScanStatus] = useState<string>("Initializing camera...");
  const [demo19DecodedText, setDemo19DecodedText] = useState<string>("");
  const [demo19CapturedImage, setDemo19CapturedImage] = useState<string>("");
  const [demo19ShowResults, setDemo19ShowResults] = useState(false);
  const [demo19OcrGatePassed, setDemo19OcrGatePassed] = useState(false);
  const [demo19ShowConstraintsDialog, setDemo19ShowConstraintsDialog] = useState(false);
  const [demo19ConstraintsData, setDemo19ConstraintsData] = useState<any>(null);
  const demo19VideoRef = useRef<HTMLVideoElement>(null);
  const demo19CanvasRef = useRef<HTMLCanvasElement>(null);
  const demo19OverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const demo19StreamRef = useRef<MediaStream | null>(null);
  const demo19ScanningRef = useRef<boolean>(false);
  const demo19AnimationFrameRef = useRef<number | null>(null);
  
  // Demo 19 - Frame stability and countdown state
  const [demo19Countdown, setDemo19Countdown] = useState<number>(10);
  const [demo19IsStable, setDemo19IsStable] = useState<boolean>(false);
  const [demo19ShowTimeout, setDemo19ShowTimeout] = useState<boolean>(false);
  const [demo19DebugMode, setDemo19DebugMode] = useState<boolean>(false);
  const [demo19TorchOn, setDemo19TorchOn] = useState<boolean>(false);
  const demo19LastSampleRef = useRef<Float32Array | null>(null);
  const demo19LastUnstableTimeRef = useRef<number>(0);
  const demo19CountdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const demo19ImageCaptureRef = useRef<ImageCapture | null>(null);
  const demo19TrackRef = useRef<MediaStreamTrack | null>(null);
  const demo19PhotoCapsRef = useRef<{ maxWidth: number; maxHeight: number; aspect: number } | null>(null);
  const demo19VideoStreamAspectRef = useRef<number | null>(null);
  const demo19VideoStreamDimsRef = useRef<{ width: number; height: number } | null>(null);
  
  // Demo 20 - Card Scan - Android (ocrIII) with Automatic Torch Detection
  const [showDemo20, setShowDemo20] = useState(false);
  const [demo20Error, setDemo20Error] = useState<string>("");
  const [isSavingDemo20, setIsSavingDemo20] = useState(false);
  const [demo20ScanStatus, setDemo20ScanStatus] = useState<string>("Initializing camera...");
  const [demo20DecodedText, setDemo20DecodedText] = useState<string>("");
  const [demo20CapturedImage, setDemo20CapturedImage] = useState<string>("");
  const [demo20ShowResults, setDemo20ShowResults] = useState(false);
  const [demo20OcrGatePassed, setDemo20OcrGatePassed] = useState(false);
  const [demo20ShowConstraintsDialog, setDemo20ShowConstraintsDialog] = useState(false);
  const [demo20ConstraintsData, setDemo20ConstraintsData] = useState<any>(null);
  const demo20VideoRef = useRef<HTMLVideoElement>(null);
  const demo20CanvasRef = useRef<HTMLCanvasElement>(null);
  const demo20OverlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const demo20StreamRef = useRef<MediaStream | null>(null);
  const demo20ScanningRef = useRef<boolean>(false);
  const demo20AnimationFrameRef = useRef<number | null>(null);
  
  // Demo 20 - Frame stability and countdown state
  const [demo20Countdown, setDemo20Countdown] = useState<number>(10);
  const [demo20IsStable, setDemo20IsStable] = useState<boolean>(false);
  const [demo20ShowTimeout, setDemo20ShowTimeout] = useState<boolean>(false);
  const [demo20DebugMode, setDemo20DebugMode] = useState<boolean>(false);
  const [demo20TorchOn, setDemo20TorchOn] = useState<boolean>(false);
  const [demo20AutoTorchEnabled, setDemo20AutoTorchEnabled] = useState<boolean>(true);
  const [demo20LightLevel, setDemo20LightLevel] = useState<string>("detecting...");
  const demo20LastSampleRef = useRef<Float32Array | null>(null);
  const demo20LastUnstableTimeRef = useRef<number>(0);
  const demo20CountdownIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const demo20ImageCaptureRef = useRef<ImageCapture | null>(null);
  const demo20TrackRef = useRef<MediaStreamTrack | null>(null);
  const demo20PhotoCapsRef = useRef<{ maxWidth: number; maxHeight: number; aspect: number } | null>(null);
  const demo20VideoStreamAspectRef = useRef<number | null>(null);
  const demo20VideoStreamDimsRef = useRef<{ width: number; height: number } | null>(null);
  const demo20AutoTorchCheckRef = useRef<NodeJS.Timeout | null>(null);
  
  // Parse PDF417 driver's license fields
  const parsePDF417Fields = (rawText: string): { name: string; cityState: string } => {
    const fields: Record<string, string> = {};
    
    // PDF417 format: field codes are 3 characters followed by value until next field or newline
    const fieldPattern = /([A-Z]{3})([^\n\r]*)/g;
    let match;
    while ((match = fieldPattern.exec(rawText)) !== null) {
      fields[match[1]] = match[2].trim();
    }
    
    // Name fields: DAC (First), DAD (Middle), DCS (Last)
    const firstName = fields['DAC'] || '';
    const middleName = fields['DAD'] || '';
    const lastName = fields['DCS'] || '';
    
    // Build name string
    let name = '';
    if (firstName) name += firstName;
    if (middleName) name += (name ? ' ' : '') + middleName;
    if (lastName) name += (name ? ' ' : '') + lastName;
    if (!name) name = 'Name not found';
    
    // City/State fields: DAI (City), DAJ (State)
    const city = fields['DAI'] || '';
    const state = fields['DAJ'] || '';
    
    let cityState = '';
    if (city) cityState += city;
    if (state) cityState += (cityState ? ', ' : '') + state;
    if (!cityState) cityState = 'Location not found';
    
    return { name, cityState };
  };

  // Detect iOS
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

  // ZXing decode state
  const [decodeDialogOpen, setDecodeDialogOpen] = useState(false);
  const [decodingImage, setDecodingImage] = useState(false);
  const [decodeResult, setDecodeResult] = useState<{ success: boolean; text?: string; error?: string } | null>(null);
  const [selectedScanImage, setSelectedScanImage] = useState<string>("");
  
  // Cookies dialog state
  const [showCookiesDialog, setShowCookiesDialog] = useState(false);
  const [cookiesData, setCookiesData] = useState<{ pdf417Caps: any; pdf417Constraints: any; localStorage: Record<string, any> } | null>(null);
  
  // All scanned images dialog state
  const [showAllImagesDialog, setShowAllImagesDialog] = useState(false);

  // Fetch recent scans
  const { data: recentScans, isLoading: scansLoading } = useQuery<{ scans: any[]; limit: number; offset: number }>({
    queryKey: ['/api/scans'],
    enabled: authCheckComplete,
  });
  
  // Fetch all scans (for all images dialog)
  const { data: allScans, isLoading: allScansLoading } = useQuery<{ scans: any[]; limit: number; offset: number }>({
    queryKey: ['/api/scans', 'all'],
    queryFn: async () => {
      const response = await fetch('/api/scans?limit=100');
      if (!response.ok) throw new Error('Failed to fetch scans');
      return response.json();
    },
    enabled: showAllImagesDialog,
  });

  // Check authentication status on component mount
  useEffect(() => {
    const checkAuth = async () => {
      // Call API to verify device authentication (HTTP-only cookie sent automatically)
      try {
        const response = await fetch('/api/device/verify', {
          credentials: 'include' // Include HTTP-only cookies
        });
        
        if (response.ok) {
          const data = await response.json();
          
          if (data.isAuthenticated && data.deviceInfo) {
            // Combine deviceId with deviceInfo (same pattern as authenticate flow)
            const combinedDeviceInfo = {
              ...data.deviceInfo,
              deviceId: data.deviceId,
            };
            console.log("[ScanIdII] Device authenticated:", combinedDeviceInfo);
            setDeviceInfo(combinedDeviceInfo);
            setIsRegistered(true);
          } else {
            console.log("[ScanIdII] Device not authenticated - user must manually configure");
            setDeviceInfo(null);
            setIsRegistered(false);
            // Do NOT auto-trigger - let user manually click Configure Device button
          }
        } else {
          console.log("[ScanIdII] Auth verification failed - user must manually configure");
          setDeviceInfo(null);
          setIsRegistered(false);
          // Do NOT auto-trigger - let user manually click Configure Device button
        }
      } catch (error) {
        console.error("[ScanIdII] Auth check error:", error);
        setDeviceInfo(null);
        setIsRegistered(false);
        // Do NOT auto-trigger - let user manually click Configure Device button
      } finally {
        setIsCheckingAuth(false);
        setAuthCheckComplete(true);
      }
    };
    
    checkAuth();
    
    // Log cookie content on page load for debugging
    const logCookieContent = () => {
      try {
        const cookies = document.cookie.split(';').reduce((acc, cookie) => {
          const [name, value] = cookie.trim().split('=');
          acc[name] = value;
          return acc;
        }, {} as Record<string, string>);
        
        if (cookies['pdf417Caps']) {
          const decoded = decodeURIComponent(cookies['pdf417Caps']);
          const capsData = JSON.parse(decoded);
          
          // Log to server for debugging
          fetch('/api/log-debug', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              source: 'PAGE-LOAD-COOKIE-CONTENT',
              capsKeys: capsData.caps ? Object.keys(capsData.caps) : [],
              caps: capsData.caps,
              settings: capsData.settings,
              label: capsData.label,
              truthId: capsData.truthId
            })
          }).catch(() => {});
        }
      } catch (e) {
        console.error('[PageLoad] Failed to parse cookie:', e);
      }
    };
    
    logCookieContent();
  }, []); // Run once on mount

  const handleDeviceConfig = async () => {
    try {
      setIsAuthenticating(true);
      setAuthError("");
      setAuthSuccess(false);
      
      // iOS/ANDROID FIX: Request camera permission FIRST before enumerating devices
      // On iOS, enumerateDevices() returns generic IDs until getUserMedia() is called at least once
      // On Android, enumerateDevices() only returns cameras for which permission has been granted
      // Solution: Request permission for BOTH facing modes to ensure all cameras appear
      let stream: MediaStream | null = null;
      try {
        // Request BACK camera permission first
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'environment' } 
        });
        stream.getTracks().forEach(track => track.stop());
        
        // Also request FRONT camera permission to ensure front cameras appear in enumeration
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'user' } 
        });
        stream.getTracks().forEach(track => track.stop());
        
        // CRITICAL: Wait for permission state to propagate before enumerating devices
        // Without this delay, enumerateDevices() may return 0 cameras on some Android devices
        await new Promise(resolve => setTimeout(resolve, 200));
      } catch (permError) {
        console.warn("Camera permission denied or unavailable:", permError);
        // Continue anyway - some devices may not have cameras
      }
      
      // Collect device fingerprint components (now with actual camera IDs on iOS)
      const fingerprintComponents = await collectFingerprintComponents();
      const deviceFingerprintHash = await generateDeviceFingerprintHash(fingerprintComponents);
      const stableFingerprintHash = await generateStableFingerprintHash(fingerprintComponents);
      
      if (!deviceFingerprintHash) {
        throw new Error("Unable to generate device fingerprint - insufficient device data");
      }
      
      console.log("[ScanIdII] Generated fingerprints - stable:", stableFingerprintHash?.substring(0, 12), "full:", deviceFingerprintHash?.substring(0, 12));
      
      // Collect device type fingerprint
      const cameraCount = fingerprintComponents.cameraDeviceIds?.length || 0;
      const deviceTypeComponents = await collectDeviceTypeComponents(cameraCount);
      const deviceTypeFingerprint = await generateDeviceTypeFingerprint(deviceTypeComponents);
      
      // Detect device type consistently
      const userAgent = navigator.userAgent;
      let deviceType = 'Unknown';
      if (/iPhone|iPad|iPod/.test(userAgent)) deviceType = 'iOS';
      else if (/Android/.test(userAgent)) deviceType = 'Android';
      else if (/Windows/.test(userAgent)) deviceType = 'Windows';
      else if (/Mac/.test(userAgent)) deviceType = 'macOS';
      else if (/Linux/.test(userAgent)) deviceType = 'Linux';
      
      // Prepare device data
      const deviceTypeData = {
        platform: navigator.platform,
        osVersion: navigator.userAgent,
        hardwareConcurrency: navigator.hardwareConcurrency,
        maxTouchPoints: navigator.maxTouchPoints,
      };
      
      // Call authentication API
      const response = await fetch('/api/device/authenticate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceFingerprintHash,
          stableFingerprintHash,
          deviceTypeFingerprint,
          individualFingerprint: {
            userAgent: navigator.userAgent,
            webglRenderer: fingerprintComponents.webglRenderer,
            webglVendor: fingerprintComponents.webglVendor,
            cameraDeviceIds: fingerprintComponents.cameraDeviceIds,
            clientHints: fingerprintComponents.clientHints, // Include client hints for real device info
          },
          deviceTypeData,
          deviceType, // Send detected device type
          cameraDeviceIds: fingerprintComponents.cameraDeviceIds || [],
          userAgent: navigator.userAgent,
          clientHints: fingerprintComponents.clientHints, // Include at top level for easy access
          cameraCount,
          hardwareConcurrency: navigator.hardwareConcurrency,
          maxTouchPoints: navigator.maxTouchPoints,
        }),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Authentication failed");
      }
      
      const data = await response.json();
      
      // Backend sets the device_token cookie as HTTP-only for security
      console.log("[ScanIdII] Device authenticated successfully (cookie set by server)");
      
      // Combine deviceId with deviceInfo
      const combinedDeviceInfo = {
        ...data.deviceInfo,
        deviceId: data.deviceId,
      };
      setDeviceInfo(combinedDeviceInfo);
      setIsRegistered(true); // Mark as registered immediately
      setAuthSuccess(true);
      
      // PHASE 2: Collect camera capabilities and optimal constraints (non-blocking)
      // This runs in background to avoid delaying the authentication success message
      collectAndSendCameraCapabilities(cameraCount, deviceTypeFingerprint, deviceFingerprintHash).catch(err => {
        console.warn("Failed to collect camera capabilities (non-critical):", err);
      });
    } catch (error) {
      console.error("Device authentication error:", error);
      setAuthError(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setIsAuthenticating(false);
    }
  };

  // Collect full camera capabilities and send to backend
  const collectAndSendCameraCapabilities = async (cameraCount: number, deviceTypeFingerprintHash: string, deviceFingerprintHash: string) => {
    try {
      console.log("[DeviceConfig] Starting camera capabilities collection");
      
      // Collect client hints for real device info (Chrome 90+)
      const clientHintsData = await collectUserAgentClientHints();
      
      // Detect device type
      const userAgent = navigator.userAgent;
      let deviceType = 'Unknown';
      if (/iPhone|iPad|iPod/.test(userAgent)) deviceType = 'iOS';
      else if (/Android/.test(userAgent)) deviceType = 'Android';
      else if (/Windows/.test(userAgent)) deviceType = 'Windows';
      else if (/Mac/.test(userAgent)) deviceType = 'macOS';
      else if (/Linux/.test(userAgent)) deviceType = 'Linux';
      
      // Detect Android
      const isAndroid = /Android/i.test(navigator.userAgent);
      
      // Collect capabilities for all cameras (if any)
      const allCameraCapabilities: CameraCapabilities[] = [];
      
      // Track rejected cameras for debugging
      const rejectedCameras: Array<{
        index: number;
        label: string;
        reason: string;
      }> = [];
      
      // Store the first camera's info for cookie storage (Camera 0 on Android after reordering)
      let firstCameraDeviceId: string | null = null;
      let firstCameraLabel: string | null = null;
      
      // Store raw Android probe result for debugging (null if not Android)
      let rawAndroidProbeResult: any = null;
      
      // ============================================================================
      // ANDROID WEBRTC QUERY - DO NOT MODIFY WITHOUT USER CONFIRMATION
      // ============================================================================
      // This section collects raw WebRTC camera data from Android devices.
      // The data structure and collection process are critical for the system.
      // DO NOT change how this data is collected or structured without explicit
      // confirmation from the user, as it affects downstream parsing and storage.
      // ============================================================================
      
      // ANDROID: Use comprehensive camera probing for ground truth data
      if (isAndroid) {
        console.log("[DeviceConfig] Android detected - using comprehensive camera probing");
        try {
          const androidProbeResult = await discoverAndroidCamerasComprehensive();
          rawAndroidProbeResult = androidProbeResult; // Store raw result
          console.log(`[DeviceConfig] Android probe complete: ${androidProbeResult.cameras.length} cameras discovered`);
          
          // Convert Android probe results to CameraCapabilities format
          // Handle partial successes: collect successful cameras even if some fail
          let successfulCameras = 0;
          let rejectedCamerasCount = 0;
          let failedCameras = 0;
          
          for (const camera of androidProbeResult.cameras) {
            if (camera.status === 'reject') {
              // Camera was rejected during feed validation
              rejectedCamerasCount++;
              rejectedCameras.push({
                index: camera.index,
                label: camera.truthLabel || camera.enumeratedLabel,
                reason: camera.rejectReason || 'unknown'
              });
              console.warn(`[DeviceConfig] ✗ Android camera ${camera.index} rejected: ${camera.rejectReason} (${camera.truthLabel})`);
              
              // CRITICAL: Add placeholder to preserve array alignment
              // This ensures allCameraCapabilities indices match rawWebRtcResponse indices
              // Use NULL (not undefined) to prevent JSON.stringify from dropping the field
              allCameraCapabilities.push({
                deviceId: null, // No truthId because stream never opened successfully (null survives JSON.stringify)
                enumeratedId: camera.enumeratedId, // Keep enumerated ID for reference
                label: camera.truthLabel || camera.enumeratedLabel,
              });
            } else if (camera.status === 'ok' && camera.capabilities) {
              try {
                // DEBUG: Log photo capabilities from Android probe
                console.log(`[DeviceConfig] Android camera ${camera.index} photoCapabilities:`, {
                  hasPhotoCapabilities: !!camera.photoCapabilities,
                  imageWidth: camera.photoCapabilities?.imageWidth,
                  imageHeight: camera.photoCapabilities?.imageHeight,
                  aspectRatio: camera.photoCapabilities?.aspectRatio,
                  raw: camera.photoCapabilities?.raw ? 'present' : 'undefined'
                });
                
                const caps: CameraCapabilities = {
                  deviceId: camera.truthId || camera.enumeratedId, // truthId (from track.getSettings().deviceId)
                  enumeratedId: camera.enumeratedId, // enumeratedId (from enumerateDevices())
                  label: camera.truthLabel || camera.enumeratedLabel,
                  rawCapabilities: camera.capabilities,
                  rawSettings: camera.settings,
                  width: camera.capabilities.width,
                  height: camera.capabilities.height,
                  aspectRatio: camera.capabilities.aspectRatio,
                  frameRate: camera.capabilities.frameRate,
                  focusMode: (camera.capabilities as any).focusMode,
                  focusDistance: (camera.capabilities as any).focusDistance,
                  exposureMode: (camera.capabilities as any).exposureMode,
                  exposureCompensation: (camera.capabilities as any).exposureCompensation,
                  exposureTime: (camera.capabilities as any).exposureTime,
                  iso: (camera.capabilities as any).iso,
                  whiteBalanceMode: (camera.capabilities as any).whiteBalanceMode,
                  colorTemperature: (camera.capabilities as any).colorTemperature,
                  torch: (camera.capabilities as any).torch,
                  zoom: (camera.capabilities as any).zoom,
                  brightness: (camera.capabilities as any).brightness,
                  contrast: (camera.capabilities as any).contrast,
                  saturation: (camera.capabilities as any).saturation,
                  sharpness: (camera.capabilities as any).sharpness,
                  // ImageCapture photo capabilities (from getPhotoCapabilities)
                  photoWidth: camera.photoCapabilities?.imageWidth,
                  photoHeight: camera.photoCapabilities?.imageHeight,
                  photoAspectRatio: camera.photoCapabilities?.aspectRatio,
                  rawPhotoCapabilities: camera.photoCapabilities?.raw,
                };
                
                // DEBUG: Log what was added to the caps object
                console.log(`[DeviceConfig] Constructed caps.photoWidth:`, caps.photoWidth);
                console.log(`[DeviceConfig] Constructed caps.photoHeight:`, caps.photoHeight);
                
                allCameraCapabilities.push(caps);
                successfulCameras++;
                console.log(`[DeviceConfig] ✓ Android truth camera ${camera.index}: ${camera.truthLabel}`);
              } catch (conversionError) {
                console.warn(`[DeviceConfig] ✗ Failed to convert camera ${camera.index} data:`, conversionError);
                failedCameras++;
                
                // CRITICAL: Add placeholder to preserve array alignment
                // This ensures allCameraCapabilities indices match rawWebRtcResponse indices
                // Use NULL (not undefined) to prevent JSON.stringify from dropping the field
                allCameraCapabilities.push({
                  deviceId: camera.truthId || null, // Keep truthId if available (null survives JSON.stringify)
                  enumeratedId: camera.enumeratedId, // Keep enumerated ID for reference
                  label: camera.truthLabel || camera.enumeratedLabel,
                });
              }
            } else {
              console.warn(`[DeviceConfig] ✗ Android camera ${camera.index} probe failed: ${camera.status || 'unknown error'}`);
              failedCameras++;
              
              // CRITICAL: Add placeholder to preserve array alignment
              // This ensures allCameraCapabilities indices match rawWebRtcResponse indices
              // Use NULL (not undefined) to prevent JSON.stringify from dropping the field
              allCameraCapabilities.push({
                deviceId: null, // No truthId because probe failed (null survives JSON.stringify)
                enumeratedId: camera.enumeratedId, // Keep enumerated ID for reference
                label: camera.enumeratedLabel || 'Unknown Camera',
              });
            }
          }
          
          console.log(`[DeviceConfig] Android probe summary: ${successfulCameras} accepted, ${rejectedCamerasCount} rejected, ${failedCameras} failed`);
          
          // Store first camera info (Camera 0 on Android) if any succeeded
          if (allCameraCapabilities.length > 0) {
            firstCameraDeviceId = allCameraCapabilities[0].deviceId || null;
            firstCameraLabel = allCameraCapabilities[0].label || null;
            console.log(`[DeviceConfig] Android Camera 0 (truth): ${firstCameraLabel}`);
          } else if (failedCameras > 0) {
            // All cameras failed - fall back to standard probing
            console.warn("[DeviceConfig] All Android cameras failed probe, falling back to standard discovery");
          }
        } catch (androidError: any) {
          console.error("[DeviceConfig] Android comprehensive probing threw exception:", androidError);
          
          // CRITICAL: Capture the error in rawAndroidProbeResult so we have 100% of WebRTC data
          // This ensures permission denials and other errors are visible in the admin panel
          rawAndroidProbeResult = {
            error: androidError?.message || String(androidError),
            errorName: androidError?.name || 'UnknownError',
            errorStack: androidError?.stack,
            timestamp: new Date().toISOString(),
            cameras: [], // No cameras because permission was denied or probe failed
            env: {
              secureContext: window.isSecureContext,
              userAgent: navigator.userAgent,
              origin: location.origin,
              enumeratedCount: 0,
              permissionDenied: androidError?.name === 'NotAllowedError' || androidError?.name === 'PermissionDeniedError',
            }
          };
          console.log("[DeviceConfig] Captured Android probe error for debugging:", rawAndroidProbeResult);
          // Fallback to standard probing (continue below)
        }
      }
      
      // NON-ANDROID or Android fallback: Standard camera discovery
      if (!isAndroid || allCameraCapabilities.length === 0) {
        console.log("[DeviceConfig] Using standard camera discovery");
        
        // Get all available cameras
        // First, request permission (needed to get camera labels)
        let permissionStream: MediaStream | null = null;
        try {
          permissionStream = await navigator.mediaDevices.getUserMedia({ 
            video: true,
            audio: false 
          });
        } catch (err) {
          console.warn('[DeviceConfig] Could not get camera permission:', err);
        }
        
        // Now enumerate devices (labels will be populated after permission)
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoInputs = devices.filter(d => d.kind === 'videoinput');
        
        // Stop permission stream
        if (permissionStream) {
          permissionStream.getTracks().forEach(t => t.stop());
        }
        
        if (videoInputs.length > 0) {
          // Save first camera info before collecting capabilities
          firstCameraDeviceId = videoInputs[0].deviceId;
          firstCameraLabel = videoInputs[0].label;
          console.log(`[DeviceConfig] First camera in list (will be saved to cookie): ${firstCameraLabel}`);
          
          for (const camera of videoInputs) {
            try {
              const capabilities = await discoverCameraCapabilities(camera.deviceId);
              allCameraCapabilities.push(capabilities);
              console.log(`[DeviceConfig] Collected capabilities for camera: ${camera.label || camera.deviceId.substring(0, 10)}`);
            } catch (err) {
              console.warn(`[DeviceConfig] Failed to get capabilities for camera ${camera.deviceId}:`, err);
              
              // CRITICAL: Add placeholder to preserve array alignment
              // This ensures allCameraCapabilities indices match videoInputs indices
              // Use NULL (not undefined) to prevent JSON.stringify from dropping the field
              allCameraCapabilities.push({
                deviceId: null, // No truthId because camera failed to open (null survives JSON.stringify)
                enumeratedId: camera.deviceId, // Keep enumerated ID for reference
                label: camera.label || 'Unknown Camera',
              });
            }
          }
        } else {
          console.log("[DeviceConfig] No cameras found, will create device type without camera capabilities");
        }
      }
      
      // Sanitize capabilities by removing deviceId (unique identifier)
      // Label and all other capability features are retained for device type fingerprinting
      const sanitizedCapabilities = allCameraCapabilities.map(cap => sanitizeCameraCapabilities(cap));
      
      // Generate optimal constraints for ALL cameras (per-camera constraints)
      let optimalConstraints: any = null;
      let sanitizedOptimalConstraints: any = null;
      
      if (allCameraCapabilities.length > 0) {
        // Build ordered array: each element corresponds to camera at that index (preserves camera order)
        optimalConstraints = [];
        sanitizedOptimalConstraints = [];
        
        for (let i = 0; i < allCameraCapabilities.length; i++) {
          const camera = allCameraCapabilities[i];
          const constraints = generateOptimalConstraints(camera, deviceType);
          const sanitized = sanitizeOptimalConstraints(constraints);
          
          // Store at same index as camera (maintains alignment with cameraDeviceIds/cameraEnumeratedIds)
          optimalConstraints.push({
            index: i,
            deviceId: camera.deviceId || null,
            enumeratedId: camera.enumeratedId || null,
            label: camera.label || 'Unknown Camera',
            constraints
          });
          sanitizedOptimalConstraints.push({
            index: i,
            enumeratedId: camera.enumeratedId || null,
            label: camera.label || 'Unknown Camera',
            constraints: sanitized
          });
          
          console.log(`[DeviceConfig] Generated optimal constraints for camera ${i}: ${camera.label || camera.deviceId?.substring(0, 16) || 'unknown'}...`);
        }
        
        console.log(`[DeviceConfig] Generated constraints for ${allCameraCapabilities.length} camera(s) in aligned array`);
        console.log(`[DeviceConfig] Sanitized ${sanitizedCapabilities.length} camera capability profiles`);
      } else {
        console.log(`[DeviceConfig] No camera capabilities to sanitize (cameraCount=${cameraCount})`);
      }
      
      // IMPORTANT: Regenerate device type fingerprint with updated camera COUNT
      // Device type is identified by: OS version, browser version, hardware specs, and camera count
      // Camera capabilities are NOT included to prevent duplicates when permissions change
      const deviceTypeComponents = await collectDeviceTypeComponents(cameraCount);
      const updatedDeviceTypeFingerprintHash = await generateDeviceTypeFingerprint(deviceTypeComponents);
      
      console.log(`[DeviceConfig] Regenerated device type fingerprint (OS, browser, hardware, camera count)`);
      console.log(`[DeviceConfig] Old fingerprint: ${deviceTypeFingerprintHash.substring(0, 16)}...`);
      console.log(`[DeviceConfig] New fingerprint: ${updatedDeviceTypeFingerprintHash.substring(0, 16)}...`);
      
      // Send to backend (with sanitized capabilities AND sanitized optimal constraints)
      const updateResponse = await fetch('/api/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userAgent,
          deviceType,
          platform: navigator.platform,
          cameraCount,
          hardwareConcurrency: navigator.hardwareConcurrency,
          maxTouchPoints: navigator.maxTouchPoints,
          deviceTypeFingerprintHash: updatedDeviceTypeFingerprintHash, // Use NEW fingerprint with capabilities
          cameraCapabilities: sanitizedCapabilities, // Send sanitized capabilities (no deviceId)
          optimalConstraints: sanitizedOptimalConstraints, // Send sanitized constraints (no deviceId)
          clientHints: clientHintsData, // Include Client Hints for real device info (Chrome 90+)
        }),
      });
      
      if (updateResponse.ok) {
        console.log("[DeviceConfig] Device type created/updated successfully");
      } else {
        console.warn("[DeviceConfig] Failed to create/update device type:", await updateResponse.text());
      }
      
      // ALWAYS send camera data to individual device (even if all cameras were rejected)
      // This ensures rawWebRtcResponse and rejected camera data is captured
      console.log(`[DeviceConfig] Sending camera data to individual device (${allCameraCapabilities.length} validated, ${rejectedCameras.length} rejected)`);
      
      // Build raw WebRTC response (exactly as received from browser API)
      const rawWebRtcResponse = {
        cameras: allCameraCapabilities.map(cap => ({
          deviceId: cap.deviceId,
          enumeratedId: cap.enumeratedId,
          label: cap.label,
          capabilities: cap.rawCapabilities, // Raw track.getCapabilities()
          settings: cap.rawSettings, // Raw track.getSettings()
        })),
        rejectedCameras, // Cameras that failed feed validation (black/frozen)
        optimalConstraints,
        androidProbeResult: rawAndroidProbeResult, // Full Android probe result (including environment)
        timestamp: new Date().toISOString(),
        userAgent: navigator.userAgent,
      };
      
      // Extract camera IDs for storage by PARSING the raw WebRTC data (not from allCameraCapabilities)
      // This preserves null placeholders and array alignment even when capabilities collection fails
      let cameraDeviceIds: (string | null)[] = [];
      let cameraEnumeratedIds: (string | null)[] = [];
      
      if (isAndroid && rawAndroidProbeResult && rawAndroidProbeResult.cameras) {
        // Android: Parse from raw probe result (preserves all cameras including rejected/failed)
        console.log(`[DeviceConfig] Parsing camera arrays from Android probe result (${rawAndroidProbeResult.cameras.length} cameras)`);
        cameraDeviceIds = rawAndroidProbeResult.cameras.map((cam: any) => cam.truthId || null);
        cameraEnumeratedIds = rawAndroidProbeResult.cameras.map((cam: any) => cam.enumeratedId || null);
      } else {
        // Non-Android: Parse from allCameraCapabilities (fallback)
        console.log(`[DeviceConfig] Parsing camera arrays from allCameraCapabilities (${allCameraCapabilities.length} cameras)`);
        cameraDeviceIds = allCameraCapabilities.map(cap => cap.deviceId || null);
        cameraEnumeratedIds = allCameraCapabilities.map(cap => cap.enumeratedId || null);
      }
      
      // Validation: arrays must be same length
      if (cameraDeviceIds.length !== cameraEnumeratedIds.length) {
        console.error('[DeviceConfig] CRITICAL: Camera ID arrays misaligned!', {
          deviceIds: cameraDeviceIds.length,
          enumeratedIds: cameraEnumeratedIds.length,
        });
      }
      
      console.log(`[DeviceConfig] Extracted ${cameraDeviceIds.length} truth IDs (${cameraDeviceIds.filter(id => id === null).length} nulls) and ${cameraEnumeratedIds.length} enumerated IDs (${cameraEnumeratedIds.filter(id => id === null).length} nulls) from raw WebRTC data`);
      
      const individualDeviceResponse = await fetch('/api/individual-device/update-capabilities', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceFingerprintHash,
          deviceTypeFingerprintHash: updatedDeviceTypeFingerprintHash, // Send UPDATED fingerprint with capabilities
          cameraCapabilities: allCameraCapabilities, // Send FULL capabilities with deviceId
          optimalConstraints,
          rawWebRtcResponse, // Raw unprocessed WebRTC data
          cameraDeviceIds, // Array of truthIds from track.getSettings().deviceId
          cameraEnumeratedIds, // Array of enumeratedIds from enumerateDevices()
          cameraCount, // Total number of cameras enumerated
          rejectedCamerasCount: rejectedCameras.length, // Number of rejected cameras
        }),
      });
      
      if (individualDeviceResponse.ok) {
        console.log("[DeviceConfig] Individual device camera capabilities successfully sent (with deviceId)");
        
        // Invalidate React Query cache to refresh Admin Panel data
        queryClient.invalidateQueries({ queryKey: ['/api/individual-devices'] });
        console.log("[DeviceConfig] Cache invalidated for individual devices");
        
        // Store client-readable cookies for Demo 15 to use
        // Uses simple URL-encoded JSON (not encrypted, JavaScript can read)
        if (allCameraCapabilities.length > 0) {
          try {
          // Select the camera with "Back" in the label with the lowest number after the first word
          // This avoids a redundant getUserMedia call
          let caps: any = {};
          let settings: any = {};
          let label = 'Unknown Camera';
          let enumeratedId = '';
          let truthId = '';
          
          console.log('[DeviceConfig] Selecting camera from', allCameraCapabilities.length, 'available cameras');
              
              // Helper function to extract number from label
              const extractNumberFromLabel = (cameraLabel: string): number | null => {
                // Examples: "Back Camera 0" -> 0, "Back Camera 1" -> 1, "camera2, facing back" -> 2
                // Split on whitespace and look for first token containing a digit
                const tokens = cameraLabel.split(/\s+/);
                for (const token of tokens) {
                  // Strip punctuation and look for digits
                  const cleaned = token.replace(/[^\w]/g, '');
                  const match = cleaned.match(/\d+/);
                  if (match) {
                    return parseInt(match[0], 10);
                  }
                }
                return null;
              };
              
              // Filter cameras with "Back" in the label
              const backCameras = allCameraCapabilities.filter(cam => 
                cam.label && cam.label.toLowerCase().includes('back')
              );
              
              let selectedCamera;
              if (backCameras.length > 0) {
                console.log('[DeviceConfig] Found', backCameras.length, 'back-facing cameras:', 
                  backCameras.map(c => c.label).join(', '));
                
                // Among back cameras, find the one with the lowest number
                selectedCamera = backCameras.reduce((best, current) => {
                  const bestNum = extractNumberFromLabel(best.label || '');
                  const currentNum = extractNumberFromLabel(current.label || '');
                  
                  // If current has a number and (best doesn't OR current's number is lower)
                  if (currentNum !== null && (bestNum === null || currentNum < bestNum)) {
                    return current;
                  }
                  return best;
                });
                
                console.log('[DeviceConfig] Selected back camera with lowest number:', selectedCamera.label);
              } else {
                // Fallback: no "Back" camera found, use first camera
                selectedCamera = allCameraCapabilities[0];
                console.log('[DeviceConfig] No "Back" camera found, using first camera:', selectedCamera.label);
              }
              
              // Use the selected camera's capabilities
              caps = selectedCamera.rawCapabilities || {};
              settings = selectedCamera.rawSettings || {};
              label = selectedCamera.label || 'Unknown Camera';
              enumeratedId = selectedCamera.enumeratedId || '';
              truthId = selectedCamera.deviceId || '';
              
          // Debug: Log comprehensive camera data before saving
          console.log('[DeviceConfig] === SAVING COOKIE DEBUG ===');
          console.log('[DeviceConfig] selectedCamera:', JSON.stringify(selectedCamera, null, 2));
          console.log('[DeviceConfig] Camera being saved to cookie/localStorage:', label);
          console.log('[DeviceConfig] EnumeratedId:', enumeratedId, 'TruthId:', truthId);
          console.log('[DeviceConfig] settings.deviceId:', settings?.deviceId);
          console.log('[DeviceConfig] caps.deviceId:', caps?.deviceId);
          
          // Verify consistency before saving
          if (settings?.deviceId !== caps?.deviceId || settings?.deviceId !== truthId) {
            console.error('[DeviceConfig] ⚠️ DATA MISMATCH BEFORE SAVING!');
            console.error('[DeviceConfig]   label:', label);
            console.error('[DeviceConfig]   truthId:', truthId);
            console.error('[DeviceConfig]   settings.deviceId:', settings?.deviceId);
            console.error('[DeviceConfig]   caps.deviceId:', caps?.deviceId);
          } else {
            console.log('[DeviceConfig] ✓ All deviceIds consistent:', truthId);
          }
          
          // Cookie 1: Camera Capabilities + Settings + Label + IDs
          const capsPayload = {
            caps,
            settings,
            label,
            enumeratedId: enumeratedId || undefined,
            truthId: truthId || undefined,
            timestamp: Date.now()
          };
          console.log('[DeviceConfig] Storing camera label in cookie:', label);
          
          // Debug: Compare cookie vs database data
          console.log('[DeviceConfig] === COOKIE VS DATABASE COMPARISON ===');
          console.log('[DeviceConfig] Cookie caps keys:', Object.keys(caps || {}));
          console.log('[DeviceConfig] Cookie caps:', JSON.stringify(caps, null, 2));
          console.log('[DeviceConfig] Cookie settings:', JSON.stringify(settings, null, 2));
          console.log('[DeviceConfig] Full selectedCamera (goes to DB):', JSON.stringify(selectedCamera, null, 2));
          
          // Log to server for reliable debugging
          fetch('/api/log-debug', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              source: 'DEVICE-CONFIG-COOKIE-VS-DB',
              cookieCapsKeyCount: Object.keys(caps || {}).length,
              cookieCapsKeys: Object.keys(caps || {}),
              cookieSettingsKeyCount: Object.keys(settings || {}).length,
              cookieSettingsKeys: Object.keys(settings || {}),
              dbObjectKeyCount: Object.keys(selectedCamera || {}).length,
              dbObjectKeys: Object.keys(selectedCamera || {}),
              cookieCaps: caps,
              cookieSettings: settings,
              dbRawCapabilities: selectedCamera.rawCapabilities,
              dbRawSettings: selectedCamera.rawSettings,
              label: label
            })
          }).catch(() => {});
          
          const capsJson = JSON.stringify(capsPayload);
          const capsEncoded = encodeURIComponent(capsJson);
          // Use Lax for client-readable cookies (non-sensitive data, needs to work with navigation)
          // Secure flag is implied in production HTTPS environments
          const isSecure = window.location.protocol === 'https:' ? '; Secure' : '';
          document.cookie = `pdf417Caps=${capsEncoded}; max-age=31536000; path=/; SameSite=Lax${isSecure}`;
          console.log("[DeviceConfig] Client-readable cookie 'pdf417Caps' set successfully");
          
          // Also save to localStorage (fallback when cookies are blocked)
          localStorage.setItem('pdf417Caps', capsJson);
          console.log("[DeviceConfig] localStorage 'pdf417Caps' set successfully");
          
          // Cookie 2: Optimal Constraints for TARGET camera only (not all cameras)
          // Find the selected camera's constraints from the sanitized array
          const targetCameraConstraints = sanitizedOptimalConstraints?.find(
            (c: any) => c.enumeratedId === enumeratedId || c.label === label
          );
          
          const constraintsPayload = {
            // Only store the target camera's constraints, not all cameras
            constraints: targetCameraConstraints?.constraints || null,
            enumeratedId: enumeratedId,
            label: label,
            timestamp: Date.now()
          };
          const constraintsJson = JSON.stringify(constraintsPayload);
          const constraintsEncoded = encodeURIComponent(constraintsJson);
          document.cookie = `pdf417Constraints=${constraintsEncoded}; max-age=31536000; path=/; SameSite=Lax${isSecure}`;
          console.log("[DeviceConfig] Client-readable cookie 'pdf417Constraints' set for target camera:", label);
          
          // Also save to localStorage (fallback when cookies are blocked)
          localStorage.setItem('pdf417Constraints', constraintsJson);
          console.log("[DeviceConfig] localStorage 'pdf417Constraints' set for target camera:", label);
        } catch (cookieError) {
          console.warn("[DeviceConfig] Failed to set client-readable cookies:", cookieError);
          // Continue - not critical
        }
      }
    } else {
      console.warn("[DeviceConfig] Failed to send individual device capabilities:", await individualDeviceResponse.text());
    }
  } catch (error) {
      console.error("[DeviceConfig] Error in camera capabilities collection:", error);
      throw error;
    }
  };

  const handleConfigButtonClick = () => {
    // Prevent concurrent auth attempts
    if (isAuthenticating || showDeviceConfig) {
      return;
    }
    
    // Reset state
    setAuthSuccess(false);
    setAuthError("");
    setDeviceInfo(null);
    setPermissionInfoAcknowledged(false);
    setWasAutoTriggered(false); // Manual trigger, not auto
    
    // iOS: Show info dialog first
    if (isIOS) {
      setShowIosPermissionInfo(true);
    } else {
      // Non-iOS: Open main dialog and start authentication
      setShowDeviceConfig(true);
      setIsAuthenticating(true);
      setTimeout(() => handleDeviceConfig(), 100);
    }
  };

  const handleConfigDialogOpen = (open: boolean) => {
    setShowDeviceConfig(open);
  };

  const handleIosPermissionAcknowledged = () => {
    setShowIosPermissionInfo(false);
    setPermissionInfoAcknowledged(true);
    // Now open the main dialog and start authentication
    setShowDeviceConfig(true);
    setIsAuthenticating(true);
    setTimeout(() => handleDeviceConfig(), 500);
  };

  const handleCloseSuccess = () => {
    setShowDeviceConfig(false);
    setAuthSuccess(false);
    setIsRegistered(true); // Mark as registered after successful config
    
    // Invalidate queries to refresh UI without reload
    queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
    
    // Reset auto-trigger flag
    setWasAutoTriggered(false);
    
    // Cookies dialog hidden per user request
    // (Device configuration completes silently)
  };

  // Device Config 0.0 - Permission-free device info collection
  const handleDeviceConfig00Click = async () => {
    setShowDeviceConfig00(true);
    setIsCollectingConfig00(true);
    setDeviceConfig00Data(null);
    setConfig00Saved(false);
    
    try {
      console.log("[DeviceConfig00] Collecting permission-free device information...");
      const info = await collectPermissionFreeDeviceInfo();
      console.log("[DeviceConfig00] Collection complete:", info);
      setDeviceConfig00Data(info);

      // Automatically save to database
      console.log("[DeviceConfig00] Automatically saving to database...");
      try {
        // Try to generate both stable and full fingerprint hashes
        let deviceFingerprintHash: string | null = null;
        let stableFingerprintHash: string | null = null;
        try {
          const components = await collectFingerprintComponents();
          // Generate stable fingerprint (no camera IDs)
          stableFingerprintHash = await generateStableFingerprintHash(components);
          // Generate full fingerprint (with camera IDs if available)
          deviceFingerprintHash = await generateDeviceFingerprintHash(components);
          console.log("[DeviceConfig00] Fingerprints generated - stable:", stableFingerprintHash?.substring(0, 12), "full:", deviceFingerprintHash?.substring(0, 12));
        } catch (error) {
          console.warn("[DeviceConfig00] Could not generate fingerprint hash:", error);
        }

        // Submit to backend
        const response = await fetch('/api/device-config-00', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            permissionFreeData: info,
            deviceFingerprintHash,
            stableFingerprintHash,
          }),
        });

        if (!response.ok) {
          throw new Error('Failed to save device configuration');
        }

        const result = await response.json();
        console.log("[DeviceConfig00] Saved successfully:", result);

        setConfig00Saved(true);
        toast({
          title: "Success",
          description: `Device data collected and saved. Platform: ${result.parsedInfo?.platform || 'Unknown'}`,
        });

        // Invalidate admin queries to refresh device data
        queryClient.invalidateQueries({ queryKey: ['/api/devices'] });
        queryClient.invalidateQueries({ queryKey: ['/api/platforms'] });
      } catch (saveError) {
        console.error("[DeviceConfig00] Error saving to database:", saveError);
        toast({
          title: "Warning",
          description: "Data collected but failed to save to database",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error("[DeviceConfig00] Error collecting device info:", error);
      toast({
        title: "Error",
        description: "Failed to collect device information",
        variant: "destructive"
      });
    } finally {
      setIsCollectingConfig00(false);
    }
  };


  // Removed duplicate useEffect - authentication check already handled above (line ~194)

  // Handle Hello World Demo initialization and cleanup - Dynamsoft II
  useEffect(() => {
    if (!showHelloWorldDemo) return;

    let isDestroyed = false;
    let countdownInterval: NodeJS.Timeout | null = null;

    const init = async () => {
      try {
        // Initialize Dynamsoft license
        await initLicense();

        if (isDestroyed) return;

        // Create CameraView
        if (!demoCameraViewRef.current && demoContainerRef.current) {
          demoCameraViewRef.current = await CameraView.createInstance(demoContainerRef.current);
          await new Promise(resolve => setTimeout(resolve, 500));
        }

        if (isDestroyed) return;

        // Create CameraEnhancer
        if (!demoCameraEnhancerRef.current && demoCameraViewRef.current) {
          demoCameraEnhancerRef.current = await CameraEnhancer.createInstance(demoCameraViewRef.current);
          
          // Set high resolution for better quality
          try {
            await demoCameraEnhancerRef.current.setResolution({ width: 1920, height: 1080 });
            console.log("[Demo1] Dynamsoft resolution set to 1920x1080");
          } catch (e) {
            console.log("[Demo1] Resolution setting not supported, using default");
          }
        }

        if (isDestroyed) return;

        // Create CaptureVisionRouter
        if (!demoRouterRef.current) {
          demoRouterRef.current = await CaptureVisionRouter.createInstance();
        }

        if (isDestroyed || !demoCameraEnhancerRef.current || !demoRouterRef.current) return;

        // Set camera as input
        demoRouterRef.current.setInput(demoCameraEnhancerRef.current);

        // Open camera
        await demoCameraEnhancerRef.current.open();
        
        // Start capturing (needed for Dynamsoft camera to work)
        await demoRouterRef.current.startCapturing("ReadBarcodes_Balance");

        if (isDestroyed) return;

        // Reset countdown and start countdown timer
        setDemoCountdown(3);
        let currentCount = 3;
        
        countdownInterval = setInterval(() => {
          currentCount -= 1;
          setDemoCountdown(currentCount);
          
          if (currentCount === 0) {
            if (countdownInterval) clearInterval(countdownInterval);
            
            // Show flash effect (focus)
            setShowFlash(true);
            
            // Capture after flash
            setTimeout(async () => {
              setShowFlash(false);
              
              if (isDestroyed || !demoCameraEnhancerRef.current) return;
              
              // Capture current frame from Dynamsoft camera
              const dceFrame = demoCameraEnhancerRef.current.fetchImage();
              if (!dceFrame) {
                console.error("[Demo1] Failed to fetch image from camera");
                setDemoError("Failed to capture image");
                return;
              }
              
              // Convert DCEFrame to canvas
              const canvas = dceFrame.toCanvas();
              const imageData = canvas.toDataURL('image/jpeg');
              
              // Save to database
              try {
                setIsSavingDemo(true);
                
                // Upload image to object storage
                const imageUrl = await uploadScanImage(imageData);
                
                const response = await fetch('/api/scans', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    scanId: `demo1-${Date.now()}`,
                    useCase: 'hello-world-demo-1',
                    imageUrl: imageUrl,
                    timestamp: new Date().toISOString(),
                  }),
                });
                
                if (response.ok) {
                  toast({ title: "Image captured!", description: "Saved to Recent Scanned Images" });
                  queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
                  setShowHelloWorldDemo(false);
                } else {
                  throw new Error('Failed to save scan');
                }
              } catch (error) {
                console.error('Error saving scan:', error);
                toast({ title: "Error", description: "Failed to save image", variant: "destructive" });
              } finally {
                setIsSavingDemo(false);
              }
            }, 200); // 200ms flash duration
          }
        }, 1000); // Count down every second
      } catch (ex: any) {
        if (!isDestroyed) {
          const errMsg = ex.message || String(ex);
          console.error(ex);
          setDemoError(errMsg);
        }
      }
    };

    init();

    return () => {
      isDestroyed = true;
      if (countdownInterval) clearInterval(countdownInterval);
      
      // Clean up Dynamsoft resources
      try {
        if (demoRouterRef.current) {
          demoRouterRef.current.stopCapturing();
          demoRouterRef.current.dispose();
          demoRouterRef.current = null;
        }
      } catch (e) {
        console.error("[Demo1] Error stopping router:", e);
      }

      try {
        if (demoCameraEnhancerRef.current) {
          demoCameraEnhancerRef.current.close();
          demoCameraEnhancerRef.current.dispose();
          demoCameraEnhancerRef.current = null;
        }
      } catch (e) {
        console.error("[Demo1] Error closing camera enhancer:", e);
      }

      try {
        if (demoCameraViewRef.current) {
          demoCameraViewRef.current.dispose();
          demoCameraViewRef.current = null;
        }
      } catch (e) {
        console.error("[Demo1] Error disposing camera view:", e);
      }
    };
  }, [showHelloWorldDemo, toast]);

  // Helper function to show diagnostic dialog before starting any demo
  const showDiagnosticBeforeDemo = (demoName: string) => {
    setPendingDemo(demoName);
    setShowDiagnostic(true);
  };
  
  // Handle diagnostic dialog continue - start the actual demo
  const handleDiagnosticContinue = () => {
    setShowDiagnostic(false);
    
    // Start the actual demo based on pendingDemo
    switch (pendingDemo) {
      case 'demo1':
        setShowHelloWorldDemo(true);
        setDemoError("");
        setDemoCountdown(3);
        setShowFlash(false);
        break;
      case 'demo2':
        setShowDemo2(true);
        setDemo2Error("");
        break;
      case 'demo3':
        setShowDemo3(true);
        setDemo3Error("");
        break;
      case 'demo4':
        setShowDemo4(true);
        setDemo4Error("");
        break;
      case 'demo5':
        setShowDemo5(true);
        setDemo5Error("");
        break;
      case 'demo6':
        setShowDemo6(true);
        setDemo6Error("");
        break;
      case 'demo10':
        setShowDemo10(true);
        setDemo10Error("");
        break;
      case 'demo11':
        setShowDemo11(true);
        setDemo11Error("");
        break;
      case 'demo12':
        setShowDemo12(true);
        setDemo12Error("");
        break;
      case 'demo13':
        setShowDemo13(true);
        setDemo13Error("");
        break;
      case 'demo14':
        setShowDemo14(true);
        setDemo14Error("");
        break;
      case 'demo15':
        setShowDemo15(true);
        setDemo15Error("");
        break;
      case 'demo16':
        setShowDemo16(true);
        setDemo16Error("");
        break;
      case 'demo17':
        // Clear all previous scan state before starting new scan
        setDemo17DecodedText("");
        setDemo17CapturedImage("");
        setDemo17ShowResults(false);
        setDemo17OcrGatePassed(false);
        setDemo17ScanStatus("Initializing camera...");
        setShowDemo17(true);
        setDemo17Error("");
        break;
      case 'demo18':
        setShowDemo18(true);
        setDemo18Error("");
        break;
    }
    
    setPendingDemo(null);
  };

  const toggleHelloWorldDemo = () => {
    if (showHelloWorldDemo) {
      // If already showing, just close it
      setShowHelloWorldDemo(false);
      setDemoError("");
      setDemoCountdown(3);
      setShowFlash(false);
    } else {
      // If opening, show diagnostic first
      showDiagnosticBeforeDemo('demo1');
    }
  };

  // Handle Hello World Demo 2 initialization and cleanup - Dynamsoft II
  useEffect(() => {
    if (!showDemo2) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        // Initialize Dynamsoft license
        await initLicense();
        if (isDestroyed) return;

        // Create CameraView
        if (!demo2CameraViewRef.current && demo2ContainerRef.current) {
          demo2CameraViewRef.current = await CameraView.createInstance(demo2ContainerRef.current);
          await new Promise(resolve => setTimeout(resolve, 500));
        }
        if (isDestroyed) return;

        // Create CameraEnhancer
        if (!demo2CameraEnhancerRef.current && demo2CameraViewRef.current) {
          demo2CameraEnhancerRef.current = await CameraEnhancer.createInstance(demo2CameraViewRef.current);
          try {
            await demo2CameraEnhancerRef.current.setResolution({ width: 1920, height: 1080 });
            console.log("[Demo2] Dynamsoft resolution set to 1920x1080");
          } catch (e) {
            console.log("[Demo2] Resolution setting not supported, using default");
          }
        }
        if (isDestroyed) return;

        // Create CaptureVisionRouter
        if (!demo2RouterRef.current) {
          demo2RouterRef.current = await CaptureVisionRouter.createInstance();
        }
        if (isDestroyed || !demo2CameraEnhancerRef.current || !demo2RouterRef.current) return;

        // Set camera as input
        demo2RouterRef.current.setInput(demo2CameraEnhancerRef.current);

        // Open camera
        await demo2CameraEnhancerRef.current.open();
        
        // Start capturing
        await demo2RouterRef.current.startCapturing("ReadBarcodes_Balance");

        if (isDestroyed) return;

        // Auto-capture after 2 seconds
        setTimeout(async () => {
          if (isDestroyed || !demo2CameraEnhancerRef.current) return;
          
          const dceFrame = demo2CameraEnhancerRef.current.fetchImage();
          if (!dceFrame) {
            console.error("[Demo2] Failed to fetch image from camera");
            setDemo2Error("Failed to capture image");
            return;
          }
          
          const canvas = dceFrame.toCanvas();
          const imageData = canvas.toDataURL('image/jpeg');
          
          try {
            setIsSavingDemo2(true);
            const imageUrl = await uploadScanImage(imageData);
            const response = await fetch('/api/scans', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                scanId: `demo2-${Date.now()}`,
                useCase: 'hello-world-demo-2',
                imageUrl: imageUrl,
                timestamp: new Date().toISOString(),
              }),
            });
            if (response.ok) {
              toast({ title: "Image captured!", description: "Saved to Recent Scanned Images" });
              queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
              setShowDemo2(false);
            }
          } catch (error) {
            console.error('Error saving scan:', error);
            toast({ title: "Error", description: "Failed to save image", variant: "destructive" });
          } finally {
            setIsSavingDemo2(false);
          }
        }, 2000);
      } catch (ex: any) {
        if (!isDestroyed) {
          setDemo2Error(ex.message || String(ex));
        }
      }
    };
    init();
    return () => {
      isDestroyed = true;
      
      // Clean up Dynamsoft resources
      try {
        if (demo2RouterRef.current) {
          demo2RouterRef.current.stopCapturing();
          demo2RouterRef.current.dispose();
          demo2RouterRef.current = null;
        }
      } catch (e) {
        console.error("[Demo2] Error stopping router:", e);
      }

      try {
        if (demo2CameraEnhancerRef.current) {
          demo2CameraEnhancerRef.current.close();
          demo2CameraEnhancerRef.current.dispose();
          demo2CameraEnhancerRef.current = null;
        }
      } catch (e) {
        console.error("[Demo2] Error closing camera enhancer:", e);
      }

      try {
        if (demo2CameraViewRef.current) {
          demo2CameraViewRef.current.dispose();
          demo2CameraViewRef.current = null;
        }
      } catch (e) {
        console.error("[Demo2] Error disposing camera view:", e);
      }
    };
  }, [showDemo2, toast]);

  const toggleDemo2 = () => {
    if (showDemo2) {
      setShowDemo2(false);
      setDemo2Error("");
    } else {
      showDiagnosticBeforeDemo('demo2');
    }
  };

  // Handle Hello World Demo 3 initialization and cleanup
  useEffect(() => {
    if (!showDemo3) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'environment', width: 1920, height: 1080 } 
        });
        if (isDestroyed) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        demo3StreamRef.current = stream;
        if (demo3VideoRef.current) {
          demo3VideoRef.current.srcObject = stream;
          await demo3VideoRef.current.play();
        }
        setTimeout(async () => {
          if (isDestroyed || !demo3VideoRef.current) return;
          const canvas = document.createElement('canvas');
          canvas.width = demo3VideoRef.current.videoWidth;
          canvas.height = demo3VideoRef.current.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(demo3VideoRef.current, 0, 0);
            const imageData = canvas.toDataURL('image/jpeg');
            try {
              setIsSavingDemo3(true);
              const imageUrl = await uploadScanImage(imageData);
              const response = await fetch('/api/scans', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  scanId: `demo3-${Date.now()}`,
                  useCase: 'hello-world-demo-3',
                  imageUrl: imageUrl,
                  timestamp: new Date().toISOString(),
                }),
              });
              if (response.ok) {
                toast({ title: "Image captured!", description: "Saved to Recent Scanned Images" });
                queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
                setShowDemo3(false);
              }
            } catch (error) {
              console.error('Error saving scan:', error);
              toast({ title: "Error", description: "Failed to save image", variant: "destructive" });
            } finally {
              setIsSavingDemo3(false);
            }
          }
        }, 2000);
      } catch (ex: any) {
        if (!isDestroyed) {
          setDemo3Error(ex.message || String(ex));
        }
      }
    };
    init();
    return () => {
      isDestroyed = true;
      if (demo3StreamRef.current) {
        demo3StreamRef.current.getTracks().forEach(track => track.stop());
        demo3StreamRef.current = null;
      }
    };
  }, [showDemo3, toast]);

  const toggleDemo3 = () => {
    if (showDemo3) {
      setShowDemo3(false);
      setDemo3Error("");
    } else {
      showDiagnosticBeforeDemo('demo3');
    }
  };

  // Handle Hello World Demo 4 initialization and cleanup
  useEffect(() => {
    if (!showDemo4) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 1920, height: 1080 } });
        if (isDestroyed) { stream.getTracks().forEach(track => track.stop()); return; }
        demo4StreamRef.current = stream;
        if (demo4VideoRef.current) { demo4VideoRef.current.srcObject = stream; await demo4VideoRef.current.play(); }
        setTimeout(async () => {
          if (isDestroyed || !demo4VideoRef.current) return;
          const canvas = document.createElement('canvas');
          canvas.width = demo4VideoRef.current.videoWidth;
          canvas.height = demo4VideoRef.current.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(demo4VideoRef.current, 0, 0);
            const imageData = canvas.toDataURL('image/jpeg');
            try {
              setIsSavingDemo4(true);
              const imageUrl = await uploadScanImage(imageData);
              const response = await fetch('/api/scans', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  scanId: `demo4-${Date.now()}`,
                  useCase: 'hello-world-demo-4',
                  imageUrl: imageUrl,
                  timestamp: new Date().toISOString(),
                }),
              });
              if (response.ok) {
                toast({ title: "Image captured!", description: "Saved to Recent Scanned Images" });
                queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
                setShowDemo4(false);
              }
            } catch (error) {
              console.error('Error saving scan:', error);
              toast({ title: "Error", description: "Failed to save image", variant: "destructive" });
            } finally {
              setIsSavingDemo4(false);
            }
          }
        }, 2000);
      } catch (ex: any) {
        if (!isDestroyed) setDemo4Error(ex.message || String(ex));
      }
    };
    init();
    return () => {
      isDestroyed = true;
      if (demo4StreamRef.current) { demo4StreamRef.current.getTracks().forEach(track => track.stop()); demo4StreamRef.current = null; }
    };
  }, [showDemo4, toast]);

  const toggleDemo4 = () => {
    if (showDemo4) {
      setShowDemo4(false);
      setDemo4Error("");
    } else {
      showDiagnosticBeforeDemo('demo4');
    }
  };

  // Handle Hello World Demo 5 initialization and cleanup
  useEffect(() => {
    if (!showDemo5) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 1920, height: 1080 } });
        if (isDestroyed) { stream.getTracks().forEach(track => track.stop()); return; }
        demo5StreamRef.current = stream;
        if (demo5VideoRef.current) { demo5VideoRef.current.srcObject = stream; await demo5VideoRef.current.play(); }
        setTimeout(async () => {
          if (isDestroyed || !demo5VideoRef.current) return;
          const canvas = document.createElement('canvas');
          canvas.width = demo5VideoRef.current.videoWidth;
          canvas.height = demo5VideoRef.current.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(demo5VideoRef.current, 0, 0);
            const imageData = canvas.toDataURL('image/jpeg');
            try {
              setIsSavingDemo5(true);
              const imageUrl = await uploadScanImage(imageData);
              const response = await fetch('/api/scans', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  scanId: `demo5-${Date.now()}`,
                  useCase: 'hello-world-demo-5',
                  imageUrl: imageUrl,
                  timestamp: new Date().toISOString(),
                }),
              });
              if (response.ok) {
                toast({ title: "Image captured!", description: "Saved to Recent Scanned Images" });
                queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
                setShowDemo5(false);
              }
            } catch (error) {
              console.error('Error saving scan:', error);
              toast({ title: "Error", description: "Failed to save image", variant: "destructive" });
            } finally {
              setIsSavingDemo5(false);
            }
          }
        }, 2000);
      } catch (ex: any) {
        if (!isDestroyed) setDemo5Error(ex.message || String(ex));
      }
    };
    init();
    return () => {
      isDestroyed = true;
      if (demo5StreamRef.current) { demo5StreamRef.current.getTracks().forEach(track => track.stop()); demo5StreamRef.current = null; }
    };
  }, [showDemo5, toast]);

  const toggleDemo5 = () => {
    if (showDemo5) {
      setShowDemo5(false);
      setDemo5Error("");
    } else {
      showDiagnosticBeforeDemo('demo5');
    }
  };

  // Handle Hello World Demo 6 initialization and cleanup
  useEffect(() => {
    if (!showDemo6) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: 1920, height: 1080 } });
        if (isDestroyed) { stream.getTracks().forEach(track => track.stop()); return; }
        demo6StreamRef.current = stream;
        if (demo6VideoRef.current) { demo6VideoRef.current.srcObject = stream; await demo6VideoRef.current.play(); }
        setTimeout(async () => {
          if (isDestroyed || !demo6VideoRef.current) return;
          const canvas = document.createElement('canvas');
          canvas.width = demo6VideoRef.current.videoWidth;
          canvas.height = demo6VideoRef.current.videoHeight;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(demo6VideoRef.current, 0, 0);
            const imageData = canvas.toDataURL('image/jpeg');
            try {
              setIsSavingDemo6(true);
              const imageUrl = await uploadScanImage(imageData);
              const response = await fetch('/api/scans', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  scanId: `demo6-${Date.now()}`,
                  useCase: 'hello-world-demo-6',
                  imageUrl: imageUrl,
                  timestamp: new Date().toISOString(),
                }),
              });
              if (response.ok) {
                toast({ title: "Image captured!", description: "Saved to Recent Scanned Images" });
                queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
                setShowDemo6(false);
              }
            } catch (error) {
              console.error('Error saving scan:', error);
              toast({ title: "Error", description: "Failed to save image", variant: "destructive" });
            } finally {
              setIsSavingDemo6(false);
            }
          }
        }, 2000);
      } catch (ex: any) {
        if (!isDestroyed) setDemo6Error(ex.message || String(ex));
      }
    };
    init();
    return () => {
      isDestroyed = true;
      if (demo6StreamRef.current) { demo6StreamRef.current.getTracks().forEach(track => track.stop()); demo6StreamRef.current = null; }
    };
  }, [showDemo6, toast]);

  const toggleDemo6 = () => {
    if (showDemo6) {
      setShowDemo6(false);
      setDemo6Error("");
    } else {
      showDiagnosticBeforeDemo('demo6');
    }
  };

  // Handle Hello World Demo 10 cleanup
  useEffect(() => {
    return () => {
      try {
        if (demo10RouterRef.current) {
          demo10RouterRef.current.stopCapturing();
          demo10RouterRef.current.dispose();
          demo10RouterRef.current = null;
        }
      } catch (e) {
        console.error("Error stopping Demo10 router:", e);
      }

      try {
        if (demo10CameraEnhancerRef.current) {
          demo10CameraEnhancerRef.current.close();
          demo10CameraEnhancerRef.current.dispose();
          demo10CameraEnhancerRef.current = null;
        }
      } catch (e) {
        console.error("Error closing Demo10 camera enhancer:", e);
      }

      try {
        if (demo10CameraViewRef.current) {
          demo10CameraViewRef.current.dispose();
          demo10CameraViewRef.current = null;
        }
      } catch (e) {
        console.error("Error disposing Demo10 camera view:", e);
      }
    };
  }, []);

  // Handle Hello World Demo 11 initialization and cleanup
  useEffect(() => {
    if (!showDemo11) return;
    let isDestroyed = false;
    let hasCaptured = false;

    const captureImage = async () => {
      if (isDestroyed || hasCaptured || !demo11CameraEnhancerRef.current) return;
      hasCaptured = true;

      try {
        setIsSavingDemo11(true);
        
        const frame = await demo11CameraEnhancerRef.current.fetchImage();
        const canvas = frame.toCanvas();
        const imageData = canvas.toDataURL('image/jpeg');
        
        const imagePath = await uploadScanImage(imageData);
        const response = await fetch('/api/scans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scanId: `demo11-${Date.now()}`,
            useCase: 'hello-world-demo-11',
            imageUrl: imagePath,
            timestamp: new Date().toISOString(),
          }),
        });

        if (response.ok) {
          toast({ title: "Image captured!", description: "Saved to Recent Scanned Images" });
          queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
          setShowDemo11(false);
        } else {
          throw new Error('Failed to save scan');
        }
      } catch (error) {
        console.error('[Demo11] Error capturing/saving image:', error);
        toast({ title: "Error", description: "Failed to save image", variant: "destructive" });
      } finally {
        setIsSavingDemo11(false);
      }
    };

    const init = async () => {
      try {
        await initLicense();

        if (!demo11CameraViewRef.current && demo11ContainerRef.current) {
          demo11CameraViewRef.current = await CameraView.createInstance(demo11ContainerRef.current);
          await new Promise(resolve => setTimeout(resolve, 500));
        }

        if (!demo11CameraEnhancerRef.current && demo11CameraViewRef.current) {
          demo11CameraEnhancerRef.current = await CameraEnhancer.createInstance(demo11CameraViewRef.current);
          
          try {
            await demo11CameraEnhancerRef.current.setResolution({ width: 3840, height: 2160 });
            console.log("[Demo11] Dynamsoft resolution set to 4K (3840x2160)");
          } catch (e) {
            console.log("[Demo11] 4K resolution not supported, trying Full HD...");
            try {
              await demo11CameraEnhancerRef.current.setResolution({ width: 1920, height: 1080 });
              console.log("[Demo11] Dynamsoft resolution set to Full HD (1920x1080)");
            } catch (e2) {
              console.log("[Demo11] Resolution setting not supported, using camera default");
            }
          }

          demo11CameraEnhancerRef.current.setScanRegion({
            x: 5,
            y: 30,
            width: 90,
            height: 40,
            isMeasuredInPercentage: true
          });
        }

        if (!demo11RouterRef.current) {
          demo11RouterRef.current = await CaptureVisionRouter.createInstance();
          if (demo11CameraEnhancerRef.current) {
            demo11RouterRef.current.setInput(demo11CameraEnhancerRef.current);
          }
        }

        if (demo11CameraEnhancerRef.current) {
          await demo11CameraEnhancerRef.current.open();
        }

        demo11CaptureTimerRef.current = setTimeout(() => {
          if (!hasCaptured) {
            console.log('[Demo11] Fallback timer triggered capture');
            captureImage();
          }
        }, 3000);

      } catch (ex: any) {
        if (!isDestroyed) {
          const errMsg = ex?.message || ex?.toString() || 'Failed to initialize camera';
          console.error('[Demo11] Initialization error:', errMsg, ex);
          setDemo11Error(errMsg);
        }
      }
    };

    init();

    return () => {
      isDestroyed = true;
      
      if (demo11CaptureTimerRef.current) {
        clearTimeout(demo11CaptureTimerRef.current);
        demo11CaptureTimerRef.current = null;
      }

      try {
        if (demo11RouterRef.current) {
          demo11RouterRef.current.dispose();
          demo11RouterRef.current = null;
        }
      } catch (e) {
        console.error("Error disposing Demo11 router:", e);
      }

      try {
        if (demo11CameraEnhancerRef.current) {
          demo11CameraEnhancerRef.current.close();
          demo11CameraEnhancerRef.current.dispose();
          demo11CameraEnhancerRef.current = null;
        }
      } catch (e) {
        console.error("Error closing Demo11 camera enhancer:", e);
      }

      try {
        if (demo11CameraViewRef.current) {
          demo11CameraViewRef.current.dispose();
          demo11CameraViewRef.current = null;
        }
      } catch (e) {
        console.error("Error disposing Demo11 camera view:", e);
      }
    };
  }, [showDemo11, toast]);

  // Handle Hello World Demo 12 initialization and cleanup
  useEffect(() => {
    if (!showDemo12) return;
    let isDestroyed = false;
    let hasCaptured = false;

    const captureImage = async () => {
      if (isDestroyed || hasCaptured || !demo12CameraEnhancerRef.current) return;
      hasCaptured = true;

      try {
        setIsSavingDemo12(true);
        
        const frame = await demo12CameraEnhancerRef.current.fetchImage();
        const canvas = frame.toCanvas();
        const imageData = canvas.toDataURL('image/jpeg');
        
        const imagePath = await uploadScanImage(imageData);
        const response = await fetch('/api/scans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scanId: `demo12-${Date.now()}`,
            useCase: 'hello-world-demo-12',
            imageUrl: imagePath,
            timestamp: new Date().toISOString(),
          }),
        });

        if (response.ok) {
          toast({ title: "Image captured!", description: "Saved to Recent Scanned Images" });
          queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
          setShowDemo12(false);
        } else {
          throw new Error('Failed to save scan');
        }
      } catch (error) {
        console.error('[Demo12] Error capturing/saving image:', error);
        toast({ title: "Error", description: "Failed to save image", variant: "destructive" });
      } finally {
        setIsSavingDemo12(false);
      }
    };

    const init = async () => {
      try {
        await initLicense();

        if (!demo12CameraViewRef.current && demo12ContainerRef.current) {
          demo12CameraViewRef.current = await CameraView.createInstance(demo12ContainerRef.current);
          await new Promise(resolve => setTimeout(resolve, 500));
        }

        if (!demo12CameraEnhancerRef.current && demo12CameraViewRef.current) {
          demo12CameraEnhancerRef.current = await CameraEnhancer.createInstance(demo12CameraViewRef.current);
          
          try {
            await demo12CameraEnhancerRef.current.setResolution({ width: 3840, height: 2160 });
            console.log("[Demo12] Dynamsoft resolution set to 4K (3840x2160)");
          } catch (e) {
            console.log("[Demo12] 4K resolution not supported, trying Full HD...");
            try {
              await demo12CameraEnhancerRef.current.setResolution({ width: 1920, height: 1080 });
              console.log("[Demo12] Dynamsoft resolution set to Full HD (1920x1080)");
            } catch (e2) {
              console.log("[Demo12] Resolution setting not supported, using camera default");
            }
          }

          demo12CameraEnhancerRef.current.setScanRegion({
            x: 5,
            y: 30,
            width: 90,
            height: 40,
            isMeasuredInPercentage: true
          });
        }

        if (!demo12RouterRef.current) {
          demo12RouterRef.current = await CaptureVisionRouter.createInstance();
          if (demo12CameraEnhancerRef.current) {
            demo12RouterRef.current.setInput(demo12CameraEnhancerRef.current);
          }
        }

        if (demo12CameraEnhancerRef.current) {
          await demo12CameraEnhancerRef.current.open();
        }

        // Start countdown from 3
        setDemo12Countdown(3);
        
        // Update countdown every second
        let currentCount = 3;
        demo12CountdownIntervalRef.current = setInterval(() => {
          currentCount--;
          setDemo12Countdown(currentCount);
          
          if (currentCount <= 0) {
            if (demo12CountdownIntervalRef.current) {
              clearInterval(demo12CountdownIntervalRef.current);
              demo12CountdownIntervalRef.current = null;
            }
            if (!hasCaptured) {
              console.log('[Demo12] Countdown complete, capturing image');
              captureImage();
            }
          }
        }, 1000);

      } catch (ex: any) {
        if (!isDestroyed) {
          const errMsg = ex?.message || ex?.toString() || 'Failed to initialize camera';
          console.error('[Demo12] Initialization error:', errMsg, ex);
          setDemo12Error(errMsg);
        }
      }
    };

    init();

    return () => {
      isDestroyed = true;
      
      if (demo12CaptureTimerRef.current) {
        clearTimeout(demo12CaptureTimerRef.current);
        demo12CaptureTimerRef.current = null;
      }

      if (demo12CountdownIntervalRef.current) {
        clearInterval(demo12CountdownIntervalRef.current);
        demo12CountdownIntervalRef.current = null;
      }

      try {
        if (demo12RouterRef.current) {
          demo12RouterRef.current.dispose();
          demo12RouterRef.current = null;
        }
      } catch (e) {
        console.error("Error disposing Demo12 router:", e);
      }

      try {
        if (demo12CameraEnhancerRef.current) {
          demo12CameraEnhancerRef.current.close();
          demo12CameraEnhancerRef.current.dispose();
          demo12CameraEnhancerRef.current = null;
        }
      } catch (e) {
        console.error("Error closing Demo12 camera enhancer:", e);
      }

      try {
        if (demo12CameraViewRef.current) {
          demo12CameraViewRef.current.dispose();
          demo12CameraViewRef.current = null;
        }
      } catch (e) {
        console.error("Error disposing Demo12 camera view:", e);
      }
      
      // Reset countdown for next time
      setDemo12Countdown(3);
    };
  }, [showDemo12, toast]);

  // Handle Hello World Demo 13 - ZXing PDF417 Continuous Scanning (iOS 16 Optimized)
  useEffect(() => {
    if (!showDemo13) return;
    
    let stopped = false;
    demo13ScanningRef.current = true;

    const startScanning = async () => {
      try {
        setDemo13ScanStatus("Requesting camera access...");
        
        // Optimal constraints for PDF417 on iOS 16
        const pdf417VideoConstraints: MediaStreamConstraints = {
          audio: false,
          video: {
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
            aspectRatio: { ideal: 1920 / 1080 },
            frameRate: { ideal: 30 },
            facingMode: { ideal: "environment" }
          }
        };

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(pdf417VideoConstraints);
        } catch (err) {
          console.warn('[Demo13] Failed with optimal constraints, using fallback:', err);
          const fallbackConstraints: MediaStreamConstraints = {
            audio: false,
            video: {
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              facingMode: { ideal: 'environment' }
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
        }

        demo13StreamRef.current = stream;
        const [track] = stream.getVideoTracks();
        const settings = track.getSettings();
        console.log('[Demo13] Camera settings:', settings);

        if (!demo13VideoRef.current || !demo13CanvasRef.current) {
          throw new Error('Video or canvas element not ready');
        }

        const video = demo13VideoRef.current;
        const canvas = demo13CanvasRef.current;
        
        video.srcObject = stream;
        await video.play();
        
        setDemo13ScanStatus("Scanning for PDF417 barcode...");

        // Import ZXing PDF417 reader
        const { BrowserPDF417Reader } = await import('@zxing/browser');
        const reader = new BrowserPDF417Reader();
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          throw new Error('Could not get canvas context');
        }

        // Continuous scanning loop
        const scanLoop = async () => {
          if (stopped || !demo13ScanningRef.current) return;

          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;

            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              ctx.drawImage(video, 0, 0, w, h);

              try {
                // Convert canvas to data URL for ZXing decoding
                const dataUrl = canvas.toDataURL('image/png');
                const result = await reader.decodeFromImageUrl(dataUrl);

                if (result && result.getText) {
                  const barcodeText = result.getText();
                  console.log('[Demo13] PDF417 decoded:', barcodeText);
                  
                  stopped = true;
                  demo13ScanningRef.current = false;
                  setDemo13ScanStatus("Barcode found!");
                  
                  // Stop camera stream
                  if (demo13StreamRef.current) {
                    demo13StreamRef.current.getTracks().forEach(t => t.stop());
                  }

                  // Capture image and show results dialog
                  const imageDataUrl = canvas.toDataURL('image/jpeg');
                  setDemo13CapturedImage(imageDataUrl);
                  setDemo13DecodedText(barcodeText);
                  setDemo13ShowResults(true);
                  
                  return;
                }
              } catch (e) {
                // ZXing throws when no barcode found - continue scanning
              }
            }
          }

          // Continue scanning
          requestAnimationFrame(scanLoop);
        };

        scanLoop();

        // Timeout safeguard (30 seconds)
        setTimeout(() => {
          if (!stopped && demo13ScanningRef.current) {
            stopped = true;
            demo13ScanningRef.current = false;
            if (demo13StreamRef.current) {
              demo13StreamRef.current.getTracks().forEach(t => t.stop());
            }
            setDemo13Error('Scan timeout - no PDF417 barcode found in 30 seconds');
          }
        }, 30000);

      } catch (error: any) {
        console.error('[Demo13] Scanning error:', error);
        const errMsg = error?.message || error?.toString() || 'Failed to start scanning';
        setDemo13Error(errMsg);
      }
    };

    startScanning();

    return () => {
      stopped = true;
      demo13ScanningRef.current = false;
      
      if (demo13StreamRef.current) {
        demo13StreamRef.current.getTracks().forEach(track => track.stop());
        demo13StreamRef.current = null;
      }
      
      setDemo13ScanStatus("Initializing camera...");
      
      // Clean up animation frame
      if (demo13AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo13AnimationFrameRef.current);
        demo13AnimationFrameRef.current = null;
      }
    };
  }, [showDemo13, toast]);

  // Demo 13 - Draw Orange Guide Lines Overlay
  useEffect(() => {
    if (!showDemo13 || demo13ShowResults) return;

    const drawGuideLines = () => {
      const canvas = demo13OverlayCanvasRef.current;
      const video = demo13VideoRef.current;
      
      if (!canvas || !video) return;
      
      // Set canvas size to match video display size
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Define scan region (horizontal rectangle for PDF417)
      const region = {
        x: canvas.width * 0.05,
        y: canvas.height * 0.35,
        width: canvas.width * 0.90,
        height: canvas.height * 0.30
      };
      
      // Draw semi-transparent overlay outside scan region
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, canvas.width, region.y); // Top
      ctx.fillRect(0, region.y, region.x, region.height); // Left
      ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height); // Right
      ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height)); // Bottom
      
      // Draw scan region border (orange)
      ctx.strokeStyle = '#ff6600';
      ctx.lineWidth = 3;
      ctx.strokeRect(region.x, region.y, region.width, region.height);
      
      // Draw corner brackets (orange)
      const cornerLength = 25;
      ctx.strokeStyle = '#ff6600';
      ctx.lineWidth = 5;
      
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
      
      // Add text hint (orange)
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#ff6600';
      ctx.textAlign = 'center';
      ctx.fillText('Position PDF417 barcode here', canvas.width / 2, region.y - 15);
      
      // Continue animation loop
      if (showDemo13 && !demo13ShowResults) {
        demo13AnimationFrameRef.current = requestAnimationFrame(drawGuideLines);
      }
    };
    
    // Start drawing after a small delay to ensure video is ready
    const timer = setTimeout(() => {
      drawGuideLines();
    }, 100);
    
    return () => {
      clearTimeout(timer);
      if (demo13AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo13AnimationFrameRef.current);
        demo13AnimationFrameRef.current = null;
      }
    };
  }, [showDemo13, demo13ShowResults]);

  // Handle Hello World Demo 14 - ZXing PDF417 Continuous Scanning (iOS 16 Optimized)
  useEffect(() => {
    if (!showDemo14) return;
    
    let stopped = false;
    demo14ScanningRef.current = true;

    const startScanning = async () => {
      try {
        setDemo14ScanStatus("Requesting camera access...");
        
        // Optimal constraints for PDF417 on iOS 16
        const pdf417VideoConstraints: MediaStreamConstraints = {
          audio: false,
          video: {
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
            aspectRatio: { ideal: 1920 / 1080 },
            frameRate: { ideal: 30 },
            facingMode: { ideal: "environment" }
          }
        };

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(pdf417VideoConstraints);
        } catch (err) {
          console.warn('[Demo14] Failed with optimal constraints, using fallback:', err);
          const fallbackConstraints: MediaStreamConstraints = {
            audio: false,
            video: {
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              facingMode: { ideal: 'environment' }
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
        }

        demo14StreamRef.current = stream;
        const [track] = stream.getVideoTracks();
        const settings = track.getSettings();
        console.log('[Demo14] Camera settings:', settings);

        if (!demo14VideoRef.current || !demo14CanvasRef.current) {
          throw new Error('Video or canvas element not ready');
        }

        const video = demo14VideoRef.current;
        const canvas = demo14CanvasRef.current;
        
        video.srcObject = stream;
        await video.play();
        
        setDemo14ScanStatus("Scanning for PDF417 barcode...");

        // Import ZXing PDF417 reader
        const { BrowserPDF417Reader } = await import('@zxing/browser');
        const reader = new BrowserPDF417Reader();
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          throw new Error('Could not get canvas context');
        }

        // Continuous scanning loop
        const scanLoop = async () => {
          if (stopped || !demo14ScanningRef.current) return;

          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;

            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              ctx.drawImage(video, 0, 0, w, h);

              try {
                // Convert canvas to data URL for ZXing decoding
                const dataUrl = canvas.toDataURL('image/png');
                const result = await reader.decodeFromImageUrl(dataUrl);

                if (result && result.getText) {
                  const barcodeText = result.getText();
                  console.log('[Demo14] PDF417 decoded:', barcodeText);
                  
                  stopped = true;
                  demo14ScanningRef.current = false;
                  setDemo14ScanStatus("Barcode found!");
                  
                  // Stop camera stream
                  if (demo14StreamRef.current) {
                    demo14StreamRef.current.getTracks().forEach(t => t.stop());
                  }

                  // Capture image and show results dialog
                  const imageDataUrl = canvas.toDataURL('image/jpeg');
                  setDemo14CapturedImage(imageDataUrl);
                  setDemo14DecodedText(barcodeText);
                  setDemo14ShowResults(true);
                  
                  return;
                }
              } catch (e) {
                // ZXing throws when no barcode found - continue scanning
              }
            }
          }

          // Continue scanning
          requestAnimationFrame(scanLoop);
        };

        scanLoop();

        // Timeout safeguard (30 seconds)
        setTimeout(() => {
          if (!stopped && demo14ScanningRef.current) {
            stopped = true;
            demo14ScanningRef.current = false;
            if (demo14StreamRef.current) {
              demo14StreamRef.current.getTracks().forEach(t => t.stop());
            }
            setDemo14Error('Scan timeout - no PDF417 barcode found in 30 seconds');
          }
        }, 30000);

      } catch (error: any) {
        console.error('[Demo14] Scanning error:', error);
        const errMsg = error?.message || error?.toString() || 'Failed to start scanning';
        setDemo14Error(errMsg);
      }
    };

    startScanning();

    return () => {
      stopped = true;
      demo14ScanningRef.current = false;
      
      if (demo14StreamRef.current) {
        demo14StreamRef.current.getTracks().forEach(track => track.stop());
        demo14StreamRef.current = null;
      }
      
      setDemo14ScanStatus("Initializing camera...");
      
      // Clean up animation frame
      if (demo14AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo14AnimationFrameRef.current);
        demo14AnimationFrameRef.current = null;
      }
    };
  }, [showDemo14, toast]);

  // Demo 14 - Draw Orange Guide Lines Overlay
  useEffect(() => {
    if (!showDemo14 || demo14ShowResults) return;

    const drawGuideLines = () => {
      const canvas = demo14OverlayCanvasRef.current;
      const video = demo14VideoRef.current;
      
      if (!canvas || !video) return;
      
      // Set canvas size to match video display size
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Define scan region (horizontal rectangle for PDF417)
      const region = {
        x: canvas.width * 0.05,
        y: canvas.height * 0.35,
        width: canvas.width * 0.90,
        height: canvas.height * 0.30
      };
      
      // Draw semi-transparent overlay outside scan region
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, canvas.width, region.y); // Top
      ctx.fillRect(0, region.y, region.x, region.height); // Left
      ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height); // Right
      ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height)); // Bottom
      
      // Draw scan region border (orange)
      ctx.strokeStyle = '#ff6600';
      ctx.lineWidth = 3;
      ctx.strokeRect(region.x, region.y, region.width, region.height);
      
      // Draw corner brackets (orange)
      const cornerLength = 25;
      ctx.strokeStyle = '#ff6600';
      ctx.lineWidth = 5;
      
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
      
      // Add text hint (orange)
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#ff6600';
      ctx.textAlign = 'center';
      ctx.fillText('Position PDF417 barcode here', canvas.width / 2, region.y - 15);
      
      // Continue animation loop
      if (showDemo14 && !demo14ShowResults) {
        demo14AnimationFrameRef.current = requestAnimationFrame(drawGuideLines);
      }
    };
    
    // Start drawing after a small delay to ensure video is ready
    const timer = setTimeout(() => {
      drawGuideLines();
    }, 100);
    
    return () => {
      clearTimeout(timer);
      if (demo14AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo14AnimationFrameRef.current);
        demo14AnimationFrameRef.current = null;
      }
    };
  }, [showDemo14, demo14ShowResults]);

  // Handle Card Scan - os16 - ZXing PDF417 Continuous Scanning (Copy of Demo 14)
  useEffect(() => {
    if (!showDemo15) return;
    
    let stopped = false;
    demo15ScanningRef.current = true;

    const startScanning = async () => {
      try {
        setDemo15ScanStatus("Requesting camera access...");
        
        // Read client-readable cookies to build intelligent constraints
        let pdf417VideoConstraints: MediaStreamConstraints = {
          audio: false,
          video: {
            width: { ideal: 1920, max: 1920 },
            height: { ideal: 1080, max: 1080 },
            aspectRatio: { ideal: 1920 / 1080 },
            frameRate: { ideal: 30 },
            facingMode: { ideal: "environment" }
          }
        };
        
        // Try to read cookies and enhance constraints
        try {
          const cookies = document.cookie.split(';').reduce((acc, cookie) => {
            const [name, value] = cookie.trim().split('=');
            acc[name] = value;
            return acc;
          }, {} as Record<string, string>);
          
          // Read capabilities cookie
          if (cookies['pdf417Caps']) {
            const decoded = decodeURIComponent(cookies['pdf417Caps']);
            const { caps, settings } = JSON.parse(decoded);
            console.log('[Demo15] Using stored camera capabilities:', caps);
            console.log('[Demo15] Using stored camera settings:', settings);
            
            // Build constraints from stored capabilities
            if (caps.width && caps.height) {
              const video = pdf417VideoConstraints.video as MediaTrackConstraints;
              video.width = { ideal: Math.min(caps.width.max || 1920, 1920), max: caps.width.max || 1920 };
              video.height = { ideal: Math.min(caps.height.max || 1080, 1080), max: caps.height.max || 1080 };
            }
            if (caps.frameRate) {
              (pdf417VideoConstraints.video as MediaTrackConstraints).frameRate = { ideal: Math.min(caps.frameRate.max || 30, 30) };
            }
            if (caps.focusMode && caps.focusMode.includes('continuous')) {
              (pdf417VideoConstraints.video as MediaTrackConstraints).advanced = [{ focusMode: 'continuous' } as any];
            }
            
            setDemo15ScanStatus("Using stored camera configuration...");
          }
          
          // Read optimal constraints cookie (alternative approach)
          if (cookies['pdf417Constraints']) {
            const decoded = decodeURIComponent(cookies['pdf417Constraints']);
            const { constraints } = JSON.parse(decoded);
            if (constraints && constraints.pdf417) {
              console.log('[Demo15] Using stored PDF417 optimal constraints:', constraints.pdf417);
              // Merge with existing constraints (only if video is MediaTrackConstraints)
              if (typeof pdf417VideoConstraints.video === 'object') {
                pdf417VideoConstraints.video = {
                  ...pdf417VideoConstraints.video,
                  ...constraints.pdf417
                };
              }
              setDemo15ScanStatus("Using optimal PDF417 constraints...");
            }
          }
        } catch (cookieError) {
          console.warn('[Demo15] Could not read camera cookies, using defaults:', cookieError);
          // Fall back to default constraints (already set above)
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(pdf417VideoConstraints);
        } catch (err) {
          console.warn('[Demo15] Failed with optimal constraints, using fallback:', err);
          const fallbackConstraints: MediaStreamConstraints = {
            audio: false,
            video: {
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              facingMode: { ideal: 'environment' }
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
        }

        demo15StreamRef.current = stream;
        const [track] = stream.getVideoTracks();
        const settings = track.getSettings();
        console.log('[Demo15] Camera settings:', settings);

        if (!demo15VideoRef.current || !demo15CanvasRef.current) {
          throw new Error('Video or canvas element not ready');
        }

        const video = demo15VideoRef.current;
        const canvas = demo15CanvasRef.current;
        
        video.srcObject = stream;
        await video.play();
        
        setDemo15ScanStatus("Scanning for PDF417 barcode...");

        // Import ZXing PDF417 reader
        const { BrowserPDF417Reader } = await import('@zxing/browser');
        const reader = new BrowserPDF417Reader();
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          throw new Error('Could not get canvas context');
        }

        // Continuous scanning loop
        const scanLoop = async () => {
          if (stopped || !demo15ScanningRef.current) return;

          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;

            if (w > 0 && h > 0) {
              canvas.width = w;
              canvas.height = h;
              ctx.drawImage(video, 0, 0, w, h);

              try {
                // Convert canvas to data URL for ZXing decoding
                const dataUrl = canvas.toDataURL('image/png');
                const result = await reader.decodeFromImageUrl(dataUrl);

                if (result && result.getText) {
                  const barcodeText = result.getText();
                  console.log('[Demo15] PDF417 decoded:', barcodeText);
                  
                  stopped = true;
                  demo15ScanningRef.current = false;
                  setDemo15ScanStatus("Barcode found!");
                  
                  // Stop camera stream
                  if (demo15StreamRef.current) {
                    demo15StreamRef.current.getTracks().forEach(t => t.stop());
                  }

                  // Capture image and show results dialog
                  const imageDataUrl = canvas.toDataURL('image/jpeg');
                  setDemo15CapturedImage(imageDataUrl);
                  setDemo15DecodedText(barcodeText);
                  setDemo15ShowResults(true);
                  
                  return;
                }
              } catch (e) {
                // ZXing throws when no barcode found - continue scanning
              }
            }
          }

          // Continue scanning
          requestAnimationFrame(scanLoop);
        };

        scanLoop();

        // Timeout safeguard (30 seconds)
        setTimeout(() => {
          if (!stopped && demo15ScanningRef.current) {
            stopped = true;
            demo15ScanningRef.current = false;
            if (demo15StreamRef.current) {
              demo15StreamRef.current.getTracks().forEach(t => t.stop());
            }
            setDemo15Error('Scan timeout - no PDF417 barcode found in 30 seconds');
          }
        }, 30000);

      } catch (error: any) {
        console.error('[Demo15] Scanning error:', error);
        const errMsg = error?.message || error?.toString() || 'Failed to start scanning';
        setDemo15Error(errMsg);
      }
    };

    startScanning();

    return () => {
      stopped = true;
      demo15ScanningRef.current = false;
      
      if (demo15StreamRef.current) {
        demo15StreamRef.current.getTracks().forEach(track => track.stop());
        demo15StreamRef.current = null;
      }
      
      setDemo15ScanStatus("Initializing camera...");
      
      // Clean up animation frame
      if (demo15AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo15AnimationFrameRef.current);
        demo15AnimationFrameRef.current = null;
      }
    };
  }, [showDemo15, toast]);

  // Demo 15 - Draw Orange Guide Lines Overlay
  useEffect(() => {
    if (!showDemo15 || demo15ShowResults) return;

    const drawGuideLines = () => {
      const canvas = demo15OverlayCanvasRef.current;
      const video = demo15VideoRef.current;
      
      if (!canvas || !video) return;
      
      // Set canvas size to match video display size
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Define scan region (horizontal rectangle for PDF417)
      const region = {
        x: canvas.width * 0.05,
        y: canvas.height * 0.35,
        width: canvas.width * 0.90,
        height: canvas.height * 0.30
      };
      
      // Draw semi-transparent overlay outside scan region
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, canvas.width, region.y); // Top
      ctx.fillRect(0, region.y, region.x, region.height); // Left
      ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height); // Right
      ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height)); // Bottom
      
      // Draw scan region border (orange)
      ctx.strokeStyle = '#ff6600';
      ctx.lineWidth = 3;
      ctx.strokeRect(region.x, region.y, region.width, region.height);
      
      // Draw corner indicators (orange)
      const cornerLength = 40;
      ctx.strokeStyle = '#ff6600';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      
      // Top-left corner
      ctx.beginPath();
      ctx.moveTo(region.x + cornerLength, region.y);
      ctx.lineTo(region.x, region.y);
      ctx.lineTo(region.x, region.y + cornerLength);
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
      
      // Add text hint (orange)
      ctx.font = '14px sans-serif';
      ctx.fillStyle = '#ff6600';
      ctx.textAlign = 'center';
      ctx.fillText('Position PDF417 barcode here', canvas.width / 2, region.y - 15);
      
      // Continue animation loop
      if (showDemo15 && !demo15ShowResults) {
        demo15AnimationFrameRef.current = requestAnimationFrame(drawGuideLines);
      }
    };
    
    // Start drawing after a small delay to ensure video is ready
    const timer = setTimeout(() => {
      drawGuideLines();
    }, 100);
    
    return () => {
      clearTimeout(timer);
      if (demo15AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo15AnimationFrameRef.current);
        demo15AnimationFrameRef.current = null;
      }
    };
  }, [showDemo15, demo15ShowResults]);

  // Show constraints dialog when Demo 16 is opened
  useEffect(() => {
    if (!showDemo16) return;
    
    try {
      const cookies = document.cookie.split(';').reduce((acc, cookie) => {
        const [name, value] = cookie.trim().split('=');
        acc[name] = value;
        return acc;
      }, {} as Record<string, string>);
      
      let configData: any = {
        deviceInfo: {
          userAgent: navigator.userAgent,
          platform: navigator.platform,
          screenSize: `${window.screen.width} × ${window.screen.height}`,
          pixelRatio: window.devicePixelRatio
        }
      };
      
      // Read camera capabilities
      if (cookies['pdf417Caps']) {
        const decoded = decodeURIComponent(cookies['pdf417Caps']);
        const capsData = JSON.parse(decoded);
        
        // Debug logging to trace data mismatch issue
        console.log('[Demo16-Cookie] === PDF417 COOKIE DATA DEBUG ===');
        console.log('[Demo16-Cookie] label:', capsData.label);
        console.log('[Demo16-Cookie] truthId:', capsData.truthId);
        console.log('[Demo16-Cookie] settings.deviceId:', capsData.settings?.deviceId);
        console.log('[Demo16-Cookie] caps.deviceId:', capsData.caps?.deviceId);
        
        // Check consistency
        const settingsId = capsData.settings?.deviceId;
        const capsId = capsData.caps?.deviceId;
        const truthId = capsData.truthId;
        const hasMismatch = settingsId !== capsId || settingsId !== truthId;
        
        if (hasMismatch) {
          console.error('[Demo16-Cookie] ⚠️ DATA MISMATCH DETECTED!');
        } else {
          console.log('[Demo16-Cookie] ✓ All deviceIds match:', settingsId);
        }
        
        // Send debug info to server (so we can see it in workflow logs)
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo16-Cookie-Read',
            label: capsData.label,
            truthId: capsData.truthId,
            enumeratedId: capsData.enumeratedId,
            settingsDeviceId: settingsId,
            capsDeviceId: capsId,
            hasMismatch
          })
        }).catch(() => {});
        
        // Log FULL cookie content to server for debugging
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo16-Cookie-FULL-CONTENT',
            capsKeys: Object.keys(capsData.caps || {}),
            caps: capsData.caps,
            settings: capsData.settings
          })
        }).catch(() => {});
        
        configData.cameraCapabilities = capsData.caps;
        configData.cameraSettings = capsData.settings;
        configData.cameraLabel = capsData.label;
      }
      
      // Read optimal constraints
      if (cookies['pdf417Constraints']) {
        const decoded = decodeURIComponent(cookies['pdf417Constraints']);
        const constraintsData = JSON.parse(decoded);
        configData.constraints = constraintsData.constraints;
        configData.timestamp = constraintsData.timestamp;
        
        // Log the CONSTRAINTS cookie data for "Optimal PDF417 Constraints" box
        // Now contains only target camera's constraints (pdf417, ocrId, ocrCard)
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo16-CONSTRAINTS-COOKIE',
            label: constraintsData.label,
            enumeratedId: constraintsData.enumeratedId,
            constraintTypes: Object.keys(constraintsData.constraints || {}),
            constraints: constraintsData.constraints,
            timestamp: constraintsData.timestamp
          })
        }).catch(() => {});
      }
      
      // Log what will ACTUALLY be displayed in the Camera Capabilities info box
      fetch('/api/log-debug', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'Demo16-FINAL-UI-DATA',
          cameraLabel: configData.cameraLabel,
          cameraCapabilitiesKeys: Object.keys(configData.cameraCapabilities || {}),
          cameraCapabilities: configData.cameraCapabilities,
          cameraSettingsKeys: Object.keys(configData.cameraSettings || {}),
          cameraSettings: configData.cameraSettings
        })
      }).catch(() => {});
      
      setDemo16ConstraintsData(configData);
      setDemo16ShowConstraintsDialog(true);
    } catch (e) {
      console.error('[Demo16] Failed to parse configuration cookies:', e);
    }
  }, [showDemo16]);
  
  // Handle Card Scan - Android (pdf417) - ZXing PDF417 with Frame Stability & Countdown
  useEffect(() => {
    // Only start camera after constraints dialog is dismissed
    if (!showDemo16 || demo16ShowConstraintsDialog) return;
    
    // Clean up timers/animation frames from previous scans
    // NOTE: Don't stop the stream here - let useEffect cleanup handle it
    // to avoid black screen gap between old stream stop and new stream start
    if (demo16CountdownIntervalRef.current) {
      clearInterval(demo16CountdownIntervalRef.current);
      demo16CountdownIntervalRef.current = null;
      console.log('[Demo16] Cleared previous countdown interval');
    }
    if (demo16AnimationFrameRef.current !== null) {
      cancelAnimationFrame(demo16AnimationFrameRef.current);
      demo16AnimationFrameRef.current = null;
      console.log('[Demo16] Cleared previous animation frame');
    }
    
    let stopped = false;
    demo16ScanningRef.current = true;
    
    // Reset ALL states for clean start
    setDemo16Countdown(10);
    setDemo16IsStable(false);
    setDemo16ShowTimeout(false);
    setDemo16Error("");
    setDemo16ScanStatus("Initializing camera...");
    demo16LastSampleRef.current = null;
    demo16LastUnstableTimeRef.current = performance.now();

    // Detect Android
    const isAndroid = /Android/i.test(navigator.userAgent);

    // Helper: clamp value between min and max
    const clamp = (value: number, min: number, max: number) => {
      if (typeof min === 'number' && value < min) return min;
      if (typeof max === 'number' && value > max) return max;
      return value;
    };

    // Helper: wait for specified milliseconds
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    // Android-specific camera enhancement function (only apply supported features)
    const enhanceAndroidCamera = async (track: MediaStreamTrack) => {
      if (!track.getCapabilities || !track.applyConstraints) {
        console.log('[Demo16] Device does not support getCapabilities/applyConstraints');
        return;
      }

      const caps = track.getCapabilities() as any;
      const settings = track.getSettings ? track.getSettings() : {} as any;
      console.log('[Demo16] Android camera capabilities:', caps);
      console.log('[Demo16] Current settings before enhancement:', settings);

      // Build a SINGLE combined constraint object - NOT separate array items
      // WebRTC advanced constraints: each array item is an OR condition, not AND
      // So we must combine all settings into ONE object to apply them together
      const combinedConstraint: any = {};
      
      // CRITICAL: Always set continuous autofocus if supported
      if (caps.focusMode && caps.focusMode.includes('continuous')) {
        combinedConstraint.focusMode = 'continuous';
        console.log('[Demo16] Setting focusMode: continuous');
      } else if (caps.focusMode && caps.focusMode.includes('auto')) {
        combinedConstraint.focusMode = 'auto';
        console.log('[Demo16] Fallback focusMode: auto');
      }
      
      // Post-open frameRate clamp to 30fps if capabilities exposed
      if (caps.frameRate) {
        const targetFps = clamp(30, caps.frameRate.min ?? 1, caps.frameRate.max ?? 30);
        combinedConstraint.frameRate = targetFps;
        console.log('[Demo16] FrameRate clamped to:', targetFps, 'fps (range:', caps.frameRate.min, '-', caps.frameRate.max, ')');
      }
      
      // Use 1x zoom for PDF417 scanning - no zoom applied
      // Let the camera use its native 1x zoom from optimal constraints
      let optimalZoom: number | null = null;
      if (caps.zoom && caps.zoom.min) {
        optimalZoom = caps.zoom.min; // Use minimum (1x) zoom
        console.log('[Demo16] Using 1x zoom:', optimalZoom);
      }
      
      // Apply combined base constraints (focusMode + frameRate) in ONE call
      if (Object.keys(combinedConstraint).length > 0) {
        try {
          await track.applyConstraints({ advanced: [combinedConstraint] } as any);
          console.log('[Demo16] Applied combined constraints:', combinedConstraint);
        } catch (e) {
          console.warn('[Demo16] Failed to apply combined constraints:', e);
          // Try individual constraints if batch fails
          for (const [key, value] of Object.entries(combinedConstraint)) {
            try {
              await track.applyConstraints({ advanced: [{ [key]: value }] } as any);
              console.log('[Demo16] Applied individual constraint:', key, '=', value);
            } catch (individualError) {
              console.warn('[Demo16] Failed to apply constraint:', key, individualError);
            }
          }
        }
      }
      
      // Apply smooth zoom animation if zoom is supported
      // Include focusMode in each zoom step to maintain continuous autofocus
      if (optimalZoom !== null && caps.zoom) {
        setDemo16ScanStatus("Applying zoom...");
        const focusMode = combinedConstraint.focusMode || null;
        
        const currentSettings = track.getSettings ? track.getSettings() : {} as any;
        const currentZoom = typeof currentSettings.zoom === 'number' ? currentSettings.zoom : caps.zoom.min;
        const clampedTarget = clamp(optimalZoom, caps.zoom.min, caps.zoom.max);
        const diff = (clampedTarget - currentZoom) / 6;
        
        console.log('[Demo16] Smooth zoom from', currentZoom.toFixed(2), 'to', clampedTarget.toFixed(2), 'in 6 steps');
        
        for (let i = 1; i <= 6; i++) {
          if (stopped) break;
          const z = currentZoom + diff * i;
          try {
            // CRITICAL: Include focusMode in EVERY zoom step to prevent override
            const zoomConstraint: any = { zoom: z };
            if (focusMode) zoomConstraint.focusMode = focusMode;
            await track.applyConstraints({ advanced: [zoomConstraint] } as any);
          } catch (err) {
            console.warn('[Demo16] Smooth zoom step failed:', err);
            break;
          }
          await wait(50);
        }
        console.log('[Demo16] Smooth zoom complete');
      }
      
      // Verify final settings
      const finalSettings = track.getSettings ? track.getSettings() : {} as any;
      console.log('[Demo16] Final settings after enhancement:', finalSettings);
      console.log('[Demo16] Final focusMode:', finalSettings.focusMode);
      setDemo16ScanStatus("Camera enhanced...");
    };

    const startScanning = async () => {
      try {
        setDemo16ScanStatus(isAndroid ? "Requesting camera access (Android)..." : "Requesting camera access...");
        
        // Android-tuned constraints for PDF417 scanning
        // Uses min resolution bounds for quality guarantee
        let pdf417VideoConstraints: MediaStreamConstraints = {
          audio: false,
          video: {
            width: { min: 1280, ideal: 1920, max: 1920 },
            height: { min: 720, ideal: 1080, max: 1080 },
            aspectRatio: { ideal: 1920 / 1080 },
            frameRate: { ideal: 30, max: 30 },
            facingMode: { ideal: "environment" }
          }
        };
        
        // Try to read cookies and build constraints FROM CAPABILITIES ONLY
        // CRITICAL: Don't use stale settings or stale pdf417Constraints cookie - build fresh from caps
        try {
          const cookies = document.cookie.split(';').reduce((acc, cookie) => {
            const [name, value] = cookie.trim().split('=');
            acc[name] = value;
            return acc;
          }, {} as Record<string, string>);
          
          // Read capabilities cookie - use ONLY caps (capabilities), NOT settings
          if (cookies['pdf417Caps']) {
            const decoded = decodeURIComponent(cookies['pdf417Caps']);
            const { caps, label, truthId, enumeratedId } = JSON.parse(decoded);
            console.log('[Demo16] Building constraints from capabilities:', caps);
            console.log('[Demo16] Camera label from cookie:', label);
            console.log('[Demo16] Cookie truthId:', truthId);
            console.log('[Demo16] Cookie enumeratedId:', enumeratedId);
            
            // CRITICAL FIX: Use 'ideal' not 'exact' for deviceId
            // 'exact' forces Chrome to prioritize device selection OVER resolution constraints
            // 'ideal' allows Chrome to negotiate resolution while still preferring this device
            if (truthId) {
              (pdf417VideoConstraints.video as MediaTrackConstraints).deviceId = { ideal: truthId };
              console.log('[Demo16] Using truthId (ideal):', truthId, 'for camera:', label);
            }
            
            // Build constraints ONLY from capabilities (NOT from stale settings)
            const video = pdf417VideoConstraints.video as MediaTrackConstraints;
            
            // Resolution: Request 1920x1080 as ideal, use capability max as ceiling
            if (caps.width && caps.width.max) {
              video.width = { min: 1280, ideal: 1920, max: Math.min(caps.width.max, 1920) };
              console.log('[Demo16] Width constraint:', video.width);
            }
            if (caps.height && caps.height.max) {
              video.height = { min: 720, ideal: 1080, max: Math.min(caps.height.max, 1080) };
              console.log('[Demo16] Height constraint:', video.height);
            }
            
            // Aspect ratio for landscape scanning
            video.aspectRatio = { ideal: 16/9 };
            
            // Frame rate
            if (caps.frameRate && caps.frameRate.max) {
              video.frameRate = { ideal: Math.min(caps.frameRate.max, 30) };
            }
            
            // Build combined advanced constraints in SINGLE object (AND logic, not OR)
            const advancedConstraint: Record<string, any> = {};
            
            if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
              advancedConstraint.focusMode = 'continuous';
              console.log('[Demo16] Adding focusMode: continuous to advanced constraints');
            }
            if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
              advancedConstraint.exposureMode = 'continuous';
              console.log('[Demo16] Adding exposureMode: continuous to advanced constraints');
            }
            
            // Apply as SINGLE combined object (not separate array items which act as OR)
            if (Object.keys(advancedConstraint).length > 0) {
              video.advanced = [advancedConstraint] as any;
              console.log('[Demo16] Combined advanced constraints:', advancedConstraint);
            }
            
            setDemo16ScanStatus("Using camera capabilities...");
          }
          
          // NOTE: We intentionally SKIP reading pdf417Constraints cookie here
          // That cookie contains stale constraints with OR-style advanced array
          // We build fresh constraints from capabilities above instead
          
        } catch (cookieError) {
          console.warn('[Demo16] Could not read camera cookies, using defaults:', cookieError);
          // Fall back to default constraints (already set above)
        }
        
        // Log final constraints before getUserMedia
        console.log('[Demo16] FINAL constraints for getUserMedia:', JSON.stringify(pdf417VideoConstraints, null, 2));

        // Capture requested deviceId for comparison
        const requestedDeviceId = (pdf417VideoConstraints.video as MediaTrackConstraints)?.deviceId;
        console.log('[DEBUG-Demo16-Requested] deviceId constraint:', requestedDeviceId);
        
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(pdf417VideoConstraints);
        } catch (err) {
          console.warn('[Demo16] Failed with optimal constraints, using fallback:', err);
          const fallbackConstraints: MediaStreamConstraints = {
            audio: false,
            video: {
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              facingMode: { ideal: 'environment' }
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
        }

        demo16StreamRef.current = stream;
        const [track] = stream.getVideoTracks();
        const settings = track.getSettings();
        
        // CRITICAL: Log actual resolution vs requested
        const actualWidth = settings.width || 0;
        const actualHeight = settings.height || 0;
        const actualMegapixels = ((actualWidth * actualHeight) / 1000000).toFixed(2);
        const isLowRes = actualWidth < 1280 || actualHeight < 720;
        
        console.log('[Demo16] === RESOLUTION CHECK ===');
        console.log('[Demo16] Requested: 1920x1080 (2.07 MP)');
        console.log('[Demo16] Actual:', actualWidth + 'x' + actualHeight, '(' + actualMegapixels + ' MP)');
        if (isLowRes) {
          console.error('[Demo16] ⚠️ LOW RESOLUTION - PDF417 scanning may be unreliable!');
        } else {
          console.log('[Demo16] ✓ Resolution OK for PDF417 scanning');
        }
        console.log('[Demo16] Camera settings:', settings);
        
        // DEBUG: Compare requested vs actual deviceId
        const actualDeviceId = settings.deviceId;
        const requestedId = typeof requestedDeviceId === 'object' && requestedDeviceId !== null 
          ? (requestedDeviceId as any).ideal || (requestedDeviceId as any).exact 
          : requestedDeviceId;
        const hasMismatch = requestedId && actualDeviceId && requestedId !== actualDeviceId;
        
        // Send debug info to server with resolution data
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo16-Camera-Open-Resolution',
            requestedWidth: 1920,
            requestedHeight: 1080,
            actualWidth,
            actualHeight,
            actualMegapixels,
            isLowRes,
            focusMode: (settings as any).focusMode,
            requestedDeviceId: requestedId || 'none',
            actualDeviceId: actualDeviceId || 'unknown',
            actualLabel: track.label,
            hasMismatch
          })
        }).catch(() => {});
        
        if (hasMismatch) {
          console.error('[DEBUG-Demo16-MISMATCH] Requested:', requestedId, 'but got:', actualDeviceId);
        } else {
          console.log('[DEBUG-Demo16] Camera match OK - requested and actual deviceIds are the same');
        }

        // Apply Android-specific camera enhancements if on Android
        if (isAndroid) {
          await enhanceAndroidCamera(track);
        }

        if (!demo16VideoRef.current || !demo16CanvasRef.current) {
          throw new Error('Video or canvas element not ready');
        }

        const video = demo16VideoRef.current;
        const canvas = demo16CanvasRef.current;
        
        video.srcObject = stream;
        await video.play();
        
        setDemo16ScanStatus(isAndroid ? "Scanning (Android optimized)..." : "Scanning for PDF417 barcode...");

        // Import ZXing PDF417 reader
        const { BrowserPDF417Reader } = await import('@zxing/browser');
        const reader = new BrowserPDF417Reader();
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          throw new Error('Could not get canvas context');
        }
        
        // Frame stability detection constants
        const STABLE_THRESHOLD = 5;
        const SETTLE_DELAY_MS = 500;
        const STABLE_HOLD_MS = 500;
        
        // Frame stability checker
        const isFrameStable = (imageData: ImageData): boolean => {
          const data = imageData.data;
          const step = 16;
          const count = Math.floor(data.length / (4 * step));
          
          if (!demo16LastSampleRef.current || demo16LastSampleRef.current.length !== count) {
            demo16LastSampleRef.current = new Float32Array(count);
            let idx = 0;
            for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
              demo16LastSampleRef.current[idx] =
                0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            }
            return false;
          }
          
          let diff = 0;
          let idx = 0;
          for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
            const gray =
              0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            diff += Math.abs(gray - demo16LastSampleRef.current[idx]);
            demo16LastSampleRef.current[idx] = gray;
          }
          
          return (diff / count) < STABLE_THRESHOLD;
        };
        
        // Start countdown timer
        let countdownValue = 10;
        setDemo16Countdown(10);
        demo16CountdownIntervalRef.current = setInterval(() => {
          if (!demo16ScanningRef.current) {
            if (demo16CountdownIntervalRef.current) {
              clearInterval(demo16CountdownIntervalRef.current);
              demo16CountdownIntervalRef.current = null;
            }
            return;
          }
          
          countdownValue--;
          setDemo16Countdown(countdownValue);
          
          if (countdownValue === 0) {
            if (demo16CountdownIntervalRef.current) {
              clearInterval(demo16CountdownIntervalRef.current);
              demo16CountdownIntervalRef.current = null;
            }
            
            // Force stop scanning immediately
            stopped = true;
            demo16ScanningRef.current = false;
            
            // Stop camera stream
            if (demo16StreamRef.current) {
              demo16StreamRef.current.getTracks().forEach(t => t.stop());
              demo16StreamRef.current = null;
            }
            
            // Show timeout message
            setDemo16ShowTimeout(true);
            
            // Close scanner after 2 seconds
            setTimeout(() => {
              setShowDemo16(false);
            }, 2000);
          }
        }, 1000);

        // Continuous scanning loop with stability detection
        const scanLoop = async () => {
          if (stopped || !demo16ScanningRef.current) return;

          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;

            if (w > 0 && h > 0) {
              // Define scan region (40% tall box - matching Demo10's scan region)
              const SCAN_REGION = {
                xMarginFrac: 0.05,
                yTopFrac: 0.30,
                yBottomFrac: 0.70
              };
              
              const rx = Math.floor(w * SCAN_REGION.xMarginFrac);
              const ry = Math.floor(h * SCAN_REGION.yTopFrac);
              const rw = Math.floor(w * (1 - 2 * SCAN_REGION.xMarginFrac));
              const rh = Math.floor(h * (SCAN_REGION.yBottomFrac - SCAN_REGION.yTopFrac));
              
              canvas.width = rw;
              canvas.height = rh;
              
              // Draw only the scan region
              ctx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
              
              // Check frame stability on EVERY frame (no gating)
              const now = performance.now();
              
              try {
                const imgData = ctx.getImageData(0, 0, rw, rh);
                const stable = isFrameStable(imgData);
                
                if (!stable) {
                  // Frame is unstable - reset timestamp and mark unstable immediately
                  demo16LastUnstableTimeRef.current = now;
                  setDemo16IsStable(false);
                } else if (now - demo16LastUnstableTimeRef.current > (SETTLE_DELAY_MS + STABLE_HOLD_MS)) {
                  // Frame is stable AND has been stable for full settle+hold period (1000ms total)
                  setDemo16IsStable(true);
                }
              } catch {
                // ignore getImageData exceptions
              }

              // Check if scanning was stopped before attempting decode
              if (!stopped && demo16ScanningRef.current) {
                try {
                  // Convert canvas to data URL for ZXing decoding
                  const dataUrl = canvas.toDataURL('image/png');
                  const result = await reader.decodeFromImageUrl(dataUrl);

                  if (result && result.getText) {
                    const barcodeText = result.getText();
                    console.log('[Demo16] PDF417 decoded:', barcodeText);
                    
                    stopped = true;
                    demo16ScanningRef.current = false;
                    setDemo16ScanStatus("Barcode found!");
                    
                    // Clear countdown timer
                    if (demo16CountdownIntervalRef.current) {
                      clearInterval(demo16CountdownIntervalRef.current);
                      demo16CountdownIntervalRef.current = null;
                    }
                    
                    // CRITICAL: Capture full frame BEFORE stopping tracks
                    // Once tracks are stopped, video.videoWidth/Height become 0
                    canvas.width = w;
                    canvas.height = h;
                    ctx.drawImage(video, 0, 0, w, h);
                    const imageDataUrl = canvas.toDataURL('image/jpeg');
                    setDemo16CapturedImage(imageDataUrl);
                    
                    // NOW stop camera stream after capture is complete
                    if (demo16StreamRef.current) {
                      demo16StreamRef.current.getTracks().forEach(t => t.stop());
                    }
                    setDemo16DecodedText(barcodeText);
                    setDemo16ShowResults(true);
                    
                    return;
                  }
                } catch (e) {
                  // ZXing throws when no barcode found - continue scanning only if still active
                  if (!stopped && !demo16ScanningRef.current) return;
                }
              }
            }
          }

          // Continue scanning
          requestAnimationFrame(scanLoop);
        };

        scanLoop();

      } catch (error: any) {
        console.error('[Demo16] Scanning error:', error);
        const errMsg = error?.message || error?.toString() || 'Failed to start scanning';
        setDemo16Error(errMsg);
      }
    };

    startScanning();

    return () => {
      stopped = true;
      demo16ScanningRef.current = false;
      
      if (demo16StreamRef.current) {
        demo16StreamRef.current.getTracks().forEach(track => track.stop());
        demo16StreamRef.current = null;
      }
      
      // Clear countdown timer
      if (demo16CountdownIntervalRef.current) {
        clearInterval(demo16CountdownIntervalRef.current);
        demo16CountdownIntervalRef.current = null;
      }
      
      setDemo16ScanStatus("Initializing camera...");
      
      // Clean up animation frame
      if (demo16AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo16AnimationFrameRef.current);
        demo16AnimationFrameRef.current = null;
      }
    };
  }, [showDemo16, demo16ShowConstraintsDialog, toast]);

  // Demo 16 - Draw Overlay with Stability Detection
  useEffect(() => {
    if (!showDemo16 || demo16ShowResults) return;

    const drawGuideLines = () => {
      const canvas = demo16OverlayCanvasRef.current;
      const video = demo16VideoRef.current;
      
      if (!canvas || !video) return;
      
      // Set canvas size to match video display size
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Define scan region (40% tall box - matching Demo10's scan region)
      const SCAN_REGION = {
        xMarginFrac: 0.05,
        yTopFrac: 0.30,
        yBottomFrac: 0.70
      };
      
      const region = {
        x: canvas.width * SCAN_REGION.xMarginFrac,
        y: canvas.height * SCAN_REGION.yTopFrac,
        width: canvas.width * (1 - 2 * SCAN_REGION.xMarginFrac),
        height: canvas.height * (SCAN_REGION.yBottomFrac - SCAN_REGION.yTopFrac)
      };
      
      // Draw semi-transparent overlay outside scan region
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, canvas.width, region.y); // Top
      ctx.fillRect(0, region.y, region.x, region.height); // Left
      ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height); // Right
      ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height)); // Bottom
      
      // Color changes based on stability: green when stable, orange otherwise
      const boxColor = demo16IsStable ? '#00c800' : '#ff6600';
      
      // Draw scan region border
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(region.x, region.y, region.width, region.height);
      
      // Draw corner indicators
      const cornerLength = 25;
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      
      // Top-left corner
      ctx.beginPath();
      ctx.moveTo(region.x + cornerLength, region.y);
      ctx.lineTo(region.x, region.y);
      ctx.lineTo(region.x, region.y + cornerLength);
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
      
      // Add dynamic text hint
      ctx.font = '14px sans-serif';
      ctx.fillStyle = boxColor;
      ctx.textAlign = 'center';
      const hintText = demo16IsStable 
        ? 'Ready – hold steady for decoding' 
        : 'Position PDF417 barcode here';
      ctx.fillText(hintText, canvas.width / 2, region.y - 15);
      
      // Continue animation loop
      if (showDemo16 && !demo16ShowResults) {
        demo16AnimationFrameRef.current = requestAnimationFrame(drawGuideLines);
      }
    };
    
    // Start drawing after a small delay to ensure video is ready
    const timer = setTimeout(() => {
      drawGuideLines();
    }, 100);
    
    return () => {
      clearTimeout(timer);
      if (demo16AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo16AnimationFrameRef.current);
        demo16AnimationFrameRef.current = null;
      }
    };
  }, [showDemo16, demo16ShowResults, demo16IsStable]);

  // Show constraints dialog when Demo 17 is opened (only in debug mode)
  useEffect(() => {
    if (!showDemo17) return;
    
    // Skip constraints dialog if not in debug mode
    if (!demo17DebugMode) {
      console.log('[Demo17] Debug mode off - skipping constraints dialog');
      return;
    }
    
    try {
      const cookies = document.cookie.split(';').reduce((acc, cookie) => {
        const [name, value] = cookie.trim().split('=');
        acc[name] = value;
        return acc;
      }, {} as Record<string, string>);
      
      let configData: any = {
        deviceInfo: {
          userAgent: navigator.userAgent,
          platform: navigator.platform,
          screenSize: `${window.screen.width} × ${window.screen.height}`,
          pixelRatio: window.devicePixelRatio
        }
      };
      
      // Read camera capabilities
      if (cookies['pdf417Caps']) {
        const decoded = decodeURIComponent(cookies['pdf417Caps']);
        const capsData = JSON.parse(decoded);
        configData.cameraCapabilities = capsData.caps;
        configData.cameraSettings = capsData.settings;
        configData.cameraLabel = capsData.label;
      }
      
      // Read optimal constraints
      if (cookies['pdf417Constraints']) {
        const decoded = decodeURIComponent(cookies['pdf417Constraints']);
        const constraintsData = JSON.parse(decoded);
        configData.constraints = constraintsData.constraints;
        configData.timestamp = constraintsData.timestamp;
      }
      
      setDemo17ConstraintsData(configData);
      setDemo17ShowConstraintsDialog(true);
    } catch (e) {
      console.error('[Demo17] Failed to parse configuration cookies:', e);
    }
  }, [showDemo17, demo17DebugMode]);
  
  // Handle Card Scan - Android (ocr) - ID OCR with Frame Stability & Countdown
  useEffect(() => {
    // Only start camera after constraints dialog is dismissed
    if (!showDemo17 || demo17ShowConstraintsDialog) return;
    
    // Clean up timers/animation frames from previous scans
    // NOTE: Don't stop the stream here - let useEffect cleanup handle it
    // to avoid black screen gap between old stream stop and new stream start
    if (demo17CountdownIntervalRef.current) {
      clearInterval(demo17CountdownIntervalRef.current);
      demo17CountdownIntervalRef.current = null;
      console.log('[Demo17] Cleared previous countdown interval');
    }
    if (demo17AnimationFrameRef.current !== null) {
      cancelAnimationFrame(demo17AnimationFrameRef.current);
      demo17AnimationFrameRef.current = null;
      console.log('[Demo17] Cleared previous animation frame');
    }
    
    let stopped = false;
    demo17ScanningRef.current = true;
    
    // Reset ALL states for clean start
    setDemo17DecodedText("");
    setDemo17CapturedImage("");
    setDemo17ShowResults(false);
    setDemo17OcrGatePassed(false);
    setDemo17Countdown(10);
    setDemo17IsStable(false);
    setDemo17ShowTimeout(false);
    setDemo17Error("");
    setDemo17ScanStatus("Initializing camera...");
    demo17LastSampleRef.current = null;
    demo17LastUnstableTimeRef.current = performance.now();

    // Detect Android
    const isAndroid = /Android/i.test(navigator.userAgent);

    // Helper: clamp value between min and max
    const clamp = (value: number, min: number, max: number) => {
      if (typeof min === 'number' && value < min) return min;
      if (typeof max === 'number' && value > max) return max;
      return value;
    };

    // Helper: wait for specified milliseconds
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    // Android-specific camera enhancement function (only apply supported features)
    const enhanceAndroidCamera = async (track: MediaStreamTrack) => {
      if (!track.getCapabilities || !track.applyConstraints) {
        console.log('[Demo17] Device does not support getCapabilities/applyConstraints');
        return;
      }

      const caps = track.getCapabilities() as any;
      const settings = track.getSettings ? track.getSettings() : {} as any;
      console.log('[Demo17] Android camera capabilities:', caps);
      console.log('[Demo17] Current settings before enhancement:', settings);

      // Build a SINGLE combined constraint object - NOT separate array items
      // WebRTC advanced constraints: each array item is an OR condition, not AND
      // So we must combine all settings into ONE object to apply them together
      const combinedConstraint: any = {};
      
      // CRITICAL: Always set continuous autofocus if supported
      if (caps.focusMode && caps.focusMode.includes('continuous')) {
        combinedConstraint.focusMode = 'continuous';
        console.log('[Demo17] Setting focusMode: continuous');
      } else if (caps.focusMode && caps.focusMode.includes('auto')) {
        combinedConstraint.focusMode = 'auto';
        console.log('[Demo17] Fallback focusMode: auto');
      }
      
      // Post-open frameRate clamp to 30fps if capabilities exposed
      if (caps.frameRate) {
        const targetFps = clamp(30, caps.frameRate.min ?? 1, caps.frameRate.max ?? 30);
        combinedConstraint.frameRate = targetFps;
        console.log('[Demo17] FrameRate clamped to:', targetFps, 'fps (range:', caps.frameRate.min, '-', caps.frameRate.max, ')');
      }
      
      // Add max sharpness for OCR text recognition if supported
      if (caps.sharpness && caps.sharpness.max) {
        combinedConstraint.sharpness = caps.sharpness.max;
        console.log('[Demo17] Sharpness set to max:', caps.sharpness.max);
      }
      
      // NO ZOOM - use native camera zoom level
      console.log('[Demo17] No zoom applied - using native camera settings');
      
      // Apply combined base constraints (focusMode + frameRate + sharpness) in ONE call
      if (Object.keys(combinedConstraint).length > 0) {
        try {
          await track.applyConstraints({ advanced: [combinedConstraint] } as any);
          console.log('[Demo17] Applied combined constraints:', combinedConstraint);
        } catch (e) {
          console.warn('[Demo17] Failed to apply combined constraints:', e);
          // Try individual constraints if batch fails
          for (const [key, value] of Object.entries(combinedConstraint)) {
            try {
              await track.applyConstraints({ advanced: [{ [key]: value }] } as any);
              console.log('[Demo17] Applied individual constraint:', key, '=', value);
            } catch (individualError) {
              console.warn('[Demo17] Failed to apply constraint:', key, individualError);
            }
          }
        }
      }
      
      // Verify final settings
      const finalSettings = track.getSettings ? track.getSettings() : {} as any;
      console.log('[Demo17] Final settings after enhancement:', finalSettings);
      console.log('[Demo17] Final focusMode:', finalSettings.focusMode);
      setDemo17ScanStatus("Camera enhanced...");
    };

    const startScanning = async () => {
      try {
        setDemo17ScanStatus(isAndroid ? "Requesting camera access (Android)..." : "Requesting camera access...");
        
        // Android-tuned constraints for OCR ID scanning
        // OCR ID allows higher resolution (up to 4K) for better text detail
        let ocrIdVideoConstraints: MediaStreamConstraints = {
          audio: false,
          video: {
            width: { min: 1280, ideal: 1920, max: 3840 },
            height: { min: 720, ideal: 1080, max: 2160 },
            aspectRatio: { ideal: 1920 / 1080 },
            frameRate: { ideal: 30, max: 30 },
            facingMode: { ideal: "environment" }
          }
        };
        
        // Try to read cookies and enhance constraints
        try {
          const cookies = document.cookie.split(';').reduce((acc, cookie) => {
            const [name, value] = cookie.trim().split('=');
            acc[name] = value;
            return acc;
          }, {} as Record<string, string>);
          
          // Read capabilities cookie
          if (cookies['pdf417Caps']) {
            const decoded = decodeURIComponent(cookies['pdf417Caps']);
            const { caps, settings, label } = JSON.parse(decoded);
            console.log('[Demo17] Using stored camera capabilities:', caps);
            console.log('[Demo17] Using stored camera settings:', settings);
            console.log('[Demo17] Camera label from cookie:', label);
            
            // Prefer the specific camera deviceId from stored settings
            // Use 'ideal' instead of 'exact' to allow graceful fallback if device is no longer available
            if (settings && settings.deviceId) {
              (ocrIdVideoConstraints.video as MediaTrackConstraints).deviceId = { ideal: settings.deviceId };
              console.log('[Demo17] Prefer camera:', label, '(deviceId:', settings.deviceId, ')');
            }
            
            // Build constraints from stored capabilities - use higher resolution for OCR
            if (caps.width && caps.width.max) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.width = { ideal: Math.min(caps.width.max, 1920), max: caps.width.max };
            }
            if (caps.height && caps.height.max) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.height = { ideal: Math.min(caps.height.max, 1080), max: caps.height.max };
            }
            if (caps.frameRate && caps.frameRate.max) {
              (ocrIdVideoConstraints.video as MediaTrackConstraints).frameRate = { ideal: Math.min(caps.frameRate.max, 30) };
            }
            
            // Only apply focusMode if capabilities confirm support (matches HTML reference)
            if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.advanced = (video.advanced || []);
              video.advanced.push({ focusMode: 'continuous' } as any);
              console.log('[Demo17] Added focusMode: continuous from capabilities');
            } else {
              console.log('[Demo17] Continuous autofocus not supported by this camera');
            }
            
            // Add sharpness for better OCR text recognition if supported
            if (caps.sharpness && caps.sharpness.max) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.advanced = (video.advanced || []);
              video.advanced.push({ sharpness: caps.sharpness.max } as any);
              console.log('[Demo17] Added max sharpness for OCR:', caps.sharpness.max);
            }
            
            setDemo17ScanStatus("Using stored camera configuration...");
          }
          
          // Read optimal constraints cookie - use ocrId constraints for Demo17
          if (cookies['pdf417Constraints']) {
            const decoded = decodeURIComponent(cookies['pdf417Constraints']);
            const { constraints } = JSON.parse(decoded);
            // Demo17 is for OCR ID scanning, so use ocrId constraints (not pdf417)
            if (constraints && constraints.ocrId) {
              console.log('[Demo17] Using stored OCR ID optimal constraints:', constraints.ocrId);
              // Merge with existing constraints (only if video is MediaTrackConstraints)
              if (typeof ocrIdVideoConstraints.video === 'object') {
                ocrIdVideoConstraints.video = {
                  ...ocrIdVideoConstraints.video,
                  ...constraints.ocrId
                };
              }
              setDemo17ScanStatus("Using optimal OCR ID constraints...");
            } else if (constraints && constraints.pdf417) {
              // Fallback to pdf417 constraints if ocrId not available
              console.log('[Demo17] OCR ID constraints not found, falling back to PDF417 constraints:', constraints.pdf417);
              if (typeof ocrIdVideoConstraints.video === 'object') {
                ocrIdVideoConstraints.video = {
                  ...ocrIdVideoConstraints.video,
                  ...constraints.pdf417
                };
              }
              setDemo17ScanStatus("Using PDF417 constraints as fallback...");
            }
          }
        } catch (cookieError) {
          console.warn('[Demo17] Could not read camera cookies, using defaults:', cookieError);
          // Fall back to default constraints (already set above)
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(ocrIdVideoConstraints);
        } catch (err) {
          console.warn('[Demo17] Failed with optimal constraints, using fallback:', err);
          const fallbackConstraints: MediaStreamConstraints = {
            audio: false,
            video: {
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              facingMode: { ideal: 'environment' }
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
        }

        demo17StreamRef.current = stream;
        const [track] = stream.getVideoTracks();
        const settings = track.getSettings();
        console.log('[Demo17] Camera settings:', settings);

        // Apply Android-specific camera enhancements BEFORE showing video
        // This ensures focus/sharpness is applied before user sees the feed
        if (isAndroid) {
          await enhanceAndroidCamera(track);
        }

        if (!demo17VideoRef.current || !demo17CanvasRef.current) {
          throw new Error('Video or canvas element not ready');
        }

        const video = demo17VideoRef.current;
        const canvas = demo17CanvasRef.current;
        
        video.srcObject = stream;
        await video.play();
        
        setDemo17ScanStatus(isAndroid ? "Scanning OCR (Android optimized)..." : "Scanning for ID text...");

        // Demo17 uses OCR on small snippet as quality gate, then full frame OCR
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          throw new Error('Could not get canvas context');
        }
        
        // Frame stability detection constants
        const STABLE_THRESHOLD = 5;
        const SETTLE_DELAY_MS = 500;
        const STABLE_HOLD_MS = 500;
        
        // Flag to prevent multiple OCR calls
        let ocrInProgress = false;
        
        // Frame stability checker
        const isFrameStable = (imageData: ImageData): boolean => {
          const data = imageData.data;
          const step = 16;
          const count = Math.floor(data.length / (4 * step));
          
          if (!demo17LastSampleRef.current || demo17LastSampleRef.current.length !== count) {
            demo17LastSampleRef.current = new Float32Array(count);
            let idx = 0;
            for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
              demo17LastSampleRef.current[idx] =
                0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            }
            return false;
          }
          
          let diff = 0;
          let idx = 0;
          for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
            const gray =
              0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            diff += Math.abs(gray - demo17LastSampleRef.current[idx]);
            demo17LastSampleRef.current[idx] = gray;
          }
          
          return (diff / count) < STABLE_THRESHOLD;
        };
        
        // Start countdown timer - PAUSES when OCR is in progress
        let countdownValue = 10;
        let ocrStarted = false; // Track if OCR has started
        setDemo17Countdown(10);
        demo17CountdownIntervalRef.current = setInterval(() => {
          // Stop countdown if scanning stopped (success or manual close)
          if (!demo17ScanningRef.current) {
            if (demo17CountdownIntervalRef.current) {
              clearInterval(demo17CountdownIntervalRef.current);
              demo17CountdownIntervalRef.current = null;
            }
            return;
          }
          
          // Countdown ticks regardless of OCR status
          countdownValue--;
          setDemo17Countdown(countdownValue);
          console.log('[Demo17] Countdown:', countdownValue);
          
          if (countdownValue === 0) {
            if (demo17CountdownIntervalRef.current) {
              clearInterval(demo17CountdownIntervalRef.current);
              demo17CountdownIntervalRef.current = null;
            }
            
            // Force stop scanning immediately
            stopped = true;
            demo17ScanningRef.current = false;
            
            // Stop camera stream
            if (demo17StreamRef.current) {
              demo17StreamRef.current.getTracks().forEach(t => t.stop());
              demo17StreamRef.current = null;
            }
            
            // Show timeout message
            setDemo17ShowTimeout(true);
            
            // Close scanner after 2 seconds
            setTimeout(() => {
              setShowDemo17(false);
            }, 2000);
          }
        }, 1000);

        // Continuous scanning loop with stability detection
        let frameCount = 0;
        const scanLoop = async () => {
          if (stopped || !demo17ScanningRef.current) return;
          
          frameCount++;

          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            
            // Log every 60 frames (~2 sec at 30fps) to confirm loop is running
            if (frameCount % 60 === 0) {
              console.log('[Demo17] Frame', frameCount, 'video:', w, 'x', h, 'ocrInProgress:', ocrInProgress);
            }

            if (w > 0 && h > 0) {
              // Define scan region (30% tall box, same as HTML version)
              // Increased xMarginFrac for tighter left/right cropping (15% each side = 70% width)
              const SCAN_REGION = {
                xMarginFrac: 0.15,
                yTopFrac: 0.35,
                yBottomFrac: 0.6024
              };
              
              const rx = Math.floor(w * SCAN_REGION.xMarginFrac);
              const ry = Math.floor(h * SCAN_REGION.yTopFrac);
              const rw = Math.floor(w * (1 - 2 * SCAN_REGION.xMarginFrac));
              const rh = Math.floor(h * (SCAN_REGION.yBottomFrac - SCAN_REGION.yTopFrac));
              
              canvas.width = rw;
              canvas.height = rh;
              
              // Draw only the scan region
              ctx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
              
              // Check frame stability on EVERY frame (no gating)
              const now = performance.now();
              
              try {
                const imgData = ctx.getImageData(0, 0, rw, rh);
                const stable = isFrameStable(imgData);
                
                if (!stable) {
                  // Frame is unstable - reset timestamp and mark unstable immediately
                  demo17LastUnstableTimeRef.current = now;
                  setDemo17IsStable(false);
                } else if (now - demo17LastUnstableTimeRef.current > (SETTLE_DELAY_MS + STABLE_HOLD_MS)) {
                  // Frame is stable AND has been stable for full settle+hold period (1000ms total)
                  setDemo17IsStable(true);
                }
              } catch {
                // ignore getImageData exceptions
              }

              // Step 1: Run OCR on small snippet as quality gate (stability detection DISABLED)
              if (!stopped && demo17ScanningRef.current && !ocrInProgress) {
                // Log every 60 frames (~2 seconds) to show scanning is active
                if (Math.random() < 0.03) {
                  console.log('[Demo17] Scanning... (stability detection disabled)');
                }
                
                // Start OCR immediately without waiting for stability
                {
                  console.log('[Demo17] Starting OCR quality check...');
                  ocrInProgress = true;
                  setDemo17ScanStatus("Checking image quality...");
                  
                  try {
                    // Get small snippet (the 30% ROI we already drew to canvas)
                    const snippetDataUrl = canvas.toDataURL('image/jpeg', 0.8);
                    
                    // FREEZE FRAME NOW - capture the SAME region as the snippet
                    // Use exact same coordinates as the snippet capture (lines 4201-4215)
                    // This is rx, ry, rw, rh - already calculated above
                    const freezeCanvas = document.createElement('canvas');
                    freezeCanvas.width = rw;
                    freezeCanvas.height = rh;
                    const freezeCtx = freezeCanvas.getContext('2d');
                    if (freezeCtx) {
                      // Draw the EXACT same region that's used for the snippet OCR
                      freezeCtx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
                    }
                    const frozenFrameDataUrl = freezeCanvas.toDataURL('image/jpeg', 0.9);
                    console.log('[Demo17] Frame FROZEN - using snippet region:', rx, ry, rw, rh);
                    
                    console.log('[Demo17] Step 1: OCR on small snippet for quality check');
                    
                    // Call Vision API on snippet to check if text is readable
                    const snippetResponse = await fetch("/api/ocr/id", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ 
                        imageDataUrl: snippetDataUrl,
                        isBarcodeFallback: false
                      }),
                    });
                    
                    if (snippetResponse.ok) {
                      const snippetData = await snippetResponse.json();
                      const snippetText = snippetData.text || "";
                      
                      // Quality gate: Did OCR return readable ID text?
                      // Must have actual ID data, not "I'm sorry" or error messages
                      const isErrorResponse = snippetText.toLowerCase().includes("sorry") ||
                                              snippetText.toLowerCase().includes("cannot") ||
                                              snippetText.toLowerCase().includes("unable") ||
                                              snippetText.toLowerCase().includes("no text");
                      
                      // Check for common ID field keywords (case-insensitive)
                      const lowerText = snippetText.toLowerCase();
                      const hasIdFields = lowerText.includes("name") || 
                                          lowerText.includes("dob") || 
                                          lowerText.includes("date") ||
                                          lowerText.includes("address") ||
                                          lowerText.includes("license") ||
                                          lowerText.includes("driver") ||
                                          lowerText.includes("type") ||
                                          lowerText.includes("sex") ||
                                          lowerText.includes("height") ||
                                          lowerText.includes("weight") ||
                                          lowerText.includes("eyes") ||
                                          lowerText.includes("exp") ||
                                          lowerText.includes("iss") ||
                                          lowerText.includes("class");
                      
                      const hasIdData = snippetText.length > 10 && !isErrorResponse && hasIdFields;
                      
                      console.log('[Demo17] Quality check - length:', snippetText.length, 
                                  'isError:', isErrorResponse, 'hasIdFields:', hasIdFields, 
                                  'PASS:', hasIdData);
                      
                      // Show detailed on-screen feedback
                      if (isErrorResponse) {
                        setDemo17ScanStatus(`OCR Gate: API error response`);
                      } else if (!hasIdFields) {
                        setDemo17ScanStatus(`OCR Gate: No ID fields found (${snippetText.length} chars)`);
                      }
                      
                      if (hasIdData) {
                        console.log('[Demo17] Quality gate PASSED - snippet text:', snippetText.substring(0, 50) + '...');
                        
                        // USE THE FROZEN FRAME we captured BEFORE the OCR call
                        // This is the exact frame that was in the outline box when quality check started
                        setDemo17CapturedImage(frozenFrameDataUrl);
                        console.log('[Demo17] Using FROZEN frame captured before OCR call');
                        
                        // IMMEDIATELY stop countdown timer
                        if (demo17CountdownIntervalRef.current) {
                          clearInterval(demo17CountdownIntervalRef.current);
                          demo17CountdownIntervalRef.current = null;
                          console.log('[Demo17] Countdown STOPPED - gate passed');
                        }
                        setDemo17Countdown(0); // Hide countdown display
                        
                        // DEBUG: Force alert to confirm code runs
                        alert('GATE PASSED! Text: ' + snippetText.substring(0, 50));
                        
                        // Show big green checkmark
                        setDemo17OcrGatePassed(true);
                        setDemo17ScanStatus("OCR Gate PASSED!");
                        
                        stopped = true;
                        demo17ScanningRef.current = false;
                        
                        // NOW stop camera stream after capture
                        if (demo17StreamRef.current) {
                          demo17StreamRef.current.getTracks().forEach(t => t.stop());
                        }
                        
                        // Step 3: Run OCR on the entire captured image
                        console.log('[Demo17] Step 3: OCR on full frame');
                        setDemo17ScanStatus("Extracting text from full ID...");
                        
                        const fullResponse = await fetch("/api/ocr/id", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ 
                            imageDataUrl: frozenFrameDataUrl,
                            isBarcodeFallback: false
                          }),
                        });
                        
                        if (fullResponse.ok) {
                          const fullData = await fullResponse.json();
                          const fullText = fullData.text || "";
                          console.log('[Demo17] Full OCR response:', fullText.substring(0, 100) + '...');
                          
                          // Check if full OCR actually returned useful data (not an error message)
                          const fullTextHasError = fullText.toLowerCase().includes("sorry") ||
                                                   fullText.toLowerCase().includes("cannot") ||
                                                   fullText.toLowerCase().includes("unable");
                          
                          let finalText = fullText;
                          if (fullTextHasError) {
                            console.log('[Demo17] Full OCR returned error text, using snippet instead');
                            finalText = snippetText;
                            setDemo17ScanStatus("Full OCR FAILED - using snippet result");
                          } else {
                            setDemo17ScanStatus("Full OCR SUCCESS!");
                          }
                          
                          // Set decoded text - user will press OK to view results
                          console.log('[Demo17] === FULL OCR COMPLETE ===');
                          console.log('[Demo17] Final text length:', finalText?.length);
                          setDemo17DecodedText(finalText);
                          setDemo17ScanStatus("Ready! Tap OK to view results.");
                          console.log('[Demo17] User can now press OK to view results');
                          return;
                        } else {
                          console.error('[Demo17] Full OCR request failed with status:', fullResponse.status);
                          
                          // Use snippet text as fallback
                          console.log('[Demo17] === USING SNIPPET (HTTP error) ===');
                          setDemo17DecodedText(snippetText);
                          setDemo17ScanStatus("Ready! Tap OK to view results.");
                        }
                        return;
                      } else {
                        console.log('[Demo17] Quality gate FAILED - no ID fields found. Text:', snippetText.substring(0, 80));
                        ocrInProgress = false;
                        setDemo17ScanStatus("Position ID card in view...");
                      }
                    } else {
                      console.log('[Demo17] Snippet OCR request failed, retrying...');
                      ocrInProgress = false;
                      setDemo17ScanStatus("Checking quality...");
                    }
                  } catch (e) {
                    console.error('[Demo17] OCR quality check error:', e);
                    ocrInProgress = false;
                    setDemo17ScanStatus("Retrying...");
                  }
                }
              }
            }
          }

          // Continue scanning
          requestAnimationFrame(scanLoop);
        };

        scanLoop();

      } catch (error: any) {
        console.error('[Demo17] Scanning error:', error);
        const errMsg = error?.message || error?.toString() || 'Failed to start scanning';
        setDemo17Error(errMsg);
      }
    };

    startScanning();

    return () => {
      stopped = true;
      demo17ScanningRef.current = false;
      
      if (demo17StreamRef.current) {
        demo17StreamRef.current.getTracks().forEach(track => track.stop());
        demo17StreamRef.current = null;
      }
      
      // Clear countdown timer
      if (demo17CountdownIntervalRef.current) {
        clearInterval(demo17CountdownIntervalRef.current);
        demo17CountdownIntervalRef.current = null;
      }
      
      setDemo17ScanStatus("Initializing camera...");
      
      // Clean up animation frame
      if (demo17AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo17AnimationFrameRef.current);
        demo17AnimationFrameRef.current = null;
      }
    };
  }, [showDemo17, demo17ShowConstraintsDialog, toast]);

  // Demo 17 - Draw Overlay with Stability Detection
  useEffect(() => {
    if (!showDemo17 || demo17ShowResults) return;

    const drawGuideLines = () => {
      const canvas = demo17OverlayCanvasRef.current;
      const video = demo17VideoRef.current;
      
      if (!canvas || !video) return;
      
      // Set canvas size to match video display size
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Define scan region
      // 1% margin on each side = 98% width for mobile screens
      // Height = 61.8% of width (golden ratio)
      const xMarginFrac = 0.01;
      const regionWidth = canvas.width * (1 - 2 * xMarginFrac);
      const regionHeight = regionWidth * 0.618;
      const regionX = canvas.width * xMarginFrac;
      const regionY = (canvas.height - regionHeight) / 2; // Center vertically
      
      const region = {
        x: regionX,
        y: regionY,
        width: regionWidth,
        height: regionHeight
      };
      
      // Draw semi-transparent overlay outside scan region
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, canvas.width, region.y); // Top
      ctx.fillRect(0, region.y, region.x, region.height); // Left
      ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height); // Right
      ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height)); // Bottom
      
      // Color changes based on stability: green when stable, orange otherwise
      const boxColor = demo17IsStable ? '#00c800' : '#ff6600';
      
      // Draw scan region border
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(region.x, region.y, region.width, region.height);
      
      // Draw corner indicators
      const cornerLength = 25;
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      
      // Top-left corner
      ctx.beginPath();
      ctx.moveTo(region.x + cornerLength, region.y);
      ctx.lineTo(region.x, region.y);
      ctx.lineTo(region.x, region.y + cornerLength);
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
      
      // Continue animation loop
      if (showDemo17 && !demo17ShowResults) {
        demo17AnimationFrameRef.current = requestAnimationFrame(drawGuideLines);
      }
    };
    
    // Start drawing after a small delay to ensure video is ready
    const timer = setTimeout(() => {
      drawGuideLines();
    }, 100);
    
    return () => {
      clearTimeout(timer);
      if (demo17AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo17AnimationFrameRef.current);
        demo17AnimationFrameRef.current = null;
      }
    };
  }, [showDemo17, demo17ShowResults, demo17IsStable]);

  // Show constraints dialog when Demo 18 is opened (only in debug mode)
  useEffect(() => {
    if (!showDemo18) return;
    
    // Skip constraints dialog if not in debug mode
    if (!demo18DebugMode) {
      console.log('[Demo18] Debug mode off - skipping constraints dialog');
      return;
    }
    
    try {
      const cookies = document.cookie.split(';').reduce((acc, cookie) => {
        const [name, value] = cookie.trim().split('=');
        acc[name] = value;
        return acc;
      }, {} as Record<string, string>);
      
      let configData: any = {
        deviceInfo: {
          userAgent: navigator.userAgent,
          platform: navigator.platform,
          screenSize: `${window.screen.width} × ${window.screen.height}`,
          pixelRatio: window.devicePixelRatio
        }
      };
      
      // Read camera capabilities
      if (cookies['pdf417Caps']) {
        const decoded = decodeURIComponent(cookies['pdf417Caps']);
        const capsData = JSON.parse(decoded);
        
        // Debug logging to trace data mismatch issue
        console.log('[Demo18-Cookie] === PDF417 COOKIE DATA DEBUG ===');
        console.log('[Demo18-Cookie] label:', capsData.label);
        console.log('[Demo18-Cookie] truthId:', capsData.truthId);
        console.log('[Demo18-Cookie] settings.deviceId:', capsData.settings?.deviceId);
        console.log('[Demo18-Cookie] caps.deviceId:', capsData.caps?.deviceId);
        
        // Check consistency
        const settingsId = capsData.settings?.deviceId;
        const capsId = capsData.caps?.deviceId;
        const truthId = capsData.truthId;
        const hasMismatch = settingsId !== capsId || settingsId !== truthId;
        
        if (hasMismatch) {
          console.error('[Demo18-Cookie] ⚠️ DATA MISMATCH DETECTED!');
        } else {
          console.log('[Demo18-Cookie] ✓ All deviceIds match:', settingsId);
        }
        
        // Send debug info to server (so we can see it in workflow logs)
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo18-Cookie-Read',
            label: capsData.label,
            truthId: capsData.truthId,
            enumeratedId: capsData.enumeratedId,
            settingsDeviceId: settingsId,
            capsDeviceId: capsId,
            hasMismatch
          })
        }).catch(() => {});
        
        // Log FULL cookie content to server for debugging
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo18-Cookie-FULL-CONTENT',
            capsKeys: Object.keys(capsData.caps || {}),
            caps: capsData.caps,
            settings: capsData.settings
          })
        }).catch(() => {});
        
        configData.cameraCapabilities = capsData.caps;
        configData.cameraSettings = capsData.settings;
        configData.cameraLabel = capsData.label;
      }
      
      // Read optimal constraints
      if (cookies['pdf417Constraints']) {
        const decoded = decodeURIComponent(cookies['pdf417Constraints']);
        const constraintsData = JSON.parse(decoded);
        configData.constraints = constraintsData.constraints;
        configData.timestamp = constraintsData.timestamp;
        
        // Log the CONSTRAINTS cookie data for "Optimal PDF417 Constraints" box
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo18-CONSTRAINTS-COOKIE',
            label: constraintsData.label,
            enumeratedId: constraintsData.enumeratedId,
            constraintTypes: Object.keys(constraintsData.constraints || {}),
            constraints: constraintsData.constraints,
            timestamp: constraintsData.timestamp
          })
        }).catch(() => {});
      }
      
      // Log what will ACTUALLY be displayed in the Camera Capabilities info box
      fetch('/api/log-debug', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'Demo18-FINAL-UI-DATA',
          cameraLabel: configData.cameraLabel,
          cameraCapabilitiesKeys: Object.keys(configData.cameraCapabilities || {}),
          cameraCapabilities: configData.cameraCapabilities,
          cameraSettingsKeys: Object.keys(configData.cameraSettings || {}),
          cameraSettings: configData.cameraSettings
        })
      }).catch(() => {});
      
      setDemo18ConstraintsData(configData);
      setDemo18ShowConstraintsDialog(true);
    } catch (e) {
      console.error('[Demo18] Failed to parse configuration cookies:', e);
    }
  }, [showDemo18, demo18DebugMode]);
  
  // Handle Card Scan - Android (pdf417f2) - ZXing PDF417 with Frame Stability & Countdown
  useEffect(() => {
    // Only start camera after constraints dialog is dismissed
    if (!showDemo18 || demo18ShowConstraintsDialog) return;
    
    // Clean up timers/animation frames from previous scans
    if (demo18CountdownIntervalRef.current) {
      clearInterval(demo18CountdownIntervalRef.current);
      demo18CountdownIntervalRef.current = null;
      console.log('[Demo18] Cleared previous countdown interval');
    }
    if (demo18AnimationFrameRef.current !== null) {
      cancelAnimationFrame(demo18AnimationFrameRef.current);
      demo18AnimationFrameRef.current = null;
      console.log('[Demo18] Cleared previous animation frame');
    }
    
    let stopped = false;
    demo18ScanningRef.current = true;
    
    // Reset ALL states for clean start (countdown set to 0 - will be set to 10 when interval starts)
    setDemo18Countdown(0);
    setDemo18IsStable(false);
    setDemo18ShowTimeout(false);
    setDemo18Error("");
    setDemo18ScanStatus("Initializing camera...");
    demo18LastSampleRef.current = null;
    demo18LastUnstableTimeRef.current = performance.now();

    // Detect Android
    const isAndroid = /Android/i.test(navigator.userAgent);

    // Helper: clamp value between min and max
    const clamp = (value: number, min: number, max: number) => {
      if (typeof min === 'number' && value < min) return min;
      if (typeof max === 'number' && value > max) return max;
      return value;
    };

    // Helper: wait for specified milliseconds
    const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

    // Android-specific camera enhancement function (only apply supported features)
    const enhanceAndroidCamera = async (track: MediaStreamTrack) => {
      if (!track.getCapabilities || !track.applyConstraints) {
        console.log('[Demo18] Device does not support getCapabilities/applyConstraints');
        return;
      }

      const caps = track.getCapabilities() as any;
      const settings = track.getSettings ? track.getSettings() : {} as any;
      console.log('[Demo18] Android camera capabilities:', caps);
      console.log('[Demo18] Current settings before enhancement:', settings);

      // Build a SINGLE combined constraint object
      const combinedConstraint: any = {};
      
      // CRITICAL: Always set continuous autofocus if supported
      if (caps.focusMode && caps.focusMode.includes('continuous')) {
        combinedConstraint.focusMode = 'continuous';
        console.log('[Demo18] Setting focusMode: continuous');
      } else if (caps.focusMode && caps.focusMode.includes('auto')) {
        combinedConstraint.focusMode = 'auto';
        console.log('[Demo18] Fallback focusMode: auto');
      }
      
      // Post-open frameRate clamp to 30fps if capabilities exposed
      if (caps.frameRate) {
        const targetFps = clamp(30, caps.frameRate.min ?? 1, caps.frameRate.max ?? 30);
        combinedConstraint.frameRate = targetFps;
        console.log('[Demo18] FrameRate clamped to:', targetFps, 'fps (range:', caps.frameRate.min, '-', caps.frameRate.max, ')');
      }
      
      // Use 1x zoom for PDF417 scanning
      let optimalZoom: number | null = null;
      if (caps.zoom && caps.zoom.min) {
        optimalZoom = caps.zoom.min;
        console.log('[Demo18] Using 1x zoom:', optimalZoom);
      }
      
      // Apply combined base constraints (focusMode + frameRate) in ONE call
      if (Object.keys(combinedConstraint).length > 0) {
        try {
          await track.applyConstraints({ advanced: [combinedConstraint] } as any);
          console.log('[Demo18] Applied combined constraints:', combinedConstraint);
        } catch (e) {
          console.warn('[Demo18] Failed to apply combined constraints:', e);
          // Try individual constraints if batch fails
          for (const [key, value] of Object.entries(combinedConstraint)) {
            try {
              await track.applyConstraints({ advanced: [{ [key]: value }] } as any);
              console.log('[Demo18] Applied individual constraint:', key, '=', value);
            } catch (individualError) {
              console.warn('[Demo18] Failed to apply constraint:', key, individualError);
            }
          }
        }
      }
      
      // Apply smooth zoom animation if zoom is supported
      if (optimalZoom !== null && caps.zoom) {
        setDemo18ScanStatus("Applying zoom...");
        const focusMode = combinedConstraint.focusMode || null;
        
        const currentSettings = track.getSettings ? track.getSettings() : {} as any;
        const currentZoom = typeof currentSettings.zoom === 'number' ? currentSettings.zoom : caps.zoom.min;
        const clampedTarget = clamp(optimalZoom, caps.zoom.min, caps.zoom.max);
        const diff = (clampedTarget - currentZoom) / 6;
        
        console.log('[Demo18] Smooth zoom from', currentZoom.toFixed(2), 'to', clampedTarget.toFixed(2), 'in 6 steps');
        
        for (let i = 1; i <= 6; i++) {
          if (stopped) break;
          const z = currentZoom + diff * i;
          try {
            const zoomConstraint: any = { zoom: z };
            if (focusMode) zoomConstraint.focusMode = focusMode;
            await track.applyConstraints({ advanced: [zoomConstraint] } as any);
          } catch (err) {
            console.warn('[Demo18] Smooth zoom step failed:', err);
            break;
          }
          await wait(50);
        }
        console.log('[Demo18] Smooth zoom complete');
      }
      
      // Verify final settings
      const finalSettings = track.getSettings ? track.getSettings() : {} as any;
      console.log('[Demo18] Final settings after enhancement:', finalSettings);
      console.log('[Demo18] Final focusMode:', finalSettings.focusMode);
      setDemo18ScanStatus("Camera enhanced...");
    };

    const startScanning = async () => {
      try {
        setDemo18ScanStatus(isAndroid ? "Requesting camera access (Android)..." : "Requesting camera access...");
        
        // Android-tuned constraints for PDF417 scanning
        let pdf417VideoConstraints: MediaStreamConstraints = {
          audio: false,
          video: {
            width: { min: 1280, ideal: 1920, max: 1920 },
            height: { min: 720, ideal: 1080, max: 1080 },
            aspectRatio: { ideal: 1920 / 1080 },
            frameRate: { ideal: 30, max: 30 },
            facingMode: { ideal: "environment" }
          }
        };
        
        // Try to read cookies and build constraints FROM CAPABILITIES ONLY
        try {
          const cookies = document.cookie.split(';').reduce((acc, cookie) => {
            const [name, value] = cookie.trim().split('=');
            acc[name] = value;
            return acc;
          }, {} as Record<string, string>);
          
          // Read capabilities cookie - use ONLY caps (capabilities), NOT settings
          if (cookies['pdf417Caps']) {
            const decoded = decodeURIComponent(cookies['pdf417Caps']);
            const { caps, label, truthId, enumeratedId } = JSON.parse(decoded);
            console.log('[Demo18] Building constraints from capabilities:', caps);
            console.log('[Demo18] Camera label from cookie:', label);
            console.log('[Demo18] Cookie truthId:', truthId);
            console.log('[Demo18] Cookie enumeratedId:', enumeratedId);
            
            // Use 'ideal' not 'exact' for deviceId
            if (truthId) {
              (pdf417VideoConstraints.video as MediaTrackConstraints).deviceId = { ideal: truthId };
              console.log('[Demo18] Using truthId (ideal):', truthId, 'for camera:', label);
            }
            
            // Build constraints ONLY from capabilities
            const video = pdf417VideoConstraints.video as MediaTrackConstraints;
            
            // Resolution: Request 1920x1080 as ideal
            if (caps.width && caps.width.max) {
              video.width = { min: 1280, ideal: 1920, max: Math.min(caps.width.max, 1920) };
              console.log('[Demo18] Width constraint:', video.width);
            }
            if (caps.height && caps.height.max) {
              video.height = { min: 720, ideal: 1080, max: Math.min(caps.height.max, 1080) };
              console.log('[Demo18] Height constraint:', video.height);
            }
            
            // Aspect ratio for landscape scanning
            video.aspectRatio = { ideal: 16/9 };
            
            // Frame rate
            if (caps.frameRate && caps.frameRate.max) {
              video.frameRate = { ideal: Math.min(caps.frameRate.max, 30) };
            }
            
            // Build combined advanced constraints in SINGLE object
            const advancedConstraint: Record<string, any> = {};
            
            if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
              advancedConstraint.focusMode = 'continuous';
              console.log('[Demo18] Adding focusMode: continuous to advanced constraints');
            }
            if (Array.isArray(caps.exposureMode) && caps.exposureMode.includes('continuous')) {
              advancedConstraint.exposureMode = 'continuous';
              console.log('[Demo18] Adding exposureMode: continuous to advanced constraints');
            }
            
            // Apply as SINGLE combined object
            if (Object.keys(advancedConstraint).length > 0) {
              video.advanced = [advancedConstraint] as any;
              console.log('[Demo18] Combined advanced constraints:', advancedConstraint);
            }
            
            setDemo18ScanStatus("Using camera capabilities...");
          }
          
        } catch (cookieError) {
          console.warn('[Demo18] Could not read camera cookies, using defaults:', cookieError);
        }
        
        // Log final constraints before getUserMedia
        console.log('[Demo18] FINAL constraints for getUserMedia:', JSON.stringify(pdf417VideoConstraints, null, 2));

        // Capture requested deviceId for comparison
        const requestedDeviceId = (pdf417VideoConstraints.video as MediaTrackConstraints)?.deviceId;
        console.log('[DEBUG-Demo18-Requested] deviceId constraint:', requestedDeviceId);
        
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(pdf417VideoConstraints);
        } catch (err) {
          console.warn('[Demo18] Failed with optimal constraints, using fallback:', err);
          const fallbackConstraints: MediaStreamConstraints = {
            audio: false,
            video: {
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              facingMode: { ideal: 'environment' }
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
        }

        demo18StreamRef.current = stream;
        const [track] = stream.getVideoTracks();
        demo18TrackRef.current = track;
        const settings = track.getSettings();
        
        // Try to enable torch (flashlight) if supported - but NOT for Dynamsoft mode
        // Torch can cause issues with Dynamsoft scanning on some devices
        if (!demo18UseDynamsoft) {
          try {
            const capabilities = track.getCapabilities() as any;
            if (capabilities?.torch) {
              console.log('[Demo18] Torch is supported, enabling...');
              await track.applyConstraints({
                advanced: [{ torch: true } as any]
              });
              setDemo18TorchOn(true);
              console.log('[Demo18] Torch enabled successfully');
            } else {
              console.log('[Demo18] Torch not supported on this device');
            }
          } catch (torchError) {
            console.warn('[Demo18] Could not enable torch:', torchError);
          }
        } else {
          console.log('[Demo18] Skipping torch for Dynamsoft mode');
        }
        
        // CRITICAL: Log actual resolution vs requested
        const actualWidth = settings.width || 0;
        const actualHeight = settings.height || 0;
        const actualMegapixels = ((actualWidth * actualHeight) / 1000000).toFixed(2);
        const isLowRes = actualWidth < 1280 || actualHeight < 720;
        
        console.log('[Demo18] === RESOLUTION CHECK ===');
        console.log('[Demo18] Requested: 1920x1080 (2.07 MP)');
        console.log('[Demo18] Actual:', actualWidth + 'x' + actualHeight, '(' + actualMegapixels + ' MP)');
        if (isLowRes) {
          console.error('[Demo18] ⚠️ LOW RESOLUTION - PDF417 scanning may be unreliable!');
        } else {
          console.log('[Demo18] ✓ Resolution OK for PDF417 scanning');
        }
        console.log('[Demo18] Camera settings:', settings);
        
        // DEBUG: Compare requested vs actual deviceId
        const actualDeviceId = settings.deviceId;
        const requestedId = typeof requestedDeviceId === 'object' && requestedDeviceId !== null 
          ? (requestedDeviceId as any).ideal || (requestedDeviceId as any).exact 
          : requestedDeviceId;
        const hasMismatch = requestedId && actualDeviceId && requestedId !== actualDeviceId;
        
        // Send debug info to server with resolution data
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo18-Camera-Open-Resolution',
            requestedWidth: 1920,
            requestedHeight: 1080,
            actualWidth,
            actualHeight,
            actualMegapixels,
            isLowRes,
            focusMode: (settings as any).focusMode,
            requestedDeviceId: requestedId || 'none',
            actualDeviceId: actualDeviceId || 'unknown',
            actualLabel: track.label,
            hasMismatch
          })
        }).catch(() => {});
        
        if (hasMismatch) {
          console.error('[DEBUG-Demo18-MISMATCH] Requested:', requestedId, 'but got:', actualDeviceId);
        } else {
          console.log('[DEBUG-Demo18] Camera match OK - requested and actual deviceIds are the same');
        }

        // Apply Android-specific camera enhancements if on Android
        if (isAndroid) {
          await enhanceAndroidCamera(track);
        }

        if (!demo18VideoRef.current || !demo18CanvasRef.current) {
          throw new Error('Video or canvas element not ready');
        }

        const video = demo18VideoRef.current;
        const canvas = demo18CanvasRef.current;
        
        video.srcObject = stream;
        await video.play();
        
        // Ensure torch is enabled after video starts (fixes issue when debug mode is off)
        // Skip for Dynamsoft mode - torch can interfere with scanning
        if (!demo18TorchOn && demo18TrackRef.current && !demo18UseDynamsoft) {
          try {
            const caps = demo18TrackRef.current.getCapabilities() as any;
            if (caps?.torch) {
              console.log('[Demo18] Re-enabling torch after video play...');
              await demo18TrackRef.current.applyConstraints({
                advanced: [{ torch: true } as any]
              });
              setDemo18TorchOn(true);
              console.log('[Demo18] Torch enabled after video play');
            }
          } catch (e) {
            console.warn('[Demo18] Could not enable torch after video play:', e);
          }
        }
        
        // Set scan status based on mode
        console.log('[Demo18] Starting scan - demo18UseDynamsoft:', demo18UseDynamsoft);
        
        // Log to backend for visibility
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo18-Scan-Mode',
            useDynamsoft: demo18UseDynamsoft,
            hasRouter: !!demo18DynamsoftRouterRef.current,
            timestamp: new Date().toISOString()
          })
        }).catch(() => {});
        
        if (demo18UseDynamsoft) {
          setDemo18ScanStatus("Scanning with Dynamsoft SDK...");
        } else {
          setDemo18ScanStatus(isAndroid ? "Scanning (Android optimized)..." : "Scanning for PDF417 barcode...");
        }

        // Initialize barcode reader based on mode
        let zxingReader: any = null;
        
        if (demo18UseDynamsoft) {
          // Initialize Dynamsoft router for image processing using the helper
          // that properly configures engine paths and license
          
          // Log to server that we're about to init Dynamsoft
          fetch('/api/log-debug', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              source: 'Demo18-Dynamsoft-Init-Start',
              hasExistingRouter: !!demo18DynamsoftRouterRef.current,
              timestamp: new Date().toISOString()
            })
          }).catch(() => {});
          
          if (!demo18DynamsoftRouterRef.current) {
            try {
              console.log('[Demo18] Initializing Dynamsoft router for fallback...');
              
              // Log before the await
              fetch('/api/log-debug', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  source: 'Demo18-Dynamsoft-Creating-Router',
                  timestamp: new Date().toISOString()
                })
              }).catch(() => {});
              
              demo18DynamsoftRouterRef.current = await createBarcodeRouter();
              
              // Log after successful creation
              fetch('/api/log-debug', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  source: 'Demo18-Dynamsoft-Router-Created',
                  success: true,
                  timestamp: new Date().toISOString()
                })
              }).catch(() => {});
              
              console.log('[Demo18] Dynamsoft router initialized successfully');
            } catch (initErr: any) {
              console.error('[Demo18] Failed to initialize Dynamsoft router:', initErr?.message || initErr);
              const errMsg = `Dynamsoft initialization failed: ${initErr?.message || 'Unknown error'}`;
              
              // Log error to backend for debugging
              fetch('/api/log-debug', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  source: 'Demo18-Dynamsoft-Init-Error',
                  errorMessage: errMsg,
                  errorStack: initErr?.stack,
                  errorName: initErr?.name,
                  timestamp: new Date().toISOString()
                })
              }).catch(() => {});
              
              setDemo18Error(errMsg);
              return;
            }
          }
        } else {
          // Import ZXing PDF417 reader
          const { BrowserPDF417Reader } = await import('@zxing/browser');
          zxingReader = new BrowserPDF417Reader();
        }
        
        // Log that we're past the decoder initialization
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            source: 'Demo18-Decoder-Init-Complete',
            useDynamsoft: demo18UseDynamsoft,
            hasRouter: !!demo18DynamsoftRouterRef.current,
            hasZxing: !!zxingReader,
            timestamp: new Date().toISOString()
          })
        }).catch(() => {});
        
        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          throw new Error('Could not get canvas context');
        }
        
        // Frame stability detection constants
        const STABLE_THRESHOLD = 5;
        const SETTLE_DELAY_MS = 500;
        const STABLE_HOLD_MS = 500;
        
        // Frame stability checker
        const isFrameStable = (imageData: ImageData): boolean => {
          const data = imageData.data;
          const step = 16;
          const count = Math.floor(data.length / (4 * step));
          
          if (!demo18LastSampleRef.current || demo18LastSampleRef.current.length !== count) {
            demo18LastSampleRef.current = new Float32Array(count);
            let idx = 0;
            for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
              demo18LastSampleRef.current[idx] =
                0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            }
            return false;
          }
          
          let diff = 0;
          let idx = 0;
          for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
            const gray =
              0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            diff += Math.abs(gray - demo18LastSampleRef.current[idx]);
            demo18LastSampleRef.current[idx] = gray;
          }
          
          return (diff / count) < STABLE_THRESHOLD;
        };
        
        // Start countdown timer
        let countdownValue = 10;
        setDemo18Countdown(10);
        demo18CountdownIntervalRef.current = setInterval(() => {
          if (!demo18ScanningRef.current) {
            if (demo18CountdownIntervalRef.current) {
              clearInterval(demo18CountdownIntervalRef.current);
              demo18CountdownIntervalRef.current = null;
            }
            return;
          }
          
          countdownValue--;
          setDemo18Countdown(countdownValue);
          
          if (countdownValue === 0) {
            if (demo18CountdownIntervalRef.current) {
              clearInterval(demo18CountdownIntervalRef.current);
              demo18CountdownIntervalRef.current = null;
            }
            
            // Force stop scanning immediately
            stopped = true;
            demo18ScanningRef.current = false;
            
            // Stop camera stream
            if (demo18StreamRef.current) {
              demo18StreamRef.current.getTracks().forEach(t => t.stop());
              demo18StreamRef.current = null;
            }
            
            // Check if we should fallback to Dynamsoft or show failure
            if (!demo18UseDynamsoft) {
              // ZXing failed - silently switch to Dynamsoft (no error screen)
              console.log('[Demo18] ZXing timeout - switching to Dynamsoft fallback');
              
              // CRITICAL: Stop the scan loop animation frame to prevent stale closure
              if (demo18AnimationFrameRef.current !== null) {
                cancelAnimationFrame(demo18AnimationFrameRef.current);
                demo18AnimationFrameRef.current = null;
              }
              
              // Stream already stopped above, just clear refs
              demo18TrackRef.current = null;
              setDemo18TorchOn(false);
              
              // Dispose old Dynamsoft router if any
              if (demo18DynamsoftRouterRef.current) {
                try {
                  demo18DynamsoftRouterRef.current.dispose();
                } catch (e) {}
                demo18DynamsoftRouterRef.current = null;
              }
              
              // Reset states for new scan - this triggers useEffect to restart with Dynamsoft
              setDemo18Countdown(0);
              setDemo18IsStable(false);
              setDemo18Error("");
              
              // Enable Dynamsoft mode - the useEffect will restart with fresh scan loop
              console.log('[Demo18] Enabling Dynamsoft mode for fallback scan');
              setDemo18UseDynamsoft(true);
              setDemo18ScanStatus("Switching to Dynamsoft scanner...");
            } else {
              // Dynamsoft also failed - show error screen immediately
              console.log('[Demo18] Dynamsoft timeout - showing error screen');
              setDemo18ShowTimeout(true);
            }
          }
        }, 1000);

        // Continuous scanning loop with stability detection
        const scanLoop = async () => {
          if (stopped || !demo18ScanningRef.current) return;

          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;

            if (w > 0 && h > 0) {
              // Define scan region (25% tall box - optimized for PDF417)
              const SCAN_REGION = {
                xMarginFrac: 0.05,
                yTopFrac: 0.375,
                yBottomFrac: 0.625
              };
              
              const rx = Math.floor(w * SCAN_REGION.xMarginFrac);
              const ry = Math.floor(h * SCAN_REGION.yTopFrac);
              const rw = Math.floor(w * (1 - 2 * SCAN_REGION.xMarginFrac));
              const rh = Math.floor(h * (SCAN_REGION.yBottomFrac - SCAN_REGION.yTopFrac));
              
              canvas.width = rw;
              canvas.height = rh;
              
              // Draw only the scan region
              ctx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
              
              // Continuously capture full frame for fallback on failure (throttled to ~2 captures per second)
              const currentTime = Date.now();
              if (currentTime - demo18LastFrameCaptureTimeRef.current >= 500) {
                demo18LastFrameCaptureTimeRef.current = currentTime;
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = w;
                tempCanvas.height = h;
                const tempCtx = tempCanvas.getContext('2d');
                if (tempCtx) {
                  tempCtx.drawImage(video, 0, 0, w, h);
                  setDemo18LastFrameImage(tempCanvas.toDataURL('image/jpeg', 0.7));
                }
              }
              
              // Check frame stability on EVERY frame
              const now = performance.now();
              
              try {
                const imgData = ctx.getImageData(0, 0, rw, rh);
                const stable = isFrameStable(imgData);
                
                if (!stable) {
                  demo18LastUnstableTimeRef.current = now;
                  setDemo18IsStable(false);
                } else if (now - demo18LastUnstableTimeRef.current > (SETTLE_DELAY_MS + STABLE_HOLD_MS)) {
                  setDemo18IsStable(true);
                }
              } catch {
                // ignore getImageData exceptions
              }

              // Check if scanning was stopped before attempting decode
              if (!stopped && demo18ScanningRef.current) {
                try {
                  let barcodeText: string | null = null;
                  let usedDecoder: 'ZXing' | 'Dynamsoft' = 'ZXing'; // Track which decoder was actually used
                  
                  // Log scan loop status every ~2 seconds
                  if (currentTime - demo18LastFrameCaptureTimeRef.current < 100) {
                    fetch('/api/log-debug', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        source: 'Demo18-ScanLoop-Status',
                        useDynamsoft: demo18UseDynamsoft,
                        hasRouter: !!demo18DynamsoftRouterRef.current,
                        hasZxing: !!zxingReader,
                        timestamp: new Date().toISOString()
                      })
                    }).catch(() => {});
                  }
                  
                  if (demo18UseDynamsoft && demo18DynamsoftRouterRef.current) {
                    // Use Dynamsoft to decode the canvas
                    usedDecoder = 'Dynamsoft';
                    try {
                      const blob = await new Promise<Blob>((resolve, reject) => {
                        canvas.toBlob((b) => {
                          if (b) resolve(b);
                          else reject(new Error('Failed to create blob from canvas'));
                        }, 'image/png');
                      });
                      
                      // Log decode attempt (throttled)
                      if (currentTime - demo18LastFrameCaptureTimeRef.current < 100) {
                        fetch('/api/log-debug', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            source: 'Demo18-Dynamsoft-Decode-Attempt',
                            blobSize: blob.size,
                            canvasWidth: canvas.width,
                            canvasHeight: canvas.height,
                            timestamp: new Date().toISOString()
                          })
                        }).catch(() => {});
                      }
                      
                      const captureResult = await demo18DynamsoftRouterRef.current.capture(blob, "ReadBarcodes_Balance");
                      
                      // Dynamsoft returns barcode data in decodedBarcodesResult.items or items array
                      const decodedResult = (captureResult as any).decodedBarcodesResult;
                      const barcodeItems = decodedResult?.items || (captureResult as any).items;
                      
                      // Log result (throttled)
                      if (currentTime - demo18LastFrameCaptureTimeRef.current < 100) {
                        fetch('/api/log-debug', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            source: 'Demo18-Dynamsoft-Decode-Result',
                            hasItems: !!barcodeItems,
                            itemCount: barcodeItems?.length || 0,
                            timestamp: new Date().toISOString()
                          })
                        }).catch(() => {});
                      }
                      
                      if (barcodeItems && barcodeItems.length > 0) {
                        barcodeText = barcodeItems[0].text;
                        console.log('[Demo18] Dynamsoft decoded:', barcodeText);
                        
                        // Log successful decode
                        fetch('/api/log-debug', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            source: 'Demo18-Dynamsoft-Decoded',
                            textLength: barcodeText?.length,
                            timestamp: new Date().toISOString()
                          })
                        }).catch(() => {});
                      }
                    } catch (dynErr: any) {
                      // Log Dynamsoft-specific errors (throttled)
                      if (currentTime - demo18LastFrameCaptureTimeRef.current < 100) {
                        fetch('/api/log-debug', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            source: 'Demo18-Dynamsoft-Decode-Error',
                            errorMessage: dynErr?.message || String(dynErr),
                            errorName: dynErr?.name,
                            timestamp: new Date().toISOString()
                          })
                        }).catch(() => {});
                      }
                      console.error('[Demo18] Dynamsoft decode error:', dynErr?.message || dynErr);
                    }
                  } else if (zxingReader) {
                    // Use ZXing to decode
                    usedDecoder = 'ZXing';
                    const dataUrl = canvas.toDataURL('image/png');
                    const result = await zxingReader.decodeFromImageUrl(dataUrl);
                    
                    if (result && result.getText) {
                      barcodeText = result.getText();
                      console.log('[Demo18] ZXing decoded:', barcodeText);
                    }
                  }

                  if (barcodeText) {
                    stopped = true;
                    demo18ScanningRef.current = false;
                    setDemo18ScanStatus("Barcode found!");
                    
                    // Clear countdown timer
                    if (demo18CountdownIntervalRef.current) {
                      clearInterval(demo18CountdownIntervalRef.current);
                      demo18CountdownIntervalRef.current = null;
                    }
                    
                    // CRITICAL: Capture full frame BEFORE stopping tracks
                    canvas.width = w;
                    canvas.height = h;
                    ctx.drawImage(video, 0, 0, w, h);
                    const imageDataUrl = canvas.toDataURL('image/jpeg');
                    setDemo18CapturedImage(imageDataUrl);
                    
                    // Stop camera stream - stopping the track automatically turns off torch
                    // DO NOT call applyConstraints here - it causes "setPhotoOptions failed" error
                    if (demo18StreamRef.current) {
                      demo18StreamRef.current.getTracks().forEach(t => t.stop());
                    }
                    demo18StreamRef.current = null;
                    demo18TrackRef.current = null;
                    setDemo18TorchOn(false);
                    setDemo18DecodedText(barcodeText);
                    
                    // Set decoder engine (use actual decoder used, not state) and parse data for success overlay
                    setDemo18DecoderEngine(usedDecoder);
                    const parsed = parsePDF417Fields(barcodeText);
                    setDemo18ParsedData(parsed);
                    
                    // Show success confirmation overlay - user must click OK to proceed
                    setDemo18ShowSuccess(true);
                    
                    return;
                  }
                } catch (e) {
                  // ZXing/Dynamsoft throws when no barcode found - continue scanning only if still active
                  if (!stopped && !demo18ScanningRef.current) return;
                }
              }
            }
          }

          // Continue scanning
          requestAnimationFrame(scanLoop);
        };

        scanLoop();

      } catch (error: any) {
        console.error('[Demo18] Scanning error:', error);
        const errMsg = error?.message || error?.toString() || 'Failed to start scanning';
        
        // Log error to backend for debugging
        fetch('/api/log-debug', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            tag: 'Demo18-Error',
            data: {
              errorMessage: errMsg,
              errorStack: error?.stack,
              errorName: error?.name,
              timestamp: new Date().toISOString()
            }
          })
        }).catch(() => {});
        
        setDemo18Error(errMsg);
      }
    };

    startScanning();

    return () => {
      stopped = true;
      demo18ScanningRef.current = false;
      
      // Stop stream tracks - this automatically turns off torch
      // DO NOT call applyConstraints - it causes "setPhotoOptions failed" error
      if (demo18StreamRef.current) {
        demo18StreamRef.current.getTracks().forEach(track => track.stop());
        demo18StreamRef.current = null;
      }
      demo18TrackRef.current = null;
      
      // Clear countdown timer
      if (demo18CountdownIntervalRef.current) {
        clearInterval(demo18CountdownIntervalRef.current);
        demo18CountdownIntervalRef.current = null;
      }
      
      setDemo18ScanStatus("Initializing camera...");
      setDemo18TorchOn(false);
      
      // Clean up animation frame
      if (demo18AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo18AnimationFrameRef.current);
        demo18AnimationFrameRef.current = null;
      }
      
      // Clean up Dynamsoft router if it was used
      if (demo18DynamsoftRouterRef.current) {
        try {
          demo18DynamsoftRouterRef.current.dispose();
          demo18DynamsoftRouterRef.current = null;
        } catch (e) {
          console.warn('[Demo18] Error disposing Dynamsoft router:', e);
        }
      }
      
      // NOTE: Do NOT reset demo18UseDynamsoft here - it would break the fallback flow
      // The flag should only be reset when the scanner is fully closed (showDemo18 = false)
    };
  }, [showDemo18, demo18ShowConstraintsDialog, demo18UseDynamsoft, toast]);

  // Demo 18 - Draw Overlay with Stability Detection
  useEffect(() => {
    if (!showDemo18 || demo18ShowResults) return;

    // Preload sample PDF417 image for guide overlay
    const sampleImg = new Image();
    sampleImg.src = samplePdf417Image;

    const drawGuideLines = () => {
      const canvas = demo18OverlayCanvasRef.current;
      const video = demo18VideoRef.current;
      
      if (!canvas || !video) return;
      
      // Set canvas size to match video display size
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      // Clear canvas
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      // Define scan region (25% tall box - optimized for PDF417)
      const SCAN_REGION = {
        xMarginFrac: 0.05,
        yTopFrac: 0.375,
        yBottomFrac: 0.625
      };
      
      const region = {
        x: canvas.width * SCAN_REGION.xMarginFrac,
        y: canvas.height * SCAN_REGION.yTopFrac,
        width: canvas.width * (1 - 2 * SCAN_REGION.xMarginFrac),
        height: canvas.height * (SCAN_REGION.yBottomFrac - SCAN_REGION.yTopFrac)
      };
      
      // Draw semi-transparent overlay outside scan region
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, canvas.width, region.y); // Top
      ctx.fillRect(0, region.y, region.x, region.height); // Left
      ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height); // Right
      ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height)); // Bottom
      
      // Draw sample PDF417 image - only during first scan (ZXing), fading out over countdown
      // Calculate fade: starts at 0.4 opacity when countdown=10 (or initial 0), fades to 0 when countdown=0
      // Use countdown || 10 so initial state (0 before countdown starts) shows full opacity
      const guideOpacity = !demo18UseDynamsoft ? Math.max(0, ((demo18Countdown || 10) / 10) * 0.4) : 0;
      
      // Show instruction box during first scan (with barcode image) OR during second scan (Dynamsoft)
      const showInstructionBox = guideOpacity > 0 || demo18UseDynamsoft;
      
      if (showInstructionBox) {
        const imgAspectRatio = sampleImg.complete && sampleImg.naturalWidth > 0 ? sampleImg.naturalWidth / sampleImg.naturalHeight : 3;
        const drawWidth = region.width;
        const drawHeight = drawWidth / imgAspectRatio;
        const drawY = region.y + (region.height - drawHeight) / 2; // Center vertically
        
        // Only draw barcode image during first scan (ZXing)
        if (guideOpacity > 0 && sampleImg.complete && sampleImg.naturalWidth > 0) {
          ctx.globalAlpha = guideOpacity;
          ctx.drawImage(sampleImg, region.x, drawY, drawWidth, drawHeight);
          ctx.globalAlpha = 1.0; // Reset for instruction box
        }
        
        // Draw instruction box above the guide region (no fade)
        // Different text for first scan vs second scan (Dynamsoft fallback)
        const instructionText = demo18UseDynamsoft 
          ? "Second scan - Increasing sensitivity" 
          : "Fit your barcode in the box below";
        ctx.font = 'bold 18px sans-serif';
        const textMetrics = ctx.measureText(instructionText);
        const boxPadding = 14;
        const boxWidth = textMetrics.width + boxPadding * 2;
        const boxHeight = 34;
        const boxX = (canvas.width - boxWidth) / 2;
        const boxY = region.y - 70;
        
        // Draw instruction box background (full opacity)
        ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
        ctx.beginPath();
        drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 6);
        ctx.fill();
        
        // Draw instruction box border (full opacity)
        ctx.strokeStyle = '#ff6600';
        ctx.lineWidth = 2;
        ctx.beginPath();
        drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 6);
        ctx.stroke();
        
        // Draw instruction text (full white)
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(instructionText, canvas.width / 2, boxY + boxHeight / 2);
        
        // Draw arrow from instruction box to orange scan box (only during first scan)
        if (!demo18UseDynamsoft) {
          const arrowStartX = canvas.width / 2;
          const arrowStartY = boxY + boxHeight;
          const arrowEndX = canvas.width / 2;
          const arrowEndY = region.y - 5;
          
          ctx.strokeStyle = '#ff6600';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(arrowStartX, arrowStartY);
          ctx.lineTo(arrowEndX, arrowEndY);
          ctx.stroke();
          
          // Draw arrowhead (full opacity)
          const arrowHeadSize = 8;
          ctx.fillStyle = '#ff6600';
          ctx.beginPath();
          ctx.moveTo(arrowEndX, arrowEndY);
          ctx.lineTo(arrowEndX - arrowHeadSize, arrowEndY - arrowHeadSize);
          ctx.lineTo(arrowEndX + arrowHeadSize, arrowEndY - arrowHeadSize);
          ctx.closePath();
          ctx.fill();
        }
      }
      
      // Color changes based on stability: green when stable, orange otherwise
      const boxColor = demo18IsStable ? '#00c800' : '#ff6600';
      
      // Draw scan region border
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(region.x, region.y, region.width, region.height);
      
      // Draw corner indicators
      const cornerLength = 25;
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      
      // Top-left corner
      ctx.beginPath();
      ctx.moveTo(region.x + cornerLength, region.y);
      ctx.lineTo(region.x, region.y);
      ctx.lineTo(region.x, region.y + cornerLength);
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
      
      // Continue animation loop
      if (showDemo18 && !demo18ShowResults) {
        demo18AnimationFrameRef.current = requestAnimationFrame(drawGuideLines);
      }
    };
    
    // Start drawing after a small delay to ensure video is ready
    const timer = setTimeout(() => {
      drawGuideLines();
    }, 100);
    
    return () => {
      clearTimeout(timer);
      if (demo18AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo18AnimationFrameRef.current);
        demo18AnimationFrameRef.current = null;
      }
    };
  }, [showDemo18, demo18ShowResults, demo18IsStable, demo18Countdown, demo18UseDynamsoft]);

  // Demo 19 - Handle Card Scan - Android (ocrII) with ImageCapture API for HIGH-RES photos
  useEffect(() => {
    if (!showDemo19 || demo19ShowConstraintsDialog) return;
    
    if (demo19CountdownIntervalRef.current) {
      clearInterval(demo19CountdownIntervalRef.current);
      demo19CountdownIntervalRef.current = null;
    }
    if (demo19AnimationFrameRef.current !== null) {
      cancelAnimationFrame(demo19AnimationFrameRef.current);
      demo19AnimationFrameRef.current = null;
    }
    
    let stopped = false;
    demo19ScanningRef.current = true;
    
    setDemo19DecodedText("");
    setDemo19CapturedImage("");
    setDemo19ShowResults(false);
    setDemo19OcrGatePassed(false);
    setDemo19Countdown(10);
    setDemo19IsStable(false);
    setDemo19ShowTimeout(false);
    setDemo19Error("");
    setDemo19ScanStatus("Initializing camera...");
    demo19LastSampleRef.current = null;
    demo19LastUnstableTimeRef.current = performance.now();

    const isAndroid = /Android/i.test(navigator.userAgent);

    const clamp = (value: number, min: number, max: number) => {
      if (typeof min === 'number' && value < min) return min;
      if (typeof max === 'number' && value > max) return max;
      return value;
    };

    const enhanceAndroidCamera = async (track: MediaStreamTrack) => {
      if (!track.getCapabilities || !track.applyConstraints) {
        console.log('[Demo19] Device does not support getCapabilities/applyConstraints');
        return;
      }

      const caps = track.getCapabilities() as any;
      const settings = track.getSettings ? track.getSettings() : {} as any;
      console.log('[Demo19] Android camera capabilities:', caps);
      console.log('[Demo19] Current settings before enhancement:', settings);

      const combinedConstraint: any = {};
      
      if (caps.focusMode && caps.focusMode.includes('continuous')) {
        combinedConstraint.focusMode = 'continuous';
        console.log('[Demo19] Setting focusMode: continuous');
      } else if (caps.focusMode && caps.focusMode.includes('auto')) {
        combinedConstraint.focusMode = 'auto';
        console.log('[Demo19] Fallback focusMode: auto');
      }
      
      if (caps.frameRate) {
        const targetFps = clamp(30, caps.frameRate.min ?? 1, caps.frameRate.max ?? 30);
        combinedConstraint.frameRate = targetFps;
        console.log('[Demo19] FrameRate clamped to:', targetFps, 'fps');
      }
      
      if (caps.sharpness && caps.sharpness.max) {
        combinedConstraint.sharpness = caps.sharpness.max;
        console.log('[Demo19] Sharpness set to max:', caps.sharpness.max);
      }
      
      console.log('[Demo19] No zoom applied - using native camera settings');
      
      if (Object.keys(combinedConstraint).length > 0) {
        try {
          await track.applyConstraints({ advanced: [combinedConstraint] } as any);
          console.log('[Demo19] Applied combined constraints:', combinedConstraint);
        } catch (e) {
          console.warn('[Demo19] Failed to apply combined constraints:', e);
          for (const [key, value] of Object.entries(combinedConstraint)) {
            try {
              await track.applyConstraints({ advanced: [{ [key]: value }] } as any);
              console.log('[Demo19] Applied individual constraint:', key, '=', value);
            } catch (individualError) {
              console.warn('[Demo19] Failed to apply constraint:', key, individualError);
            }
          }
        }
      }
      
      const finalSettings = track.getSettings ? track.getSettings() : {} as any;
      console.log('[Demo19] Final settings after enhancement:', finalSettings);
      setDemo19ScanStatus("Camera enhanced...");
    };

    const startScanning = async () => {
      try {
        setDemo19ScanStatus(isAndroid ? "Requesting camera access (Android)..." : "Requesting camera access...");
        
        let ocrIdVideoConstraints: MediaStreamConstraints = {
          audio: false,
          video: {
            width: { min: 1280, ideal: 1920, max: 3840 },
            height: { min: 720, ideal: 1080, max: 2160 },
            aspectRatio: { ideal: 1920 / 1080 },
            frameRate: { ideal: 30, max: 30 },
            facingMode: { ideal: "environment" }
          }
        };
        
        // Store database capabilities for use later (live getCapabilities() lies about focusMode)
        let storedDatabaseCaps: any = null;
        
        try {
          const cookies = document.cookie.split(';').reduce((acc, cookie) => {
            const [name, value] = cookie.trim().split('=');
            acc[name] = value;
            return acc;
          }, {} as Record<string, string>);
          
          if (cookies['pdf417Caps']) {
            const decoded = decodeURIComponent(cookies['pdf417Caps']);
            const { caps, settings, label } = JSON.parse(decoded);
            console.log('[Demo19] Using stored camera capabilities (from database):', caps);
            
            // CRITICAL: Store database capabilities for focus mode detection later
            // The database stores correct focusMode: ["manual", "single-shot", "continuous"]
            // but live getCapabilities() lies and only reports ["manual"]
            storedDatabaseCaps = caps;
            
            if (settings && settings.deviceId) {
              (ocrIdVideoConstraints.video as MediaTrackConstraints).deviceId = { ideal: settings.deviceId };
              console.log('[Demo19] Prefer camera:', label, '(deviceId:', settings.deviceId, ')');
            }
            
            if (caps.width && caps.width.max) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.width = { ideal: Math.min(caps.width.max, 1920), max: caps.width.max };
            }
            if (caps.height && caps.height.max) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.height = { ideal: Math.min(caps.height.max, 1080), max: caps.height.max };
            }
            if (caps.frameRate && caps.frameRate.max) {
              (ocrIdVideoConstraints.video as MediaTrackConstraints).frameRate = { ideal: Math.min(caps.frameRate.max, 30) };
            }
            
            if (Array.isArray(caps.focusMode) && caps.focusMode.includes('continuous')) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.advanced = (video.advanced || []);
              video.advanced.push({ focusMode: 'continuous' } as any);
            }
            
            if (caps.sharpness && caps.sharpness.max) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.advanced = (video.advanced || []);
              video.advanced.push({ sharpness: caps.sharpness.max } as any);
            }
            
            setDemo19ScanStatus("Using stored camera configuration...");
          }
        } catch (cookieError) {
          console.warn('[Demo19] Could not read camera cookies, using defaults:', cookieError);
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(ocrIdVideoConstraints);
        } catch (err) {
          console.warn('[Demo19] Failed with optimal constraints, using fallback:', err);
          const fallbackConstraints: MediaStreamConstraints = {
            audio: false,
            video: {
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              facingMode: { ideal: 'environment' }
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
        }

        demo19StreamRef.current = stream;
        const [track] = stream.getVideoTracks();
        demo19TrackRef.current = track;
        const settings = track.getSettings();
        
        // Store video stream dimensions for cropping calculations
        // IMPORTANT: Use track settings, not video element dimensions, for consistent cropping
        const videoW = settings.width || 0;
        const videoH = settings.height || 0;
        demo19VideoStreamDimsRef.current = { width: videoW, height: videoH };
        demo19VideoStreamAspectRef.current = videoH > 0 ? videoW / videoH : 0;
        
        console.log('[Demo19] Camera settings:', settings, 'stored video dims:', videoW, 'x', videoH, 'aspect:', demo19VideoStreamAspectRef.current?.toFixed(4));

        // Initialize ImageCapture API for high-resolution photo capture
        let imageCapture: ImageCapture | null = null;
        if ('ImageCapture' in window) {
          try {
            imageCapture = new ImageCapture(track);
            demo19ImageCaptureRef.current = imageCapture;
            
            // Check photo capabilities and store for cropping calculations
            const photoCaps = await imageCapture.getPhotoCapabilities();
            const photoMaxW = photoCaps.imageWidth?.max || 0;
            const photoMaxH = photoCaps.imageHeight?.max || 0;
            const photoAspect = photoMaxH > 0 ? photoMaxW / photoMaxH : 0;
            
            demo19PhotoCapsRef.current = {
              maxWidth: photoMaxW,
              maxHeight: photoMaxH,
              aspect: photoAspect
            };
            
            console.log('[Demo19] ImageCapture photo capabilities:', {
              imageWidth: photoCaps.imageWidth,
              imageHeight: photoCaps.imageHeight,
              photoAspect: photoAspect.toFixed(4),
              fillLightMode: photoCaps.fillLightMode
            });
            
            // Log aspect ratio comparison for this device
            const videoAspect = demo19VideoStreamAspectRef.current || 0;
            const aspectDiff = Math.abs(videoAspect - photoAspect);
            console.log('[Demo19] Aspect ratio comparison:', {
              videoStreamAspect: videoAspect.toFixed(4),
              photoCapAspect: photoAspect.toFixed(4),
              difference: aspectDiff.toFixed(4),
              cropNeeded: aspectDiff > 0.01 ? (videoAspect > photoAspect ? 'photo_top_bottom' : 'photo_sides') : 'none'
            });
            
            // Send to server for device configuration storage
            fetch('/api/log-debug', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                source: 'DEMO19_ASPECT_DISCOVERY',
                videoStream: { width: videoW, height: videoH, aspect: videoAspect },
                photoCaps: { maxWidth: photoMaxW, maxHeight: photoMaxH, aspect: photoAspect },
                aspectDifference: aspectDiff,
                cropDirection: aspectDiff > 0.01 ? (videoAspect > photoAspect ? 'photo_top_bottom' : 'photo_sides') : 'none'
              })
            }).catch(() => {});
            
            setDemo19ScanStatus("ImageCapture API ready - High-res mode enabled!");
          } catch (icError) {
            console.warn('[Demo19] ImageCapture not available:', icError);
            imageCapture = null;
          }
        } else {
          console.log('[Demo19] ImageCapture API not supported by browser');
        }
        
        if (isAndroid) {
          await enhanceAndroidCamera(track);
        }

        if (!demo19VideoRef.current || !demo19CanvasRef.current) {
          throw new Error('Video or canvas element not ready');
        }

        const video = demo19VideoRef.current;
        const canvas = demo19CanvasRef.current;
        
        video.srcObject = stream;
        await video.play();
        
        // Enable torch (flashlight) AFTER video plays - more reliable on mobile
        // CRITICAL: Include focusMode when applying ANY constraint to prevent reset
        let activeFocusMode: string | null = null;
        let manualFocusDistance: number | null = null;
        let focusDistanceRange: { min: number; max: number; step: number } | null = null;
        try {
          const liveCapabilities = track.getCapabilities() as any;
          const liveSettings = track.getSettings() as any;
          const hasTorch = liveCapabilities?.torch === true || storedDatabaseCaps?.torch === true;
          
          // CRITICAL: Prioritize DATABASE-STORED capabilities over LIVE getCapabilities()!
          // Live Chrome/Android getCapabilities() LIES about focusMode (reports ["manual"] only)
          // but the DATABASE stores the CORRECT value: ["manual", "single-shot", "continuous"]
          // The database was populated when the camera stream was first opened with correct values.
          //
          // Priority order:
          // 1. DATABASE capabilities (storedDatabaseCaps.focusMode) - most reliable
          // 2. Live getSettings().focusMode - what camera is CURRENTLY using
          // 3. Live getCapabilities().focusMode - LAST RESORT, often lies
          
          const databaseFocusModes = Array.isArray(storedDatabaseCaps?.focusMode) ? storedDatabaseCaps.focusMode : [];
          const settingsFocusMode = liveSettings?.focusMode; // What the camera is CURRENTLY using
          const liveFocusModes = liveCapabilities?.focusMode || []; // Often lies!
          
          console.log('[Demo19] Focus mode detection (3-tier priority):', {
            databaseFocusModes,      // Priority 1: Most reliable
            settingsFocusMode,       // Priority 2: Current state
            liveFocusModes,          // Priority 3: Often lies
            hasDatabaseCaps: !!storedDatabaseCaps
          });
          
          // Priority 1: Trust DATABASE-stored capabilities first (most reliable)
          if (databaseFocusModes.includes('continuous')) {
            activeFocusMode = 'continuous';
            console.log('[Demo19] Using DATABASE focusMode: continuous');
          } else if (databaseFocusModes.includes('auto')) {
            activeFocusMode = 'auto';
            console.log('[Demo19] Using DATABASE focusMode: auto');
          }
          // Priority 2: Fall back to current settings
          else if (settingsFocusMode === 'continuous' || settingsFocusMode === 'auto') {
            activeFocusMode = settingsFocusMode;
            console.log('[Demo19] Using SETTINGS focusMode (current):', activeFocusMode);
          }
          // Priority 3: Last resort - live capabilities (often lies)
          else if (liveFocusModes.includes('continuous')) {
            activeFocusMode = 'continuous';
            console.log('[Demo19] Using LIVE capabilities continuous focusMode');
          } else if (liveFocusModes.includes('auto')) {
            activeFocusMode = 'auto';
            console.log('[Demo19] Using LIVE capabilities auto focusMode');
          }
          // Priority 4: Manual focus only if nothing else available
          else {
            const focusDistanceCaps = storedDatabaseCaps?.focusDistance || liveCapabilities?.focusDistance;
            if ((databaseFocusModes.includes('manual') || liveFocusModes.includes('manual')) && focusDistanceCaps) {
              activeFocusMode = 'manual';
              focusDistanceRange = {
                min: focusDistanceCaps.min ?? 0,
                max: focusDistanceCaps.max ?? 1,
                step: focusDistanceCaps.step ?? 0.01
              };
              manualFocusDistance = focusDistanceRange.min + (focusDistanceRange.max - focusDistanceRange.min) * 0.5;
              console.log('[Demo19] Fallback to MANUAL focus - setting focusDistance:', manualFocusDistance);
            }
          }
          
          console.log('[Demo19] Torch/focus check result:', { 
            hasTorch, 
            activeFocusMode, 
            manualFocusDistance,
            focusModeSource: databaseFocusModes.length > 0 ? 'database' : (settingsFocusMode ? 'settings' : 'live')
          });
          
          // Log to server for debugging
          fetch('/api/log-debug', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              source: 'DEMO19_TORCH_CHECK',
              hasTorch,
              activeFocusMode,
              focusModeSource: databaseFocusModes.length > 0 ? 'database' : (settingsFocusMode ? 'settings' : 'live'),
              databaseFocusModes,
              settingsFocusMode,
              liveFocusModes,
              storedDatabaseCaps,
              liveCapabilities,
              liveSettings
            })
          }).catch(() => {});
          
          // Build constraint that includes BOTH torch AND focusMode/focusDistance
          const torchConstraint: any = { torch: true };
          if (activeFocusMode) {
            torchConstraint.focusMode = activeFocusMode;
            // For manual focus, also set the optimal focusDistance
            if (activeFocusMode === 'manual' && manualFocusDistance !== null) {
              torchConstraint.focusDistance = manualFocusDistance;
            }
          }
          
          if (hasTorch) {
            console.log('[Demo19] Enabling torch with focusMode:', torchConstraint);
            await track.applyConstraints({
              advanced: [torchConstraint]
            });
            setDemo19TorchOn(true);
            console.log('[Demo19] Torch enabled successfully (with focusMode preserved)');
          } else {
            console.log('[Demo19] Torch not supported - trying direct constraint anyway...');
            // Try anyway - some devices don't report capability but still support it
            try {
              await track.applyConstraints({
                advanced: [torchConstraint]
              });
              setDemo19TorchOn(true);
              console.log('[Demo19] Torch enabled (capability unreported, focusMode preserved)');
            } catch (e) {
              console.log('[Demo19] Torch truly not supported');
              // Still apply focusMode even if torch fails
              if (activeFocusMode) {
                try {
                  await track.applyConstraints({
                    advanced: [{ focusMode: activeFocusMode } as any]
                  });
                  console.log('[Demo19] FocusMode reapplied after torch failure');
                } catch (fe) {
                  console.warn('[Demo19] FocusMode reapplication failed:', fe);
                }
              }
            }
          }
        } catch (torchError) {
          console.warn('[Demo19] Could not enable torch:', torchError);
        }
        
        // Store focus settings for use in scan loop
        const focusModeToMaintain = activeFocusMode;
        const focusDistanceToMaintain = manualFocusDistance;
        const focusRangeForSweep = focusDistanceRange;
        
        setDemo19ScanStatus(imageCapture 
          ? "Scanning OCR (High-res capture ready)..." 
          : (isAndroid ? "Scanning OCR (Android - no ImageCapture)..." : "Scanning for ID text..."));

        const ctx = canvas.getContext('2d');
        
        if (!ctx) {
          throw new Error('Could not get canvas context');
        }
        
        const STABLE_THRESHOLD = 5;
        const SETTLE_DELAY_MS = 500;
        const STABLE_HOLD_MS = 500;
        
        let ocrInProgress = false;
        
        const isFrameStable = (imageData: ImageData): boolean => {
          const data = imageData.data;
          const step = 16;
          const count = Math.floor(data.length / (4 * step));
          
          if (!demo19LastSampleRef.current || demo19LastSampleRef.current.length !== count) {
            demo19LastSampleRef.current = new Float32Array(count);
            let idx = 0;
            for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
              demo19LastSampleRef.current[idx] =
                0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            }
            return false;
          }
          
          let diff = 0;
          let idx = 0;
          for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
            const gray =
              0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            diff += Math.abs(gray - demo19LastSampleRef.current[idx]);
            demo19LastSampleRef.current[idx] = gray;
          }
          
          return (diff / count) < STABLE_THRESHOLD;
        };
        
        let countdownValue = 10;
        setDemo19Countdown(10);
        demo19CountdownIntervalRef.current = setInterval(() => {
          if (!demo19ScanningRef.current) {
            if (demo19CountdownIntervalRef.current) {
              clearInterval(demo19CountdownIntervalRef.current);
              demo19CountdownIntervalRef.current = null;
            }
            return;
          }
          
          countdownValue--;
          setDemo19Countdown(countdownValue);
          console.log('[Demo19] Countdown:', countdownValue);
          
          if (countdownValue === 0) {
            if (demo19CountdownIntervalRef.current) {
              clearInterval(demo19CountdownIntervalRef.current);
              demo19CountdownIntervalRef.current = null;
            }
            
            stopped = true;
            demo19ScanningRef.current = false;
            
            if (demo19StreamRef.current) {
              demo19StreamRef.current.getTracks().forEach(t => t.stop());
              demo19StreamRef.current = null;
            }
            
            setDemo19ShowTimeout(true);
            
            setTimeout(() => {
              setShowDemo19(false);
            }, 2000);
          }
        }, 1000);

        let frameCount = 0;
        let lastTorchRefresh = 0;
        let lastFocusRefresh = 0;
        
        // Helper to keep torch AND focusMode on during scan
        const refreshTorchAndFocus = async () => {
          try {
            const currentTrack = demo19StreamRef.current?.getVideoTracks()[0];
            if (currentTrack && currentTrack.readyState === 'live') {
              // CRITICAL: Always include focusMode when applying constraints
              const refreshConstraint: any = { torch: true };
              if (focusModeToMaintain) {
                refreshConstraint.focusMode = focusModeToMaintain;
                // For manual focus, also include focusDistance
                if (focusModeToMaintain === 'manual' && focusDistanceToMaintain !== null) {
                  refreshConstraint.focusDistance = focusDistanceToMaintain;
                }
              }
              await currentTrack.applyConstraints({
                advanced: [refreshConstraint]
              });
            }
          } catch (e) {
            // Ignore torch errors during refresh
          }
        };
        
        // For manual focus: sweep through focus distances to find best focus
        let focusSweepIndex = 0;
        const focusSweepSteps = 5; // Number of focus positions to try
        
        // Helper to refresh focus - handles both continuous and manual modes
        const refreshFocusOnly = async () => {
          if (!focusModeToMaintain) return;
          try {
            const currentTrack = demo19StreamRef.current?.getVideoTracks()[0];
            if (currentTrack && currentTrack.readyState === 'live') {
              if (focusModeToMaintain === 'manual' && focusRangeForSweep) {
                // MANUAL FOCUS: Sweep through focus distances to simulate autofocus
                // This cycles through different focus positions to find the sharpest
                const range = focusRangeForSweep.max - focusRangeForSweep.min;
                // Focus on near-to-mid range (0.3 to 0.7 of range) for document scanning
                const sweepStart = focusRangeForSweep.min + range * 0.3;
                const sweepEnd = focusRangeForSweep.min + range * 0.7;
                const sweepRange = sweepEnd - sweepStart;
                const sweepDistance = sweepStart + (sweepRange * focusSweepIndex / focusSweepSteps);
                
                focusSweepIndex = (focusSweepIndex + 1) % (focusSweepSteps + 1);
                
                await currentTrack.applyConstraints({
                  advanced: [{ focusMode: 'manual', focusDistance: sweepDistance } as any]
                });
                console.log('[Demo19] Manual focus sweep:', sweepDistance.toFixed(3), 'step:', focusSweepIndex);
              } else {
                // Continuous or auto focus mode
                await currentTrack.applyConstraints({
                  advanced: [{ focusMode: focusModeToMaintain } as any]
                });
                console.log('[Demo19] Focus refreshed:', focusModeToMaintain);
              }
            }
          } catch (e) {
            // Ignore focus errors during refresh
          }
        };
        
        const scanLoop = async () => {
          if (stopped || !demo19ScanningRef.current) return;
          
          frameCount++;
          
          // Refresh torch AND focus every 60 frames (~2 seconds at 30fps)
          if (frameCount - lastTorchRefresh >= 60) {
            lastTorchRefresh = frameCount;
            refreshTorchAndFocus();
          }
          
          // CRITICAL: Refresh focus more frequently (every 30 frames, ~1 second)
          // This helps maintain continuous autofocus on Android
          if (isAndroid && frameCount - lastFocusRefresh >= 30) {
            lastFocusRefresh = frameCount;
            refreshFocusOnly();
          }

          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            
            if (frameCount % 60 === 0) {
              console.log('[Demo19] Frame', frameCount, 'video:', w, 'x', h, 'ocrInProgress:', ocrInProgress, 'hasImageCapture:', !!imageCapture);
            }

            if (w > 0 && h > 0) {
              const SCAN_REGION = {
                xMarginFrac: 0.15,
                yTopFrac: 0.35,
                yBottomFrac: 0.6024
              };
              
              const rx = Math.floor(w * SCAN_REGION.xMarginFrac);
              const ry = Math.floor(h * SCAN_REGION.yTopFrac);
              const rw = Math.floor(w * (1 - 2 * SCAN_REGION.xMarginFrac));
              const rh = Math.floor(h * (SCAN_REGION.yBottomFrac - SCAN_REGION.yTopFrac));
              
              canvas.width = rw;
              canvas.height = rh;
              
              ctx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
              
              const now = performance.now();
              
              try {
                const imgData = ctx.getImageData(0, 0, rw, rh);
                const stable = isFrameStable(imgData);
                
                if (!stable) {
                  demo19LastUnstableTimeRef.current = now;
                  setDemo19IsStable(false);
                } else if (now - demo19LastUnstableTimeRef.current > (SETTLE_DELAY_MS + STABLE_HOLD_MS)) {
                  setDemo19IsStable(true);
                }
              } catch {
                // ignore getImageData exceptions
              }

              if (!stopped && demo19ScanningRef.current && !ocrInProgress) {
                if (Math.random() < 0.03) {
                  console.log('[Demo19] Scanning... (ImageCapture:', !!imageCapture, ')');
                }
                
                {
                  console.log('[Demo19] Starting OCR quality check...');
                  ocrInProgress = true;
                  setDemo19ScanStatus("Checking image quality...");
                  
                  try {
                    const snippetDataUrl = canvas.toDataURL('image/jpeg', 0.8);
                    
                    console.log('[Demo19] Step 1: OCR on small snippet for quality check');
                    
                    const snippetResponse = await fetch("/api/ocr/id", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ 
                        imageDataUrl: snippetDataUrl,
                        isBarcodeFallback: false
                      }),
                    });
                    
                    if (snippetResponse.ok) {
                      const snippetData = await snippetResponse.json();
                      const snippetText = snippetData.text || "";
                      
                      const isErrorResponse = snippetText.toLowerCase().includes("sorry") ||
                                              snippetText.toLowerCase().includes("cannot") ||
                                              snippetText.toLowerCase().includes("unable") ||
                                              snippetText.toLowerCase().includes("no text");
                      
                      const lowerText = snippetText.toLowerCase();
                      const hasIdFields = lowerText.includes("name") || 
                                          lowerText.includes("dob") || 
                                          lowerText.includes("date") ||
                                          lowerText.includes("address") ||
                                          lowerText.includes("license") ||
                                          lowerText.includes("driver") ||
                                          lowerText.includes("type") ||
                                          lowerText.includes("sex") ||
                                          lowerText.includes("height") ||
                                          lowerText.includes("weight") ||
                                          lowerText.includes("eyes") ||
                                          lowerText.includes("exp") ||
                                          lowerText.includes("iss") ||
                                          lowerText.includes("class");
                      
                      const hasIdData = snippetText.length > 10 && !isErrorResponse && hasIdFields;
                      
                      console.log('[Demo19] Quality check - length:', snippetText.length, 
                                  'isError:', isErrorResponse, 'hasIdFields:', hasIdFields, 
                                  'PASS:', hasIdData);
                      
                      if (isErrorResponse) {
                        setDemo19ScanStatus(`OCR Gate: API error response`);
                      } else if (!hasIdFields) {
                        setDemo19ScanStatus(`OCR Gate: No ID fields found (${snippetText.length} chars)`);
                      }
                      
                      if (hasIdData) {
                        console.log('[Demo19] Quality gate PASSED - now capturing HIGH-RES image!');
                        
                        // IMMEDIATELY stop countdown timer
                        if (demo19CountdownIntervalRef.current) {
                          clearInterval(demo19CountdownIntervalRef.current);
                          demo19CountdownIntervalRef.current = null;
                        }
                        setDemo19Countdown(0);
                        
                        // Try to use ImageCapture API for HIGH-RESOLUTION photo
                        let highResImageDataUrl = '';
                        
                        if (imageCapture && demo19TrackRef.current?.readyState === 'live') {
                          try {
                            setDemo19ScanStatus("Capturing high-resolution photo...");
                            console.log('[Demo19] Using ImageCapture.takePhoto() for full sensor resolution');
                            
                            // Try to use flash during photo capture
                            let photoSettings: any = {};
                            try {
                              const photoCaps = await imageCapture.getPhotoCapabilities();
                              if (photoCaps.fillLightMode && photoCaps.fillLightMode.includes('flash')) {
                                photoSettings.fillLightMode = 'flash';
                                console.log('[Demo19] Using flash for photo capture');
                              }
                            } catch (e) {
                              console.log('[Demo19] Could not get photo capabilities for flash');
                            }
                            
                            const photoBlob = await imageCapture.takePhoto(photoSettings);
                            console.log('[Demo19] Photo captured! Blob size:', photoBlob.size, 'type:', photoBlob.type);
                            
                            // Load the photo into an Image element to crop it
                            const photoImg = await new Promise<HTMLImageElement>((resolve, reject) => {
                              const img = new Image();
                              img.onload = () => resolve(img);
                              img.onerror = reject;
                              img.src = URL.createObjectURL(photoBlob);
                            });
                            
                            console.log('[Demo19] Photo loaded - full size:', photoImg.width, 'x', photoImg.height);
                            
                            // Get the video element's displayed dimensions
                            const displayWidth = video.clientWidth;
                            const displayHeight = video.clientHeight;
                            const displayAspect = displayWidth / displayHeight;
                            
                            // Get the video's actual stream dimensions - USE STORED VALUES for consistency
                            // video.videoWidth/videoHeight can report different values than track settings!
                            const storedDims = demo19VideoStreamDimsRef.current;
                            const videoStreamWidth = storedDims?.width || video.videoWidth;
                            const videoStreamHeight = storedDims?.height || video.videoHeight;
                            const videoStreamAspect = videoStreamWidth / videoStreamHeight;
                            
                            console.log('[Demo19] Cropping dimensions - stored:', storedDims, 
                                        'video element:', video.videoWidth, 'x', video.videoHeight,
                                        'using:', videoStreamWidth, 'x', videoStreamHeight);
                            
                            // Get the photo's dimensions
                            const photoWidth = photoImg.width;
                            const photoHeight = photoImg.height;
                            const photoAspect = photoWidth / photoHeight;
                            
                            console.log('[Demo19] DIMENSIONS DEBUG:');
                            console.log('[Demo19] - Display (element):', displayWidth, 'x', displayHeight, 'aspect:', displayAspect.toFixed(4));
                            console.log('[Demo19] - Video stream:', videoStreamWidth, 'x', videoStreamHeight, 'aspect:', videoStreamAspect.toFixed(4));
                            console.log('[Demo19] - Photo captured:', photoWidth, 'x', photoHeight, 'aspect:', photoAspect.toFixed(4));
                            
                            // =====================================================================
                            // CROPPING ALGORITHM v5: Crop to GUIDE BOX, not full display
                            // =====================================================================
                            // The guide box is defined as:
                            //   xMarginFrac = 0.01 (1% margin on each side)
                            //   regionWidth = displayWidth * 0.98
                            //   regionHeight = regionWidth * 0.618 (golden ratio)
                            //   regionX = displayWidth * 0.01
                            //   regionY = (displayHeight - regionHeight) / 2 (vertically centered)
                            //
                            // Step 1: Calculate guide box in display coordinates
                            // Step 2: Account for object-fit:cover (video -> display mapping)
                            // Step 3: Map guide box from video coordinates to photo coordinates
                            // Step 4: Crop the photo to the guide box region
                            // =====================================================================
                            
                            // Step 1: Guide box in display coordinates (matching the overlay canvas)
                            const guideXMarginFrac = 0.01;
                            const guideWidthDisplay = displayWidth * (1 - 2 * guideXMarginFrac);
                            const guideHeightDisplay = guideWidthDisplay * 0.618;
                            const guideXDisplay = displayWidth * guideXMarginFrac;
                            const guideYDisplay = (displayHeight - guideHeightDisplay) / 2;
                            
                            console.log('[Demo19] GUIDE BOX (display coords):');
                            console.log('[Demo19]   x=' + guideXDisplay.toFixed(1) + ', y=' + guideYDisplay.toFixed(1));
                            console.log('[Demo19]   w=' + guideWidthDisplay.toFixed(1) + ', h=' + guideHeightDisplay.toFixed(1));
                            console.log('[Demo19]   aspect=' + (guideWidthDisplay / guideHeightDisplay).toFixed(4) + ' (should be ~1.618)');
                            
                            // Step 2: Account for object-fit:cover
                            // The video element uses object-fit:cover, which scales the video to fill
                            // the display while maintaining aspect ratio, cropping overflow.
                            //
                            // If videoAspect > displayAspect: video is wider, sides are cropped
                            // If videoAspect < displayAspect: video is taller, top/bottom are cropped
                            
                            let visibleVideoX: number, visibleVideoY: number;
                            let visibleVideoW: number, visibleVideoH: number;
                            let scaleVideoToDisplay: number;
                            
                            if (videoStreamAspect > displayAspect) {
                              // Video is wider than display - sides are cropped
                              // The display shows the full height of the video, centered horizontally
                              visibleVideoH = videoStreamHeight;
                              visibleVideoW = videoStreamHeight * displayAspect;
                              visibleVideoX = (videoStreamWidth - visibleVideoW) / 2;
                              visibleVideoY = 0;
                              scaleVideoToDisplay = displayHeight / videoStreamHeight;
                              console.log('[Demo19] Video WIDER than display - sides cropped');
                            } else {
                              // Video is taller than display - top/bottom are cropped
                              // The display shows the full width of the video, centered vertically
                              visibleVideoW = videoStreamWidth;
                              visibleVideoH = videoStreamWidth / displayAspect;
                              visibleVideoX = 0;
                              visibleVideoY = (videoStreamHeight - visibleVideoH) / 2;
                              scaleVideoToDisplay = displayWidth / videoStreamWidth;
                              console.log('[Demo19] Video TALLER than display - top/bottom cropped');
                            }
                            
                            console.log('[Demo19] VISIBLE VIDEO REGION:');
                            console.log('[Demo19]   x=' + visibleVideoX.toFixed(1) + ', y=' + visibleVideoY.toFixed(1));
                            console.log('[Demo19]   w=' + visibleVideoW.toFixed(1) + ', h=' + visibleVideoH.toFixed(1));
                            console.log('[Demo19]   scale=' + scaleVideoToDisplay.toFixed(4));
                            
                            // Step 2b: Map guide box from display coordinates to video coordinates
                            // displayCoord = (videoCoord - visibleVideoOffset) * scale
                            // So: videoCoord = (displayCoord / scale) + visibleVideoOffset
                            const guideXVideo = (guideXDisplay / scaleVideoToDisplay) + visibleVideoX;
                            const guideYVideo = (guideYDisplay / scaleVideoToDisplay) + visibleVideoY;
                            const guideWidthVideo = guideWidthDisplay / scaleVideoToDisplay;
                            const guideHeightVideo = guideHeightDisplay / scaleVideoToDisplay;
                            
                            console.log('[Demo19] GUIDE BOX (video coords):');
                            console.log('[Demo19]   x=' + guideXVideo.toFixed(1) + ', y=' + guideYVideo.toFixed(1));
                            console.log('[Demo19]   w=' + guideWidthVideo.toFixed(1) + ', h=' + guideHeightVideo.toFixed(1));
                            
                            // Step 3: Map guide box from video coordinates to photo coordinates
                            // The photo and video may have different aspect ratios and resolutions.
                            // We assume they share the same field of view (FOV) in one dimension.
                            //
                            // Strategy: Scale video coords to photo coords proportionally
                            // If photo is wider than video (in aspect ratio), photo shows more horizontally
                            // If photo is narrower than video, photo shows less horizontally
                            
                            let scaleVideoToPhoto: number;
                            let photoOffsetX: number, photoOffsetY: number;
                            
                            if (photoAspect > videoStreamAspect) {
                              // Photo is wider than video - photo shows more on sides
                              // Match vertical FOV: scale by height ratio
                              scaleVideoToPhoto = photoHeight / videoStreamHeight;
                              photoOffsetX = (photoWidth - videoStreamWidth * scaleVideoToPhoto) / 2;
                              photoOffsetY = 0;
                              console.log('[Demo19] Photo WIDER than video - matching vertical FOV');
                            } else {
                              // Photo is narrower than video - photo shows more on top/bottom
                              // Match horizontal FOV: scale by width ratio
                              scaleVideoToPhoto = photoWidth / videoStreamWidth;
                              photoOffsetX = 0;
                              photoOffsetY = (photoHeight - videoStreamHeight * scaleVideoToPhoto) / 2;
                              console.log('[Demo19] Photo NARROWER than video - matching horizontal FOV');
                            }
                            
                            console.log('[Demo19] VIDEO->PHOTO MAPPING:');
                            console.log('[Demo19]   scale=' + scaleVideoToPhoto.toFixed(4));
                            console.log('[Demo19]   offset=(' + photoOffsetX.toFixed(1) + ', ' + photoOffsetY.toFixed(1) + ')');
                            
                            // Map guide box from video to photo coordinates
                            let cropX = Math.floor(guideXVideo * scaleVideoToPhoto + photoOffsetX);
                            let cropY = Math.floor(guideYVideo * scaleVideoToPhoto + photoOffsetY);
                            let cropW = Math.floor(guideWidthVideo * scaleVideoToPhoto);
                            let cropH = Math.floor(guideHeightVideo * scaleVideoToPhoto);
                            
                            console.log('[Demo19] GUIDE BOX (photo coords - initial):');
                            console.log('[Demo19]   x=' + cropX + ', y=' + cropY + ', w=' + cropW + ', h=' + cropH);
                            
                            // Ensure crop stays within photo bounds
                            cropX = Math.max(0, Math.min(cropX, photoWidth - 1));
                            cropY = Math.max(0, Math.min(cropY, photoHeight - 1));
                            cropW = Math.min(cropW, photoWidth - cropX);
                            cropH = Math.min(cropH, photoHeight - cropY);
                            
                            const croppedAspect = cropW / cropH;
                            const expectedAspect = 1 / 0.618; // Golden ratio ~1.618
                            
                            console.log('[Demo19] CROP v5 FINAL:');
                            console.log('[Demo19]   photo=' + photoWidth + 'x' + photoHeight);
                            console.log('[Demo19]   crop: x=' + cropX + ', y=' + cropY + ', w=' + cropW + ', h=' + cropH);
                            console.log('[Demo19]   cropAspect=' + croppedAspect.toFixed(4) + 
                                        ' expectedAspect=' + expectedAspect.toFixed(4) + 
                                        ' MATCH=' + (Math.abs(croppedAspect - expectedAspect) < 0.1 ? 'YES' : 'NO'));
                            
                            // Send diagnostic data to server for debugging
                            try {
                              fetch('/api/log-debug', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  source: 'DEMO19_CAPTURE',
                                  algorithm: 'guide-box-crop-v5',
                                  display: { width: displayWidth, height: displayHeight, aspect: displayAspect },
                                  videoStream: { width: videoStreamWidth, height: videoStreamHeight, aspect: videoStreamAspect },
                                  photo: { width: photoWidth, height: photoHeight, aspect: photoAspect },
                                  guideBoxDisplay: { x: guideXDisplay, y: guideYDisplay, w: guideWidthDisplay, h: guideHeightDisplay },
                                  guideBoxVideo: { x: guideXVideo, y: guideYVideo, w: guideWidthVideo, h: guideHeightVideo },
                                  visibleVideoRegion: { x: visibleVideoX, y: visibleVideoY, w: visibleVideoW, h: visibleVideoH },
                                  videoToPhotoScale: scaleVideoToPhoto,
                                  photoOffset: { x: photoOffsetX, y: photoOffsetY },
                                  finalCrop: { x: cropX, y: cropY, w: cropW, h: cropH, resultAspect: croppedAspect },
                                  expectedAspect: expectedAspect,
                                  cropMatchesGuideBox: Math.abs(croppedAspect - expectedAspect) < 0.1
                                })
                              }).catch(() => {});
                            } catch (e) {}
                            
                            // Create a canvas to draw the cropped image
                            const cropCanvas = document.createElement('canvas');
                            cropCanvas.width = cropW;
                            cropCanvas.height = cropH;
                            const cropCtx = cropCanvas.getContext('2d');
                            
                            if (cropCtx) {
                              console.log('[Demo19] Drawing cropped image to canvas...');
                              console.log('[Demo19] Canvas size:', cropCanvas.width, 'x', cropCanvas.height);
                              console.log('[Demo19] drawImage params: src=', cropX, cropY, cropW, cropH, 'dst=', 0, 0, cropW, cropH);
                              
                              cropCtx.drawImage(photoImg, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
                              highResImageDataUrl = cropCanvas.toDataURL('image/jpeg', 0.95);
                              
                              console.log('[Demo19] Cropped image data URL length:', highResImageDataUrl.length);
                              console.log('[Demo19] Data URL preview:', highResImageDataUrl.substring(0, 50));
                              
                              // Log to server for debugging
                              fetch('/api/log-debug', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  source: 'DEMO19_CROP_RESULT',
                                  canvasSize: { width: cropCanvas.width, height: cropCanvas.height },
                                  dataUrlLength: highResImageDataUrl.length,
                                  expectedCrop: { x: cropX, y: cropY, w: cropW, h: cropH },
                                  originalPhoto: { width: photoWidth, height: photoHeight }
                                })
                              }).catch(() => {});
                              
                              // VERIFY the data URL actually contains the cropped image
                              const verifyImg = new Image();
                              verifyImg.onload = () => {
                                console.log('[Demo19] VERIFY: Data URL image dimensions:', verifyImg.width, 'x', verifyImg.height);
                                const verifyAspect = verifyImg.width / verifyImg.height;
                                fetch('/api/log-debug', {
                                  method: 'POST',
                                  headers: { 'Content-Type': 'application/json' },
                                  body: JSON.stringify({
                                    source: 'DEMO19_VERIFY_DATAURL',
                                    verifiedDimensions: { width: verifyImg.width, height: verifyImg.height },
                                    verifiedAspect: verifyAspect,
                                    expectedDimensions: { width: cropW, height: cropH },
                                    expectedAspect: expectedAspect,
                                    match: verifyImg.width === cropW && verifyImg.height === cropH,
                                    aspectMatch: Math.abs(verifyAspect - expectedAspect) < 0.1
                                  })
                                }).catch(() => {});
                                
                                const isLandscape = verifyImg.width > verifyImg.height;
                                alert(`CROP v5 - GUIDE BOX:\nPhoto: ${photoWidth}x${photoHeight}\nCrop: ${verifyImg.width}x${verifyImg.height}\nAspect: ${verifyAspect.toFixed(3)} (expected ~1.618)\nOrientation: ${isLandscape ? 'LANDSCAPE ✓' : 'PORTRAIT ✗'}`);
                              };
                              verifyImg.src = highResImageDataUrl;
                            } else {
                              console.error('[Demo19] Failed to get canvas context!');
                            }
                            
                            // Clean up the object URL
                            URL.revokeObjectURL(photoImg.src);
                            
                            setDemo19ScanStatus("High-res photo captured and cropped!");
                          } catch (photoError) {
                            console.warn('[Demo19] ImageCapture.takePhoto() failed, falling back to canvas:', photoError);
                            // Fall back to canvas capture
                          }
                        }
                        
                        // Fallback: if ImageCapture failed or not available, use canvas
                        if (!highResImageDataUrl) {
                          console.log('[Demo19] Using canvas fallback for image capture');
                          const freezeCanvas = document.createElement('canvas');
                          freezeCanvas.width = rw;
                          freezeCanvas.height = rh;
                          const freezeCtx = freezeCanvas.getContext('2d');
                          if (freezeCtx) {
                            freezeCtx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
                          }
                          highResImageDataUrl = freezeCanvas.toDataURL('image/jpeg', 0.95);
                          setDemo19ScanStatus("Canvas capture complete");
                        }
                        
                        // LOG: What are we about to set?
                        console.log('[Demo19] About to setDemo19CapturedImage - data URL length:', highResImageDataUrl.length);
                        
                        // Create temp image to verify dimensions BEFORE setting state
                        const preSetVerify = new Image();
                        preSetVerify.onload = () => {
                          console.log('[Demo19] PRE-SET VERIFY: image dimensions:', preSetVerify.width, 'x', preSetVerify.height);
                          fetch('/api/log-debug', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              source: 'DEMO19_PRE_SET_VERIFY',
                              dimensions: { width: preSetVerify.width, height: preSetVerify.height },
                              dataUrlLength: highResImageDataUrl.length
                            })
                          }).catch(() => {});
                        };
                        preSetVerify.src = highResImageDataUrl;
                        
                        setDemo19CapturedImage(highResImageDataUrl);
                        
                        alert(`GATE PASSED!\nImage being set: ${highResImageDataUrl.length} chars\nText: ${snippetText.substring(0, 30)}...`);
                        
                        setDemo19OcrGatePassed(true);
                        setDemo19ScanStatus("OCR Gate PASSED!");
                        
                        stopped = true;
                        demo19ScanningRef.current = false;
                        
                        if (demo19StreamRef.current) {
                          demo19StreamRef.current.getTracks().forEach(t => t.stop());
                        }
                        
                        console.log('[Demo19] Step 3: OCR on high-res captured image');
                        setDemo19ScanStatus("Extracting text from high-res image...");
                        
                        const fullResponse = await fetch("/api/ocr/id", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ 
                            imageDataUrl: highResImageDataUrl,
                            isBarcodeFallback: false
                          }),
                        });
                        
                        if (fullResponse.ok) {
                          const fullData = await fullResponse.json();
                          const fullText = fullData.text || "";
                          console.log('[Demo19] Full OCR response:', fullText.substring(0, 100) + '...');
                          
                          const fullTextHasError = fullText.toLowerCase().includes("sorry") ||
                                                   fullText.toLowerCase().includes("cannot") ||
                                                   fullText.toLowerCase().includes("unable");
                          
                          let finalText = fullText;
                          if (fullTextHasError) {
                            console.log('[Demo19] Full OCR returned error text, using snippet instead');
                            finalText = snippetText;
                            setDemo19ScanStatus("Full OCR FAILED - using snippet result");
                          } else {
                            setDemo19ScanStatus("High-res OCR SUCCESS!");
                          }
                          
                          console.log('[Demo19] === FULL OCR COMPLETE ===');
                          setDemo19DecodedText(finalText);
                          setDemo19ScanStatus("Ready! Tap OK to view results.");
                          return;
                        } else {
                          console.error('[Demo19] Full OCR request failed with status:', fullResponse.status);
                          setDemo19DecodedText(snippetText);
                          setDemo19ScanStatus("Ready! Tap OK to view results.");
                        }
                        return;
                      } else {
                        console.log('[Demo19] Quality gate FAILED - no ID fields found');
                        ocrInProgress = false;
                        setDemo19ScanStatus("Position ID card in view...");
                      }
                    } else {
                      console.log('[Demo19] Snippet OCR request failed, retrying...');
                      ocrInProgress = false;
                      setDemo19ScanStatus("Checking quality...");
                    }
                  } catch (e) {
                    console.error('[Demo19] OCR quality check error:', e);
                    ocrInProgress = false;
                    setDemo19ScanStatus("Retrying...");
                  }
                }
              }
            }
          }

          requestAnimationFrame(scanLoop);
        };

        scanLoop();

      } catch (error: any) {
        console.error('[Demo19] Scanning error:', error);
        const errMsg = error?.message || error?.toString() || 'Failed to start scanning';
        setDemo19Error(errMsg);
      }
    };

    startScanning();

    return () => {
      stopped = true;
      demo19ScanningRef.current = false;
      
      if (demo19StreamRef.current) {
        demo19StreamRef.current.getTracks().forEach(track => track.stop());
        demo19StreamRef.current = null;
      }
      
      if (demo19CountdownIntervalRef.current) {
        clearInterval(demo19CountdownIntervalRef.current);
        demo19CountdownIntervalRef.current = null;
      }
      
      setDemo19ScanStatus("Initializing camera...");
      
      if (demo19AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo19AnimationFrameRef.current);
        demo19AnimationFrameRef.current = null;
      }
    };
  }, [showDemo19, demo19ShowConstraintsDialog, toast]);

  // Demo 19 - Draw Overlay with Stability Detection
  useEffect(() => {
    if (!showDemo19 || demo19ShowResults) return;

    const drawGuideLines = () => {
      const canvas = demo19OverlayCanvasRef.current;
      const video = demo19VideoRef.current;
      
      if (!canvas || !video) return;
      
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const xMarginFrac = 0.01;
      const regionWidth = canvas.width * (1 - 2 * xMarginFrac);
      const regionHeight = regionWidth * 0.618;
      const regionX = canvas.width * xMarginFrac;
      const regionY = (canvas.height - regionHeight) / 2;
      
      const region = {
        x: regionX,
        y: regionY,
        width: regionWidth,
        height: regionHeight
      };
      
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, canvas.width, region.y);
      ctx.fillRect(0, region.y, region.x, region.height);
      ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height);
      ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height));
      
      const boxColor = demo19IsStable ? '#00c800' : '#ff6600';
      
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(region.x, region.y, region.width, region.height);
      
      const cornerLength = Math.min(region.width, region.height) * 0.15;
      ctx.lineWidth = 6;
      
      ctx.beginPath();
      ctx.moveTo(region.x, region.y + cornerLength);
      ctx.lineTo(region.x, region.y);
      ctx.lineTo(region.x + cornerLength, region.y);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(region.x + region.width - cornerLength, region.y);
      ctx.lineTo(region.x + region.width, region.y);
      ctx.lineTo(region.x + region.width, region.y + cornerLength);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(region.x, region.y + region.height - cornerLength);
      ctx.lineTo(region.x, region.y + region.height);
      ctx.lineTo(region.x + cornerLength, region.y + region.height);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(region.x + region.width - cornerLength, region.y + region.height);
      ctx.lineTo(region.x + region.width, region.y + region.height);
      ctx.lineTo(region.x + region.width, region.y + region.height - cornerLength);
      ctx.stroke();
      
      // Draw instruction box with "II" to indicate version 2
      const instructionText = "Fit your ID in the box below (II)";
      ctx.font = 'bold 18px sans-serif';
      const textMetrics = ctx.measureText(instructionText);
      const boxPadding = 14;
      const boxWidth = textMetrics.width + boxPadding * 2;
      const boxHeight = 34;
      const boxX = (canvas.width - boxWidth) / 2;
      const boxY = region.y - 70;
      
      ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.beginPath();
      drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 6);
      ctx.fill();
      
      ctx.strokeStyle = '#ff6600';
      ctx.lineWidth = 2;
      ctx.beginPath();
      drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 6);
      ctx.stroke();
      
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(instructionText, canvas.width / 2, boxY + boxHeight / 2);
      
      if (showDemo19 && !demo19ShowResults) {
        demo19AnimationFrameRef.current = requestAnimationFrame(drawGuideLines);
      }
    };
    
    const timer = setTimeout(() => {
      drawGuideLines();
    }, 100);
    
    return () => {
      clearTimeout(timer);
      if (demo19AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo19AnimationFrameRef.current);
        demo19AnimationFrameRef.current = null;
      }
    };
  }, [showDemo19, demo19ShowResults, demo19IsStable]);

  // Demo 20 - Handle Card Scan - Android (ocrIII) with AUTO-TORCH Detection
  useEffect(() => {
    if (!showDemo20 || demo20ShowConstraintsDialog) return;
    
    let stopped = false;
    const isAndroid = /Android/i.test(navigator.userAgent);
    
    const startScanning = async () => {
      try {
        setDemo20ScanStatus(isAndroid ? "Requesting camera access (Android)..." : "Requesting camera access...");
        
        let ocrIdVideoConstraints: MediaStreamConstraints = {
          audio: false,
          video: {
            width: { min: 1280, ideal: 1920, max: 3840 },
            height: { min: 720, ideal: 1080, max: 2160 },
            aspectRatio: { ideal: 1920 / 1080 },
            frameRate: { ideal: 30, max: 30 },
            facingMode: { ideal: "environment" }
          }
        };
        
        // Store database capabilities for use later
        let storedDatabaseCaps: any = null;
        
        try {
          const cookies = document.cookie.split(';').reduce((acc, cookie) => {
            const [name, value] = cookie.trim().split('=');
            acc[name] = value;
            return acc;
          }, {} as Record<string, string>);
          
          if (cookies['pdf417Caps']) {
            const decoded = decodeURIComponent(cookies['pdf417Caps']);
            const { caps, settings, label } = JSON.parse(decoded);
            console.log('[Demo20] Using stored camera capabilities (from database):', caps);
            storedDatabaseCaps = caps;
            
            if (settings && settings.deviceId) {
              (ocrIdVideoConstraints.video as MediaTrackConstraints).deviceId = { ideal: settings.deviceId };
              console.log('[Demo20] Prefer camera:', label, '(deviceId:', settings.deviceId, ')');
            }
            
            if (caps.width && caps.width.max) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.width = { ideal: Math.min(caps.width.max, 1920), max: caps.width.max };
            }
            if (caps.height && caps.height.max) {
              const video = ocrIdVideoConstraints.video as MediaTrackConstraints;
              video.height = { ideal: Math.min(caps.height.max, 1080), max: caps.height.max };
            }
            
            setDemo20ScanStatus("Using stored camera configuration...");
          }
        } catch (cookieError) {
          console.warn('[Demo20] Could not read camera cookies, using defaults:', cookieError);
        }

        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia(ocrIdVideoConstraints);
        } catch (err) {
          console.warn('[Demo20] Failed with optimal constraints, using fallback:', err);
          const fallbackConstraints: MediaStreamConstraints = {
            audio: false,
            video: {
              width: { ideal: 1920 },
              height: { ideal: 1080 },
              facingMode: { ideal: 'environment' }
            }
          };
          stream = await navigator.mediaDevices.getUserMedia(fallbackConstraints);
        }

        demo20StreamRef.current = stream;
        const [track] = stream.getVideoTracks();
        demo20TrackRef.current = track;
        const settings = track.getSettings();
        
        const videoW = settings.width || 0;
        const videoH = settings.height || 0;
        demo20VideoStreamDimsRef.current = { width: videoW, height: videoH };
        demo20VideoStreamAspectRef.current = videoH > 0 ? videoW / videoH : 0;
        
        console.log('[Demo20] Camera settings:', settings);

        // Initialize ImageCapture API
        let imageCapture: ImageCapture | null = null;
        if ('ImageCapture' in window) {
          try {
            imageCapture = new ImageCapture(track);
            demo20ImageCaptureRef.current = imageCapture;
            
            const photoCaps = await imageCapture.getPhotoCapabilities();
            const photoMaxW = photoCaps.imageWidth?.max || 0;
            const photoMaxH = photoCaps.imageHeight?.max || 0;
            const photoAspect = photoMaxH > 0 ? photoMaxW / photoMaxH : 0;
            
            demo20PhotoCapsRef.current = {
              maxWidth: photoMaxW,
              maxHeight: photoMaxH,
              aspect: photoAspect
            };
            
            console.log('[Demo20] ImageCapture photo capabilities:', {
              imageWidth: photoCaps.imageWidth,
              imageHeight: photoCaps.imageHeight
            });
            
            setDemo20ScanStatus("ImageCapture API ready - High-res mode enabled!");
          } catch (icError) {
            console.warn('[Demo20] ImageCapture not available:', icError);
            imageCapture = null;
          }
        }

        if (!demo20VideoRef.current || !demo20CanvasRef.current) {
          throw new Error('Video or canvas element not ready');
        }

        const video = demo20VideoRef.current;
        const canvas = demo20CanvasRef.current;
        
        video.srcObject = stream;
        await video.play();
        
        // Check for torch capability
        const liveCapabilities = track.getCapabilities() as any;
        const hasTorch = liveCapabilities?.torch === true || storedDatabaseCaps?.torch === true;
        
        console.log('[Demo20] Torch available:', hasTorch);
        
        // AUTO-TORCH DETECTION: Monitor frame brightness and exposure settings
        // Automatically enable/disable torch based on lighting conditions
        const checkAutoTorch = async () => {
          if (!demo20TrackRef.current || !hasTorch || !demo20AutoTorchEnabled) return;
          
          try {
            const currentSettings = demo20TrackRef.current.getSettings() as any;
            const capabilities = demo20TrackRef.current.getCapabilities() as any;
            
            // Get exposure metrics
            const exposureTime = currentSettings.exposureTime || 0; // in microseconds
            const iso = currentSettings.iso || 0;
            const isoMax = capabilities?.iso?.max || 3200;
            const exposureTimeMax = capabilities?.exposureTime?.max || 1000;
            
            // Calculate frame brightness from video
            let avgBrightness = 128; // Default mid-brightness
            if (demo20VideoRef.current && demo20CanvasRef.current) {
              const v = demo20VideoRef.current;
              const c = document.createElement('canvas');
              c.width = 100; // Small sample for performance
              c.height = 100;
              const ctx = c.getContext('2d');
              if (ctx && v.videoWidth > 0 && v.videoHeight > 0) {
                ctx.drawImage(v, 0, 0, 100, 100);
                const imageData = ctx.getImageData(0, 0, 100, 100);
                const data = imageData.data;
                let sum = 0;
                for (let i = 0; i < data.length; i += 4) {
                  // Luminance formula
                  sum += 0.299 * data[i] + 0.587 * data[i+1] + 0.114 * data[i+2];
                }
                avgBrightness = sum / (data.length / 4);
              }
            }
            
            // Determine if torch is needed:
            // 1. High exposure time (camera is struggling) > 200ms
            // 2. ISO at or near maximum
            // 3. Very dark frame (avg brightness < 40)
            const exposureRatio = exposureTime / exposureTimeMax;
            const isoRatio = iso / isoMax;
            const needsTorch = (exposureRatio > 0.3) || (isoRatio > 0.8) || (avgBrightness < 40);
            
            // Update light level display
            let lightLevel = "Good";
            if (avgBrightness < 40) lightLevel = "Very Dark";
            else if (avgBrightness < 70) lightLevel = "Low";
            else if (avgBrightness < 100) lightLevel = "Moderate";
            setDemo20LightLevel(`${lightLevel} (${Math.round(avgBrightness)})`);
            
            console.log('[Demo20] Auto-torch check:', {
              avgBrightness: avgBrightness.toFixed(1),
              exposureTime,
              exposureRatio: exposureRatio.toFixed(2),
              iso,
              isoRatio: isoRatio.toFixed(2),
              needsTorch,
              currentTorchState: demo20TorchOn
            });
            
            // Toggle torch if state needs to change
            if (needsTorch && !demo20TorchOn) {
              console.log('[Demo20] AUTO-TORCH: Enabling torch due to low light');
              await demo20TrackRef.current.applyConstraints({
                advanced: [{ torch: true } as any]
              });
              setDemo20TorchOn(true);
              setDemo20ScanStatus("Auto-torch ENABLED (low light detected)");
            } else if (!needsTorch && demo20TorchOn && demo20AutoTorchEnabled) {
              // Only auto-disable if auto-torch is still controlling it
              console.log('[Demo20] AUTO-TORCH: Disabling torch (sufficient light)');
              await demo20TrackRef.current.applyConstraints({
                advanced: [{ torch: false } as any]
              });
              setDemo20TorchOn(false);
              setDemo20ScanStatus("Auto-torch disabled (sufficient light)");
            }
            
            // Log to server
            fetch('/api/log-debug', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                source: 'DEMO20_AUTO_TORCH',
                avgBrightness,
                exposureTime,
                exposureRatio,
                iso,
                isoRatio,
                needsTorch,
                torchState: demo20TorchOn
              })
            }).catch(() => {});
            
          } catch (error) {
            console.warn('[Demo20] Auto-torch check failed:', error);
          }
        };
        
        // Start auto-torch monitoring (check every 2 seconds)
        if (hasTorch) {
          demo20AutoTorchCheckRef.current = setInterval(checkAutoTorch, 2000);
          // Initial check after 1 second
          setTimeout(checkAutoTorch, 1000);
        }
        
        setDemo20ScanStatus("Camera ready - scanning...");
        demo20ScanningRef.current = true;

        // Frame stability check function (same as Demo 19)
        const STABLE_THRESHOLD = 3;
        const isFrameStable = (imageData: ImageData): boolean => {
          const data = imageData.data;
          const step = 16;
          const count = Math.floor(data.length / (4 * step));
          
          if (!demo20LastSampleRef.current || demo20LastSampleRef.current.length !== count) {
            demo20LastSampleRef.current = new Float32Array(count);
            let idx = 0;
            for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
              demo20LastSampleRef.current[idx] =
                0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            }
            return false;
          }
          
          let diff = 0;
          let idx = 0;
          for (let i = 0; i < data.length && idx < count; i += 4 * step, idx++) {
            const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
            diff += Math.abs(gray - demo20LastSampleRef.current[idx]);
            demo20LastSampleRef.current[idx] = gray;
          }
          
          return (diff / count) < STABLE_THRESHOLD;
        };

        // Start countdown IMMEDIATELY (like Demo 19)
        let countdownValue = 10;
        setDemo20Countdown(10);
        demo20CountdownIntervalRef.current = setInterval(() => {
          if (!demo20ScanningRef.current) {
            if (demo20CountdownIntervalRef.current) {
              clearInterval(demo20CountdownIntervalRef.current);
              demo20CountdownIntervalRef.current = null;
            }
            return;
          }
          
          countdownValue--;
          setDemo20Countdown(countdownValue);
          console.log('[Demo20] Countdown:', countdownValue);
          
          if (countdownValue === 0) {
            if (demo20CountdownIntervalRef.current) {
              clearInterval(demo20CountdownIntervalRef.current);
              demo20CountdownIntervalRef.current = null;
            }
            
            stopped = true;
            demo20ScanningRef.current = false;
            
            if (demo20StreamRef.current) {
              demo20StreamRef.current.getTracks().forEach(t => t.stop());
              demo20StreamRef.current = null;
            }
            
            setDemo20ShowTimeout(true);
            
            setTimeout(() => {
              setShowDemo20(false);
            }, 2000);
          }
        }, 1000);

        let ocrInProgress = false;
        let frameCount = 0;
        const SETTLE_DELAY_MS = 500;
        const STABLE_HOLD_MS = 500;

        // Main scanning loop with continuous OCR (like Demo 19)
        const scanLoop = async () => {
          if (stopped || !demo20ScanningRef.current) return;
          
          frameCount++;
          
          if (video.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA) {
            const w = video.videoWidth;
            const h = video.videoHeight;
            
            if (w > 0 && h > 0) {
              // Use same guide box as overlay: xMarginFrac=0.01, golden ratio height
              const xMarginFrac = 0.01;
              const rx = Math.floor(w * xMarginFrac);
              const rw = Math.floor(w * (1 - 2 * xMarginFrac));
              const rh = Math.floor(rw * 0.618);
              const ry = Math.floor((h - rh) / 2);
              
              canvas.width = rw;
              canvas.height = rh;
              const ctx = canvas.getContext('2d');
              
              if (ctx) {
                ctx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
                
                const now = performance.now();
                
                try {
                  const imgData = ctx.getImageData(0, 0, rw, rh);
                  const stable = isFrameStable(imgData);
                  
                  if (!stable) {
                    demo20LastUnstableTimeRef.current = now;
                    setDemo20IsStable(false);
                  } else if (now - demo20LastUnstableTimeRef.current > (SETTLE_DELAY_MS + STABLE_HOLD_MS)) {
                    setDemo20IsStable(true);
                  }
                } catch {
                  // ignore getImageData exceptions
                }

                // Run OCR continuously (like Demo 19)
                if (!stopped && demo20ScanningRef.current && !ocrInProgress) {
                  console.log('[Demo20] Starting OCR quality check...');
                  ocrInProgress = true;
                  setDemo20ScanStatus("Checking image quality...");
                  
                  try {
                    const snippetDataUrl = canvas.toDataURL('image/jpeg', 0.8);
                    
                    const snippetResponse = await fetch("/api/ocr/id", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ 
                        imageDataUrl: snippetDataUrl,
                        isBarcodeFallback: false
                      }),
                    });
                    
                    if (snippetResponse.ok) {
                      const snippetData = await snippetResponse.json();
                      const snippetText = snippetData.text || "";
                      
                      const isErrorResponse = snippetText.toLowerCase().includes("sorry") ||
                                              snippetText.toLowerCase().includes("cannot") ||
                                              snippetText.toLowerCase().includes("unable") ||
                                              snippetText.toLowerCase().includes("no text");
                      
                      const lowerText = snippetText.toLowerCase();
                      const hasIdFields = lowerText.includes("name") || 
                                          lowerText.includes("dob") || 
                                          lowerText.includes("date") ||
                                          lowerText.includes("address") ||
                                          lowerText.includes("license") ||
                                          lowerText.includes("driver") ||
                                          lowerText.includes("type") ||
                                          lowerText.includes("sex") ||
                                          lowerText.includes("height") ||
                                          lowerText.includes("weight") ||
                                          lowerText.includes("eyes") ||
                                          lowerText.includes("exp") ||
                                          lowerText.includes("iss") ||
                                          lowerText.includes("class");
                      
                      const hasIdData = snippetText.length > 10 && !isErrorResponse && hasIdFields;
                      
                      console.log('[Demo20] Quality check - length:', snippetText.length, 
                                  'isError:', isErrorResponse, 'hasIdFields:', hasIdFields, 
                                  'PASS:', hasIdData);
                      
                      if (isErrorResponse) {
                        setDemo20ScanStatus(`OCR: API error response`);
                      } else if (!hasIdFields) {
                        setDemo20ScanStatus(`OCR: No ID fields (${snippetText.length} chars)`);
                      }
                      
                      if (hasIdData) {
                        console.log('[Demo20] Quality gate PASSED - capturing HIGH-RES image!');
                        
                        // IMMEDIATELY stop countdown timer
                        if (demo20CountdownIntervalRef.current) {
                          clearInterval(demo20CountdownIntervalRef.current);
                          demo20CountdownIntervalRef.current = null;
                        }
                        setDemo20Countdown(0);
                        
                        // Capture high-res photo using ImageCapture API
                        let highResDataUrl: string;
                        
                        if (demo20ImageCaptureRef.current && demo20TrackRef.current?.readyState === 'live') {
                          try {
                            setDemo20ScanStatus("Capturing high-resolution photo...");
                            
                            const photoBlob = await demo20ImageCaptureRef.current.takePhoto({});
                            console.log('[Demo20] Photo captured! Blob size:', photoBlob.size);
                            
                            // Load and crop the photo to guide box
                            const photoImg = await createImageBitmap(photoBlob);
                            console.log('[Demo20] Photo loaded - full size:', photoImg.width, 'x', photoImg.height);
                            
                            // =====================================================================
                            // CROPPING ALGORITHM v5 (EXACT COPY FROM DEMO 19)
                            // =====================================================================
                            const displayWidth = video.clientWidth;
                            const displayHeight = video.clientHeight;
                            const displayAspect = displayWidth / displayHeight;
                            
                            const videoStreamWidth = video.videoWidth;
                            const videoStreamHeight = video.videoHeight;
                            const videoStreamAspect = videoStreamWidth / videoStreamHeight;
                            
                            const photoWidth = photoImg.width;
                            const photoHeight = photoImg.height;
                            const photoAspect = photoWidth / photoHeight;
                            
                            console.log('[Demo20] DIMENSIONS DEBUG:');
                            console.log('[Demo20] - Display:', displayWidth, 'x', displayHeight, 'aspect:', displayAspect.toFixed(4));
                            console.log('[Demo20] - Video stream:', videoStreamWidth, 'x', videoStreamHeight, 'aspect:', videoStreamAspect.toFixed(4));
                            console.log('[Demo20] - Photo:', photoWidth, 'x', photoHeight, 'aspect:', photoAspect.toFixed(4));
                            
                            // Step 1: Guide box in display coordinates
                            const guideXMarginFrac = 0.01;
                            const guideWidthDisplay = displayWidth * (1 - 2 * guideXMarginFrac);
                            const guideHeightDisplay = guideWidthDisplay * 0.618;
                            const guideXDisplay = displayWidth * guideXMarginFrac;
                            const guideYDisplay = (displayHeight - guideHeightDisplay) / 2;
                            
                            console.log('[Demo20] GUIDE BOX (display):', guideXDisplay.toFixed(1), guideYDisplay.toFixed(1), guideWidthDisplay.toFixed(1), guideHeightDisplay.toFixed(1));
                            
                            // Step 2: Account for object-fit:cover
                            let visibleVideoX: number, visibleVideoY: number;
                            let visibleVideoW: number, visibleVideoH: number;
                            let scaleVideoToDisplay: number;
                            
                            if (videoStreamAspect > displayAspect) {
                              // Video is wider than display - sides are cropped
                              visibleVideoH = videoStreamHeight;
                              visibleVideoW = videoStreamHeight * displayAspect;
                              visibleVideoX = (videoStreamWidth - visibleVideoW) / 2;
                              visibleVideoY = 0;
                              scaleVideoToDisplay = displayHeight / videoStreamHeight;
                              console.log('[Demo20] Video WIDER - sides cropped');
                            } else {
                              // Video is taller than display - top/bottom cropped
                              visibleVideoW = videoStreamWidth;
                              visibleVideoH = videoStreamWidth / displayAspect;
                              visibleVideoX = 0;
                              visibleVideoY = (videoStreamHeight - visibleVideoH) / 2;
                              scaleVideoToDisplay = displayWidth / videoStreamWidth;
                              console.log('[Demo20] Video TALLER - top/bottom cropped');
                            }
                            
                            console.log('[Demo20] VISIBLE VIDEO:', visibleVideoX.toFixed(1), visibleVideoY.toFixed(1), visibleVideoW.toFixed(1), visibleVideoH.toFixed(1), 'scale:', scaleVideoToDisplay.toFixed(4));
                            
                            // Step 2b: Map guide box from display to video coordinates
                            const guideXVideo = (guideXDisplay / scaleVideoToDisplay) + visibleVideoX;
                            const guideYVideo = (guideYDisplay / scaleVideoToDisplay) + visibleVideoY;
                            const guideWidthVideo = guideWidthDisplay / scaleVideoToDisplay;
                            const guideHeightVideo = guideHeightDisplay / scaleVideoToDisplay;
                            
                            console.log('[Demo20] GUIDE BOX (video):', guideXVideo.toFixed(1), guideYVideo.toFixed(1), guideWidthVideo.toFixed(1), guideHeightVideo.toFixed(1));
                            
                            // Step 3: Map guide box from video coordinates to photo coordinates
                            let scaleVideoToPhoto: number;
                            let photoOffsetX: number, photoOffsetY: number;
                            
                            if (photoAspect > videoStreamAspect) {
                              // Photo is wider than video - match vertical FOV
                              scaleVideoToPhoto = photoHeight / videoStreamHeight;
                              photoOffsetX = (photoWidth - videoStreamWidth * scaleVideoToPhoto) / 2;
                              photoOffsetY = 0;
                              console.log('[Demo20] Photo WIDER - matching vertical FOV');
                            } else {
                              // Photo is narrower than video - match horizontal FOV
                              scaleVideoToPhoto = photoWidth / videoStreamWidth;
                              photoOffsetX = 0;
                              photoOffsetY = (photoHeight - videoStreamHeight * scaleVideoToPhoto) / 2;
                              console.log('[Demo20] Photo NARROWER - matching horizontal FOV');
                            }
                            
                            console.log('[Demo20] VIDEO->PHOTO: scale=', scaleVideoToPhoto.toFixed(4), 'offset=(', photoOffsetX.toFixed(1), ',', photoOffsetY.toFixed(1), ')');
                            
                            // Map guide box from video to photo coordinates
                            let cropX = Math.floor(guideXVideo * scaleVideoToPhoto + photoOffsetX);
                            let cropY = Math.floor(guideYVideo * scaleVideoToPhoto + photoOffsetY);
                            let cropW = Math.floor(guideWidthVideo * scaleVideoToPhoto);
                            let cropH = Math.floor(guideHeightVideo * scaleVideoToPhoto);
                            
                            // Ensure crop stays within bounds
                            cropX = Math.max(0, Math.min(cropX, photoWidth - 1));
                            cropY = Math.max(0, Math.min(cropY, photoHeight - 1));
                            cropW = Math.min(cropW, photoWidth - cropX);
                            cropH = Math.min(cropH, photoHeight - cropY);
                            
                            console.log('[Demo20] CROP v5 FINAL:', cropX, cropY, cropW, cropH, 'aspect:', (cropW/cropH).toFixed(4));
                            
                            const cropCanvas = document.createElement('canvas');
                            cropCanvas.width = cropW;
                            cropCanvas.height = cropH;
                            const cropCtx = cropCanvas.getContext('2d');
                            if (cropCtx) {
                              cropCtx.drawImage(photoImg, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
                            }
                            
                            // Convert to base64 data URL (required for uploadScanImage)
                            highResDataUrl = cropCanvas.toDataURL('image/jpeg', 0.95);
                            console.log('[Demo20] High-res cropped image data URL length:', highResDataUrl.length);
                          } catch (photoError) {
                            console.warn('[Demo20] ImageCapture failed, using canvas fallback with cropping:', photoError);
                            // iOS FALLBACK: Crop from video to guide box region (same as Demo 19)
                            const fallbackCanvas = document.createElement('canvas');
                            fallbackCanvas.width = rw;
                            fallbackCanvas.height = rh;
                            const fallbackCtx = fallbackCanvas.getContext('2d');
                            if (fallbackCtx) {
                              fallbackCtx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
                            }
                            highResDataUrl = fallbackCanvas.toDataURL('image/jpeg', 0.92);
                            console.log('[Demo20] iOS fallback cropped to:', rw, 'x', rh, 'from region:', rx, ry, rw, rh);
                          }
                        } else {
                          // iOS: No ImageCapture API - use video canvas with proper cropping
                          console.log('[Demo20] No ImageCapture API (iOS) - cropping from video');
                          const fallbackCanvas = document.createElement('canvas');
                          fallbackCanvas.width = rw;
                          fallbackCanvas.height = rh;
                          const fallbackCtx = fallbackCanvas.getContext('2d');
                          if (fallbackCtx) {
                            fallbackCtx.drawImage(video, rx, ry, rw, rh, 0, 0, rw, rh);
                          }
                          highResDataUrl = fallbackCanvas.toDataURL('image/jpeg', 0.92);
                          console.log('[Demo20] iOS cropped to:', rw, 'x', rh, 'from region:', rx, ry, rw, rh);
                        }
                        
                        // Set results
                        setDemo20OcrGatePassed(true);
                        setDemo20DecodedText(snippetText);
                        
                        setDemo20CapturedImage(highResDataUrl);
                        
                        stopped = true;
                        demo20ScanningRef.current = false;
                        
                        if (demo20StreamRef.current) {
                          demo20StreamRef.current.getTracks().forEach(t => t.stop());
                        }
                        
                        setDemo20ScanStatus("Scan complete!");
                        return; // Exit scan loop
                      }
                    }
                  } catch (ocrError) {
                    console.error('[Demo20] OCR error:', ocrError);
                    setDemo20ScanStatus("OCR check failed");
                  } finally {
                    ocrInProgress = false;
                  }
                }
              }
            }
          }
          
          if (!stopped && demo20ScanningRef.current) {
            demo20AnimationFrameRef.current = requestAnimationFrame(scanLoop);
          }
        };

        scanLoop();

      } catch (error: any) {
        console.error('[Demo20] Scanning error:', error);
        const errMsg = error?.message || error?.toString() || 'Failed to start scanning';
        setDemo20Error(errMsg);
      }
    };

    startScanning();

    return () => {
      stopped = true;
      demo20ScanningRef.current = false;
      
      if (demo20StreamRef.current) {
        demo20StreamRef.current.getTracks().forEach(track => track.stop());
        demo20StreamRef.current = null;
      }
      
      if (demo20CountdownIntervalRef.current) {
        clearInterval(demo20CountdownIntervalRef.current);
        demo20CountdownIntervalRef.current = null;
      }
      
      if (demo20AutoTorchCheckRef.current) {
        clearInterval(demo20AutoTorchCheckRef.current);
        demo20AutoTorchCheckRef.current = null;
      }
      
      setDemo20ScanStatus("Initializing camera...");
      
      if (demo20AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo20AnimationFrameRef.current);
        demo20AnimationFrameRef.current = null;
      }
    };
  }, [showDemo20, demo20ShowConstraintsDialog, demo20AutoTorchEnabled, toast]);

  // Demo 20 - Draw Overlay with Stability Detection
  useEffect(() => {
    if (!showDemo20 || demo20ShowResults) return;

    const drawGuideLines = () => {
      const canvas = demo20OverlayCanvasRef.current;
      const video = demo20VideoRef.current;
      
      if (!canvas || !video) return;
      
      canvas.width = video.clientWidth;
      canvas.height = video.clientHeight;
      
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      
      const xMarginFrac = 0.01;
      const regionWidth = canvas.width * (1 - 2 * xMarginFrac);
      const regionHeight = regionWidth * 0.618;
      const regionX = canvas.width * xMarginFrac;
      const regionY = (canvas.height - regionHeight) / 2;
      
      const region = {
        x: regionX,
        y: regionY,
        width: regionWidth,
        height: regionHeight
      };
      
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, canvas.width, region.y);
      ctx.fillRect(0, region.y, region.x, region.height);
      ctx.fillRect(region.x + region.width, region.y, canvas.width - (region.x + region.width), region.height);
      ctx.fillRect(0, region.y + region.height, canvas.width, canvas.height - (region.y + region.height));
      
      const boxColor = demo20IsStable ? '#00c800' : '#ff6600';
      
      ctx.strokeStyle = boxColor;
      ctx.lineWidth = 3;
      ctx.strokeRect(region.x, region.y, region.width, region.height);
      
      const cornerLength = Math.min(region.width, region.height) * 0.15;
      ctx.lineWidth = 6;
      
      ctx.beginPath();
      ctx.moveTo(region.x, region.y + cornerLength);
      ctx.lineTo(region.x, region.y);
      ctx.lineTo(region.x + cornerLength, region.y);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(region.x + region.width - cornerLength, region.y);
      ctx.lineTo(region.x + region.width, region.y);
      ctx.lineTo(region.x + region.width, region.y + cornerLength);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(region.x, region.y + region.height - cornerLength);
      ctx.lineTo(region.x, region.y + region.height);
      ctx.lineTo(region.x + cornerLength, region.y + region.height);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(region.x + region.width - cornerLength, region.y + region.height);
      ctx.lineTo(region.x + region.width, region.y + region.height);
      ctx.lineTo(region.x + region.width, region.y + region.height - cornerLength);
      ctx.stroke();
      
      // Draw instruction box with "III" to indicate version 3
      const instructionText = "Fit your ID in the box below (III - Auto Torch)";
      ctx.font = 'bold 16px sans-serif';
      const textMetrics = ctx.measureText(instructionText);
      const boxPadding = 14;
      const boxWidth = textMetrics.width + boxPadding * 2;
      const boxHeight = 34;
      const boxX = (canvas.width - boxWidth) / 2;
      const boxY = region.y - 70;
      
      ctx.fillStyle = 'rgba(0, 0, 0, 0.8)';
      ctx.beginPath();
      drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 6);
      ctx.fill();
      
      ctx.strokeStyle = '#00aaff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      drawRoundRect(ctx, boxX, boxY, boxWidth, boxHeight, 6);
      ctx.stroke();
      
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(instructionText, canvas.width / 2, boxY + boxHeight / 2);
      
      if (showDemo20 && !demo20ShowResults) {
        demo20AnimationFrameRef.current = requestAnimationFrame(drawGuideLines);
      }
    };
    
    const timer = setTimeout(() => {
      drawGuideLines();
    }, 100);
    
    return () => {
      clearTimeout(timer);
      if (demo20AnimationFrameRef.current !== null) {
        cancelAnimationFrame(demo20AnimationFrameRef.current);
        demo20AnimationFrameRef.current = null;
      }
    };
  }, [showDemo20, demo20ShowResults, demo20IsStable]);

  // Toggle Demo 10 - Auto-start camera in Zonal Scan mode
  const toggleDemo10 = async () => { 
    const newShowDemo10 = !showDemo10;
    setShowDemo10(newShowDemo10);
    setDemo10Error("");
    setDemo10LiveData("");
    setDemo10Results([]);
    
    if (newShowDemo10) {
      await new Promise(resolve => setTimeout(resolve, 500));
      startDemo10Camera();
    }
  };

  // Demo 10 Helper Functions
  const playDemo10Beep = () => {
    if (!demo10SoundEnabled) return;
    
    const audioContext = new (window.AudioContext || (window as any).webkitAudioContext)();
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

  const parseDemo10PDF417Data = (text: string): Record<string, string> | undefined => {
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

  const startDemo10Camera = async () => {
    setIsDemo10Initializing(true);
    
    try {
      await initLicense();

      if (!demo10CameraViewRef.current && demo10ContainerRef.current) {
        demo10CameraViewRef.current = await CameraView.createInstance(demo10ContainerRef.current);
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      if (!demo10CameraEnhancerRef.current && demo10CameraViewRef.current) {
        demo10CameraEnhancerRef.current = await CameraEnhancer.createInstance(demo10CameraViewRef.current);
        
        try {
          await demo10CameraEnhancerRef.current.setResolution({ width: 1920, height: 1080 });
          console.log("[Demo10] Dynamsoft resolution set to 1920x1080");
        } catch (e) {
          console.log("[Demo10] Resolution setting not supported, using default");
        }
        
        if (demo10ScanMode === "zonal") {
          demo10CameraEnhancerRef.current.setScanRegion({
            x: 5,
            y: 30,
            width: 90,
            height: 40,
            isMeasuredInPercentage: true
          });
        } else {
          demo10CameraEnhancerRef.current.setScanRegion({
            x: 0,
            y: 0,
            width: 100,
            height: 100,
            isMeasuredInPercentage: true
          });
        }
      }

      if (!demo10RouterRef.current) {
        demo10RouterRef.current = await CaptureVisionRouter.createInstance();
        
        if (demo10CameraEnhancerRef.current) {
          demo10RouterRef.current.setInput(demo10CameraEnhancerRef.current);
        }

        const resultReceiver: CapturedResultReceiver = {
          onDecodedBarcodesReceived: (result) => {
            const items = (result as any).barcodeResultItems;
            if (!items || items.length === 0) {
              setDemo10LiveData("");
              return;
            }

            for (const item of items) {
              const text = item.text;
              const format = formatBarcodeType(item.formatString);
              
              setDemo10LiveData(text);
              
              setDemo10Results(prev => {
                const isDuplicate = prev.some(r => 
                  r.text === text && 
                  Date.now() - r.timestamp < 2000
                );
                
                if (isDuplicate) return prev;

                playDemo10Beep();

                const scanResult = {
                  text,
                  format,
                  timestamp: Date.now(),
                  fields: format === "PDF417" ? parseDemo10PDF417Data(text) : undefined
                };

                toast({
                  title: `${format} Detected`,
                  description: scanResult.fields 
                    ? `License for ${scanResult.fields['First Name'] || ''} ${scanResult.fields['Last Name'] || ''}`.trim()
                    : text.substring(0, 50) + (text.length > 50 ? '...' : ''),
                });

                return [scanResult, ...prev].slice(0, 50);
              });
            }
          }
        };

        demo10RouterRef.current.addResultReceiver(resultReceiver);
      }

      if (demo10CameraEnhancerRef.current) {
        try {
          await demo10CameraEnhancerRef.current.open();
        } catch (openError) {
          console.warn("Camera open error, retrying:", openError);
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          try {
            await demo10CameraEnhancerRef.current.open();
          } catch (retryError) {
            console.error("Camera open retry failed:", retryError);
            throw new Error("Failed to open camera after retry. Please check permissions and try again.");
          }
        }
      }

      if (demo10RouterRef.current) {
        await demo10RouterRef.current.startCapturing("ReadBarcodes_Balance");
      }

      setIsDemo10Scanning(true);
      
      toast({
        title: "Camera Started",
        description: "Position a barcode in view",
      });
    } catch (error) {
      console.error("Failed to start Demo10 camera:", error);
      
      setIsDemo10Initializing(false);
      setIsDemo10Scanning(false);
      
      if (demo10RouterRef.current) {
        try {
          demo10RouterRef.current.dispose();
          demo10RouterRef.current = null;
        } catch (e) {
          console.warn("Router cleanup error:", e);
        }
      }
      
      if (demo10CameraEnhancerRef.current) {
        try {
          demo10CameraEnhancerRef.current.dispose();
          demo10CameraEnhancerRef.current = null;
        } catch (e) {
          console.warn("Camera enhancer cleanup error:", e);
        }
      }
      
      if (demo10CameraViewRef.current) {
        try {
          demo10CameraViewRef.current.dispose();
          demo10CameraViewRef.current = null;
        } catch (e) {
          console.warn("Camera view cleanup error:", e);
        }
      }
      
      toast({
        title: "Camera Error",
        description: error instanceof Error ? error.message : "Failed to start camera",
        variant: "destructive",
      });
      return;
    } finally {
      setIsDemo10Initializing(false);
    }
  };

  const stopDemo10Camera = async () => {
    try {
      if (demo10RouterRef.current) {
        demo10RouterRef.current.stopCapturing();
      }
      
      if (demo10CameraEnhancerRef.current) {
        await demo10CameraEnhancerRef.current.close();
      }

      if (demo10CameraViewRef.current) {
        demo10CameraViewRef.current.dispose();
        demo10CameraViewRef.current = null;
      }

      setIsDemo10Scanning(false);
      setDemo10LiveData("");
      toast({
        title: "Camera Stopped",
        description: "Scanner has been stopped",
      });
    } catch (error) {
      console.error("Failed to stop Demo10 camera:", error);
    }
  };

  const handleDemo10FileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setIsDemo10Initializing(true);

      await initLicense();

      if (!demo10RouterRef.current) {
        demo10RouterRef.current = await CaptureVisionRouter.createInstance();
      }

      const result = await demo10RouterRef.current.capture(file, "ReadBarcodes_Balance");
      const items = (result as any).barcodeResultItems;

      if (items && items.length > 0) {
        for (const item of items) {
          const text = item.text;
          const format = formatBarcodeType(item.formatString);
          
          playDemo10Beep();

          const scanResult = {
            text,
            format,
            timestamp: Date.now(),
            fields: format === "PDF417" ? parseDemo10PDF417Data(text) : undefined
          };

          setDemo10Results(prev => [scanResult, ...prev].slice(0, 50));

          toast({
            title: `${format} Detected`,
            description: scanResult.fields 
              ? `License for ${scanResult.fields['First Name'] || ''} ${scanResult.fields['Last Name'] || ''}`.trim()
              : text.substring(0, 50) + (text.length > 50 ? '...' : ''),
          });
        }
      } else {
        toast({
          title: "No Barcode Found",
          description: "No barcode detected in image",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Failed to process image:", error);
      toast({
        title: "Processing Error",
        description: error instanceof Error ? error.message : "Failed to process image",
        variant: "destructive",
      });
    } finally {
      setIsDemo10Initializing(false);
      if (demo10FileInputRef.current) {
        demo10FileInputRef.current.value = "";
      }
    }
  };

  const toggleDemo11 = () => {
    if (showDemo11) {
      setShowDemo11(false);
      setDemo11Error("");
    } else {
      showDiagnosticBeforeDemo('demo11');
    }
  };

  const toggleDemo12 = () => {
    if (showDemo12) {
      setShowDemo12(false);
      setDemo12Error("");
      setDemo12Countdown(3);
    } else {
      showDiagnosticBeforeDemo('demo12');
    }
  };

  const toggleDemo13 = () => {
    if (showDemo13) {
      setShowDemo13(false);
      setDemo13Error("");
    } else {
      showDiagnosticBeforeDemo('demo13');
    }
  };

  // Save Demo 13 results
  const handleDemo13Save = async () => {
    try {
      setIsSavingDemo13(true);
      const imagePath = await uploadScanImage(demo13CapturedImage);
      
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanId: `demo13-${Date.now()}`,
          useCase: 'hello-world-demo-13-zxing',
          imageUrl: imagePath,
          rawText: demo13DecodedText,
          timestamp: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        toast({ 
          title: "PDF417 Barcode Scanned!", 
          description: `Saved ${demo13DecodedText.length} characters` 
        });
        queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        setDemo13ShowResults(false);
        setShowDemo13(false);
      } else {
        throw new Error('Failed to save scan');
      }
    } catch (error) {
      console.error('[Demo13] Error saving:', error);
      toast({ 
        title: "Error", 
        description: "Failed to save scan result", 
        variant: "destructive" 
      });
    } finally {
      setIsSavingDemo13(false);
    }
  };

  // Discard Demo 13 results and restart scanning
  const handleDemo13Discard = () => {
    setDemo13ShowResults(false);
    setDemo13DecodedText("");
    setDemo13CapturedImage("");
    setShowDemo13(false);
  };

  const toggleDemo14 = () => {
    if (showDemo14) {
      setShowDemo14(false);
      setDemo14Error("");
    } else {
      showDiagnosticBeforeDemo('demo14');
    }
  };

  // Save Demo 14 results
  const handleDemo14Save = async () => {
    try {
      setIsSavingDemo14(true);
      const imagePath = await uploadScanImage(demo14CapturedImage);
      
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanId: `demo14-${Date.now()}`,
          useCase: 'hello-world-demo-14-zxing',
          imageUrl: imagePath,
          rawText: demo14DecodedText,
          timestamp: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        toast({ 
          title: "PDF417 Barcode Scanned!", 
          description: `Saved ${demo14DecodedText.length} characters` 
        });
        queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        setDemo14ShowResults(false);
        setShowDemo14(false);
      } else {
        throw new Error('Failed to save scan');
      }
    } catch (error) {
      console.error('[Demo14] Error saving:', error);
      toast({ 
        title: "Error", 
        description: "Failed to save scan result", 
        variant: "destructive" 
      });
    } finally {
      setIsSavingDemo14(false);
    }
  };

  // Discard Demo 14 results and restart scanning
  const handleDemo14Discard = () => {
    setDemo14ShowResults(false);
    setDemo14DecodedText("");
    setDemo14CapturedImage("");
    setShowDemo14(false);
  };

  const toggleDemo15 = () => {
    if (showDemo15) {
      setShowDemo15(false);
      setDemo15Error("");
    } else {
      showDiagnosticBeforeDemo('demo15');
    }
  };

  // Save Demo 15 results
  const handleDemo15Save = async () => {
    try {
      setIsSavingDemo15(true);
      const imagePath = await uploadScanImage(demo15CapturedImage);
      
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanId: `demo15-${Date.now()}`,
          useCase: 'hello-world-demo-15-zxing',
          imageUrl: imagePath,
          rawText: demo15DecodedText,
          timestamp: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        toast({ 
          title: "PDF417 Barcode Scanned!", 
          description: `Saved ${demo15DecodedText.length} characters` 
        });
        queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        setDemo15ShowResults(false);
        setShowDemo15(false);
      } else {
        throw new Error('Failed to save scan');
      }
    } catch (error) {
      console.error('[Demo15] Error saving:', error);
      toast({ 
        title: "Error", 
        description: "Failed to save scan result", 
        variant: "destructive" 
      });
    } finally {
      setIsSavingDemo15(false);
    }
  };

  // Discard Demo 15 results and restart scanning
  const handleDemo15Discard = () => {
    setDemo15ShowResults(false);
    setDemo15DecodedText("");
    setDemo15CapturedImage("");
    setShowDemo15(false);
  };

  const toggleDemo16 = () => {
    if (showDemo16) {
      setShowDemo16(false);
      setDemo16Error("");
    } else {
      showDiagnosticBeforeDemo('demo16');
    }
  };

  // Save Demo 16 results
  const handleDemo16Save = async () => {
    try {
      setIsSavingDemo16(true);
      const imagePath = await uploadScanImage(demo16CapturedImage);
      
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanId: `demo16-${Date.now()}`,
          useCase: 'hello-world-demo-16-zxing',
          imageUrl: imagePath,
          rawText: demo16DecodedText,
          timestamp: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        toast({ 
          title: "PDF417 Barcode Scanned!", 
          description: `Saved ${demo16DecodedText.length} characters` 
        });
        queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        setDemo16ShowResults(false);
        setShowDemo16(false);
      } else {
        throw new Error('Failed to save scan');
      }
    } catch (error) {
      console.error('[Demo16] Error saving:', error);
      toast({ 
        title: "Error", 
        description: "Failed to save scan result", 
        variant: "destructive" 
      });
    } finally {
      setIsSavingDemo16(false);
    }
  };

  // Discard Demo 16 results and restart scanning
  const handleDemo16Discard = () => {
    setDemo16ShowResults(false);
    setDemo16DecodedText("");
    setDemo16CapturedImage("");
    setShowDemo16(false);
  };

  const toggleDemo17 = () => {
    if (showDemo17) {
      setShowDemo17(false);
      setDemo17Error("");
      setDemo17OcrGatePassed(false);
    } else {
      if (demo17DebugMode) {
        // Debug mode: show diagnostic popup first
        showDiagnosticBeforeDemo('demo17');
      } else {
        // Normal mode: skip diagnostic, go directly to camera
        setDemo17DecodedText("");
        setDemo17CapturedImage("");
        setDemo17ShowResults(false);
        setDemo17OcrGatePassed(false);
        setDemo17ScanStatus("Initializing camera...");
        setShowDemo17(true);
        setDemo17Error("");
      }
    }
  };

  // Save Demo 17 results
  const handleDemo17Save = async () => {
    try {
      setIsSavingDemo17(true);
      const imagePath = await uploadScanImage(demo17CapturedImage);
      
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanId: `demo17-${Date.now()}`,
          useCase: 'hello-world-demo-17-id-ocr',
          imageUrl: imagePath,
          rawText: demo17DecodedText,
          timestamp: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        toast({ 
          title: "ID OCR Scanned!", 
          description: `Saved ${demo17DecodedText.length} characters` 
        });
        queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        setDemo17ShowResults(false);
        setShowDemo17(false);
      } else {
        throw new Error('Failed to save scan');
      }
    } catch (error) {
      console.error('[Demo17] Error saving:', error);
      toast({ 
        title: "Error", 
        description: "Failed to save scan result", 
        variant: "destructive" 
      });
    } finally {
      setIsSavingDemo17(false);
    }
  };

  // Discard Demo 17 results and restart scanning
  const handleDemo17Discard = () => {
    setDemo17ShowResults(false);
    setDemo17DecodedText("");
    setDemo17CapturedImage("");
    setDemo17OcrGatePassed(false);
    setShowDemo17(false);
  };

  const toggleDemo18 = () => {
    if (showDemo18) {
      // Just stop stream - torch turns off automatically
      // DO NOT call applyConstraints - it causes "setPhotoOptions failed" error
      demo18TrackRef.current = null;
      setDemo18TorchOn(false);
      setDemo18UseDynamsoft(false); // Reset Dynamsoft mode when closing
      setShowDemo18(false);
      setDemo18Error("");
      setDemo18ShowFailure(false);
      setDemo18LastFrameImage("");
      setDemo18ShowSuccess(false);
      setDemo18ParsedData(null);
    } else {
      if (demo18DebugMode) {
        // Debug mode: show diagnostic popup first
        showDiagnosticBeforeDemo('demo18');
      } else {
        // Normal mode: skip diagnostic, go directly to camera
        setDemo18DecodedText("");
        setDemo18CapturedImage("");
        setDemo18ShowResults(false);
        setDemo18ShowSuccess(false);
        setDemo18ParsedData(null);
        setDemo18ScanStatus("Initializing camera...");
        setShowDemo18(true);
        setDemo18Error("");
      }
    }
  };

  // Rescan for Demo 18 (after failure) - restarts with Dynamsoft SDK instead of ZXing
  const handleDemo18Rescan = async () => {
    // Reset Demo18 failure state
    setDemo18ShowFailure(false);
    setDemo18LastFrameImage("");
    setDemo18ShowTimeout(false);
    setDemo18Countdown(10);
    setDemo18IsStable(false);
    setDemo18Error("");
    
    // Ensure Demo18 camera resources are fully released
    if (demo18StreamRef.current) {
      demo18StreamRef.current.getTracks().forEach(t => t.stop());
      demo18StreamRef.current = null;
    }
    demo18ScanningRef.current = false;
    
    // Clear any pending countdown interval
    if (demo18CountdownIntervalRef.current) {
      clearInterval(demo18CountdownIntervalRef.current);
      demo18CountdownIntervalRef.current = null;
    }
    
    // Turn off torch if it was on - check track is still live
    if (demo18TrackRef.current && demo18TorchOn) {
      try {
        if (demo18TrackRef.current.readyState === 'live') {
          await (demo18TrackRef.current as any).applyConstraints({ advanced: [{ torch: false }] });
        }
      } catch (e) {
        // Ignore torch errors - track may already be stopped
      }
      demo18TrackRef.current = null;
    }
    setDemo18TorchOn(false);
    
    // Dispose old Dynamsoft router if any
    if (demo18DynamsoftRouterRef.current) {
      try {
        demo18DynamsoftRouterRef.current.dispose();
      } catch (e) {
        // Ignore cleanup errors
      }
      demo18DynamsoftRouterRef.current = null;
    }
    
    // Wait for camera to be fully released
    await new Promise(resolve => setTimeout(resolve, 300));
    
    // Enable Dynamsoft mode - the useEffect will restart scanning automatically
    // when demo18UseDynamsoft changes since it's in the dependency array
    setDemo18UseDynamsoft(true);
    setDemo18ScanStatus("Initializing Dynamsoft scanner...");
  };

  // Save Demo 18 results
  const handleDemo18Save = async () => {
    try {
      setIsSavingDemo18(true);
      const imagePath = await uploadScanImage(demo18CapturedImage);
      
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanId: `demo18-${Date.now()}`,
          useCase: 'hello-world-demo-18-zxing',
          imageUrl: imagePath,
          rawText: demo18DecodedText,
          timestamp: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        toast({ 
          title: "PDF417 Barcode Scanned!", 
          description: `Saved ${demo18DecodedText.length} characters` 
        });
        queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        // Clean up - stream already stopped at decode time
        demo18TrackRef.current = null;
        setDemo18TorchOn(false);
        setDemo18UseDynamsoft(false); // Reset Dynamsoft mode when closing
        setDemo18ShowResults(false);
        setDemo18ShowFailure(false);
        setDemo18LastFrameImage("");
        setShowDemo18(false);
      } else {
        throw new Error('Failed to save scan');
      }
    } catch (error) {
      console.error('[Demo18] Error saving:', error);
      toast({ 
        title: "Error", 
        description: "Failed to save scan result", 
        variant: "destructive" 
      });
    } finally {
      setIsSavingDemo18(false);
    }
  };

  // Discard Demo 18 results and restart scanning
  const handleDemo18Discard = () => {
    // Stream already stopped at decode time, just clean up refs
    demo18TrackRef.current = null;
    setDemo18TorchOn(false);
    setDemo18UseDynamsoft(false); // Reset Dynamsoft mode when closing
    setDemo18ShowResults(false);
    setDemo18DecodedText("");
    setDemo18CapturedImage("");
    setShowDemo18(false);
  };
  
  // Handle OK button on success confirmation overlay
  const handleDemo18SuccessConfirm = async () => {
    setDemo18ShowSuccess(false);
    
    // Always close the scanner and return to menu
    // Clean up - stream already stopped at decode time
    demo18TrackRef.current = null;
    setDemo18TorchOn(false);
    setDemo18UseDynamsoft(false);
    setDemo18ShowResults(false);
    setDemo18ShowFailure(false);
    setDemo18LastFrameImage("");
    setShowDemo18(false); // Close scanner immediately
    
    // If debug mode is OFF, auto-save in background
    if (!demo18DebugMode) {
      try {
        setIsSavingDemo18(true);
        const imagePath = await uploadScanImage(demo18CapturedImage);
        
        const response = await fetch('/api/scans', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            scanId: `demo18-${Date.now()}`,
            useCase: `hello-world-demo-18-${demo18DecoderEngine.toLowerCase()}`,
            imageUrl: imagePath,
            rawText: demo18DecodedText,
            timestamp: new Date().toISOString(),
          }),
        });

        if (response.ok) {
          toast({ 
            title: "PDF417 Barcode Scanned!", 
            description: `Saved ${demo18DecodedText.length} characters` 
          });
          queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        } else {
          throw new Error('Failed to save scan');
        }
      } catch (error) {
        console.error('[Demo18] Auto-save error:', error);
        toast({ 
          title: "Error", 
          description: "Failed to save scan result", 
          variant: "destructive" 
        });
      } finally {
        setIsSavingDemo18(false);
        setDemo18ParsedData(null);
      }
    } else {
      // Debug mode ON - just clean up parsed data
      setDemo18ParsedData(null);
    }
  };

  // Demo 19 - Card Scan - Android (ocrII) with ImageCapture API
  const toggleDemo19 = () => {
    if (showDemo19) {
      setShowDemo19(false);
      setDemo19Error("");
      setDemo19OcrGatePassed(false);
      setDemo19TorchOn(false);
    } else {
      if (demo19DebugMode) {
        showDiagnosticBeforeDemo('demo19');
      } else {
        setDemo19DecodedText("");
        setDemo19CapturedImage("");
        setDemo19ShowResults(false);
        setDemo19OcrGatePassed(false);
        setDemo19ScanStatus("Initializing camera...");
        setShowDemo19(true);
        setDemo19Error("");
        setDemo19TorchOn(false);
      }
    }
  };
  
  // Toggle torch for Demo 19
  const toggleDemo19Torch = async () => {
    if (!demo19TrackRef.current) return;
    
    try {
      const newTorchState = !demo19TorchOn;
      await demo19TrackRef.current.applyConstraints({
        advanced: [{ torch: newTorchState } as any]
      });
      setDemo19TorchOn(newTorchState);
      console.log('[Demo19] Torch toggled:', newTorchState ? 'ON' : 'OFF');
    } catch (error) {
      console.warn('[Demo19] Could not toggle torch:', error);
    }
  };

  // Save Demo 19 results
  const handleDemo19Save = async () => {
    try {
      setIsSavingDemo19(true);
      const imagePath = await uploadScanImage(demo19CapturedImage);
      
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanId: `demo19-${Date.now()}`,
          useCase: 'hello-world-demo-19-id-ocr-ii',
          imageUrl: imagePath,
          rawText: demo19DecodedText,
          timestamp: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        toast({ 
          title: "ID OCR II Scanned!", 
          description: `Saved ${demo19DecodedText.length} characters` 
        });
        queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        setDemo19ShowResults(false);
        setShowDemo19(false);
      } else {
        throw new Error('Failed to save scan');
      }
    } catch (error) {
      console.error('[Demo19] Error saving:', error);
      toast({ 
        title: "Error", 
        description: "Failed to save scan result", 
        variant: "destructive" 
      });
    } finally {
      setIsSavingDemo19(false);
    }
  };

  // Discard Demo 19 results and restart scanning
  const handleDemo19Discard = () => {
    setDemo19ShowResults(false);
    setDemo19DecodedText("");
    setDemo19CapturedImage("");
    setDemo19OcrGatePassed(false);
    setShowDemo19(false);
  };

  // Toggle Demo 20 - Card Scan - Android (ocrIII) with Auto-Torch
  const toggleDemo20 = () => {
    if (showDemo20) {
      setShowDemo20(false);
      setDemo20Error("");
      setDemo20OcrGatePassed(false);
      setDemo20TorchOn(false);
      setDemo20AutoTorchEnabled(true);
    } else {
      if (demo20DebugMode) {
        showDiagnosticBeforeDemo('demo20');
      } else {
        setDemo20DecodedText("");
        setDemo20CapturedImage("");
        setDemo20ShowResults(false);
        setDemo20OcrGatePassed(false);
        setDemo20ScanStatus("Initializing camera...");
        setShowDemo20(true);
        setDemo20Error("");
        setDemo20TorchOn(false);
        setDemo20AutoTorchEnabled(true);
        setDemo20LightLevel("detecting...");
      }
    }
  };
  
  // Toggle torch for Demo 20 (manual override)
  const toggleDemo20Torch = async () => {
    if (!demo20TrackRef.current) return;
    
    try {
      const newTorchState = !demo20TorchOn;
      await demo20TrackRef.current.applyConstraints({
        advanced: [{ torch: newTorchState } as any]
      });
      setDemo20TorchOn(newTorchState);
      // When user manually toggles, disable auto-torch
      setDemo20AutoTorchEnabled(false);
      console.log('[Demo20] Manual torch toggle:', newTorchState ? 'ON' : 'OFF', '(auto-torch disabled)');
    } catch (error) {
      console.warn('[Demo20] Could not toggle torch:', error);
    }
  };
  
  // Toggle auto-torch for Demo 20
  const toggleDemo20AutoTorch = () => {
    setDemo20AutoTorchEnabled(prev => !prev);
    console.log('[Demo20] Auto-torch toggled:', !demo20AutoTorchEnabled ? 'ENABLED' : 'DISABLED');
  };

  // Save Demo 20 results
  const handleDemo20Save = async () => {
    try {
      setIsSavingDemo20(true);
      const imagePath = await uploadScanImage(demo20CapturedImage);
      
      const response = await fetch('/api/scans', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          scanId: `demo20-${Date.now()}`,
          useCase: 'hello-world-demo-20-id-ocr-iii-auto-torch',
          imageUrl: imagePath,
          rawText: demo20DecodedText,
          timestamp: new Date().toISOString(),
        }),
      });

      if (response.ok) {
        toast({ 
          title: "ID OCR III (Auto-Torch) Scanned!", 
          description: `Saved ${demo20DecodedText.length} characters` 
        });
        queryClient.invalidateQueries({ queryKey: ['/api/scans'] });
        setDemo20ShowResults(false);
        setShowDemo20(false);
      } else {
        throw new Error('Failed to save scan');
      }
    } catch (error) {
      console.error('[Demo20] Error saving:', error);
      toast({ 
        title: "Error", 
        description: "Failed to save scan result", 
        variant: "destructive" 
      });
    } finally {
      setIsSavingDemo20(false);
    }
  };

  // Discard Demo 20 results and restart scanning
  const handleDemo20Discard = () => {
    setDemo20ShowResults(false);
    setDemo20DecodedText("");
    setDemo20CapturedImage("");
    setDemo20OcrGatePassed(false);
    setShowDemo20(false);
  };

  // ZXing PDF417 Decode Function
  const decodeImageWithZXing = async (imageUrl: string) => {
    setSelectedScanImage(imageUrl);
    setDecodeDialogOpen(true);
    setDecodingImage(true);
    setDecodeResult(null);

    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Failed to load image"));
        img.src = imageUrl;
      });

      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.PDF_417]);
      hints.set(DecodeHintType.TRY_HARDER, true);
      
      const codeReader = new BrowserMultiFormatReader(hints);
      const result = await codeReader.decodeFromImageElement(img);
      const text = result.getText();
      
      setDecodeResult({
        success: true,
        text: text
      });
    } catch (error: any) {
      console.error('[ZXing Decode] Error:', error);
      setDecodeResult({
        success: false,
        error: error.message || "Failed to decode PDF417 barcode"
      });
    } finally {
      setDecodingImage(false);
    }
  };

  // Show loading state while checking authentication
  if (isCheckingAuth) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-muted-foreground">Checking device registration...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Device Diagnostic Dialog - Shows before each scan */}
      <DeviceDiagnosticDialog 
        open={showDiagnostic}
        onContinue={handleDiagnosticContinue}
      />
      
      {/* All Scanned Images Dialog */}
      <Dialog open={showAllImagesDialog} onOpenChange={setShowAllImagesDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Images className="h-5 w-5" />
              All Scanned Images
            </DialogTitle>
            <DialogDescription>
              View all previously scanned ID images
            </DialogDescription>
          </DialogHeader>
          
          <div className="mt-4">
            {allScansLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
              </div>
            ) : allScans?.scans && Array.isArray(allScans.scans) && allScans.scans.length > 0 ? (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                {allScans.scans.map((scan: any) => (
                  <div 
                    key={scan.id}
                    className="relative group rounded-lg overflow-hidden border bg-muted cursor-pointer"
                    data-testid={`all-images-item-${scan.id}`}
                    onClick={() => {
                      const imageUrl = scan.imageDataUrl || scan.imageUrl;
                      if (imageUrl) {
                        const printWindow = window.open('', '_blank');
                        if (printWindow) {
                          printWindow.document.write(`
                            <!DOCTYPE html>
                            <html>
                              <head>
                                <title>Scanned ID - ${scan.parsedFields?.firstName || ''} ${scan.parsedFields?.lastName || ''} - ${new Date(scan.timestamp).toLocaleDateString()}</title>
                                <style>
                                  body {
                                    margin: 0;
                                    padding: 20px;
                                    display: flex;
                                    flex-direction: column;
                                    align-items: center;
                                    font-family: system-ui, -apple-system, sans-serif;
                                    background: #f5f5f5;
                                  }
                                  .header {
                                    text-align: center;
                                    margin-bottom: 20px;
                                  }
                                  .header h1 {
                                    margin: 0 0 8px 0;
                                    font-size: 24px;
                                    color: #333;
                                  }
                                  .header p {
                                    margin: 0;
                                    color: #666;
                                    font-size: 14px;
                                  }
                                  img {
                                    max-width: 100%;
                                    max-height: 80vh;
                                    border: 1px solid #ddd;
                                    border-radius: 8px;
                                    box-shadow: 0 4px 12px rgba(0,0,0,0.1);
                                  }
                                  .print-btn {
                                    margin-top: 20px;
                                    padding: 12px 24px;
                                    font-size: 16px;
                                    background: #2563eb;
                                    color: white;
                                    border: none;
                                    border-radius: 6px;
                                    cursor: pointer;
                                  }
                                  .print-btn:hover {
                                    background: #1d4ed8;
                                  }
                                  @media print {
                                    .print-btn { display: none; }
                                    body { background: white; padding: 0; }
                                    .header { margin-bottom: 10px; }
                                  }
                                </style>
                              </head>
                              <body>
                                <div class="header">
                                  <h1>${scan.parsedFields?.firstName || ''} ${scan.parsedFields?.lastName || 'Scanned ID'}</h1>
                                  <p>Scanned: ${new Date(scan.timestamp).toLocaleString()}</p>
                                </div>
                                <img src="${imageUrl}" alt="Scanned ID" />
                                <button class="print-btn" onclick="window.print()">Print</button>
                              </body>
                            </html>
                          `);
                          printWindow.document.close();
                        }
                      }
                    }}
                  >
                    {/* Image */}
                    <div className="aspect-[4/3] bg-muted">
                      {(scan.imageDataUrl || scan.imageUrl) ? (
                        <img 
                          src={scan.imageDataUrl || scan.imageUrl} 
                          alt={`Scan ${scan.scanId}`}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Camera className="h-12 w-12 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    
                    {/* Info Overlay */}
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/80 to-transparent p-3">
                      <div className="text-white text-sm font-medium capitalize truncate">
                        {scan.useCase?.replace(/-/g, ' ') || 'Unknown'}
                      </div>
                      <div className="text-white/70 text-xs">
                        {new Date(scan.timestamp).toLocaleDateString()}
                      </div>
                      {scan.parsedFields?.firstName && scan.parsedFields?.lastName && (
                        <div className="text-white/70 text-xs truncate mt-1">
                          {scan.parsedFields.firstName} {scan.parsedFields.lastName}
                        </div>
                      )}
                    </div>
                    
                    {/* Badge */}
                    {scan.useCase?.startsWith('hello-world-demo-') && (
                      <Badge 
                        variant="secondary" 
                        className="absolute top-2 right-2 text-xs"
                      >
                        Demo {scan.useCase.replace('hello-world-demo-', '')}
                      </Badge>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-12 text-muted-foreground">
                <Camera className="h-12 w-12 mx-auto mb-4 opacity-50" />
                <p>No scanned images found</p>
              </div>
            )}
          </div>
          
          <DialogFooter className="mt-6">
            <Button 
              variant="outline" 
              onClick={() => setShowAllImagesDialog(false)}
              data-testid="button-close-all-images"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <Link href="/">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Scan ID II</h1>
              <p className="text-sm text-muted-foreground">Enhanced Driver's License Scanner</p>
            </div>
          </div>
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => setShowAllImagesDialog(true)}
            data-testid="button-all-images"
          >
            <Images className="h-4 w-4 mr-2" />
            All Images
          </Button>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-4 max-w-4xl">
        <div className="mb-4 text-center">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-purple-500/10 mb-2">
            <ScanBarcode className="h-6 w-6 text-purple-600" />
          </div>
          <h2 className="text-xl font-bold mb-1">Welcome to Scan ID II</h2>
          <p className="text-sm text-muted-foreground max-w-2xl mx-auto">
            Enhanced scanning experience with improved autofocus, Device Type 422 support, and advanced camera configuration options.
          </p>
        </div>

        {/* Recent Scanned Images Section */}
        <div className="mb-4">
          <h3 className="text-lg font-semibold mb-3">Recent Scanned Images</h3>
          {scansLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : recentScans?.scans && Array.isArray(recentScans.scans) && recentScans.scans.length > 0 ? (
            <Card className="overflow-hidden">
              <div data-testid="scans-container">
                {recentScans.scans.slice(0, 2).map((scan: any, index: number) => (
                  <div 
                    key={scan.id} 
                    className={`flex gap-3 p-3 hover-elevate ${index === 0 ? 'border-b' : ''}`}
                    data-testid={`scan-item-${scan.id}`}
                  >
                    {/* Thumbnail */}
                    <div className="flex-shrink-0 w-24 h-16 bg-muted rounded-md overflow-hidden">
                      {(scan.imageDataUrl || scan.imageUrl) ? (
                        <img 
                          src={scan.imageDataUrl || scan.imageUrl} 
                          alt={`Scan ${scan.scanId}`}
                          className="w-full h-full object-cover"
                          data-testid={`img-scan-${scan.id}`}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <Camera className="h-6 w-6 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    
                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="text-sm font-medium capitalize truncate">
                          {scan.useCase?.replace(/-/g, ' ') || 'Unknown'}
                        </div>
                        {scan.useCase?.startsWith('hello-world-demo-') && (
                          <Badge variant="secondary" className="text-xs flex-shrink-0">
                            Demo {scan.useCase.replace('hello-world-demo-', '')}
                          </Badge>
                        )}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(scan.timestamp).toLocaleString()}
                      </div>
                      {scan.parsedFields?.firstName && scan.parsedFields?.lastName && (
                        <div className="text-xs text-muted-foreground mt-1 truncate">
                          {scan.parsedFields.firstName} {scan.parsedFields.lastName}
                        </div>
                      )}
                    </div>
                    
                    {/* ZXing Decode Button */}
                    <div className="flex-shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => decodeImageWithZXing(scan.imageDataUrl || scan.imageUrl)}
                        data-testid={`button-decode-${scan.id}`}
                        className="h-8"
                      >
                        <FileSearch className="h-4 w-4 mr-1" />
                        Decode
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          ) : (
            <Card className="p-6 text-center">
              <p className="text-sm text-muted-foreground">No scans yet. Start by using one of the demo scanners below.</p>
            </Card>
          )}
        </div>

        {/* Hello World Demo 1 Section */}
        {!showHelloWorldDemo ? (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Hello World Demo 1</CardTitle>
                <Button 
                  onClick={toggleHelloWorldDemo} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                Fullscreen camera with 3-2-1 countdown, focus flash, and auto-capture
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="fixed inset-0 z-50">
            <div 
              className="absolute inset-0 bg-black"
              data-testid="dynamsoft-container"
            >
              {/* Dynamsoft Camera Container */}
              <div
                ref={demoContainerRef}
                className="dce-video-container"
                data-testid="demo-camera-view"
              ></div>
              
              {/* Top Controls Overlay */}
              <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/60 to-transparent p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="text-white hover:bg-white/20" 
                      data-testid="button-back"
                      onClick={toggleHelloWorldDemo}
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div className="text-white">
                      <h1 className="text-lg font-bold">Hello World Demo 1</h1>
                      <p className="text-xs text-white/80">Camera Capture Test</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Center Status Overlay */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                {!isSavingDemo && demoCountdown > 0 && (
                  <>
                    <div className="text-[120px] font-bold text-white animate-pulse">
                      {demoCountdown}
                    </div>
                    <div className="text-center px-4">
                      <p className="text-xl font-semibold mb-2 text-white">Get Ready!</p>
                      <p className="text-sm text-white/80">
                        Photo capturing in {demoCountdown} second{demoCountdown !== 1 ? 's' : ''}...
                      </p>
                    </div>
                  </>
                )}
                {isSavingDemo && (
                  <>
                    <Loader2 className="h-20 w-20 text-white animate-spin" />
                    <div className="text-center px-4">
                      <p className="text-xl font-semibold mb-2 text-white">Saving Image</p>
                      <p className="text-sm text-white/80">
                        Uploading to cloud storage...
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Flash Effect (Focus) */}
              {showFlash && (
                <div className="absolute inset-0 bg-white z-50 animate-pulse"></div>
              )}

              {/* Bottom Controls Overlay */}
              <div className="absolute bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-black/60 to-transparent p-6">
                <div className="flex flex-col items-center gap-4">
                  <Button
                    onClick={toggleHelloWorldDemo}
                    variant="destructive"
                    size="lg"
                    data-testid="button-close-demo"
                  >
                    <X className="mr-2 h-5 w-5" />
                    Close Demo
                  </Button>
                </div>
              </div>

              {/* Error Overlay */}
              {demoError && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                  <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                    <h3 className="text-lg font-semibold mb-2">Error</h3>
                    <p className="text-sm mb-4">{demoError}</p>
                    <Button onClick={toggleHelloWorldDemo} variant="destructive">
                      Close
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Hello World Demo 2 Section */}
        {!showDemo2 ? (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Hello World Demo 2</CardTitle>
                <Button 
                  onClick={toggleDemo2} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo2"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                Fullscreen Dynamsoft II camera (auto-captures after 2 seconds)
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="fixed inset-0 z-50">
            <div 
              className="absolute inset-0 bg-black"
              data-testid="demo2-dynamsoft-container"
            >
              {/* Dynamsoft Camera Container */}
              <div
                ref={demo2ContainerRef}
                className="dce-video-container"
                data-testid="demo2-camera-view"
              ></div>
              
              {/* Top Controls Overlay */}
              <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/60 to-transparent p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Button 
                      variant="ghost" 
                      size="icon" 
                      className="text-white hover:bg-white/20" 
                      data-testid="button-demo2-back"
                      onClick={toggleDemo2}
                    >
                      <ArrowLeft className="h-5 w-5" />
                    </Button>
                    <div className="text-white">
                      <h1 className="text-lg font-bold">Hello World Demo 2</h1>
                      <p className="text-xs text-white/80">Dynamsoft II Camera Test</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Center Status Overlay */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                {isSavingDemo2 && (
                  <>
                    <Loader2 className="h-20 w-20 text-white animate-spin" />
                    <div className="text-center px-4">
                      <p className="text-xl font-semibold mb-2 text-white">Saving Image</p>
                      <p className="text-sm text-white/80">
                        Uploading to cloud storage...
                      </p>
                    </div>
                  </>
                )}
              </div>

              {/* Bottom Controls Overlay */}
              <div className="absolute bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-black/60 to-transparent p-6">
                <div className="flex flex-col items-center gap-4">
                  <Button
                    onClick={toggleDemo2}
                    variant="destructive"
                    size="lg"
                    data-testid="button-close-demo2"
                  >
                    <X className="mr-2 h-5 w-5" />
                    Close Demo
                  </Button>
                </div>
              </div>

              {/* Error Overlay */}
              {demo2Error && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                  <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                    <h3 className="text-lg font-semibold mb-2">Error</h3>
                    <p className="text-sm mb-4">{demo2Error}</p>
                    <Button onClick={toggleDemo2} variant="destructive">
                      Close
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Hello World Demo 3 Section */}
        <Card className="mb-4">
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Hello World Demo 3</CardTitle>
              <Button 
                onClick={toggleDemo3} 
                variant={showDemo3 ? "destructive" : "default"}
                size="sm"
                data-testid="button-toggle-demo3"
              >
                {showDemo3 ? (
                  <>
                    <X className="h-4 w-4 mr-1" />
                    Close Demo
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4 mr-1" />
                    Start Demo
                  </>
                )}
              </Button>
            </div>
            <CardDescription className="text-sm">
              Simple camera capture demo (auto-captures after 2 seconds)
            </CardDescription>
          </CardHeader>
          {showDemo3 && (
            <CardContent className="pb-3">
              {demo3Error ? (
                <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">{demo3Error}</div>
              ) : (
                <div className="relative w-full rounded-md overflow-hidden bg-black" style={{ height: '400px' }}>
                  <video ref={demo3VideoRef} autoPlay playsInline muted className="w-full h-full object-cover" data-testid="demo3-video" />
                  <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 text-white text-sm bg-black/50 px-3 py-1 rounded">
                    {isSavingDemo3 ? 'Saving...' : 'Focusing...'}
                  </div>
                </div>
              )}
            </CardContent>
          )}
        </Card>

        {/* Hello World Demo 4 Section */}
        <Card className="mb-4">
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Hello World Demo 4</CardTitle>
              <Button 
                onClick={toggleDemo4} 
                variant={showDemo4 ? "destructive" : "default"}
                size="sm"
                data-testid="button-toggle-demo4"
              >
                {showDemo4 ? (
                  <>
                    <X className="h-4 w-4 mr-1" />
                    Close Demo
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4 mr-1" />
                    Start Demo
                  </>
                )}
              </Button>
            </div>
            <CardDescription className="text-sm">
              Simple camera capture demo (auto-captures after 2 seconds)
            </CardDescription>
          </CardHeader>
          {showDemo4 && (
            <CardContent className="pb-3">
              {demo4Error ? (
                <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">{demo4Error}</div>
              ) : (
                <div className="relative w-full rounded-md overflow-hidden bg-black" style={{ height: '400px' }}>
                  <video ref={demo4VideoRef} autoPlay playsInline muted className="w-full h-full object-cover" data-testid="demo4-video" />
                  <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 text-white text-sm bg-black/50 px-3 py-1 rounded">
                    {isSavingDemo4 ? 'Saving...' : 'Focusing...'}
                  </div>
                </div>
              )}
            </CardContent>
          )}
        </Card>

        {/* Hello World Demo 5 Section */}
        <Card className="mb-4">
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Hello World Demo 5</CardTitle>
              <Button 
                onClick={toggleDemo5} 
                variant={showDemo5 ? "destructive" : "default"}
                size="sm"
                data-testid="button-toggle-demo5"
              >
                {showDemo5 ? (
                  <>
                    <X className="h-4 w-4 mr-1" />
                    Close Demo
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4 mr-1" />
                    Start Demo
                  </>
                )}
              </Button>
            </div>
            <CardDescription className="text-sm">
              Simple camera capture demo (auto-captures after 2 seconds)
            </CardDescription>
          </CardHeader>
          {showDemo5 && (
            <CardContent className="pb-3">
              {demo5Error ? (
                <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">{demo5Error}</div>
              ) : (
                <div className="relative w-full rounded-md overflow-hidden bg-black" style={{ height: '400px' }}>
                  <video ref={demo5VideoRef} autoPlay playsInline muted className="w-full h-full object-cover" data-testid="demo5-video" />
                  <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 text-white text-sm bg-black/50 px-3 py-1 rounded">
                    {isSavingDemo5 ? 'Saving...' : 'Focusing...'}
                  </div>
                </div>
              )}
            </CardContent>
          )}
        </Card>

        {/* Hello World Demo 6 Section */}
        <Card className="mb-4">
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Hello World Demo 6</CardTitle>
              <Button 
                onClick={toggleDemo6} 
                variant={showDemo6 ? "destructive" : "default"}
                size="sm"
                data-testid="button-toggle-demo6"
              >
                {showDemo6 ? (
                  <>
                    <X className="h-4 w-4 mr-1" />
                    Close Demo
                  </>
                ) : (
                  <>
                    <Camera className="h-4 w-4 mr-1" />
                    Start Demo
                  </>
                )}
              </Button>
            </div>
            <CardDescription className="text-sm">
              Simple camera capture demo (auto-captures after 2 seconds)
            </CardDescription>
          </CardHeader>
          {showDemo6 && (
            <CardContent className="pb-3">
              {demo6Error ? (
                <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">{demo6Error}</div>
              ) : (
                <div className="relative w-full rounded-md overflow-hidden bg-black" style={{ height: '400px' }}>
                  <video ref={demo6VideoRef} autoPlay playsInline muted className="w-full h-full object-cover" data-testid="demo6-video" />
                  <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 text-white text-sm bg-black/50 px-3 py-1 rounded">
                    {isSavingDemo6 ? 'Saving...' : 'Focusing...'}
                  </div>
                </div>
              )}
            </CardContent>
          )}
        </Card>

        {/* Hello World Demo 10 Section - Full Dynamsoft II */}
        {!showDemo10 ? (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Hello World Demo 10</CardTitle>
                <Button 
                  onClick={toggleDemo10} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo10"
                >
                  <ScanBarcode className="h-4 w-4 mr-1" />
                  Start Scanner
                </Button>
              </div>
              <CardDescription className="text-sm">
                Auto-starts camera in Zonal Scan mode for barcode detection
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="fixed inset-0 z-50">
            <div 
              className="absolute inset-0 bg-black"
              data-testid="demo10-dynamsoft-container"
            >
              {/* Dynamsoft Camera Container */}
              <div
                ref={demo10ContainerRef}
                className="dce-video-container"
                data-testid="demo10-camera-view"
              ></div>
              
              {/* Top Controls Overlay */}
              <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/60 to-transparent p-4">
                <div className="flex items-center gap-3">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="text-white hover:bg-white/20" 
                    data-testid="button-demo10-back"
                    onClick={toggleDemo10}
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <div className="text-white">
                    <h1 className="text-lg font-bold">Hello World Demo 10</h1>
                    <p className="text-xs text-white/80">Zonal Barcode Scanner</p>
                  </div>
                </div>
              </div>

              {/* Center Status Overlay - Initializing */}
              {isDemo10Initializing && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                  <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                  <div className="text-center px-4">
                    <p className="text-xl font-semibold mb-2 text-white">Starting Camera...</p>
                    <p className="text-sm text-white/80">Please wait</p>
                  </div>
                </div>
              )}

              {/* Live Data Overlay */}
              {demo10LiveData && (
                <div className="absolute inset-0 flex items-end justify-center p-4 z-30 pointer-events-none">
                  <div className="bg-black/80 backdrop-blur-sm text-white p-4 rounded-lg max-w-full overflow-auto max-h-[60%]">
                    <div className="text-xs font-mono whitespace-pre-wrap break-all">
                      {demo10LiveData}
                    </div>
                  </div>
                </div>
              )}

              {/* Error Overlay */}
              {demo10Error && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                  <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                    <h3 className="text-lg font-semibold mb-2">Error</h3>
                    <p className="text-sm mb-4">{demo10Error}</p>
                    <Button onClick={toggleDemo10} variant="destructive">
                      Close
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Hello World Demo 11 Section - Auto-Capture */}
        {!showDemo11 ? (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Hello World Demo 11</CardTitle>
                <Button 
                  onClick={toggleDemo11} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo11"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                Auto-capture image on camera focus (Dynamsoft II with guide lines)
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="fixed inset-0 z-50">
            <div 
              className="absolute inset-0 bg-black"
              data-testid="demo11-dynamsoft-container"
            >
              {/* Dynamsoft Camera Container */}
              <div
                ref={demo11ContainerRef}
                className="dce-video-container"
                data-testid="demo11-camera-view"
              ></div>
              
              {/* Top Controls Overlay */}
              <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/60 to-transparent p-4">
                <div className="flex items-center gap-3">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="text-white hover:bg-white/20" 
                    data-testid="button-demo11-back"
                    onClick={toggleDemo11}
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <div className="text-white">
                    <h1 className="text-lg font-bold">Hello World Demo 11</h1>
                    <p className="text-xs text-white/80">Auto-Capture on Focus</p>
                  </div>
                </div>
              </div>

              {/* Center Status Overlay */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                {isSavingDemo11 ? (
                  <>
                    <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                    <div className="text-center px-4">
                      <p className="text-xl font-semibold mb-2 text-white">Saving Image...</p>
                      <p className="text-sm text-white/80">Please wait</p>
                    </div>
                  </>
                ) : (
                  <>
                    <Camera className="h-20 w-20 text-white/60" />
                    <div className="text-center px-4">
                      <p className="text-xl font-semibold mb-2 text-white">Focusing...</p>
                      <p className="text-sm text-white/80">Image will auto-capture when ready</p>
                    </div>
                  </>
                )}
              </div>

              {/* Error Overlay */}
              {demo11Error && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                  <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                    <h3 className="text-lg font-semibold mb-2">Error</h3>
                    <p className="text-sm mb-4">{demo11Error}</p>
                    <Button onClick={toggleDemo11} variant="destructive">
                      Close
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Hello World Demo 12 Section - Auto-Capture */}
        {!showDemo12 ? (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Hello World Demo 12</CardTitle>
                <Button 
                  onClick={toggleDemo12} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo12"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                3-second countdown with auto-capture (4K resolution with orange guide lines)
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="fixed inset-0 z-50">
            <div 
              className="absolute inset-0 bg-black"
              data-testid="demo12-dynamsoft-container"
            >
              {/* Dynamsoft Camera Container */}
              <div
                ref={demo12ContainerRef}
                className="dce-video-container"
                data-testid="demo12-camera-view"
              ></div>
              
              {/* Top Controls Overlay */}
              <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/60 to-transparent p-4">
                <div className="flex items-center gap-3">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="text-white hover:bg-white/20" 
                    data-testid="button-demo12-back"
                    onClick={toggleDemo12}
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <div className="text-white">
                    <h1 className="text-lg font-bold">Hello World Demo 12</h1>
                    <p className="text-xs text-white/80">Auto-Capture on Focus</p>
                  </div>
                </div>
              </div>

              {/* Center Status Overlay */}
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                {isSavingDemo12 ? (
                  <>
                    <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                    <div className="text-center px-4">
                      <p className="text-xl font-semibold mb-2 text-white">Saving Image...</p>
                      <p className="text-sm text-white/80">Please wait</p>
                    </div>
                  </>
                ) : demo12Countdown > 0 ? (
                  <>
                    <div className="text-center">
                      <div 
                        className="text-9xl font-bold text-white drop-shadow-2xl animate-pulse"
                        data-testid="demo12-countdown"
                      >
                        {demo12Countdown}
                      </div>
                      <p className="text-lg text-white/90 mt-4">Get ready...</p>
                    </div>
                  </>
                ) : (
                  <>
                    <Camera className="h-20 w-20 text-white/60" />
                    <div className="text-center px-4">
                      <p className="text-xl font-semibold mb-2 text-white">Capturing...</p>
                    </div>
                  </>
                )}
              </div>

              {/* Error Overlay */}
              {demo12Error && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                  <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                    <h3 className="text-lg font-semibold mb-2">Error</h3>
                    <p className="text-sm mb-4">{demo12Error}</p>
                    <Button onClick={toggleDemo12} variant="destructive">
                      Close
                    </Button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Hello World Demo 13 Section - ZXing PDF417 Continuous Scanning (iOS 16 Optimized) */}
        {!showDemo13 ? (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Hello World Demo 13</CardTitle>
                <Button 
                  onClick={toggleDemo13} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo13"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                ZXing PDF417 continuous scanning (iOS 16 optimized, 1920×1080 @ 30fps)
              </CardDescription>
            </CardHeader>
          </Card>
        ) : (
          <div className="fixed inset-0 z-50 bg-black">
            {/* Video Element for Camera Feed */}
            <video
              ref={demo13VideoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              data-testid="demo13-video"
            />
            
            {/* Overlay Canvas for Orange Guide Lines */}
            <canvas
              ref={demo13OverlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              data-testid="demo13-overlay-canvas"
            />
            
            {/* Hidden Canvas for Frame Capture */}
            <canvas
              ref={demo13CanvasRef}
              className="hidden"
              data-testid="demo13-canvas"
            />
            
            {/* Top Controls Overlay */}
            <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-white hover:bg-white/20" 
                  data-testid="button-demo13-back"
                  onClick={toggleDemo13}
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="text-white">
                  <h1 className="text-lg font-bold">Hello World Demo 13</h1>
                  <p className="text-xs text-white/80">ZXing PDF417 Scanner (iOS 16)</p>
                </div>
              </div>
            </div>

            {/* Center Status Overlay */}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
              {isSavingDemo13 ? (
                <>
                  <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                  <div className="text-center px-4">
                    <p className="text-xl font-semibold mb-2 text-white">Saving Scan...</p>
                    <p className="text-sm text-white/80">Please wait</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-black/50 backdrop-blur-sm rounded-lg p-6 max-w-md mx-4">
                    <div className="flex items-center gap-3 mb-3">
                      <Camera className="h-8 w-8 text-white/80 animate-pulse" />
                      <div>
                        <p className="text-lg font-semibold text-white">{demo13ScanStatus}</p>
                        <p className="text-xs text-white/70">Position barcode in view</p>
                      </div>
                    </div>
                    <div className="text-xs text-white/60">
                      • 1920×1080 resolution @ 30fps<br/>
                      • Continuous frame scanning<br/>
                      • Optimized for iOS 16
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Error Overlay */}
            {demo13Error && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                  <h3 className="text-lg font-semibold mb-2">Error</h3>
                  <p className="text-sm mb-4">{demo13Error}</p>
                  <Button onClick={toggleDemo13} variant="destructive">
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* Results Dialog Overlay */}
            {demo13ShowResults && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                      <CheckCircle className="h-6 w-6 text-green-500" />
                      PDF417 Decoded Successfully!
                    </h2>
                    
                    {/* Captured Image Preview */}
                    {demo13CapturedImage && (
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold mb-2">Captured Image:</h3>
                        <img 
                          src={demo13CapturedImage} 
                          alt="Captured barcode" 
                          className="w-full rounded-lg border"
                        />
                      </div>
                    )}
                    
                    {/* Decoded Text */}
                    <div className="mb-6">
                      <h3 className="text-sm font-semibold mb-2">
                        Decoded Text ({demo13DecodedText.length} characters):
                      </h3>
                      <div className="bg-muted p-4 rounded-lg border max-h-60 overflow-y-auto">
                        <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                          {demo13DecodedText}
                        </pre>
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <Button
                        onClick={handleDemo13Save}
                        disabled={isSavingDemo13}
                        className="flex-1"
                        data-testid="button-demo13-save"
                      >
                        {isSavingDemo13 ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4 mr-2" />
                            Save & Continue
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={handleDemo13Discard}
                        variant="outline"
                        disabled={isSavingDemo13}
                        data-testid="button-demo13-discard"
                      >
                        <X className="h-4 w-4 mr-2" />
                        Discard
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Hello World Demo 14 Section - ZXing PDF417 Continuous Scanning (iOS 16 Optimized) */}
        {!showDemo14 && !showDemo15 ? (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Hello World Demo 14</CardTitle>
                <Button 
                  onClick={toggleDemo14} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo14"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                ZXing PDF417 continuous scanning (iOS 16 optimized, 1920×1080 @ 30fps)
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}

        {showDemo14 && (
          <div className="fixed inset-0 z-50 bg-black">
            {/* Video Element for Camera Feed */}
            <video
              ref={demo14VideoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              data-testid="demo14-video"
            />
            
            {/* Overlay Canvas for Orange Guide Lines */}
            <canvas
              ref={demo14OverlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              data-testid="demo14-overlay-canvas"
            />
            
            {/* Hidden Canvas for Frame Capture */}
            <canvas
              ref={demo14CanvasRef}
              className="hidden"
              data-testid="demo14-canvas"
            />
            
            {/* Top Controls Overlay */}
            <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-white hover:bg-white/20" 
                  data-testid="button-demo14-back"
                  onClick={toggleDemo14}
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="text-white">
                  <h1 className="text-lg font-bold">Hello World Demo 14</h1>
                  <p className="text-xs text-white/80">ZXing PDF417 Scanner (iOS 16)</p>
                </div>
              </div>
            </div>

            {/* Center Status Overlay */}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
              {isSavingDemo14 ? (
                <>
                  <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                  <div className="text-center px-4">
                    <p className="text-xl font-semibold mb-2 text-white">Saving Scan...</p>
                    <p className="text-sm text-white/80">Please wait</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-black/50 backdrop-blur-sm rounded-lg p-6 max-w-md mx-4">
                    <div className="flex items-center gap-3 mb-3">
                      <Camera className="h-8 w-8 text-white/80 animate-pulse" />
                      <div>
                        <p className="text-lg font-semibold text-white">{demo14ScanStatus}</p>
                        <p className="text-xs text-white/70">Position barcode in view</p>
                      </div>
                    </div>
                    <div className="text-xs text-white/60">
                      • 1920×1080 resolution @ 30fps<br/>
                      • Continuous frame scanning<br/>
                      • Optimized for iOS 16
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Error Overlay */}
            {demo14Error && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                  <h3 className="text-lg font-semibold mb-2">Error</h3>
                  <p className="text-sm mb-4">{demo14Error}</p>
                  <Button onClick={toggleDemo14} variant="destructive">
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* Results Dialog Overlay */}
            {demo14ShowResults && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                      <CheckCircle className="h-6 w-6 text-green-500" />
                      PDF417 Decoded Successfully!
                    </h2>
                    
                    {/* Captured Image Preview */}
                    {demo14CapturedImage && (
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold mb-2">Captured Image:</h3>
                        <img 
                          src={demo14CapturedImage} 
                          alt="Captured barcode" 
                          className="w-full rounded-lg border"
                        />
                      </div>
                    )}
                    
                    {/* Decoded Text */}
                    <div className="mb-6">
                      <h3 className="text-sm font-semibold mb-2">
                        Decoded Text ({demo14DecodedText.length} characters):
                      </h3>
                      <div className="bg-muted p-4 rounded-lg border max-h-60 overflow-y-auto">
                        <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                          {demo14DecodedText}
                        </pre>
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <Button
                        onClick={handleDemo14Save}
                        disabled={isSavingDemo14}
                        className="flex-1"
                        data-testid="button-demo14-save"
                      >
                        {isSavingDemo14 ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4 mr-2" />
                            Save & Continue
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={handleDemo14Discard}
                        variant="outline"
                        disabled={isSavingDemo14}
                        data-testid="button-demo14-discard"
                      >
                        <X className="h-4 w-4 mr-2" />
                        Discard
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Card Scan - os16 Section - ZXing PDF417 Continuous Scanning (Copy of Demo 14) */}
        {!showDemo14 && !showDemo15 ? (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Card Scan - os16</CardTitle>
                <Button 
                  onClick={toggleDemo15} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo15"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                ZXing PDF417 continuous scanning (Copy of Demo 14)
              </CardDescription>
            </CardHeader>
          </Card>
        ) : null}

        {showDemo15 && (
          <div className="fixed inset-0 z-50 bg-black">
            {/* Video Element for Camera Feed */}
            <video
              ref={demo15VideoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              data-testid="demo15-video"
            />
            
            {/* Overlay Canvas for Orange Guide Lines */}
            <canvas
              ref={demo15OverlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              data-testid="demo15-overlay-canvas"
            />
            
            {/* Hidden Canvas for Frame Capture */}
            <canvas
              ref={demo15CanvasRef}
              className="hidden"
              data-testid="demo15-canvas"
            />
            
            {/* Top Controls Overlay */}
            <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-white hover:bg-white/20" 
                  data-testid="button-demo15-back"
                  onClick={toggleDemo15}
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="text-white">
                  <h1 className="text-lg font-bold">Card Scan - os16</h1>
                  <p className="text-xs text-white/80">ZXing PDF417 Scanner (Copy of Demo 14)</p>
                </div>
              </div>
            </div>

            {/* Center Status Overlay */}
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
              {isSavingDemo15 ? (
                <>
                  <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                  <div className="text-center px-4">
                    <p className="text-xl font-semibold mb-2 text-white">Saving Scan...</p>
                    <p className="text-sm text-white/80">Please wait</p>
                  </div>
                </>
              ) : (
                <>
                  <div className="bg-black/50 backdrop-blur-sm rounded-lg p-6 max-w-md mx-4">
                    <div className="flex items-center gap-3 mb-3">
                      <Camera className="h-8 w-8 text-white/80 animate-pulse" />
                      <div>
                        <p className="text-lg font-semibold text-white">{demo15ScanStatus}</p>
                        <p className="text-xs text-white/70">Position barcode in view</p>
                      </div>
                    </div>
                    <div className="text-xs text-white/60">
                      • 1920×1080 resolution @ 30fps<br/>
                      • Continuous frame scanning<br/>
                      • Optimized for iOS 16
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Error Overlay */}
            {demo15Error && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                  <h3 className="text-lg font-semibold mb-2">Error</h3>
                  <p className="text-sm mb-4">{demo15Error}</p>
                  <Button onClick={toggleDemo15} variant="destructive">
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* Results Dialog Overlay */}
            {demo15ShowResults && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                      <CheckCircle className="h-6 w-6 text-green-500" />
                      PDF417 Decoded Successfully!
                    </h2>
                    
                    {/* Captured Image Preview */}
                    {demo15CapturedImage && (
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold mb-2">Captured Image:</h3>
                        <img 
                          src={demo15CapturedImage} 
                          alt="Captured barcode" 
                          className="w-full rounded-lg border"
                        />
                      </div>
                    )}
                    
                    {/* Decoded Text */}
                    <div className="mb-6">
                      <h3 className="text-sm font-semibold mb-2">
                        Decoded Text ({demo15DecodedText.length} characters):
                      </h3>
                      <div className="bg-muted p-4 rounded-lg border max-h-60 overflow-y-auto">
                        <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                          {demo15DecodedText}
                        </pre>
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <Button
                        onClick={handleDemo15Save}
                        disabled={isSavingDemo15}
                        className="flex-1"
                        data-testid="button-demo15-save"
                      >
                        {isSavingDemo15 ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4 mr-2" />
                            Save & Continue
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={handleDemo15Discard}
                        variant="outline"
                        disabled={isSavingDemo15}
                        data-testid="button-demo15-discard"
                      >
                        <X className="h-4 w-4 mr-2" />
                        Discard
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Card Scan - Android (pdf417) Section - ZXing PDF417 Continuous Scanning (Copy of Demo 15) */}
        {!showDemo14 && !showDemo15 && !showDemo16 && !showDemo17 && !showDemo18 && !showDemo19 && (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Card Scan - Android (pdf417)</CardTitle>
                <Button 
                  onClick={toggleDemo16} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo16"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                PDF417 scanner with frame stability detection and 10-second countdown
              </CardDescription>
            </CardHeader>
          </Card>
        )}

        {/* Card Scan - Android (ocr) Section - ID OCR Scanner */}
        {!showDemo14 && !showDemo15 && !showDemo16 && !showDemo17 && !showDemo18 && !showDemo19 && (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Card Scan - Android (ocr)</CardTitle>
                <Button 
                  onClick={toggleDemo17} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo17"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                ID OCR scanner with frame stability detection and 10-second countdown
              </CardDescription>
              <div className="flex items-center gap-2 mt-2">
                <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={demo17DebugMode}
                    onChange={(e) => setDemo17DebugMode(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300"
                    data-testid="checkbox-demo17-debug"
                  />
                  Debug Mode (show device & camera config dialogs)
                </label>
              </div>
            </CardHeader>
          </Card>
        )}

        {/* Card Scan - Android (pdf417f2) Section - ZXing PDF417 (Copy of Demo 16) */}
        {!showDemo14 && !showDemo15 && !showDemo16 && !showDemo17 && !showDemo18 && !showDemo19 && (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Card Scan - Android (pdf417f2)</CardTitle>
                <Button 
                  onClick={toggleDemo18} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo18"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                PDF417 scanner with frame stability detection and 10-second countdown
              </CardDescription>
              <div className="flex items-center gap-2 mt-2">
                <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={demo18DebugMode}
                    onChange={(e) => setDemo18DebugMode(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300"
                    data-testid="checkbox-demo18-debug"
                  />
                  Debug Mode (show device & camera config dialogs)
                </label>
              </div>
            </CardHeader>
          </Card>
        )}

        {/* Card Scan - Android (ocrII) Section - ID OCR Scanner with ImageCapture API */}
        {!showDemo14 && !showDemo15 && !showDemo16 && !showDemo17 && !showDemo18 && !showDemo19 && !showDemo20 && (
          <Card className="mb-4">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Card Scan - Android (ocrII)</CardTitle>
                <Button 
                  onClick={toggleDemo19} 
                  variant="default"
                  size="sm"
                  data-testid="button-toggle-demo19"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                ID OCR scanner with ImageCapture API for high-resolution photo capture
              </CardDescription>
              <div className="flex items-center gap-2 mt-2">
                <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={demo19DebugMode}
                    onChange={(e) => setDemo19DebugMode(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300"
                    data-testid="checkbox-demo19-debug"
                  />
                  Debug Mode (show device & camera config dialogs)
                </label>
              </div>
            </CardHeader>
          </Card>
        )}

        {/* Card Scan - Android (ocrIII) Section - ID OCR Scanner with AUTO-TORCH Detection */}
        {!showDemo14 && !showDemo15 && !showDemo16 && !showDemo17 && !showDemo18 && !showDemo19 && !showDemo20 && (
          <Card className="mb-4 border-cyan-500/30">
            <CardHeader className="py-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base flex items-center gap-2">
                  Card Scan - Android (ocrIII)
                  <span className="text-xs bg-cyan-500/20 text-cyan-600 dark:text-cyan-400 px-2 py-0.5 rounded">AUTO-TORCH</span>
                </CardTitle>
                <Button 
                  onClick={toggleDemo20} 
                  variant="default"
                  size="sm"
                  className="bg-cyan-600 hover:bg-cyan-700"
                  data-testid="button-toggle-demo20"
                >
                  <Camera className="h-4 w-4 mr-1" />
                  Start Demo
                </Button>
              </div>
              <CardDescription className="text-sm">
                ID OCR scanner with <strong>automatic torch detection</strong> - enables flashlight when low light is detected
              </CardDescription>
              <div className="flex items-center gap-2 mt-2">
                <label className="flex items-center gap-2 text-sm text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={demo20DebugMode}
                    onChange={(e) => setDemo20DebugMode(e.target.checked)}
                    className="h-4 w-4 rounded border-gray-300"
                    data-testid="checkbox-demo20-debug"
                  />
                  Debug Mode (show device & camera config dialogs)
                </label>
              </div>
            </CardHeader>
          </Card>
        )}

        {showDemo16 && (
          <div className="fixed inset-0 z-50 bg-black">
            {/* Video Element for Camera Feed */}
            <video
              ref={demo16VideoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              data-testid="demo16-video"
            />
            
            {/* Overlay Canvas for Orange Guide Lines */}
            <canvas
              ref={demo16OverlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              data-testid="demo16-overlay-canvas"
            />
            
            {/* Hidden Canvas for Frame Capture */}
            <canvas
              ref={demo16CanvasRef}
              className="hidden"
              data-testid="demo16-canvas"
            />
            
            {/* Top Controls Overlay */}
            <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-white hover:bg-white/20" 
                  data-testid="button-demo16-back"
                  onClick={toggleDemo16}
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="text-white">
                  <h1 className="text-lg font-bold">Card Scan - Android (pdf417)</h1>
                  <p className="text-xs text-white/80">Frame Stability Detection + 10s Countdown</p>
                </div>
              </div>
            </div>

            {/* Countdown Display (above scan box) */}
            {!isSavingDemo16 && !demo16ShowResults && demo16Countdown > 0 && (
              <div 
                className={`absolute left-1/2 -translate-x-1/2 z-40 text-white text-6xl font-black drop-shadow-[0_0_10px_rgba(0,0,0,0.9)] transition-opacity duration-300 ${demo16Countdown === 0 ? 'opacity-0 scale-90' : 'opacity-100'}`}
                style={{ top: 'calc(35vh - 70px)' }}
                data-testid="demo16-countdown"
              >
                {demo16Countdown}
              </div>
            )}
            
            {/* Bottom Hint */}
            {!isSavingDemo16 && !demo16ShowResults && !demo16ShowTimeout && (
              <div className="absolute left-0 right-0 bottom-8 text-center text-sm text-white/80 drop-shadow-[0_0_4px_rgba(0,0,0,0.9)] z-25 pointer-events-none">
                Hold the ID steady inside the frame.
              </div>
            )}
            
            {/* Timeout Message */}
            {demo16ShowTimeout && (
              <div className="absolute inset-0 flex items-center justify-center text-center px-6 text-black text-4xl font-black z-45 pointer-events-none transition-opacity duration-400 animate-in fade-in"
                data-testid="demo16-timeout-message"
              >
                No Barcode Detected. Ending Scan…
              </div>
            )}
            
            {/* Saving Overlay */}
            {isSavingDemo16 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                <div className="text-center px-4">
                  <p className="text-xl font-semibold mb-2 text-white">Saving Scan...</p>
                  <p className="text-sm text-white/80">Please wait</p>
                </div>
              </div>
            )}

            {/* Error Overlay */}
            {demo16Error && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                  <h3 className="text-lg font-semibold mb-2">Error</h3>
                  <p className="text-sm mb-4">{demo16Error}</p>
                  <Button onClick={toggleDemo16} variant="destructive">
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* Results Dialog Overlay */}
            {demo16ShowResults && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                      <CheckCircle className="h-6 w-6 text-green-500" />
                      PDF417 Decoded Successfully!
                    </h2>
                    
                    {/* Captured Image Preview */}
                    {demo16CapturedImage && (
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold mb-2">Captured Image:</h3>
                        <img 
                          src={demo16CapturedImage} 
                          alt="Captured barcode" 
                          className="w-full rounded-lg border"
                        />
                      </div>
                    )}
                    
                    {/* Decoded Text */}
                    <div className="mb-6">
                      <h3 className="text-sm font-semibold mb-2">
                        Decoded Text ({demo16DecodedText.length} characters):
                      </h3>
                      <div className="bg-muted p-4 rounded-lg border max-h-60 overflow-y-auto">
                        <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                          {demo16DecodedText}
                        </pre>
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <Button
                        onClick={handleDemo16Save}
                        disabled={isSavingDemo16}
                        className="flex-1"
                        data-testid="button-demo16-save"
                      >
                        {isSavingDemo16 ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4 mr-2" />
                            Save & Continue
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={handleDemo16Discard}
                        variant="outline"
                        disabled={isSavingDemo16}
                        data-testid="button-demo16-discard"
                      >
                        <X className="h-4 w-4 mr-2" />
                        Discard
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {showDemo17 && (
          <div className="fixed inset-0 z-50 bg-black">
            {/* DEBUG STATUS BAR - Only visible when debug mode is on */}
            {demo17DebugMode && (
              <div className="absolute top-16 left-2 right-2 z-[100] bg-yellow-500 text-black text-xs p-2 rounded font-mono">
                GATE:{demo17OcrGatePassed?'YES':'no'} | RESULTS:{demo17ShowResults?'YES':'no'} | TEXT:{demo17DecodedText.length} | TIMEOUT:{demo17ShowTimeout?'YES':'no'} | SAVING:{isSavingDemo17?'YES':'no'}
              </div>
            )}
            
            {/* Video Element for Camera Feed */}
            <video
              ref={demo17VideoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              data-testid="demo17-video"
            />
            
            {/* Overlay Canvas for Orange Guide Lines */}
            <canvas
              ref={demo17OverlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              data-testid="demo17-overlay-canvas"
            />
            
            {/* Hidden Canvas for Frame Capture */}
            <canvas
              ref={demo17CanvasRef}
              className="hidden"
              data-testid="demo17-canvas"
            />
            
            {/* Top Controls Overlay */}
            <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-white hover:bg-white/20" 
                  data-testid="button-demo17-back"
                  onClick={toggleDemo17}
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="text-white">
                  <h1 className="text-lg font-bold">Card Scan - Android (ocr)</h1>
                  <p className="text-xs text-white/80">Frame Stability Detection + 10s Countdown</p>
                </div>
              </div>
            </div>

            {/* Countdown Display (above scan box) */}
            {!isSavingDemo17 && !demo17ShowResults && demo17Countdown > 0 && (
              <div 
                className={`absolute left-1/2 -translate-x-1/2 z-40 text-white text-6xl font-black drop-shadow-[0_0_10px_rgba(0,0,0,0.9)] transition-opacity duration-300 ${demo17Countdown === 0 ? 'opacity-0 scale-90' : 'opacity-100'}`}
                style={{ top: 'calc(35vh - 70px)' }}
                data-testid="demo17-countdown"
              >
                {demo17Countdown}
              </div>
            )}
            
            {/* BIG GREEN CHECKMARK with OK button - Shows when OCR gate passes */}
            {demo17OcrGatePassed && !demo17ShowResults && (
              <div className="absolute inset-0 flex flex-col items-center justify-center z-50 animate-in fade-in zoom-in duration-300">
                <Check className="h-48 w-48 text-green-500 drop-shadow-[0_0_20px_rgba(34,197,94,0.8)]" strokeWidth={4} />
                <Button 
                  onClick={() => setDemo17ShowResults(true)}
                  className="mt-8 px-8 py-3 text-lg font-bold bg-green-500 hover:bg-green-600"
                  data-testid="button-demo17-ok"
                >
                  OK - View Results
                </Button>
              </div>
            )}
            
            {/* Status Display - Shows OCR gate and full OCR status (only in debug mode) */}
            {demo17DebugMode && !isSavingDemo17 && !demo17ShowResults && !demo17ShowTimeout && (
              <div 
                className="absolute left-0 right-0 z-40 text-center px-4"
                style={{ bottom: 'calc(40vh + 30px)' }}
              >
                <div className={`rounded-lg px-4 py-2 inline-block ${demo17OcrGatePassed ? 'bg-green-500/90' : 'bg-black/70'}`}>
                  <p className="text-white text-sm font-medium" data-testid="demo17-status">
                    {demo17ScanStatus}
                  </p>
                  <p className="text-white/60 text-xs mt-1">
                    Gate: {demo17OcrGatePassed ? 'PASSED' : 'pending'} | Results: {demo17ShowResults ? 'yes' : 'no'} | Text: {demo17DecodedText.length}
                  </p>
                </div>
              </div>
            )}
            
            {/* Bottom Hint */}
            {!isSavingDemo17 && !demo17ShowResults && !demo17ShowTimeout && (
              <div className="absolute left-0 right-0 bottom-8 text-center text-sm text-white/80 drop-shadow-[0_0_4px_rgba(0,0,0,0.9)] z-25 pointer-events-none">
                Hold the ID steady inside the frame.
              </div>
            )}
            
            {/* Timeout Message */}
            {demo17ShowTimeout && (
              <div className="absolute inset-0 flex items-center justify-center text-center px-6 text-black text-4xl font-black z-45 pointer-events-none transition-opacity duration-400 animate-in fade-in"
                data-testid="demo17-timeout-message"
              >
                No Barcode Detected. Ending Scan…
              </div>
            )}
            
            {/* Saving Overlay */}
            {isSavingDemo17 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                <div className="text-center px-4">
                  <p className="text-xl font-semibold mb-2 text-white">Saving Scan...</p>
                  <p className="text-sm text-white/80">Please wait</p>
                </div>
              </div>
            )}

            {/* Error Overlay */}
            {demo17Error && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                  <h3 className="text-lg font-semibold mb-2">Error</h3>
                  <p className="text-sm mb-4">{demo17Error}</p>
                  <Button onClick={toggleDemo17} variant="destructive">
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* Results Dialog Overlay */}
            {demo17ShowResults && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                      <CheckCircle className="h-6 w-6 text-green-500" />
                      ID OCR Scanned Successfully!
                    </h2>
                    
                    {/* Captured Image Preview */}
                    {demo17CapturedImage && (
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold mb-2">Captured Image:</h3>
                        <img 
                          src={demo17CapturedImage} 
                          alt="Captured barcode" 
                          className="w-full rounded-lg border"
                        />
                      </div>
                    )}
                    
                    {/* Decoded Text */}
                    <div className="mb-6">
                      <h3 className="text-sm font-semibold mb-2">
                        Decoded Text ({demo17DecodedText.length} characters):
                      </h3>
                      <div className="bg-muted p-4 rounded-lg border max-h-60 overflow-y-auto">
                        <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                          {demo17DecodedText}
                        </pre>
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <Button
                        onClick={handleDemo17Save}
                        disabled={isSavingDemo17}
                        className="flex-1"
                        data-testid="button-demo17-save"
                      >
                        {isSavingDemo17 ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4 mr-2" />
                            Save & Continue
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={handleDemo17Discard}
                        variant="outline"
                        disabled={isSavingDemo17}
                        data-testid="button-demo17-discard"
                      >
                        <X className="h-4 w-4 mr-2" />
                        Discard
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {showDemo18 && (
          <div className="fixed inset-0 z-50 bg-black">
            {/* Video Element for Camera Feed */}
            <video
              ref={demo18VideoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              data-testid="demo18-video"
            />
            
            {/* Overlay Canvas for Orange Guide Lines */}
            <canvas
              ref={demo18OverlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              data-testid="demo18-overlay-canvas"
            />
            
            {/* Hidden Canvas for Frame Capture */}
            <canvas
              ref={demo18CanvasRef}
              className="hidden"
              data-testid="demo18-canvas"
            />
            
            {/* Top Controls Overlay */}
            <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center gap-3">
                <Button 
                  variant="ghost" 
                  size="icon" 
                  className="text-white hover:bg-white/20" 
                  data-testid="button-demo18-back"
                  onClick={toggleDemo18}
                >
                  <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="text-white flex-1">
                  <div className="flex items-center gap-2">
                    <h1 className="text-lg font-bold">Card Scan - Android (pdf417f2)</h1>
                    {/* Decoder Badge */}
                    <Badge 
                      variant={demo18UseDynamsoft ? "default" : "secondary"}
                      className={demo18UseDynamsoft ? "bg-purple-600 text-white text-[10px] px-1.5 py-0.5" : "bg-blue-600 text-white text-[10px] px-1.5 py-0.5"}
                      data-testid="demo18-decoder-badge"
                    >
                      {demo18UseDynamsoft ? "Dynamsoft" : "ZXing"}
                    </Badge>
                  </div>
                  <p className="text-xs text-white/80">Frame Stability Detection + 10s Countdown</p>
                </div>
              </div>
            </div>

            {/* Countdown Display (below scan box) */}
            {!isSavingDemo18 && !demo18ShowResults && demo18Countdown > 0 && (
              <div 
                className={`absolute left-1/2 -translate-x-1/2 z-40 text-white text-6xl font-black drop-shadow-[0_0_10px_rgba(0,0,0,0.9)] transition-opacity duration-300 ${demo18Countdown === 0 ? 'opacity-0 scale-90' : 'opacity-100'}`}
                style={{ top: 'calc(62.5vh + 15px)' }}
                data-testid="demo18-countdown"
              >
                {demo18Countdown}
              </div>
            )}
            
            {/* Status Display - Shows scan status (only in debug mode) */}
            {demo18DebugMode && !isSavingDemo18 && !demo18ShowResults && !demo18ShowTimeout && (
              <div 
                className="absolute left-0 right-0 z-40 text-center px-4"
                style={{ bottom: 'calc(40vh + 30px)' }}
              >
                <div className={`rounded-lg px-4 py-2 inline-block ${demo18IsStable ? 'bg-green-500/90' : 'bg-black/70'}`}>
                  <p className="text-white text-sm font-medium" data-testid="demo18-status">
                    {demo18ScanStatus}
                  </p>
                  <p className="text-white/60 text-xs mt-1">
                    Stable: {demo18IsStable ? 'YES' : 'no'} | Countdown: {demo18Countdown} | Text: {demo18DecodedText.length} | Decoder: {demo18UseDynamsoft ? 'Dynamsoft' : 'ZXing'}
                  </p>
                </div>
              </div>
            )}
            
            {/* Bottom Hint */}
            {!isSavingDemo18 && !demo18ShowResults && !demo18ShowTimeout && (
              <div className="absolute left-0 right-0 bottom-8 text-center text-sm text-white/80 drop-shadow-[0_0_4px_rgba(0,0,0,0.9)] z-25 pointer-events-none">
                Hold the ID steady inside the frame.
              </div>
            )}
            
            {/* No Barcode Error Overlay */}
            {demo18ShowTimeout && (
              <div 
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 z-50 animate-in fade-in duration-300"
                data-testid="demo18-error-overlay"
              >
                {/* Red X */}
                <div className="bg-red-500/20 rounded-full p-6 mb-6">
                  <XCircle className="h-24 w-24 text-red-500 drop-shadow-lg" />
                </div>
                
                {/* Error Message */}
                <p className="text-white text-2xl font-bold text-center px-4 mb-8" data-testid="demo18-error-message">
                  No Barcode Detected
                </p>
                
                {/* OK Button */}
                <Button
                  onClick={toggleDemo18}
                  className="px-12 py-6 text-xl font-bold bg-red-600 hover:bg-red-700"
                  data-testid="button-demo18-error-ok"
                >
                  OK
                </Button>
              </div>
            )}
            
            {/* Success Confirmation Overlay */}
            {demo18ShowSuccess && demo18ParsedData && (
              <div 
                className="absolute inset-0 flex flex-col items-center justify-center bg-black/85 z-50 animate-in fade-in duration-300"
                data-testid="demo18-success-overlay"
              >
                {/* Green Checkmark */}
                <div className="bg-green-500/20 rounded-full p-6 mb-6">
                  <CheckCircle className="h-24 w-24 text-green-500 drop-shadow-lg" />
                </div>
                
                {/* Name (First Line) */}
                <p className="text-white text-2xl font-bold text-center px-4 mb-2" data-testid="demo18-success-name">
                  {demo18ParsedData.name}
                </p>
                
                {/* City, State (Second Line) */}
                <p className="text-white/90 text-xl text-center px-4 mb-4" data-testid="demo18-success-location">
                  {demo18ParsedData.cityState}
                </p>
                
                {/* Decoder Engine (Small Text) */}
                <p className="text-white/50 text-xs font-mono mb-8" data-testid="demo18-success-engine">
                  decoded by {demo18DecoderEngine}
                </p>
                
                {/* OK Button */}
                <Button
                  onClick={handleDemo18SuccessConfirm}
                  className="px-12 py-6 text-xl font-bold bg-green-600 hover:bg-green-700"
                  data-testid="button-demo18-success-ok"
                >
                  OK
                </Button>
              </div>
            )}
            
            {/* Saving Overlay */}
            {isSavingDemo18 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                <div className="text-center px-4">
                  <p className="text-xl font-semibold mb-2 text-white">Saving Scan...</p>
                  <p className="text-sm text-white/80">Please wait</p>
                </div>
              </div>
            )}

            {/* Error Overlay */}
            {demo18Error && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                  <h3 className="text-lg font-semibold mb-2">Error</h3>
                  <p className="text-sm mb-4">{demo18Error}</p>
                  <Button onClick={toggleDemo18} variant="destructive">
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* Results Dialog Overlay */}
            {demo18ShowResults && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                      <CheckCircle className="h-6 w-6 text-green-500" />
                      PDF417 Decoded Successfully!
                    </h2>
                    
                    {/* Captured Image Preview with Green Checkmark Overlay */}
                    {demo18CapturedImage && (
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold mb-2">Captured Image:</h3>
                        <div className="relative">
                          <img 
                            src={demo18CapturedImage} 
                            alt="Captured barcode" 
                            className="w-full rounded-lg border"
                          />
                          {/* Transparent Green Checkmark Overlay */}
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="bg-green-500/30 rounded-full p-6">
                              <CheckCircle className="h-24 w-24 text-green-500 drop-shadow-lg" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {/* Decoded Text */}
                    <div className="mb-6">
                      <h3 className="text-sm font-semibold mb-2">
                        Decoded Text ({demo18DecodedText.length} characters):
                      </h3>
                      <div className="bg-muted p-4 rounded-lg border max-h-60 overflow-y-auto">
                        <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                          {demo18DecodedText}
                        </pre>
                      </div>
                    </div>
                    
                    {/* OK Button */}
                    <Button
                      onClick={handleDemo18Save}
                      disabled={isSavingDemo18}
                      className="w-full"
                      data-testid="button-demo18-ok"
                    >
                      {isSavingDemo18 ? (
                        <>
                          <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        'OK'
                      )}
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {/* Failure Dialog Overlay */}
            {demo18ShowFailure && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                      <X className="h-6 w-6 text-red-500" />
                      No Barcode Detected
                    </h2>
                    
                    {/* Last Frame Image with Red X Overlay */}
                    {demo18LastFrameImage && (
                      <div className="mb-6">
                        <h3 className="text-sm font-semibold mb-2">Last Captured Frame:</h3>
                        <div className="relative">
                          <img 
                            src={demo18LastFrameImage} 
                            alt="Last frame" 
                            className="w-full rounded-lg border"
                          />
                          {/* Transparent Red X Overlay */}
                          <div className="absolute inset-0 flex items-center justify-center">
                            <div className="bg-red-500/30 rounded-full p-6">
                              <X className="h-24 w-24 text-red-500 drop-shadow-lg" />
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                    
                    <p className="text-muted-foreground mb-6 text-center">
                      The scan timed out without detecting a valid barcode. Please try again with better lighting or positioning.
                    </p>
                    
                    {/* Rescan Button */}
                    <Button
                      onClick={handleDemo18Rescan}
                      className="w-full"
                      data-testid="button-demo18-rescan"
                    >
                      <RotateCcw className="h-4 w-4 mr-2" />
                      Rescan
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {showDemo19 && (
          <div className="fixed inset-0 z-50 bg-black">
            {/* DEBUG STATUS BAR - Only visible when debug mode is on */}
            {demo19DebugMode && (
              <div className="absolute top-16 left-2 right-2 z-[100] bg-cyan-500 text-black text-xs p-2 rounded font-mono">
                GATE:{demo19OcrGatePassed?'YES':'no'} | RESULTS:{demo19ShowResults?'YES':'no'} | TEXT:{demo19DecodedText.length} | TIMEOUT:{demo19ShowTimeout?'YES':'no'} | SAVING:{isSavingDemo19?'YES':'no'}
              </div>
            )}
            
            {/* Video Element for Camera Feed */}
            <video
              ref={demo19VideoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              data-testid="demo19-video"
            />
            
            {/* Overlay Canvas for Orange Guide Lines */}
            <canvas
              ref={demo19OverlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              data-testid="demo19-overlay-canvas"
            />
            
            {/* Hidden Canvas for Frame Capture */}
            <canvas
              ref={demo19CanvasRef}
              className="hidden"
              data-testid="demo19-canvas"
            />
            
            {/* Top Controls Overlay */}
            <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="text-white hover:bg-white/20" 
                    data-testid="button-demo19-back"
                    onClick={toggleDemo19}
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <div className="text-white">
                    <h1 className="text-lg font-bold">Card Scan - Android (ocrII)</h1>
                    <p className="text-xs text-white/80">ImageCapture API + High-Res Photo</p>
                  </div>
                </div>
                {/* Torch Status Indicator (auto-enabled, not toggleable) */}
                <div 
                  className={`flex items-center gap-1 px-2 py-1 rounded ${demo19TorchOn ? 'bg-yellow-500/30' : 'bg-black/30'}`}
                  data-testid="demo19-torch-status"
                >
                  {demo19TorchOn ? (
                    <Sun className="h-4 w-4 text-yellow-400" />
                  ) : (
                    <Flashlight className="h-4 w-4 text-white/50" />
                  )}
                  <span className={`text-xs ${demo19TorchOn ? 'text-yellow-400' : 'text-white/50'}`}>
                    {demo19TorchOn ? 'ON' : 'OFF'}
                  </span>
                </div>
              </div>
            </div>

            {/* Countdown Display (above scan box) */}
            {!isSavingDemo19 && !demo19ShowResults && demo19Countdown > 0 && (
              <div 
                className={`absolute left-1/2 -translate-x-1/2 z-40 text-white text-6xl font-black drop-shadow-[0_0_10px_rgba(0,0,0,0.9)] transition-opacity duration-300 ${demo19Countdown === 0 ? 'opacity-0 scale-90' : 'opacity-100'}`}
                style={{ top: 'calc(35vh - 70px)' }}
                data-testid="demo19-countdown"
              >
                {demo19Countdown}
              </div>
            )}
            
            {/* BIG GREEN CHECKMARK with OK button - Shows when OCR gate passes */}
            {demo19OcrGatePassed && !demo19ShowResults && (
              <div className="absolute inset-0 flex flex-col items-center justify-center z-50 animate-in fade-in zoom-in duration-300">
                <Check className="h-48 w-48 text-green-500 drop-shadow-[0_0_20px_rgba(34,197,94,0.8)]" strokeWidth={4} />
                <div className="mt-2 text-white text-xs bg-black/50 px-2 py-1 rounded">
                  Image in state: {demo19CapturedImage.length} chars
                </div>
                <Button 
                  onClick={() => {
                    console.log('[Demo19] OK clicked - image state length:', demo19CapturedImage.length);
                    fetch('/api/log-debug', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        source: 'DEMO19_OK_CLICKED',
                        imageStateLength: demo19CapturedImage.length,
                        timestamp: Date.now()
                      })
                    }).catch(() => {});
                    setDemo19ShowResults(true);
                  }}
                  className="mt-8 px-8 py-3 text-lg font-bold bg-green-500 hover:bg-green-600"
                  data-testid="button-demo19-ok"
                >
                  OK - View Results
                </Button>
              </div>
            )}
            
            {/* Status Display - Shows OCR gate and full OCR status (only in debug mode) */}
            {demo19DebugMode && !isSavingDemo19 && !demo19ShowResults && !demo19ShowTimeout && (
              <div 
                className="absolute left-0 right-0 z-40 text-center px-4"
                style={{ bottom: 'calc(40vh + 30px)' }}
              >
                <div className={`rounded-lg px-4 py-2 inline-block ${demo19OcrGatePassed ? 'bg-green-500/90' : 'bg-black/70'}`}>
                  <p className="text-white text-sm font-medium" data-testid="demo19-status">
                    {demo19ScanStatus}
                  </p>
                  <p className="text-white/60 text-xs mt-1">
                    Gate: {demo19OcrGatePassed ? 'PASSED' : 'pending'} | Results: {demo19ShowResults ? 'yes' : 'no'} | Text: {demo19DecodedText.length}
                  </p>
                </div>
              </div>
            )}
            
            {/* Bottom Hint */}
            {!isSavingDemo19 && !demo19ShowResults && !demo19ShowTimeout && (
              <div className="absolute left-0 right-0 bottom-8 text-center text-sm text-white/80 drop-shadow-[0_0_4px_rgba(0,0,0,0.9)] z-25 pointer-events-none">
                Hold the ID steady inside the frame.
              </div>
            )}
            
            {/* Timeout Message */}
            {demo19ShowTimeout && (
              <div className="absolute inset-0 flex items-center justify-center text-center px-6 text-black text-4xl font-black z-45 pointer-events-none transition-opacity duration-400 animate-in fade-in"
                data-testid="demo19-timeout-message"
              >
                No ID Detected. Ending Scan…
              </div>
            )}
            
            {/* Saving Overlay */}
            {isSavingDemo19 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                <div className="text-center px-4">
                  <p className="text-xl font-semibold mb-2 text-white">Saving Scan...</p>
                  <p className="text-sm text-white/80">Please wait</p>
                </div>
              </div>
            )}

            {/* Error Overlay */}
            {demo19Error && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                  <h3 className="text-lg font-semibold mb-2">Error</h3>
                  <p className="text-sm mb-4">{demo19Error}</p>
                  <Button onClick={toggleDemo19} variant="destructive">
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* Results Dialog Overlay */}
            {demo19ShowResults && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-6">
                    <h2 className="text-2xl font-bold mb-4 flex items-center gap-2">
                      <CheckCircle className="h-6 w-6 text-green-500" />
                      ID OCR II - High-Res Captured!
                    </h2>
                    
                    {/* Captured Image Preview */}
                    {demo19CapturedImage && (
                      <div className="mb-4">
                        <h3 className="text-sm font-semibold mb-2">
                          High-Resolution Captured Image (Data URL: {demo19CapturedImage.length} chars):
                        </h3>
                        <div className="relative">
                          <img 
                            src={demo19CapturedImage} 
                            alt="Captured ID" 
                            className="w-full rounded-lg border"
                            onLoad={(e) => {
                              const img = e.target as HTMLImageElement;
                              console.log('[Demo19] PREVIEW RENDER: naturalWidth=' + img.naturalWidth + ' naturalHeight=' + img.naturalHeight);
                              
                              // Send to server for logging
                              fetch('/api/log-debug', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  source: 'DEMO19_PREVIEW_RENDER',
                                  naturalDimensions: { width: img.naturalWidth, height: img.naturalHeight },
                                  dataUrlLength: demo19CapturedImage.length
                                })
                              }).catch(() => {});
                            }}
                          />
                          {/* Dimension overlay */}
                          <div className="absolute top-2 left-2 bg-black/80 text-white text-sm px-3 py-1 rounded font-mono">
                            Showing image from state...
                          </div>
                        </div>
                      </div>
                    )}
                    
                    {/* Decoded Text */}
                    <div className="mb-6">
                      <h3 className="text-sm font-semibold mb-2">
                        Decoded Text ({demo19DecodedText.length} characters):
                      </h3>
                      <div className="bg-muted p-4 rounded-lg border max-h-60 overflow-y-auto">
                        <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                          {demo19DecodedText}
                        </pre>
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <Button
                        onClick={handleDemo19Save}
                        disabled={isSavingDemo19}
                        className="flex-1"
                        data-testid="button-demo19-save"
                      >
                        {isSavingDemo19 ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4 mr-2" />
                            Save & Continue
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={handleDemo19Discard}
                        variant="outline"
                        disabled={isSavingDemo19}
                        data-testid="button-demo19-discard"
                      >
                        <X className="h-4 w-4 mr-2" />
                        Discard
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Demo 20 - Card Scan Android (ocrIII) with AUTO-TORCH Detection */}
        {showDemo20 && (
          <div className="fixed inset-0 z-50 bg-black">
            {/* DEBUG STATUS BAR - Only visible when debug mode is on */}
            {demo20DebugMode && (
              <div className="absolute top-16 left-2 right-2 z-[100] bg-cyan-500 text-black text-xs p-2 rounded font-mono">
                GATE:{demo20OcrGatePassed?'YES':'no'} | RESULTS:{demo20ShowResults?'YES':'no'} | TEXT:{demo20DecodedText.length} | TIMEOUT:{demo20ShowTimeout?'YES':'no'} | SAVING:{isSavingDemo20?'YES':'no'} | LIGHT:{demo20LightLevel} | TORCH:{demo20TorchOn?'ON':'off'} | AUTO:{demo20AutoTorchEnabled?'ON':'off'}
              </div>
            )}
            
            {/* Video Element for Camera Feed */}
            <video
              ref={demo20VideoRef}
              autoPlay
              playsInline
              muted
              className="absolute inset-0 w-full h-full object-cover"
              data-testid="demo20-video"
            />
            
            {/* Overlay Canvas for Orange Guide Lines */}
            <canvas
              ref={demo20OverlayCanvasRef}
              className="absolute inset-0 w-full h-full pointer-events-none"
              data-testid="demo20-overlay-canvas"
            />
            
            {/* Hidden Canvas for Frame Capture */}
            <canvas
              ref={demo20CanvasRef}
              className="hidden"
              data-testid="demo20-canvas"
            />
            
            {/* Top Controls Overlay */}
            <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/70 to-transparent p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="text-white hover:bg-white/20" 
                    data-testid="button-demo20-back"
                    onClick={toggleDemo20}
                  >
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                  <div className="text-white">
                    <h1 className="text-lg font-bold">Card Scan - Android (ocrIII)</h1>
                    <p className="text-xs text-white/80">AUTO-TORCH + ImageCapture API</p>
                  </div>
                </div>
                {/* Torch Controls - Manual toggle + Auto indicator */}
                <div className="flex items-center gap-2">
                  {/* Auto-Torch Toggle */}
                  <Button
                    variant="ghost"
                    size="sm"
                    className={`text-xs px-2 py-1 ${demo20AutoTorchEnabled ? 'bg-cyan-500/30 text-cyan-400' : 'bg-black/30 text-white/50'}`}
                    onClick={toggleDemo20AutoTorch}
                    data-testid="button-demo20-auto-torch"
                  >
                    {demo20AutoTorchEnabled ? 'AUTO' : 'MANUAL'}
                  </Button>
                  {/* Manual Torch Button */}
                  <Button
                    variant="ghost"
                    size="icon"
                    className={`${demo20TorchOn ? 'bg-yellow-500/30' : 'bg-black/30'}`}
                    onClick={toggleDemo20Torch}
                    data-testid="button-demo20-torch"
                  >
                    {demo20TorchOn ? (
                      <Sun className="h-5 w-5 text-yellow-400" />
                    ) : (
                      <Flashlight className="h-5 w-5 text-white/50" />
                    )}
                  </Button>
                </div>
              </div>
              {/* Light Level Indicator */}
              <div className="mt-2 text-xs text-white/70 text-center">
                Light: <span className={demo20LightLevel === 'low' ? 'text-red-400' : demo20LightLevel === 'good' ? 'text-green-400' : 'text-white/50'}>{demo20LightLevel}</span>
                {demo20AutoTorchEnabled && demo20LightLevel === 'low' && <span className="ml-2 text-yellow-400">(torch auto-enabled)</span>}
              </div>
            </div>

            {/* Countdown Display (above scan box) */}
            {!isSavingDemo20 && !demo20ShowResults && demo20Countdown > 0 && (
              <div 
                className={`absolute left-1/2 -translate-x-1/2 z-40 text-white text-6xl font-black drop-shadow-[0_0_10px_rgba(0,0,0,0.9)] transition-opacity duration-300 ${demo20Countdown === 0 ? 'opacity-0 scale-90' : 'opacity-100'}`}
                style={{ top: 'calc(35vh - 70px)' }}
                data-testid="demo20-countdown"
              >
                {demo20Countdown}
              </div>
            )}
            
            {/* BIG GREEN CHECKMARK with OK button - Shows when OCR gate passes */}
            {demo20OcrGatePassed && !demo20ShowResults && (
              <div className="absolute inset-0 flex flex-col items-center justify-center z-50 animate-in fade-in zoom-in duration-300">
                <Check className="h-48 w-48 text-green-500 drop-shadow-[0_0_20px_rgba(34,197,94,0.8)]" strokeWidth={4} />
                <div className="mt-2 text-white text-xs bg-black/50 px-2 py-1 rounded">
                  Image in state: {demo20CapturedImage.length} chars
                </div>
                <Button 
                  onClick={() => {
                    console.log('[Demo20] OK clicked - image state length:', demo20CapturedImage.length);
                    fetch('/api/log-debug', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        source: 'DEMO20_OK_CLICKED',
                        imageStateLength: demo20CapturedImage.length,
                        timestamp: Date.now()
                      })
                    }).catch(() => {});
                    setDemo20ShowResults(true);
                  }}
                  className="mt-8 px-8 py-3 text-lg font-bold bg-green-500 hover:bg-green-600"
                  data-testid="button-demo20-ok"
                >
                  OK - View Results
                </Button>
              </div>
            )}
            
            {/* Status Display - Shows OCR gate and full OCR status (only in debug mode) */}
            {demo20DebugMode && !isSavingDemo20 && !demo20ShowResults && !demo20ShowTimeout && (
              <div 
                className="absolute left-0 right-0 z-40 text-center px-4"
                style={{ bottom: 'calc(40vh + 30px)' }}
              >
                <div className={`rounded-lg px-4 py-2 inline-block ${demo20OcrGatePassed ? 'bg-green-500/90' : 'bg-black/70'}`}>
                  <p className="text-white text-sm font-medium" data-testid="demo20-status">
                    {demo20ScanStatus}
                  </p>
                  <p className="text-white/60 text-xs mt-1">
                    Gate: {demo20OcrGatePassed ? 'PASSED' : 'pending'} | Results: {demo20ShowResults ? 'yes' : 'no'} | Text: {demo20DecodedText.length}
                  </p>
                </div>
              </div>
            )}
            
            {/* Bottom Hint */}
            {!isSavingDemo20 && !demo20ShowResults && !demo20ShowTimeout && (
              <div className="absolute left-0 right-0 bottom-8 text-center text-sm text-white/80 drop-shadow-[0_0_4px_rgba(0,0,0,0.9)] z-25 pointer-events-none">
                Hold the ID steady inside the frame.
              </div>
            )}
            
            {/* Timeout Message */}
            {demo20ShowTimeout && (
              <div className="absolute inset-0 flex items-center justify-center text-center px-6 text-black text-4xl font-black z-45 pointer-events-none transition-opacity duration-400 animate-in fade-in"
                data-testid="demo20-timeout-message"
              >
                No ID Detected. Ending Scan…
              </div>
            )}
            
            {/* Saving Overlay */}
            {isSavingDemo20 && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
                <Loader2 className="h-20 w-20 text-white/60 animate-spin" />
                <div className="text-center px-4">
                  <p className="text-xl font-semibold mb-2 text-white">Saving Scan...</p>
                  <p className="text-sm text-white/80">Please wait</p>
                </div>
              </div>
            )}

            {/* Error Overlay */}
            {demo20Error && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
                <div className="bg-destructive/20 border border-destructive text-white p-6 rounded-lg max-w-md mx-4">
                  <h3 className="text-lg font-semibold mb-2">Error</h3>
                  <p className="text-sm mb-4">{demo20Error}</p>
                  <Button onClick={toggleDemo20} variant="destructive">
                    Close
                  </Button>
                </div>
              </div>
            )}

            {/* Results Dialog Overlay */}
            {demo20ShowResults && (
              <div className="absolute inset-0 flex items-center justify-center bg-black/90 z-50 p-4 overflow-y-auto">
                <div className="bg-card border rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                  <div className="p-4 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold flex items-center gap-2">
                        <Check className="h-5 w-5 text-green-500" />
                        ID OCR III (Auto-Torch) Result
                      </h2>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleDemo20Discard}
                        data-testid="button-demo20-close"
                      >
                        <X className="h-4 w-4" />
                      </Button>
                    </div>
                    
                    {/* Captured Image */}
                    {demo20CapturedImage && (
                      <div className="space-y-2">
                        <h3 className="text-sm font-semibold text-muted-foreground">Captured Image:</h3>
                        <div className="bg-muted rounded-lg overflow-hidden">
                          <img 
                            src={demo20CapturedImage} 
                            alt="Captured ID" 
                            className="w-full h-auto object-contain max-h-48"
                            data-testid="img-demo20-captured"
                          />
                        </div>
                      </div>
                    )}
                    
                    {/* OCR Text */}
                    <div className="space-y-2">
                      <h3 className="text-sm font-semibold text-muted-foreground">
                        Extracted Text ({demo20DecodedText.length} characters):
                      </h3>
                      <div className="bg-muted p-4 rounded-lg border max-h-60 overflow-y-auto">
                        <pre className="text-xs font-mono whitespace-pre-wrap break-all">
                          {demo20DecodedText}
                        </pre>
                      </div>
                    </div>
                    
                    {/* Action Buttons */}
                    <div className="flex gap-3">
                      <Button
                        onClick={handleDemo20Save}
                        disabled={isSavingDemo20}
                        className="flex-1"
                        data-testid="button-demo20-save"
                      >
                        {isSavingDemo20 ? (
                          <>
                            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                            Saving...
                          </>
                        ) : (
                          <>
                            <Save className="h-4 w-4 mr-2" />
                            Save & Continue
                          </>
                        )}
                      </Button>
                      <Button
                        onClick={handleDemo20Discard}
                        variant="outline"
                        disabled={isSavingDemo20}
                        data-testid="button-demo20-discard"
                      >
                        <X className="h-4 w-4 mr-2" />
                        Discard
                      </Button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">

          <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-upload-image">
            <CardHeader className="flex flex-col items-center justify-center gap-2 py-3">
              <div className="rounded-full bg-blue-500/10 p-3">
                <Upload className="h-6 w-6 text-blue-600" />
              </div>
              <CardTitle className="text-base">Upload Image</CardTitle>
            </CardHeader>
            <CardContent className="text-center pb-3">
              <CardDescription className="text-sm mb-2">
                Upload a photo of a driver's license from your device gallery
              </CardDescription>
              <Link href="/scan-id-ii/scan">
                <Button variant="outline" size="sm" data-testid="button-upload-image">
                  Choose Image
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card 
            className="hover-elevate active-elevate-2 cursor-pointer h-full" 
            data-testid="card-device-config"
            onClick={handleConfigButtonClick}
          >
            <CardHeader className="flex flex-col items-center justify-center gap-2 py-3">
              <div className="rounded-full bg-green-500/10 p-3">
                <Settings className="h-6 w-6 text-green-600" />
              </div>
              <CardTitle className="text-base">Device Configuration</CardTitle>
            </CardHeader>
            <CardContent className="text-center pb-3">
              <CardDescription className="text-sm mb-2">
                Test and configure camera settings with barcode scanner demo
              </CardDescription>
              <Button variant="outline" size="sm" data-testid="button-device-config">
                Open Device Config
              </Button>
            </CardContent>
          </Card>

          <Card 
            className="hover-elevate active-elevate-2 cursor-pointer h-full" 
            data-testid="card-device-config-00"
            onClick={handleDeviceConfig00Click}
          >
            <CardHeader className="flex flex-col items-center justify-center gap-2 py-3">
              <div className="rounded-full bg-purple-500/10 p-3">
                <HelpCircle className="h-6 w-6 text-purple-600" />
              </div>
              <CardTitle className="text-base">Device Config 0.0</CardTitle>
            </CardHeader>
            <CardContent className="text-center pb-3">
              <CardDescription className="text-sm mb-2">
                Collect device information without camera permissions
              </CardDescription>
              <Button variant="outline" size="sm" data-testid="button-device-config-00">
                Collect Info
              </Button>
            </CardContent>
          </Card>

          <Card 
            className="hover-elevate active-elevate-2 cursor-pointer h-full" 
            data-testid="card-cookies"
            onClick={() => {
              const cookies = document.cookie.split(';').reduce((acc, cookie) => {
                const [name, value] = cookie.trim().split('=');
                acc[name] = value;
                return acc;
              }, {} as Record<string, string>);

              let pdf417Caps = null;
              let pdf417Constraints = null;

              // Try to read from cookies first, fallback to localStorage
              try {
                if (cookies['pdf417Caps']) {
                  const decoded = decodeURIComponent(cookies['pdf417Caps']);
                  pdf417Caps = JSON.parse(decoded);
                } else {
                  // Fallback to localStorage
                  const localValue = localStorage.getItem('pdf417Caps');
                  if (localValue) {
                    pdf417Caps = JSON.parse(localValue);
                  }
                }
              } catch (e) {
                pdf417Caps = { error: 'Failed to parse pdf417Caps' };
              }

              try {
                if (cookies['pdf417Constraints']) {
                  const decoded = decodeURIComponent(cookies['pdf417Constraints']);
                  pdf417Constraints = JSON.parse(decoded);
                } else {
                  // Fallback to localStorage
                  const localValue = localStorage.getItem('pdf417Constraints');
                  if (localValue) {
                    pdf417Constraints = JSON.parse(localValue);
                  }
                }
              } catch (e) {
                pdf417Constraints = { error: 'Failed to parse pdf417Constraints' };
              }

              // Read all localStorage data
              const localStorageData: Record<string, any> = {};
              try {
                for (let i = 0; i < localStorage.length; i++) {
                  const key = localStorage.key(i);
                  if (key) {
                    const value = localStorage.getItem(key);
                    try {
                      // Try to parse as JSON, otherwise store as string
                      localStorageData[key] = value ? JSON.parse(value) : value;
                    } catch {
                      // If not valid JSON, store as string
                      localStorageData[key] = value;
                    }
                  }
                }
              } catch (e) {
                localStorageData['error'] = 'Failed to read localStorage';
              }

              setCookiesData({ pdf417Caps, pdf417Constraints, localStorage: localStorageData });
              setShowCookiesDialog(true);
              
              // Log FULL cookie content to server for debugging
              fetch('/api/log-debug', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  source: 'COOKIES-DIALOG-FULL-CONTENT',
                  pdf417CapsKeys: pdf417Caps ? Object.keys(pdf417Caps) : null,
                  pdf417Caps: pdf417Caps,
                  pdf417CapsSize: pdf417Caps ? JSON.stringify(pdf417Caps).length : 0
                })
              }).catch(() => {});
            }}
          >
            <CardHeader className="flex flex-col items-center justify-center gap-2 py-3">
              <div className="rounded-full bg-purple-500/10 p-3">
                <FileSearch className="h-6 w-6 text-purple-600" />
              </div>
              <CardTitle className="text-base">Cookies</CardTitle>
            </CardHeader>
            <CardContent className="text-center pb-3">
              <CardDescription className="text-sm mb-2">
                View stored camera configuration and optimal constraints cookies
              </CardDescription>
              <Button variant="outline" size="sm" data-testid="button-cookies">
                View Cookies
              </Button>
            </CardContent>
          </Card>
        </div>

        {isRegistered && deviceInfo && (
          <Card className="bg-primary/5 border-primary/20 mt-4">
            <CardHeader className="py-3">
              <CardTitle className="flex items-center gap-2 text-sm text-primary">
                <CheckCircle className="h-4 w-4" />
                Registered Device
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                Device detected and authenticated automatically
              </CardDescription>
            </CardHeader>
            <CardContent className="pb-3 space-y-4">
              {/* Device Type Section */}
              <div className="border-l-2 border-primary/30 pl-3">
                <p className="text-xs font-semibold text-primary mb-2">Device Type Information</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Type ID</p>
                    <p className="font-mono text-xs" data-testid="text-device-type-id">
                      {deviceInfo.deviceTypeId || 'Not assigned'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Platform</p>
                    <p className="font-mono text-xs truncate" data-testid="text-device-platform" title={deviceInfo.platform}>
                      {deviceInfo.platform || 'Unknown'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">OS Version</p>
                    <p className="font-mono text-xs" data-testid="text-device-os-version">
                      {deviceInfo.osVersion || 'Unknown'}
                    </p>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <p className="text-xs text-muted-foreground mb-1">User Agent</p>
                    <p className="font-mono text-xs break-all" data-testid="text-device-user-agent" title={deviceInfo.deviceTypeName}>
                      {deviceInfo.deviceTypeName || 'Unknown'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Individual Device Section */}
              <div className="border-l-2 border-green-500/30 pl-3">
                <p className="text-xs font-semibold text-green-600 dark:text-green-500 mb-2">Individual Device Information</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Device ID</p>
                    <p className="font-mono text-xs" data-testid="text-individual-device-id">
                      {deviceInfo.deviceId || 'Unknown'}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Cameras</p>
                    <p className="font-mono text-xs" data-testid="text-device-camera-count">
                      {deviceInfo.cameraCount || 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Scan Count</p>
                    <p className="font-mono text-xs" data-testid="text-device-scan-count">
                      {deviceInfo.scanCount || 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">First Seen</p>
                    <p className="font-mono text-xs" data-testid="text-device-first-seen">
                      {deviceInfo.firstSeen ? new Date(deviceInfo.firstSeen).toLocaleDateString() : 'Unknown'}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-xs text-muted-foreground mb-1">Fingerprint Hash</p>
                    <p className="font-mono text-xs break-all" data-testid="text-device-fingerprint" title={deviceInfo.fingerprintHash}>
                      {deviceInfo.fingerprintHash ? `${deviceInfo.fingerprintHash.substring(0, 32)}...` : 'Unknown'}
                    </p>
                  </div>
                  <div className="sm:col-span-2">
                    <p className="text-xs text-muted-foreground mb-1">Last Seen</p>
                    <p className="font-mono text-xs" data-testid="text-device-last-seen">
                      {deviceInfo.lastSeen ? new Date(deviceInfo.lastSeen).toLocaleString() : 'Unknown'}
                    </p>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      {/* iOS Permission Info Dialog */}
      <Dialog open={showIosPermissionInfo} onOpenChange={(open) => !open && setShowIosPermissionInfo(false)}>
        <DialogContent className="bg-card border max-w-md" data-testid="dialog-ios-permission-info">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold">Camera Configuration</DialogTitle>
            <DialogDescription className="text-base pt-4 space-y-3">
              <p>We need to scan your device to better understand its camera configuration.</p>
              <p className="text-sm text-muted-foreground">This helps us provide the best scanning experience tailored to your device's capabilities.</p>
              <p className="text-sm text-muted-foreground">Your browser will ask for camera permission in the next step.</p>
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-6">
            <Button 
              onClick={handleIosPermissionAcknowledged}
              className="w-full"
              data-testid="button-ios-permission-ok"
            >
              OK
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ZXing Decode Result Dialog */}
      <Dialog open={decodeDialogOpen} onOpenChange={setDecodeDialogOpen}>
        <DialogContent className="max-w-2xl" data-testid="dialog-decode-result">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSearch className="h-5 w-5" />
              ZXing PDF417 Decode Result
            </DialogTitle>
            <DialogDescription>
              Attempting to decode PDF417 barcode from selected image
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Show image */}
            {selectedScanImage && (
              <div className="rounded-lg overflow-hidden border bg-muted">
                <img 
                  src={selectedScanImage} 
                  alt="Scan" 
                  className="w-full h-auto max-h-64 object-contain"
                  data-testid="img-decode-preview"
                />
              </div>
            )}

            {/* Loading State */}
            {decodingImage && (
              <div className="flex items-center justify-center py-8">
                <div className="flex flex-col items-center gap-4">
                  <Loader2 className="h-12 w-12 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground">Decoding barcode...</p>
                </div>
              </div>
            )}

            {/* Success State */}
            {decodeResult?.success && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-green-600 dark:text-green-500">
                  <CheckCircle className="h-5 w-5" />
                  <span className="font-semibold">Successfully Decoded!</span>
                </div>
                <div className="rounded-lg bg-muted p-4">
                  <div className="text-xs text-muted-foreground mb-2">Raw Text ({decodeResult.text?.length || 0} characters):</div>
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-64 overflow-y-auto" data-testid="text-decode-result">
                    {decodeResult.text}
                  </pre>
                </div>
              </div>
            )}

            {/* Error State */}
            {decodeResult?.error && (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-destructive">
                  <X className="h-5 w-5" />
                  <span className="font-semibold">Decode Failed</span>
                </div>
                <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-4">
                  <p className="text-sm text-destructive" data-testid="text-decode-error">{decodeResult.error}</p>
                </div>
                <p className="text-xs text-muted-foreground">
                  This could mean:
                </p>
                <ul className="text-xs text-muted-foreground list-disc list-inside space-y-1">
                  <li>No PDF417 barcode found in the image</li>
                  <li>Image quality is too low</li>
                  <li>Barcode is damaged or partially obscured</li>
                  <li>Image contains a different barcode format</li>
                </ul>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button 
              onClick={() => setDecodeDialogOpen(false)} 
              variant="outline"
              data-testid="button-close-decode-dialog"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Cookies Dialog */}
      <Dialog open={showCookiesDialog} onOpenChange={setShowCookiesDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" data-testid="dialog-cookies">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileSearch className="h-5 w-5" />
              Browser Storage Data
            </DialogTitle>
            <DialogDescription>
              Camera configuration cookies and local storage data
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6">
            {/* pdf417Caps Cookie */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">pdf417Caps Cookie</h3>
              {cookiesData?.pdf417Caps ? (
                <div className="rounded-lg bg-muted p-4">
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-96 overflow-y-auto" data-testid="text-pdf417caps">
                    {JSON.stringify(cookiesData.pdf417Caps, null, 2)}
                  </pre>
                </div>
              ) : (
                <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-4">
                  <p className="text-sm text-destructive">No pdf417Caps cookie found</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Run Device Configuration to create this cookie
                  </p>
                </div>
              )}
            </div>

            {/* pdf417Constraints Cookie */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">pdf417Constraints Cookie</h3>
              {cookiesData?.pdf417Constraints ? (
                <div className="rounded-lg bg-muted p-4">
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-96 overflow-y-auto" data-testid="text-pdf417constraints">
                    {JSON.stringify(cookiesData.pdf417Constraints, null, 2)}
                  </pre>
                </div>
              ) : (
                <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-4">
                  <p className="text-sm text-destructive">No pdf417Constraints cookie found</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    Run Device Configuration to create this cookie
                  </p>
                </div>
              )}
            </div>

            {/* LocalStorage Data */}
            <div className="space-y-2 pt-4 border-t">
              <h3 className="text-sm font-semibold">Local Storage Data</h3>
              {cookiesData?.localStorage && Object.keys(cookiesData.localStorage).length > 0 ? (
                <div className="rounded-lg bg-muted p-4">
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-96 overflow-y-auto" data-testid="text-localstorage">
                    {JSON.stringify(cookiesData.localStorage, null, 2)}
                  </pre>
                </div>
              ) : (
                <div className="rounded-lg bg-muted/50 border p-4">
                  <p className="text-sm text-muted-foreground">No localStorage data found</p>
                  <p className="text-xs text-muted-foreground mt-2">
                    localStorage is empty or not accessible
                  </p>
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button 
              onClick={() => setShowCookiesDialog(false)} 
              variant="outline"
              data-testid="button-close-cookies-dialog"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Demo 16 Camera Configuration Dialog */}
      <Dialog open={demo16ShowConstraintsDialog} onOpenChange={setDemo16ShowConstraintsDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" data-testid="dialog-demo16-constraints">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Camera Configuration
            </DialogTitle>
            <DialogDescription>
              Configuration being used for Card Scan - Android (pdf417)
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Device Information */}
            {demo16ConstraintsData?.deviceInfo && (
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">📱</span> Device Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs text-muted-foreground">Platform</div>
                    <div className="text-sm font-mono mt-1">{demo16ConstraintsData.deviceInfo.platform}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Screen Size</div>
                    <div className="text-sm font-mono mt-1">{demo16ConstraintsData.deviceInfo.screenSize}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Pixel Ratio</div>
                    <div className="text-sm font-mono mt-1">{demo16ConstraintsData.deviceInfo.pixelRatio}</div>
                  </div>
                  <div className="md:col-span-1">
                    <div className="text-xs text-muted-foreground">User Agent</div>
                    <div className="text-xs font-mono mt-1 break-all">{demo16ConstraintsData.deviceInfo.userAgent}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Camera Information */}
            {demo16ConstraintsData?.cameraLabel && (
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">📹</span> Camera Information
                </h3>
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-muted-foreground">Camera Label</div>
                    <div className="text-sm font-mono mt-1">{demo16ConstraintsData.cameraLabel}</div>
                  </div>
                  
                  {demo16ConstraintsData.cameraSettings && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-2">Current Settings</div>
                      <div className="rounded bg-muted p-3">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                          {demo16ConstraintsData.cameraSettings.width && (
                            <div>
                              <span className="text-muted-foreground">Width:</span>{' '}
                              <span className="font-mono">{demo16ConstraintsData.cameraSettings.width}</span>
                            </div>
                          )}
                          {demo16ConstraintsData.cameraSettings.height && (
                            <div>
                              <span className="text-muted-foreground">Height:</span>{' '}
                              <span className="font-mono">{demo16ConstraintsData.cameraSettings.height}</span>
                            </div>
                          )}
                          {demo16ConstraintsData.cameraSettings.frameRate && (
                            <div>
                              <span className="text-muted-foreground">FPS:</span>{' '}
                              <span className="font-mono">{demo16ConstraintsData.cameraSettings.frameRate}</span>
                            </div>
                          )}
                          {demo16ConstraintsData.cameraSettings.facingMode && (
                            <div>
                              <span className="text-muted-foreground">Facing:</span>{' '}
                              <span className="font-mono">{demo16ConstraintsData.cameraSettings.facingMode}</span>
                            </div>
                          )}
                          {demo16ConstraintsData.cameraSettings.focusMode && (
                            <div>
                              <span className="text-muted-foreground">Focus:</span>{' '}
                              <span className="font-mono">{demo16ConstraintsData.cameraSettings.focusMode}</span>
                            </div>
                          )}
                        </div>
                        <details className="mt-3">
                          <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                            View Full Settings JSON
                          </summary>
                          <pre className="text-xs font-mono whitespace-pre-wrap break-all mt-2 max-h-48 overflow-y-auto">
                            {JSON.stringify(demo16ConstraintsData.cameraSettings, null, 2)}
                          </pre>
                        </details>
                      </div>
                    </div>
                  )}
                  
                  {demo16ConstraintsData.cameraCapabilities && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-2">Camera Capabilities</div>
                      <div className="rounded bg-muted p-3">
                        <details>
                          <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                            View Full Capabilities JSON
                          </summary>
                          <pre className="text-xs font-mono whitespace-pre-wrap break-all mt-2 max-h-48 overflow-y-auto" data-testid="text-demo16-capabilities">
                            {JSON.stringify(demo16ConstraintsData.cameraCapabilities, null, 2)}
                          </pre>
                        </details>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Optimal Constraints */}
            {demo16ConstraintsData?.constraints ? (
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">⚙️</span> Optimal PDF417 Constraints
                </h3>
                <div className="rounded bg-muted p-3">
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-64 overflow-y-auto" data-testid="text-demo16-constraints">
                    {JSON.stringify(demo16ConstraintsData.constraints, null, 2)}
                  </pre>
                </div>
                {demo16ConstraintsData?.timestamp && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Generated: {new Date(demo16ConstraintsData.timestamp).toLocaleString()}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-4">
                <p className="text-sm text-destructive font-semibold">⚠️ No saved camera configuration found</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Run <strong>Device Configuration</strong> first to generate optimal camera constraints for this device.
                </p>
              </div>
            )}

            {/* PDF417 Optimal Constraints */}
            {demo16ConstraintsData?.cameraCapabilities && (
              <div className="rounded-lg border bg-card p-4 border-primary/30">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">🎯</span> PDF417 Optimal Constraints
                </h3>
                <div className="rounded bg-muted p-3">
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Resolution:</span>
                      <span className="font-mono font-semibold">1920 × 1080</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Aspect Ratio:</span>
                      <span className="font-mono">16:9</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Focus Mode:</span>
                      <span className="font-mono text-green-600 dark:text-green-400">continuous</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Frame Rate:</span>
                      <span className="font-mono">30 fps</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Zoom:</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">1.2x</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Exposure Mode:</span>
                      <span className="font-mono">continuous</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button 
              onClick={() => setDemo16ShowConstraintsDialog(false)} 
              data-testid="button-continue-demo16"
            >
              Continue to Camera
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Demo 17 Camera Configuration Dialog */}
      <Dialog open={demo17ShowConstraintsDialog} onOpenChange={setDemo17ShowConstraintsDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" data-testid="dialog-demo17-constraints">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Camera Configuration
            </DialogTitle>
            <DialogDescription>
              Configuration being used for Card Scan - Android (ocr)
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Device Information */}
            {demo17ConstraintsData?.deviceInfo && (
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">📱</span> Device Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs text-muted-foreground">Platform</div>
                    <div className="text-sm font-mono mt-1">{demo17ConstraintsData.deviceInfo.platform}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Screen Size</div>
                    <div className="text-sm font-mono mt-1">{demo17ConstraintsData.deviceInfo.screenSize}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Pixel Ratio</div>
                    <div className="text-sm font-mono mt-1">{demo17ConstraintsData.deviceInfo.pixelRatio}</div>
                  </div>
                  <div className="md:col-span-1">
                    <div className="text-xs text-muted-foreground">User Agent</div>
                    <div className="text-xs font-mono mt-1 break-all">{demo17ConstraintsData.deviceInfo.userAgent}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Camera Information */}
            {demo17ConstraintsData?.cameraLabel && (
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">📹</span> Camera Information
                </h3>
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-muted-foreground">Camera Label</div>
                    <div className="text-sm font-mono mt-1">{demo17ConstraintsData.cameraLabel}</div>
                  </div>
                  
                  {demo17ConstraintsData.cameraSettings && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-2">Current Settings</div>
                      <div className="rounded bg-muted p-3">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                          {demo17ConstraintsData.cameraSettings.width && (
                            <div>
                              <span className="text-muted-foreground">Width:</span>{' '}
                              <span className="font-mono">{demo17ConstraintsData.cameraSettings.width}</span>
                            </div>
                          )}
                          {demo17ConstraintsData.cameraSettings.height && (
                            <div>
                              <span className="text-muted-foreground">Height:</span>{' '}
                              <span className="font-mono">{demo17ConstraintsData.cameraSettings.height}</span>
                            </div>
                          )}
                          {demo17ConstraintsData.cameraSettings.frameRate && (
                            <div>
                              <span className="text-muted-foreground">FPS:</span>{' '}
                              <span className="font-mono">{demo17ConstraintsData.cameraSettings.frameRate}</span>
                            </div>
                          )}
                          {demo17ConstraintsData.cameraSettings.facingMode && (
                            <div>
                              <span className="text-muted-foreground">Facing:</span>{' '}
                              <span className="font-mono">{demo17ConstraintsData.cameraSettings.facingMode}</span>
                            </div>
                          )}
                          {demo17ConstraintsData.cameraSettings.focusMode && (
                            <div>
                              <span className="text-muted-foreground">Focus:</span>{' '}
                              <span className="font-mono">{demo17ConstraintsData.cameraSettings.focusMode}</span>
                            </div>
                          )}
                        </div>
                        <details className="mt-3">
                          <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                            View Full Settings JSON
                          </summary>
                          <pre className="text-xs font-mono whitespace-pre-wrap break-all mt-2 max-h-48 overflow-y-auto">
                            {JSON.stringify(demo17ConstraintsData.cameraSettings, null, 2)}
                          </pre>
                        </details>
                      </div>
                    </div>
                  )}
                  
                  {demo17ConstraintsData.cameraCapabilities && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-2">Camera Capabilities</div>
                      <div className="rounded bg-muted p-3">
                        <details>
                          <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                            View Full Capabilities JSON
                          </summary>
                          <pre className="text-xs font-mono whitespace-pre-wrap break-all mt-2 max-h-48 overflow-y-auto" data-testid="text-demo17-capabilities">
                            {JSON.stringify(demo17ConstraintsData.cameraCapabilities, null, 2)}
                          </pre>
                        </details>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* No configuration warning */}
            {!demo17ConstraintsData?.constraints && (
              <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-4">
                <p className="text-sm text-destructive font-semibold">⚠️ No saved camera configuration found</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Run <strong>Device Configuration</strong> first to generate optimal camera constraints for this device.
                </p>
              </div>
            )}

            {/* OCR ID Optimal Constraints */}
            {demo17ConstraintsData?.cameraCapabilities && (
              <div className="rounded-lg border bg-card p-4 border-primary/30">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">🎯</span> OCR ID Optimal Constraints
                </h3>
                <div className="rounded bg-muted p-3">
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Resolution:</span>
                      <span className="font-mono font-semibold">Up to 3840 × 2160 (4K)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Focus Mode:</span>
                      <span className="font-mono text-green-600 dark:text-green-400">continuous</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Frame Rate:</span>
                      <span className="font-mono">30 fps</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Sharpness:</span>
                      <span className="font-mono text-blue-600 dark:text-blue-400">max</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Zoom:</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">1.2x</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button 
              onClick={() => setDemo17ShowConstraintsDialog(false)} 
              data-testid="button-continue-demo17"
            >
              Continue to Camera
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Demo 18 Camera Configuration Dialog */}
      <Dialog open={demo18ShowConstraintsDialog} onOpenChange={setDemo18ShowConstraintsDialog}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" data-testid="dialog-demo18-constraints">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Settings className="h-5 w-5" />
              Camera Configuration
            </DialogTitle>
            <DialogDescription>
              Configuration being used for Card Scan - Android (pdf417f2)
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4">
            {/* Device Information */}
            {demo18ConstraintsData?.deviceInfo && (
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">📱</span> Device Information
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <div className="text-xs text-muted-foreground">Platform</div>
                    <div className="text-sm font-mono mt-1">{demo18ConstraintsData.deviceInfo.platform}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Screen Size</div>
                    <div className="text-sm font-mono mt-1">{demo18ConstraintsData.deviceInfo.screenSize}</div>
                  </div>
                  <div>
                    <div className="text-xs text-muted-foreground">Pixel Ratio</div>
                    <div className="text-sm font-mono mt-1">{demo18ConstraintsData.deviceInfo.pixelRatio}</div>
                  </div>
                  <div className="md:col-span-1">
                    <div className="text-xs text-muted-foreground">User Agent</div>
                    <div className="text-xs font-mono mt-1 break-all">{demo18ConstraintsData.deviceInfo.userAgent}</div>
                  </div>
                </div>
              </div>
            )}

            {/* Camera Information */}
            {demo18ConstraintsData?.cameraLabel && (
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">📹</span> Camera Information
                </h3>
                <div className="space-y-3">
                  <div>
                    <div className="text-xs text-muted-foreground">Camera Label</div>
                    <div className="text-sm font-mono mt-1">{demo18ConstraintsData.cameraLabel}</div>
                  </div>
                  
                  {demo18ConstraintsData.cameraSettings && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-2">Current Settings</div>
                      <div className="rounded bg-muted p-3">
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
                          {demo18ConstraintsData.cameraSettings.width && (
                            <div>
                              <span className="text-muted-foreground">Width:</span>{' '}
                              <span className="font-mono">{demo18ConstraintsData.cameraSettings.width}</span>
                            </div>
                          )}
                          {demo18ConstraintsData.cameraSettings.height && (
                            <div>
                              <span className="text-muted-foreground">Height:</span>{' '}
                              <span className="font-mono">{demo18ConstraintsData.cameraSettings.height}</span>
                            </div>
                          )}
                          {demo18ConstraintsData.cameraSettings.frameRate && (
                            <div>
                              <span className="text-muted-foreground">FPS:</span>{' '}
                              <span className="font-mono">{demo18ConstraintsData.cameraSettings.frameRate}</span>
                            </div>
                          )}
                          {demo18ConstraintsData.cameraSettings.facingMode && (
                            <div>
                              <span className="text-muted-foreground">Facing:</span>{' '}
                              <span className="font-mono">{demo18ConstraintsData.cameraSettings.facingMode}</span>
                            </div>
                          )}
                          {demo18ConstraintsData.cameraSettings.focusMode && (
                            <div>
                              <span className="text-muted-foreground">Focus:</span>{' '}
                              <span className="font-mono">{demo18ConstraintsData.cameraSettings.focusMode}</span>
                            </div>
                          )}
                        </div>
                        <details className="mt-3">
                          <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                            View Full Settings JSON
                          </summary>
                          <pre className="text-xs font-mono whitespace-pre-wrap break-all mt-2 max-h-48 overflow-y-auto">
                            {JSON.stringify(demo18ConstraintsData.cameraSettings, null, 2)}
                          </pre>
                        </details>
                      </div>
                    </div>
                  )}
                  
                  {demo18ConstraintsData.cameraCapabilities && (
                    <div>
                      <div className="text-xs text-muted-foreground mb-2">Camera Capabilities</div>
                      <div className="rounded bg-muted p-3">
                        <details>
                          <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                            View Full Capabilities JSON
                          </summary>
                          <pre className="text-xs font-mono whitespace-pre-wrap break-all mt-2 max-h-48 overflow-y-auto" data-testid="text-demo18-capabilities">
                            {JSON.stringify(demo18ConstraintsData.cameraCapabilities, null, 2)}
                          </pre>
                        </details>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Optimal Constraints */}
            {demo18ConstraintsData?.constraints ? (
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">⚙️</span> Optimal PDF417 Constraints
                </h3>
                <div className="rounded bg-muted p-3">
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-64 overflow-y-auto" data-testid="text-demo18-constraints">
                    {JSON.stringify(demo18ConstraintsData.constraints, null, 2)}
                  </pre>
                </div>
                {demo18ConstraintsData?.timestamp && (
                  <p className="text-xs text-muted-foreground mt-2">
                    Generated: {new Date(demo18ConstraintsData.timestamp).toLocaleString()}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-lg bg-destructive/10 border border-destructive/20 p-4">
                <p className="text-sm text-destructive font-semibold">⚠️ No saved camera configuration found</p>
                <p className="text-xs text-muted-foreground mt-2">
                  Run <strong>Device Configuration</strong> first to generate optimal camera constraints for this device.
                </p>
              </div>
            )}

            {/* PDF417 Optimal Constraints */}
            {demo18ConstraintsData?.cameraCapabilities && (
              <div className="rounded-lg border bg-card p-4 border-primary/30">
                <h3 className="text-sm font-semibold mb-3 flex items-center gap-2">
                  <span className="text-lg">🎯</span> PDF417 Optimal Constraints
                </h3>
                <div className="rounded bg-muted p-3">
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Resolution:</span>
                      <span className="font-mono font-semibold">1920 × 1080</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Aspect Ratio:</span>
                      <span className="font-mono">16:9</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Focus Mode:</span>
                      <span className="font-mono text-green-600 dark:text-green-400">continuous</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Frame Rate:</span>
                      <span className="font-mono">30 fps</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Zoom:</span>
                      <span className="font-mono text-amber-600 dark:text-amber-400">1.2x</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Exposure Mode:</span>
                      <span className="font-mono">continuous</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button 
              onClick={() => setDemo18ShowConstraintsDialog(false)} 
              data-testid="button-continue-demo18"
            >
              Continue to Camera
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Device Config 0.0 Dialog - Permission-Free Device Info */}
      <Dialog open={showDeviceConfig00} onOpenChange={setShowDeviceConfig00}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" data-testid="dialog-device-config-00">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5 text-purple-600" />
              Device Config 0.0 - Permission-Free Information
            </DialogTitle>
            <DialogDescription>
              Comprehensive device information collected without requesting camera permissions
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {isCollectingConfig00 && (
              <div className="flex items-center justify-center py-12">
                <div className="flex flex-col items-center gap-4">
                  <Loader2 className="h-12 w-12 animate-spin text-purple-600" />
                  <p className="text-sm text-muted-foreground">Collecting device information...</p>
                </div>
              </div>
            )}

            {!isCollectingConfig00 && deviceConfig00Data && (
              <>
                {/* Summary Card */}
                <div className="rounded-lg border bg-card p-4">
                  <h3 className="text-sm font-semibold mb-3">Summary</h3>
                  <div className="grid grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-muted-foreground">Device Type:</span>{' '}
                      <span className="font-mono font-semibold">{deviceConfig00Data.computed?.deviceType || 'Unknown'}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Browser:</span>{' '}
                      <span className="font-mono font-semibold">{deviceConfig00Data.computed?.browser || 'Unknown'}</span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-muted-foreground">Model:</span>{' '}
                      <span className="font-mono font-semibold">{deviceConfig00Data.clientHints?.model || 'Not Available'}</span>
                    </div>
                  </div>
                </div>

                {/* Full Data JSON */}
                <div className="rounded-lg border bg-muted p-4">
                  <h3 className="text-sm font-semibold mb-3">Complete Device Information (JSON)</h3>
                  <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-[60vh] overflow-y-auto bg-background p-3 rounded border" data-testid="text-device-config-00-data">
                    {JSON.stringify(deviceConfig00Data, null, 2)}
                  </pre>
                </div>

                {/* Copy to Clipboard Button */}
                <div className="flex gap-2">
                  <Button
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(deviceConfig00Data, null, 2));
                      toast({
                        title: "Copied to clipboard",
                        description: "Device information copied as JSON"
                      });
                    }}
                    variant="outline"
                    className="flex-1"
                    data-testid="button-copy-device-config-00"
                  >
                    Copy JSON
                  </Button>
                  <Button
                    onClick={() => {
                      const blob = new Blob([JSON.stringify(deviceConfig00Data, null, 2)], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = `device-info-${new Date().toISOString()}.json`;
                      a.click();
                      URL.revokeObjectURL(url);
                      toast({
                        title: "Downloaded",
                        description: "Device information saved as JSON file"
                      });
                    }}
                    variant="outline"
                    className="flex-1"
                    data-testid="button-download-device-config-00"
                  >
                    Download JSON
                  </Button>
                </div>
              </>
            )}
          </div>

          <DialogFooter>
            <Button 
              onClick={() => setShowDeviceConfig00(false)} 
              variant="default"
              data-testid="button-close-device-config-00"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Device Config Full Screen Dialog */}
      <Dialog open={showDeviceConfig} onOpenChange={handleConfigDialogOpen}>
        <DialogContent className="max-w-full w-screen h-screen p-0 m-0 border-0" data-testid="dialog-device-config">
          <DialogTitle className="sr-only">Device Configuration</DialogTitle>
          <DialogDescription className="sr-only">
            Authenticating device and collecting camera capabilities
          </DialogDescription>
          <div className="relative w-full h-full flex items-center justify-center bg-black">
            {!isAuthenticating && !authSuccess && !authError && (
              <div className="flex flex-col items-center justify-center gap-8 px-4">
                <div className="text-center space-y-4 max-w-md">
                  <h2 className="text-3xl font-bold text-white">Device Configuration</h2>
                  <p className="text-lg text-gray-400">
                    Click "Start" to register this device and collect camera capabilities
                  </p>
                  <div className="flex gap-4 mt-6 justify-center">
                    <Button 
                      variant="outline" 
                      size="lg" 
                      onClick={() => handleConfigDialogOpen(false)} 
                      className="border-gray-600 text-white hover:bg-gray-800"
                      data-testid="button-cancel-config"
                    >
                      Cancel
                    </Button>
                    <Button 
                      size="lg" 
                      onClick={() => {
                        setIsAuthenticating(true);
                        setTimeout(() => handleDeviceConfig(), 100);
                      }}
                      className="bg-[#fe8e14] hover:bg-[#ff9d2e] text-white" 
                      data-testid="button-start-config"
                    >
                      Start
                    </Button>
                  </div>
                </div>
              </div>
            )}

            {isAuthenticating && (
              <div className="flex flex-col items-center justify-center gap-8">
                <div className="relative">
                  {/* Dynamsoft-style loading animation */}
                  <svg className="animate-spin" width="120" height="120" viewBox="0 0 120 120">
                    <circle
                      cx="60"
                      cy="60"
                      r="50"
                      stroke="#333"
                      strokeWidth="8"
                      fill="none"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="50"
                      stroke="#fe8e14"
                      strokeWidth="8"
                      fill="none"
                      strokeDasharray="314"
                      strokeDashoffset="235"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
                <div className="text-center space-y-2">
                  <h2 className="text-2xl font-bold text-white">First Time Visit</h2>
                  <p className="text-lg text-white">Registering Device</p>
                  <p className="text-gray-400">
                    Confirming Configuration
                  </p>
                </div>
              </div>
            )}
            
            {authSuccess && deviceInfo && (
              <div className="flex flex-col items-center justify-center gap-8 px-4">
                <div className="rounded-full bg-green-500/10 p-8">
                  <CheckCircle className="h-24 w-24 text-green-500" />
                </div>
                <div className="text-center space-y-4 max-w-md">
                  <h2 className="text-3xl font-bold text-white">Device Registered</h2>
                  <div className="space-y-2 text-lg text-gray-400">
                    <p>Device ID: <span className="font-mono font-semibold text-white">{deviceInfo.deviceId}</span></p>
                    <p>Cameras Detected: <span className="font-semibold text-white">{deviceInfo.cameraCount}</span></p>
                    <p>Scan Count: <span className="font-semibold text-white">{deviceInfo.scanCount}</span></p>
                    <p className="text-sm mt-4">Secure token saved to browser</p>
                    <p className="text-sm mt-2 text-gray-500">(If you want us to forget you device, you can clear your browser's site data)</p>
                  </div>
                  <Button size="lg" onClick={handleCloseSuccess} className="mt-6 bg-[#fe8e14] hover:bg-[#ff9d2e] text-white" data-testid="button-close-success">
                    OK
                  </Button>
                </div>
              </div>
            )}
            
            {authError && (
              <div className="flex flex-col items-center justify-center gap-8 px-4">
                <div className="rounded-full bg-red-500/10 p-8">
                  <HelpCircle className="h-24 w-24 text-red-500" />
                </div>
                <div className="text-center space-y-4 max-w-md">
                  <h2 className="text-3xl font-bold text-red-500">Authentication Failed</h2>
                  <p className="text-lg text-gray-400">{authError}</p>
                  <div className="flex gap-4 mt-6">
                    <Button variant="outline" size="lg" onClick={() => handleConfigDialogOpen(false)} className="border-gray-600 text-white hover:bg-gray-800">
                      Cancel
                    </Button>
                    <Button size="lg" onClick={handleDeviceConfig} className="bg-[#fe8e14] hover:bg-[#ff9d2e] text-white" data-testid="button-retry">
                      Retry
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
