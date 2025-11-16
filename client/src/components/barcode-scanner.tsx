import { useEffect, useRef, useState } from "react";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView,
} from "dynamsoft-barcode-reader-bundle";
import { createBarcodeRouter, convertToAppResult } from "@/lib/barcode";
import { type BarcodeResult } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Camera, CameraOff, Loader2, SwitchCamera, Zap, ZapOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface BarcodeScannerProps {
  onScan: (results: BarcodeResult[]) => void;
}

export function BarcodeScanner({ onScan }: BarcodeScannerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cameraViewRef = useRef<CameraView | null>(null);
  const resultReceiverRef = useRef<any>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [router, setRouter] = useState<CaptureVisionRouter | null>(null);
  const [cameraEnhancer, setCameraEnhancer] = useState<CameraEnhancer | null>(null);
  const [hasFlash, setHasFlash] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [scanCount, setScanCount] = useState(0);
  const [debugInfo, setDebugInfo] = useState<string[]>([]);
  const [configStatus, setConfigStatus] = useState<string>("Not configured");
  const { toast } = useToast();

  // Helper function to clean up resources - takes actual instances, not state
  const cleanupResources = async (
    routerInstance: CaptureVisionRouter | null,
    enhancerInstance: CameraEnhancer | null,
    cameraViewInstance: CameraView | null
  ) => {
    try {
      if (routerInstance) {
        try {
          await routerInstance.stopCapturing();
        } catch (e) {
          console.error("Error stopping capture:", e);
        }

        // Remove result receiver before disposing router
        if (resultReceiverRef.current) {
          routerInstance.removeResultReceiver(resultReceiverRef.current);
          resultReceiverRef.current = null;
        }

        routerInstance.dispose();
      }

      if (enhancerInstance) {
        await enhancerInstance.close();
        enhancerInstance.dispose();
      }

      // Dispose CameraView
      if (cameraViewInstance) {
        cameraViewInstance.dispose();
      }

      if (containerRef.current) {
        containerRef.current.innerHTML = "";
      }
    } catch (error) {
      console.error("Error cleaning up resources:", error);
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    // Aggressively hide the Dynamsoft license banner
    const hideBanner = () => {
      const selectors = [
        '[class*="dce-msg"]',
        '[class*="dce-license"]',
        '[class*="dce-dlg"]',
        '[class*="dynamsoft"]',
        '.dce-msg-poweredby',
        '.dce-msg-dialog',
        '.dce-dlg-msg',
        'div[style*="z-index: 999"]',
        'div[style*="z-index: 9999"]'
      ];
      
      selectors.forEach(selector => {
        const elements = document.querySelectorAll(selector);
        elements.forEach((el: Element) => {
          const htmlEl = el as HTMLElement;
          htmlEl.style.display = 'none';
          htmlEl.style.visibility = 'hidden';
          htmlEl.style.opacity = '0';
          htmlEl.style.pointerEvents = 'none';
          htmlEl.remove(); // Just remove it completely!
        });
      });
      
      // Also remove any div directly under body that's not #root
      document.querySelectorAll('body > div:not(#root)').forEach(el => {
        const htmlEl = el as HTMLElement;
        if (!htmlEl.id && !htmlEl.className) {
          htmlEl.remove();
        }
      });
    };
    
    // Run immediately and every 50ms (more aggressive)
    hideBanner();
    const interval = setInterval(hideBanner, 50);
    
    return () => {
      clearInterval(interval);
      stopScanning();
    };
  }, []);

  const startScanning = async () => {
    let cvRouter: CaptureVisionRouter | null = null;
    let cameraView: CameraView | null = null;
    let enhancer: CameraEnhancer | null = null;
    
    try {
      setIsInitializing(true);
      
      // Create CaptureVisionRouter
      cvRouter = await createBarcodeRouter();
      setRouter(cvRouter);

      // Create CameraView
      cameraView = await CameraView.createInstance();
      cameraViewRef.current = cameraView;

      // Create CameraEnhancer
      enhancer = await CameraEnhancer.createInstance(cameraView);
      setCameraEnhancer(enhancer);

      // Attach CameraView to container
      if (containerRef.current) {
        containerRef.current.innerHTML = "";
        containerRef.current.appendChild(cameraView.getUIElement());
      }

      // Connect CameraEnhancer to Router
      cvRouter.setInput(enhancer);

      // Use ReadBarcodes_ReadRateFirst template with minimal customization
      try {
        // Get default settings from the template
        const settings = await cvRouter.getSimplifiedSettings("ReadBarcodes_ReadRateFirst");
        
        // Only enable the barcode formats we care about (don't use ALL formats)
        // PDF417 = 0x02000000, QR = 0x04000000, Code128 = 0x00000080
        settings.barcodeSettings.barcodeFormatIds = 
          BigInt(0x02000000) | // PDF417
          BigInt(0x04000000) | // QR Code
          BigInt(0x00000080) | // Code 128
          BigInt(0x00000001) | // Code 39
          BigInt(0x00000010) | // EAN-13
          BigInt(0x00000020);  // EAN-8
        
        // Let the template handle everything else - don't override deblur, timeout, etc.
        
        await cvRouter.updateSettings("ReadBarcodes_ReadRateFirst", settings);
        
        // Verify configuration
        const verifySettings = await cvRouter.getSimplifiedSettings("ReadBarcodes_ReadRateFirst");
        const formatIds = verifySettings.barcodeSettings.barcodeFormatIds;
        
        // Convert to BigInt if needed for bitwise operation
        const formatIdsBigInt = typeof formatIds === 'bigint' ? formatIds : BigInt(formatIds);
        const pdf417Bit = formatIdsBigInt & BigInt(0x02000000); // PDF417 flag
        
        const statusMsg = pdf417Bit ? "✓ PDF417 ENABLED" : "✗ PDF417 NOT ENABLED";
        setConfigStatus(statusMsg);
        
        const debugMsg = `Config: ${statusMsg} (formats=${formatIds.toString(16)})`;
        console.log(`[Barcode Scanner] ${debugMsg}`);
        setDebugInfo(prev => [...prev, debugMsg].slice(-10));
      } catch (error) {
        console.error("Error configuring barcode formats:", error);
        const errorMsg = `❌ Config failed: ${error instanceof Error ? error.message : String(error)}`;
        setConfigStatus(errorMsg);
        setDebugInfo(prev => [...prev, errorMsg].slice(-10));
      }

      // Register result receiver
      const resultReceiver = {
        onCapturedResultReceived: (result: any) => {
          const timestamp = new Date().toLocaleTimeString();
          const items = result.barcodeResultItems || [];
          
          // Debug logging
          const debugMsg = `${timestamp}: Received ${items.length} items`;
          console.log(`[Barcode Scanner] ${debugMsg}`, result);
          setDebugInfo(prev => [...prev.slice(-9), debugMsg].slice(-10));
          
          if (items.length > 0) {
            const appResults = items.map((r: any, i: number) => {
              const itemDebug = `  Item ${i + 1}: ${r.formatString || r.barcodeFormatString || 'UNKNOWN'} - ${(r.text || r.barcodeText || 'NO TEXT').substring(0, 20)}`;
              console.log(`[Barcode Scanner] ${itemDebug}`);
              setDebugInfo(prev => [...prev.slice(-9), itemDebug].slice(-10));
              return convertToAppResult(r, i);
            });
            
            console.log(`[Barcode Scanner] Calling onScan with ${appResults.length} results`);
            onScan(appResults);
            setScanCount(prev => prev + 1);
            
            // Show success feedback
            toast({
              title: "✓ Barcode Scanned!",
              description: `${appResults[0].format}: ${appResults[0].text.substring(0, 30)}${appResults[0].text.length > 30 ? '...' : ''}`,
              duration: 3000,
            });
          } else {
            const noItemsMsg = `${timestamp}: SDK detected but decoded 0 items`;
            setDebugInfo(prev => [...prev.slice(-9), noItemsMsg].slice(-10));
          }
        },
      };
      resultReceiverRef.current = resultReceiver;
      cvRouter.addResultReceiver(resultReceiver);

      // Open camera
      await enhancer.open();

      // Check for flash support
      const cameras = await enhancer.getAllCameras();
      const currentCamera = enhancer.getSelectedCamera();
      if (currentCamera) {
        const capabilities = currentCamera.getCapabilities?.() as any;
        setHasFlash(!!capabilities?.torch);
      }

      // Start capturing with ReadBarcodes_ReadRateFirst (prioritizes accuracy for PDF417)
      await cvRouter.startCapturing("ReadBarcodes_ReadRateFirst");

      setIsScanning(true);
    } catch (error) {
      console.error("Error starting scanner:", error);
      
      // Clean up using local variables (not stale state)
      await cleanupResources(cvRouter, enhancer, cameraView);
      cameraViewRef.current = null;
      setRouter(null);
      setCameraEnhancer(null);
      setIsScanning(false);
      setFlashEnabled(false);
      
      // Show the actual error message
      const errorMsg = error instanceof Error ? error.message : String(error);
      setConfigStatus(`❌ ERROR: ${errorMsg.substring(0, 80)}`);
      
      toast({
        title: "Scanner Error",
        description: errorMsg,
        variant: "destructive",
        duration: 30000, // 30 seconds so you can read it!
      });
    } finally {
      setIsInitializing(false);
    }
  };

  const stopScanning = async () => {
    // Clean up using current state
    await cleanupResources(router, cameraEnhancer, cameraViewRef.current);
    
    cameraViewRef.current = null;
    setIsScanning(false);
    setFlashEnabled(false);
    setRouter(null);
    setCameraEnhancer(null);
    setScanCount(0);
    setDebugInfo([]);
    setConfigStatus("Not configured");
  };

  const toggleFlash = async () => {
    if (!cameraEnhancer || !isScanning) {
      console.warn("Cannot toggle flash: camera not active");
      return;
    }

    try {
      if (flashEnabled) {
        await cameraEnhancer.turnOffTorch();
        setFlashEnabled(false);
      } else {
        await cameraEnhancer.turnOnTorch();
        setFlashEnabled(true);
      }
    } catch (error) {
      console.error("Flash toggle error:", error);
      toast({
        title: "Flash Error",
        description: "Could not toggle flash. This feature may not be supported on your device.",
        variant: "destructive",
      });
    }
  };

  const switchCamera = async () => {
    if (!cameraEnhancer || !isScanning) {
      console.warn("Cannot switch camera: camera not active");
      return;
    }

    try {
      const cameras = await cameraEnhancer.getAllCameras();
      if (cameras.length < 2) {
        toast({
          title: "Single Camera",
          description: "No other cameras available on this device.",
        });
        return;
      }

      const currentCamera = cameraEnhancer.getSelectedCamera();
      const currentIndex = cameras.findIndex(c => c.deviceId === currentCamera?.deviceId);
      const nextIndex = (currentIndex + 1) % cameras.length;
      
      await cameraEnhancer.selectCamera(cameras[nextIndex]);
      
      // Re-check flash support for new camera
      const newCamera = cameraEnhancer.getSelectedCamera();
      if (newCamera) {
        const capabilities = newCamera.getCapabilities?.() as any;
        setHasFlash(!!capabilities?.torch);
        if (!capabilities?.torch) {
          setFlashEnabled(false);
        }
      }
    } catch (error) {
      console.error("Camera switch error:", error);
      toast({
        title: "Switch Error",
        description: "Could not switch camera. Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] sm:aspect-video bg-muted rounded-lg overflow-hidden">
        <div 
          ref={containerRef} 
          className="w-full h-full"
          data-testid="camera-container"
        />
        
        {!isScanning && !isInitializing && (
          <div className="absolute inset-0 flex items-center justify-center bg-muted/50">
            <div className="text-center space-y-3 p-6">
              <Camera className="h-16 w-16 mx-auto text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Camera not active</p>
            </div>
          </div>
        )}
        
        {isScanning && (
          <>
            {/* Status badge at top - moved down to avoid license banner */}
            <div className="absolute top-20 left-3 right-3 z-50 pointer-events-none">
              <div className={`px-4 py-2 rounded-lg text-sm font-bold shadow-xl ${
                configStatus.includes("✓") ? "bg-green-600 text-white" : "bg-red-600 text-white"
              }`}>
                {configStatus}
              </div>
            </div>
            
            {/* Scan count indicator */}
            {scanCount > 0 && (
              <div className="absolute top-3 right-3 bg-primary text-primary-foreground px-3 py-1.5 rounded-full text-xs font-medium shadow-lg pointer-events-none z-40">
                {scanCount} scanned
              </div>
            )}
            
            {/* Debug Panel - Shows most recent messages */}
            <div className="absolute bottom-3 left-3 right-3 bg-black/90 text-white text-xs p-3 rounded-md font-mono shadow-lg pointer-events-none">
              <div className="font-bold mb-2 text-yellow-300">📊 Debug Status:</div>
              {debugInfo.length === 0 ? (
                <div className="text-yellow-300">⏳ Waiting for barcode detection...</div>
              ) : (
                <div className="space-y-1">
                  {debugInfo.slice(-3).map((info, i) => (
                    <div key={i} className="text-green-300 leading-tight">{info}</div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {!isScanning && !isInitializing && (
          <Button
            onClick={startScanning}
            size="lg"
            className="min-w-32"
            data-testid="button-start-scan"
          >
            <Camera className="h-5 w-5 mr-2" />
            Start Scan
          </Button>
        )}

        {isInitializing && (
          <Button size="lg" disabled className="min-w-32">
            <Loader2 className="h-5 w-5 mr-2 animate-spin" />
            Initializing...
          </Button>
        )}

        {isScanning && (
          <>
            <Button
              onClick={stopScanning}
              variant="destructive"
              size="lg"
              className="min-w-32"
              data-testid="button-stop-scan"
            >
              <CameraOff className="h-5 w-5 mr-2" />
              Stop {scanCount > 0 && `(${scanCount})`}
            </Button>

            <Button
              onClick={switchCamera}
              variant="outline"
              size="icon"
              data-testid="button-switch-camera"
              aria-label="Switch camera"
            >
              <SwitchCamera className="h-5 w-5" />
              <span className="sr-only">Switch camera</span>
            </Button>

            {hasFlash && (
              <Button
                onClick={toggleFlash}
                variant="outline"
                size="icon"
                data-testid="button-toggle-flash"
                aria-label={flashEnabled ? "Turn off flash" : "Turn on flash"}
              >
                {flashEnabled ? (
                  <Zap className="h-5 w-5" />
                ) : (
                  <ZapOff className="h-5 w-5" />
                )}
                <span className="sr-only">{flashEnabled ? "Turn off flash" : "Turn on flash"}</span>
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
