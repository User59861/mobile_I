import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Volume2, VolumeX, Loader2 } from "lucide-react";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView
} from "dynamsoft-barcode-reader-bundle";
import { initLicense, formatBarcodeType } from "@/lib/barcode";
import { apiRequest } from "@/lib/queryClient";

export default function Dynamsoft30() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [liveData, setLiveData] = useState<string>("");
  const { toast } = useToast();

  const cameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const routerRef = useRef<CaptureVisionRouter | null>(null);
  const cameraViewRef = useRef<CameraView | null>(null);
  const lastScanTimeRef = useRef<number>(0);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      try {
        if (routerRef.current) {
          routerRef.current.stopCapturing();
          routerRef.current.dispose();
          routerRef.current = null;
        }
      } catch (e) {
        console.error("Error stopping router:", e);
      }

      try {
        if (cameraEnhancerRef.current) {
          cameraEnhancerRef.current.close();
          cameraEnhancerRef.current.dispose();
          cameraEnhancerRef.current = null;
        }
      } catch (e) {
        console.error("Error closing camera enhancer:", e);
      }

      try {
        if (cameraViewRef.current) {
          cameraViewRef.current.dispose();
          cameraViewRef.current = null;
        }
      } catch (e) {
        console.error("Error disposing camera view:", e);
      }
    };
  }, []);

  const playBeep = () => {
    if (!soundEnabled) return;
    
    const audio = new Audio('data:audio/wav;base64,UklGRnoGAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQoGAACBhYqFbF1fdJivrJBhNjVgodDbq2EcBj+a2/LDciUFLIHO8tiJNwgZaLvt559NEAxQp+PwtmMcBjiR1/LMeSwFJHfH8N2QQAoUXrTp66hVFApGn+DyvmwhBjWL1fHScC0GKn/L8eSWOggbZ7nq56RPD');
    audio.play().catch(() => {});
  };

  const handleBarcodeScan = async (text: string, format: string) => {
    // Debounce scans (prevent duplicate scans within 2 seconds)
    const now = Date.now();
    if (now - lastScanTimeRef.current < 2000) {
      return;
    }
    lastScanTimeRef.current = now;

    playBeep();
    setLiveData(`${format}: ${text.substring(0, 100)}...`);

    toast({
      title: "Barcode Detected",
      description: `Format: ${format}`,
    });

    try {
      // Collect basic telemetry
      const telemetry = {
        userAgent: navigator.userAgent,
        screenWidth: window.screen.width,
        screenHeight: window.screen.height,
        pixelRatio: window.devicePixelRatio.toString(),
        language: navigator.language,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        platform: navigator.platform,
      };
      
      // Save scan to database  
      await apiRequest("POST", "/api/scans", {
        scanId: `scan-${Date.now()}-${Math.random().toString(36).substring(2, 11)}`,
        useCase: "dynamsoft-30",
        rawText: text,
        parsedFields: { format }, // Store format in parsedFields
        status: "completed",
        ...telemetry
      });

      console.log("Scan saved successfully");
    } catch (error) {
      console.error("Failed to save scan:", error);
      toast({
        title: "Save Error",
        description: "Failed to save scan to database",
        variant: "destructive"
      });
    }
  };

  const startScanning = async () => {
    if (isScanning || isInitializing) return;
    
    setIsInitializing(true);
    
    try {
      await initLicense();

      // Create CameraView with transparent styling (iOS ID #273)
      if (!cameraViewRef.current && containerRef.current) {
        cameraViewRef.current = await CameraView.createInstance(containerRef.current);
        await new Promise(resolve => setTimeout(resolve, 500));
        
        // Apply transparent canvas strategy
        const uiElement = cameraViewRef.current.getUIElement();
        if (uiElement) {
          uiElement.style.backgroundColor = 'transparent';
          // Find and make video/canvas elements transparent
          const videoElements = uiElement.querySelectorAll('video, canvas');
          videoElements.forEach((el: any) => {
            if (el.tagName === 'CANVAS') {
              el.style.backgroundColor = 'transparent';
            }
          });
        }
      }

      if (!cameraEnhancerRef.current && cameraViewRef.current) {
        cameraEnhancerRef.current = await CameraEnhancer.createInstance(cameraViewRef.current);
      }

      if (!routerRef.current) {
        routerRef.current = await CaptureVisionRouter.createInstance();
        
        if (cameraEnhancerRef.current) {
          routerRef.current.setInput(cameraEnhancerRef.current);
        }

        // Register result callback
        routerRef.current.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;

            for (let item of result.barcodeResultItems) {
              const text = item.text;
              const format = formatBarcodeType(item.formatString);
              console.log("Barcode detected:", format, text);
              handleBarcodeScan(text, format);
            }
          }
        });

        // Add result filter for deduplication
        const filter = new (window as any).Dynamsoft.Utility.MultiFrameResultCrossFilter();
        filter.enableResultCrossVerification("barcode", true);
        filter.enableResultDeduplication("barcode", true);
        await routerRef.current.addResultFilter(filter);
      }

      if (cameraEnhancerRef.current) {
        await cameraEnhancerRef.current.open();
      }

      if (routerRef.current) {
        await routerRef.current.startCapturing("ReadBarcodes_SpeedFirst");
      }

      setIsScanning(true);
      setIsInitializing(false);
      
      toast({
        title: "Scanner Ready",
        description: "Point camera at a barcode to scan",
      });
    } catch (error) {
      console.error("Scanner initialization error:", error);
      setIsInitializing(false);
      toast({
        title: "Scanner Error",
        description: error instanceof Error ? error.message : "Failed to initialize scanner",
        variant: "destructive"
      });
    }
  };

  const stopScanning = async () => {
    if (!isScanning) return;
    
    try {
      if (routerRef.current) {
        await routerRef.current.stopCapturing();
      }
      
      if (cameraEnhancerRef.current) {
        await cameraEnhancerRef.current.close();
      }
      
      setIsScanning(false);
      setLiveData("");
    } catch (error) {
      console.error("Error stopping scanner:", error);
    }
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-background">
      <div className="relative flex-1 flex flex-col overflow-hidden">
        {/* Transparent Camera Container - iOS ID #273 */}
        <div 
          className="absolute inset-0"
          style={{ backgroundColor: 'transparent' }}
          data-testid="dynamsoft-container"
        >
          <div
            ref={containerRef}
            className="w-full h-full"
            style={{ backgroundColor: 'transparent' }}
            data-testid="barcode-scanner-view"
          />
          
          {/* Top Controls Overlay */}
          <div className="absolute top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/60 to-transparent p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Link href="/">
                  <Button variant="ghost" size="icon" className="text-white hover:bg-white/20" data-testid="button-back">
                    <ArrowLeft className="h-5 w-5" />
                  </Button>
                </Link>
                <div className="text-white">
                  <h1 className="text-lg font-bold">Dynamsoft 30</h1>
                  <p className="text-xs text-white/80">Advanced barcode scanner</p>
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-white hover:bg-white/20"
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

          {/* Start/Stop Button */}
          <div className="absolute bottom-8 left-0 right-0 z-40 flex justify-center gap-4">
            {!isScanning && !isInitializing && (
              <Button
                size="lg"
                onClick={startScanning}
                className="bg-green-600 hover:bg-green-700"
                data-testid="button-start-scan"
              >
                Start Scanning
              </Button>
            )}
            
            {isScanning && (
              <Button
                size="lg"
                onClick={stopScanning}
                className="bg-red-600 hover:bg-red-700"
                data-testid="button-stop-scan"
              >
                Stop Scanning
              </Button>
            )}
          </div>

          {/* Live Data Display */}
          {liveData && (
            <div className="absolute bottom-24 left-0 right-0 z-30 flex justify-center px-4 pointer-events-none">
              <div className="bg-black/80 backdrop-blur-sm text-white p-4 rounded-lg max-w-full">
                <div className="text-sm font-mono whitespace-pre-wrap break-all">
                  {liveData}
                </div>
              </div>
            </div>
          )}

          {/* Loading State */}
          {isInitializing && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/80 z-50">
              <div className="text-white text-center">
                <Loader2 className="h-12 w-12 animate-spin mx-auto mb-4" />
                <p className="text-lg">Initializing Scanner...</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
