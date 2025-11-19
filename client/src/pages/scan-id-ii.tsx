import { useState, useEffect, useRef } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { ArrowLeft, Camera, Upload, Settings, HelpCircle, ScanBarcode, Loader2, CheckCircle, X } from "lucide-react";
import { collectFingerprintComponents, generateDeviceFingerprintHash, collectDeviceTypeComponents, generateDeviceTypeFingerprint } from "@/lib/deviceFingerprint";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView,
  MultiFrameResultCrossFilter
} from "dynamsoft-barcode-reader-bundle";
import { initLicense } from "@/lib/barcode";

export default function ScanIdII() {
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
  
  // Hello World Demo 1 state
  const [showHelloWorldDemo, setShowHelloWorldDemo] = useState(false);
  const [demoResults, setDemoResults] = useState<string>("");
  const [demoError, setDemoError] = useState<string>("");
  const demoContainerRef = useRef<HTMLDivElement>(null);
  const cameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const routerRef = useRef<CaptureVisionRouter | null>(null);
  const cameraViewRef = useRef<CameraView | null>(null);

  // Hello World Demo 2 state
  const [showDemo2, setShowDemo2] = useState(false);
  const [demo2Results, setDemo2Results] = useState<string>("");
  const [demo2Error, setDemo2Error] = useState<string>("");
  const demo2ContainerRef = useRef<HTMLDivElement>(null);
  const camera2EnhancerRef = useRef<CameraEnhancer | null>(null);
  const router2Ref = useRef<CaptureVisionRouter | null>(null);
  const camera2ViewRef = useRef<CameraView | null>(null);

  // Hello World Demo 3 state
  const [showDemo3, setShowDemo3] = useState(false);
  const [demo3Results, setDemo3Results] = useState<string>("");
  const [demo3Error, setDemo3Error] = useState<string>("");
  const demo3ContainerRef = useRef<HTMLDivElement>(null);
  const camera3EnhancerRef = useRef<CameraEnhancer | null>(null);
  const router3Ref = useRef<CaptureVisionRouter | null>(null);
  const camera3ViewRef = useRef<CameraView | null>(null);

  // Hello World Demo 4 state
  const [showDemo4, setShowDemo4] = useState(false);
  const [demo4Results, setDemo4Results] = useState<string>("");
  const [demo4Error, setDemo4Error] = useState<string>("");
  const demo4ContainerRef = useRef<HTMLDivElement>(null);
  const camera4EnhancerRef = useRef<CameraEnhancer | null>(null);
  const router4Ref = useRef<CaptureVisionRouter | null>(null);
  const camera4ViewRef = useRef<CameraView | null>(null);

  // Hello World Demo 5 state
  const [showDemo5, setShowDemo5] = useState(false);
  const [demo5Results, setDemo5Results] = useState<string>("");
  const [demo5Error, setDemo5Error] = useState<string>("");
  const demo5ContainerRef = useRef<HTMLDivElement>(null);
  const camera5EnhancerRef = useRef<CameraEnhancer | null>(null);
  const router5Ref = useRef<CaptureVisionRouter | null>(null);
  const camera5ViewRef = useRef<CameraView | null>(null);

  // Hello World Demo 6 state
  const [showDemo6, setShowDemo6] = useState(false);
  const [demo6Results, setDemo6Results] = useState<string>("");
  const [demo6Error, setDemo6Error] = useState<string>("");
  const demo6ContainerRef = useRef<HTMLDivElement>(null);
  const camera6EnhancerRef = useRef<CameraEnhancer | null>(null);
  const router6Ref = useRef<CaptureVisionRouter | null>(null);
  const camera6ViewRef = useRef<CameraView | null>(null);

  // Detect iOS
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);

  const handleDeviceConfig = async () => {
    try {
      setIsAuthenticating(true);
      setAuthError("");
      setAuthSuccess(false);
      
      // iOS FIX: Request camera permission FIRST before enumerating devices
      // On iOS, enumerateDevices() returns generic IDs until getUserMedia() is called at least once
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'environment' } 
        });
        // Stop the stream immediately - we just needed permission
        stream.getTracks().forEach(track => track.stop());
      } catch (permError) {
        console.warn("Camera permission denied or unavailable:", permError);
        // Continue anyway - some devices may not have cameras
      }
      
      // Collect device fingerprint components (now with actual camera IDs on iOS)
      const fingerprintComponents = await collectFingerprintComponents();
      const deviceFingerprintHash = await generateDeviceFingerprintHash(fingerprintComponents);
      
      if (!deviceFingerprintHash) {
        throw new Error("Unable to generate device fingerprint - insufficient device data");
      }
      
      // Collect device type fingerprint
      const cameraCount = fingerprintComponents.cameraDeviceIds?.length || 0;
      const deviceTypeComponents = await collectDeviceTypeComponents(cameraCount);
      const deviceTypeFingerprint = await generateDeviceTypeFingerprint(deviceTypeComponents);
      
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
          deviceTypeFingerprint,
          individualFingerprint: {
            webglRenderer: fingerprintComponents.webglRenderer,
            webglVendor: fingerprintComponents.webglVendor,
            cameraDeviceIds: fingerprintComponents.cameraDeviceIds,
          },
          deviceTypeData,
          cameraDeviceIds: fingerprintComponents.cameraDeviceIds || [],
          userAgent: navigator.userAgent,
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
      
      // Save token as cookie (7 days expiration)
      const maxAge = 60 * 60 * 24 * 7; // 7 days in seconds
      document.cookie = `device_token=${data.token}; path=/; max-age=${maxAge}; SameSite=Strict`;
      
      // Combine deviceId with deviceInfo
      const combinedDeviceInfo = {
        ...data.deviceInfo,
        deviceId: data.deviceId,
      };
      setDeviceInfo(combinedDeviceInfo);
      setAuthSuccess(true);
    } catch (error) {
      console.error("Device authentication error:", error);
      setAuthError(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setIsAuthenticating(false);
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
  };

  // Check device authentication on mount
  useEffect(() => {
    let isMounted = true;
    
    const checkDeviceAuth = async () => {
      try {
        const response = await fetch('/api/device/verify');
        
        // Handle HTTP error status
        if (!response.ok) {
          // 401 = not authenticated, 500 = server error
          if (!isMounted) return;
          setIsRegistered(false);
          setIsCheckingAuth(false);
          setAuthCheckComplete(true);
          return;
        }
        
        const data = await response.json();
        
        if (!isMounted) return;
        
        if (data.isAuthenticated) {
          setIsRegistered(true);
          // Combine deviceId with deviceInfo for display
          setDeviceInfo({
            ...data.deviceInfo,
            deviceId: data.deviceId,
          });
          setIsCheckingAuth(false);
          setAuthCheckComplete(true);
        } else {
          // Not authenticated - just show menu
          console.log("Device not registered:", data.reason);
          setIsRegistered(false);
          setIsCheckingAuth(false);
          setAuthCheckComplete(true);
        }
      } catch (error) {
        console.error("Error checking device authentication:", error);
        if (!isMounted) return;
        // On error, assume not registered and show menu
        setIsRegistered(false);
        setIsCheckingAuth(false);
        setAuthCheckComplete(true);
      }
    };

    checkDeviceAuth();
    
    return () => {
      isMounted = false;
    };
  }, []); // Run once on mount

  // Handle Hello World Demo initialization and cleanup
  useEffect(() => {
    if (!showHelloWorldDemo) return;

    let isDestroyed = false;

    const init = async () => {
      try {
        await initLicense();

        // Create CameraView instance for UI control
        const cameraView = await CameraView.createInstance();
        if (isDestroyed) return;
        cameraViewRef.current = cameraView;

        // Create CameraEnhancer instance for camera control
        const cameraEnhancer = await CameraEnhancer.createInstance(cameraView);
        if (isDestroyed) return;
        cameraEnhancerRef.current = cameraEnhancer;

        // Append UI to container
        if (demoContainerRef.current) {
          demoContainerRef.current.appendChild(cameraView.getUIElement());
        }

        // Create CaptureVisionRouter instance
        const cvRouter = await CaptureVisionRouter.createInstance();
        if (isDestroyed) return;
        routerRef.current = cvRouter;
        
        cvRouter.setInput(cameraEnhancer);

        // Define callback for barcode results
        cvRouter.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;

            let resultText = "";
            console.log(result);
            for (let item of result.barcodeResultItems) {
              resultText += `${item.formatString}: ${item.text}\n\n`;
            }
            setDemoResults(resultText);
          }
        });

        // Add result filter for deduplication
        const filter = new MultiFrameResultCrossFilter();
        filter.enableResultCrossVerification("barcode", true);
        filter.enableResultDeduplication("barcode", true);
        await cvRouter.addResultFilter(filter);
        if (isDestroyed) return;

        // Open camera and start scanning
        await cameraEnhancer.open();
        cameraView.setScanLaserVisible(true);
        if (isDestroyed) return;
        
        await cvRouter.startCapturing("ReadDenseBarcodes");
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
      
      try {
        routerRef.current?.dispose();
        routerRef.current = null;
      } catch (e) {
        console.error("Error disposing router:", e);
      }

      try {
        cameraEnhancerRef.current?.dispose();
        cameraEnhancerRef.current = null;
      } catch (e) {
        console.error("Error disposing camera enhancer:", e);
      }

      try {
        cameraViewRef.current?.dispose();
        cameraViewRef.current = null;
      } catch (e) {
        console.error("Error disposing camera view:", e);
      }
      
      // Clear the container
      if (demoContainerRef.current) {
        demoContainerRef.current.innerHTML = '';
      }
    };
  }, [showHelloWorldDemo]);

  const toggleHelloWorldDemo = () => {
    setShowHelloWorldDemo(!showHelloWorldDemo);
    setDemoResults("");
    setDemoError("");
  };

  // Handle Hello World Demo 2 initialization and cleanup
  useEffect(() => {
    if (!showDemo2) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        await initLicense();
        const cameraView = await CameraView.createInstance();
        if (isDestroyed) return;
        camera2ViewRef.current = cameraView;
        const cameraEnhancer = await CameraEnhancer.createInstance(cameraView);
        if (isDestroyed) return;
        camera2EnhancerRef.current = cameraEnhancer;
        if (demo2ContainerRef.current) {
          demo2ContainerRef.current.appendChild(cameraView.getUIElement());
        }
        const cvRouter = await CaptureVisionRouter.createInstance();
        if (isDestroyed) return;
        router2Ref.current = cvRouter;
        cvRouter.setInput(cameraEnhancer);
        cvRouter.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;
            let resultText = "";
            for (let item of result.barcodeResultItems) {
              resultText += `${item.formatString}: ${item.text}\n\n`;
            }
            setDemo2Results(resultText);
          }
        });
        const filter = new MultiFrameResultCrossFilter();
        filter.enableResultCrossVerification("barcode", true);
        filter.enableResultDeduplication("barcode", true);
        await cvRouter.addResultFilter(filter);
        if (isDestroyed) return;
        await cameraEnhancer.open();
        cameraView.setScanLaserVisible(true);
        if (isDestroyed) return;
        await cvRouter.startCapturing("ReadDenseBarcodes");
      } catch (ex: any) {
        if (!isDestroyed) {
          setDemo2Error(ex.message || String(ex));
        }
      }
    };
    init();
    return () => {
      isDestroyed = true;
      try { router2Ref.current?.dispose(); router2Ref.current = null; } catch (e) {}
      try { camera2EnhancerRef.current?.dispose(); camera2EnhancerRef.current = null; } catch (e) {}
      try { camera2ViewRef.current?.dispose(); camera2ViewRef.current = null; } catch (e) {}
      if (demo2ContainerRef.current) demo2ContainerRef.current.innerHTML = '';
    };
  }, [showDemo2]);

  const toggleDemo2 = () => { setShowDemo2(!showDemo2); setDemo2Results(""); setDemo2Error(""); };

  // Handle Hello World Demo 3 initialization and cleanup
  useEffect(() => {
    if (!showDemo3) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        await initLicense();
        const cameraView = await CameraView.createInstance();
        if (isDestroyed) return;
        camera3ViewRef.current = cameraView;
        const cameraEnhancer = await CameraEnhancer.createInstance(cameraView);
        if (isDestroyed) return;
        camera3EnhancerRef.current = cameraEnhancer;
        if (demo3ContainerRef.current) {
          demo3ContainerRef.current.appendChild(cameraView.getUIElement());
        }
        const cvRouter = await CaptureVisionRouter.createInstance();
        if (isDestroyed) return;
        router3Ref.current = cvRouter;
        cvRouter.setInput(cameraEnhancer);
        cvRouter.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;
            let resultText = "";
            for (let item of result.barcodeResultItems) {
              resultText += `${item.formatString}: ${item.text}\n\n`;
            }
            setDemo3Results(resultText);
          }
        });
        const filter = new MultiFrameResultCrossFilter();
        filter.enableResultCrossVerification("barcode", true);
        filter.enableResultDeduplication("barcode", true);
        await cvRouter.addResultFilter(filter);
        if (isDestroyed) return;
        await cameraEnhancer.open();
        cameraView.setScanLaserVisible(true);
        if (isDestroyed) return;
        await cvRouter.startCapturing("ReadDenseBarcodes");
      } catch (ex: any) {
        if (!isDestroyed) {
          setDemo3Error(ex.message || String(ex));
        }
      }
    };
    init();
    return () => {
      isDestroyed = true;
      try { router3Ref.current?.dispose(); router3Ref.current = null; } catch (e) {}
      try { camera3EnhancerRef.current?.dispose(); camera3EnhancerRef.current = null; } catch (e) {}
      try { camera3ViewRef.current?.dispose(); camera3ViewRef.current = null; } catch (e) {}
      if (demo3ContainerRef.current) demo3ContainerRef.current.innerHTML = '';
    };
  }, [showDemo3]);

  const toggleDemo3 = () => { setShowDemo3(!showDemo3); setDemo3Results(""); setDemo3Error(""); };

  // Handle Hello World Demo 4 initialization and cleanup
  useEffect(() => {
    if (!showDemo4) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        await initLicense();
        const cameraView = await CameraView.createInstance();
        if (isDestroyed) return;
        camera4ViewRef.current = cameraView;
        const cameraEnhancer = await CameraEnhancer.createInstance(cameraView);
        if (isDestroyed) return;
        camera4EnhancerRef.current = cameraEnhancer;
        if (demo4ContainerRef.current) {
          demo4ContainerRef.current.appendChild(cameraView.getUIElement());
        }
        const cvRouter = await CaptureVisionRouter.createInstance();
        if (isDestroyed) return;
        router4Ref.current = cvRouter;
        cvRouter.setInput(cameraEnhancer);
        cvRouter.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;
            let resultText = "";
            for (let item of result.barcodeResultItems) {
              resultText += `${item.formatString}: ${item.text}\n\n`;
            }
            setDemo4Results(resultText);
          }
        });
        const filter = new MultiFrameResultCrossFilter();
        filter.enableResultCrossVerification("barcode", true);
        filter.enableResultDeduplication("barcode", true);
        await cvRouter.addResultFilter(filter);
        if (isDestroyed) return;
        await cameraEnhancer.open();
        cameraView.setScanLaserVisible(true);
        if (isDestroyed) return;
        await cvRouter.startCapturing("ReadDenseBarcodes");
      } catch (ex: any) {
        if (!isDestroyed) {
          setDemo4Error(ex.message || String(ex));
        }
      }
    };
    init();
    return () => {
      isDestroyed = true;
      try { router4Ref.current?.dispose(); router4Ref.current = null; } catch (e) {}
      try { camera4EnhancerRef.current?.dispose(); camera4EnhancerRef.current = null; } catch (e) {}
      try { camera4ViewRef.current?.dispose(); camera4ViewRef.current = null; } catch (e) {}
      if (demo4ContainerRef.current) demo4ContainerRef.current.innerHTML = '';
    };
  }, [showDemo4]);

  const toggleDemo4 = () => { setShowDemo4(!showDemo4); setDemo4Results(""); setDemo4Error(""); };

  // Handle Hello World Demo 5 initialization and cleanup
  useEffect(() => {
    if (!showDemo5) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        await initLicense();
        const cameraView = await CameraView.createInstance();
        if (isDestroyed) return;
        camera5ViewRef.current = cameraView;
        const cameraEnhancer = await CameraEnhancer.createInstance(cameraView);
        if (isDestroyed) return;
        camera5EnhancerRef.current = cameraEnhancer;
        if (demo5ContainerRef.current) {
          demo5ContainerRef.current.appendChild(cameraView.getUIElement());
        }
        const cvRouter = await CaptureVisionRouter.createInstance();
        if (isDestroyed) return;
        router5Ref.current = cvRouter;
        cvRouter.setInput(cameraEnhancer);
        cvRouter.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;
            let resultText = "";
            for (let item of result.barcodeResultItems) {
              resultText += `${item.formatString}: ${item.text}\n\n`;
            }
            setDemo5Results(resultText);
          }
        });
        const filter = new MultiFrameResultCrossFilter();
        filter.enableResultCrossVerification("barcode", true);
        filter.enableResultDeduplication("barcode", true);
        await cvRouter.addResultFilter(filter);
        if (isDestroyed) return;
        await cameraEnhancer.open();
        cameraView.setScanLaserVisible(true);
        if (isDestroyed) return;
        await cvRouter.startCapturing("ReadDenseBarcodes");
      } catch (ex: any) {
        if (!isDestroyed) {
          setDemo5Error(ex.message || String(ex));
        }
      }
    };
    init();
    return () => {
      isDestroyed = true;
      try { router5Ref.current?.dispose(); router5Ref.current = null; } catch (e) {}
      try { camera5EnhancerRef.current?.dispose(); camera5EnhancerRef.current = null; } catch (e) {}
      try { camera5ViewRef.current?.dispose(); camera5ViewRef.current = null; } catch (e) {}
      if (demo5ContainerRef.current) demo5ContainerRef.current.innerHTML = '';
    };
  }, [showDemo5]);

  const toggleDemo5 = () => { setShowDemo5(!showDemo5); setDemo5Results(""); setDemo5Error(""); };

  // Handle Hello World Demo 6 initialization and cleanup
  useEffect(() => {
    if (!showDemo6) return;
    let isDestroyed = false;
    const init = async () => {
      try {
        await initLicense();
        const cameraView = await CameraView.createInstance();
        if (isDestroyed) return;
        camera6ViewRef.current = cameraView;
        const cameraEnhancer = await CameraEnhancer.createInstance(cameraView);
        if (isDestroyed) return;
        camera6EnhancerRef.current = cameraEnhancer;
        if (demo6ContainerRef.current) {
          demo6ContainerRef.current.appendChild(cameraView.getUIElement());
        }
        const cvRouter = await CaptureVisionRouter.createInstance();
        if (isDestroyed) return;
        router6Ref.current = cvRouter;
        cvRouter.setInput(cameraEnhancer);
        cvRouter.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;
            let resultText = "";
            for (let item of result.barcodeResultItems) {
              resultText += `${item.formatString}: ${item.text}\n\n`;
            }
            setDemo6Results(resultText);
          }
        });
        const filter = new MultiFrameResultCrossFilter();
        filter.enableResultCrossVerification("barcode", true);
        filter.enableResultDeduplication("barcode", true);
        await cvRouter.addResultFilter(filter);
        if (isDestroyed) return;
        await cameraEnhancer.open();
        cameraView.setScanLaserVisible(true);
        if (isDestroyed) return;
        await cvRouter.startCapturing("ReadDenseBarcodes");
      } catch (ex: any) {
        if (!isDestroyed) {
          setDemo6Error(ex.message || String(ex));
        }
      }
    };
    init();
    return () => {
      isDestroyed = true;
      try { router6Ref.current?.dispose(); router6Ref.current = null; } catch (e) {}
      try { camera6EnhancerRef.current?.dispose(); camera6EnhancerRef.current = null; } catch (e) {}
      try { camera6ViewRef.current?.dispose(); camera6ViewRef.current = null; } catch (e) {}
      if (demo6ContainerRef.current) demo6ContainerRef.current.innerHTML = '';
    };
  }, [showDemo6]);

  const toggleDemo6 = () => { setShowDemo6(!showDemo6); setDemo6Results(""); setDemo6Error(""); };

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

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
          <Link href="/scan-id-ii/scan">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-start-scan">
              <CardHeader className="flex flex-col items-center justify-center gap-2 py-3">
                <div className="rounded-full bg-primary/10 p-3">
                  <Camera className="h-6 w-6 text-primary" />
                </div>
                <CardTitle className="text-base">Start Camera Scan</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-3">
                <CardDescription className="text-sm mb-2">
                  Launch the camera to scan driver's licenses with automatic barcode detection
                </CardDescription>
                <Button size="sm" data-testid="button-start-scan">
                  Open Camera Scanner
                </Button>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* Hello World Demo Section */}
        <Card className="mb-4">
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Hello World Demo</CardTitle>
              <Button 
                onClick={toggleHelloWorldDemo} 
                variant={showHelloWorldDemo ? "destructive" : "default"}
                size="sm"
                data-testid="button-toggle-demo"
              >
                {showHelloWorldDemo ? (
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
              Simple barcode scanner demo using Dynamsoft SDK
            </CardDescription>
          </CardHeader>
          {showHelloWorldDemo && (
            <CardContent className="pb-3">
              {/* Camera Container */}
              <div 
                ref={demoContainerRef}
                className="relative w-full rounded-md overflow-hidden mb-3"
                style={{ height: '400px' }}
                data-testid="demo-camera-container"
              />

              {/* Results Section */}
              <div>
                <div className="text-sm font-medium mb-2">Results:</div>
                {demoError ? (
                  <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">
                    {demoError}
                  </div>
                ) : (
                  <div 
                    className="text-sm font-mono p-3 bg-muted rounded-md overflow-auto whitespace-pre-wrap min-h-[60px] max-h-[120px]"
                    data-testid="demo-results"
                  >
                    {demoResults || "No barcodes detected yet..."}
                  </div>
                )}
              </div>
            </CardContent>
          )}
        </Card>

        {/* Hello World Demo 2 Section */}
        <Card className="mb-4">
          <CardHeader className="py-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base">Hello World Demo 2</CardTitle>
              <Button 
                onClick={toggleDemo2} 
                variant={showDemo2 ? "destructive" : "default"}
                size="sm"
                data-testid="button-toggle-demo2"
              >
                {showDemo2 ? (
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
              Simple barcode scanner demo using Dynamsoft SDK
            </CardDescription>
          </CardHeader>
          {showDemo2 && (
            <CardContent className="pb-3">
              <div 
                ref={demo2ContainerRef}
                className="relative w-full rounded-md overflow-hidden mb-3"
                style={{ height: '400px' }}
                data-testid="demo2-camera-container"
              />
              <div>
                <div className="text-sm font-medium mb-2">Results:</div>
                {demo2Error ? (
                  <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">
                    {demo2Error}
                  </div>
                ) : (
                  <div 
                    className="text-sm font-mono p-3 bg-muted rounded-md overflow-auto whitespace-pre-wrap min-h-[60px] max-h-[120px]"
                    data-testid="demo2-results"
                  >
                    {demo2Results || "No barcodes detected yet..."}
                  </div>
                )}
              </div>
            </CardContent>
          )}
        </Card>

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
              Simple barcode scanner demo using Dynamsoft SDK
            </CardDescription>
          </CardHeader>
          {showDemo3 && (
            <CardContent className="pb-3">
              <div 
                ref={demo3ContainerRef}
                className="relative w-full rounded-md overflow-hidden mb-3"
                style={{ height: '400px' }}
                data-testid="demo3-camera-container"
              />
              <div>
                <div className="text-sm font-medium mb-2">Results:</div>
                {demo3Error ? (
                  <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">
                    {demo3Error}
                  </div>
                ) : (
                  <div 
                    className="text-sm font-mono p-3 bg-muted rounded-md overflow-auto whitespace-pre-wrap min-h-[60px] max-h-[120px]"
                    data-testid="demo3-results"
                  >
                    {demo3Results || "No barcodes detected yet..."}
                  </div>
                )}
              </div>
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
              Simple barcode scanner demo using Dynamsoft SDK
            </CardDescription>
          </CardHeader>
          {showDemo4 && (
            <CardContent className="pb-3">
              <div 
                ref={demo4ContainerRef}
                className="relative w-full rounded-md overflow-hidden mb-3"
                style={{ height: '400px' }}
                data-testid="demo4-camera-container"
              />
              <div>
                <div className="text-sm font-medium mb-2">Results:</div>
                {demo4Error ? (
                  <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">
                    {demo4Error}
                  </div>
                ) : (
                  <div 
                    className="text-sm font-mono p-3 bg-muted rounded-md overflow-auto whitespace-pre-wrap min-h-[60px] max-h-[120px]"
                    data-testid="demo4-results"
                  >
                    {demo4Results || "No barcodes detected yet..."}
                  </div>
                )}
              </div>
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
              Simple barcode scanner demo using Dynamsoft SDK
            </CardDescription>
          </CardHeader>
          {showDemo5 && (
            <CardContent className="pb-3">
              <div 
                ref={demo5ContainerRef}
                className="relative w-full rounded-md overflow-hidden mb-3"
                style={{ height: '400px' }}
                data-testid="demo5-camera-container"
              />
              <div>
                <div className="text-sm font-medium mb-2">Results:</div>
                {demo5Error ? (
                  <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">
                    {demo5Error}
                  </div>
                ) : (
                  <div 
                    className="text-sm font-mono p-3 bg-muted rounded-md overflow-auto whitespace-pre-wrap min-h-[60px] max-h-[120px]"
                    data-testid="demo5-results"
                  >
                    {demo5Results || "No barcodes detected yet..."}
                  </div>
                )}
              </div>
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
              Simple barcode scanner demo using Dynamsoft SDK
            </CardDescription>
          </CardHeader>
          {showDemo6 && (
            <CardContent className="pb-3">
              <div 
                ref={demo6ContainerRef}
                className="relative w-full rounded-md overflow-hidden mb-3"
                style={{ height: '400px' }}
                data-testid="demo6-camera-container"
              />
              <div>
                <div className="text-sm font-medium mb-2">Results:</div>
                {demo6Error ? (
                  <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">
                    {demo6Error}
                  </div>
                ) : (
                  <div 
                    className="text-sm font-mono p-3 bg-muted rounded-md overflow-auto whitespace-pre-wrap min-h-[60px] max-h-[120px]"
                    data-testid="demo6-results"
                  >
                    {demo6Results || "No barcodes detected yet..."}
                  </div>
                )}
              </div>
            </CardContent>
          )}
        </Card>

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

          <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-help">
            <CardHeader className="flex flex-col items-center justify-center gap-2 py-3">
              <div className="rounded-full bg-orange-500/10 p-3">
                <HelpCircle className="h-6 w-6 text-orange-600" />
              </div>
              <CardTitle className="text-base">Help & Tips</CardTitle>
            </CardHeader>
            <CardContent className="text-center pb-3">
              <CardDescription className="text-sm">
                View scanning tips, troubleshooting guides, and feature documentation
              </CardDescription>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-muted/50">
          <CardHeader className="py-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <HelpCircle className="h-4 w-4" />
              Quick Tips
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1 text-sm text-muted-foreground pb-3">
            <p>• <strong>Camera Scan:</strong> Best for real-time scanning with auto-detection</p>
            <p>• <strong>Upload Image:</strong> Use when scanning from photos or screenshots</p>
            <p>• <strong>Device Config:</strong> Opens barcode scanner test tool to verify camera functionality</p>
            <p>• <strong>iOS Safari (Device 422):</strong> Uses Dynamsoft II architecture for optimal compatibility</p>
          </CardContent>
        </Card>

        {isRegistered && deviceInfo && (
          <Card className="bg-primary/5 border-primary/20 mt-4">
            <CardHeader className="py-3">
              <CardTitle className="flex items-center gap-2 text-sm text-primary">
                <CheckCircle className="h-4 w-4" />
                Registered Device
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground font-semibold mb-1">Device Type</p>
                  <p className="font-mono text-xs" data-testid="text-device-type" title={deviceInfo.deviceTypeName || 'Unknown'}>
                    {deviceInfo.deviceTypeId ? `Type ${deviceInfo.deviceTypeId}` : 'Unknown'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-semibold mb-1">Software</p>
                  <p className="font-mono text-xs truncate" data-testid="text-device-software" title={`${deviceInfo.platform || 'Unknown'} - ${deviceInfo.osVersion || 'Unknown'}`}>
                    {deviceInfo.platform || 'Unknown'} - {deviceInfo.osVersion || 'Unknown'}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-semibold mb-1">Device ID</p>
                  <p className="font-mono text-xs" data-testid="text-device-id">
                    {deviceInfo.deviceId || 'Unknown'}
                  </p>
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

      {/* Device Config Full Screen Dialog */}
      <Dialog open={showDeviceConfig} onOpenChange={handleConfigDialogOpen}>
        <DialogContent className="max-w-full w-screen h-screen p-0 m-0 border-0" data-testid="dialog-device-config">
          <div className="relative w-full h-full flex items-center justify-center bg-black">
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
                  <h2 className="text-2xl font-bold text-white">Device Configuration</h2>
                  <p className="text-gray-400">
                    Collecting device data and authenticating...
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
                  <h2 className="text-3xl font-bold text-white">Authentication Complete</h2>
                  <div className="space-y-2 text-lg text-gray-400">
                    <p>Device ID: <span className="font-mono font-semibold text-white">{deviceInfo.deviceId}</span></p>
                    <p>Cameras Detected: <span className="font-semibold text-white">{deviceInfo.cameraCount}</span></p>
                    <p>Scan Count: <span className="font-semibold text-white">{deviceInfo.scanCount}</span></p>
                    <p className="text-sm mt-4">Secure token saved to browser</p>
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
