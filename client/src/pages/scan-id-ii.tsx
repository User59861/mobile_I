import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Camera, CameraOff, Upload, ArrowLeft, Loader2, Volume2, VolumeX, ScanLine, Settings } from "lucide-react";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView,
  type CapturedResultReceiver,
  MultiFrameResultCrossFilter
} from "dynamsoft-barcode-reader-bundle";
import { initLicense, formatBarcodeType } from "@/lib/barcode";
import { remoteLogger } from "@/lib/remoteLogger";

interface ScanResult {
  text: string;
  format: string;
  timestamp: number;
  fields?: Record<string, string>;
}

export default function ScanIdII() {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scanMode, setScanMode] = useState<"zonal" | "full">("zonal");
  const [results, setResults] = useState<ScanResult[]>([]);
  const [liveData, setLiveData] = useState<string>("");
  const [showDeviceConfig, setShowDeviceConfig] = useState(false);
  const { toast } = useToast();

  const cameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const routerRef = useRef<CaptureVisionRouter | null>(null);
  const cameraViewRef = useRef<CameraView | null>(null);
  
  // Device Config demo scanner refs
  const demoContainerRef = useRef<HTMLDivElement>(null);
  const demoCameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const demoRouterRef = useRef<CaptureVisionRouter | null>(null);
  const demoCameraViewRef = useRef<CameraView | null>(null);
  const [demoResults, setDemoResults] = useState<string>("");
  const [demoError, setDemoError] = useState<string>("");

useEffect(() => {
    return () => {
      // Critical: Stop all camera resources IMMEDIATELY when unmounting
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

  // Device Config demo scanner initialization
  useEffect(() => {
    if (!showDeviceConfig) return;
    
    let isDestroyed = false;

    const initDemo = async () => {
      try {
        setDemoError("");
        setDemoResults("");
        
        await initLicense();

        const cameraView = await CameraView.createInstance();
        if (isDestroyed) return;
        demoCameraViewRef.current = cameraView;

        const cameraEnhancer = await CameraEnhancer.createInstance(cameraView);
        if (isDestroyed) return;
        demoCameraEnhancerRef.current = cameraEnhancer;

        if (demoContainerRef.current) {
          demoContainerRef.current.appendChild(cameraView.getUIElement());
        }

        const cvRouter = await CaptureVisionRouter.createInstance();
        if (isDestroyed) return;
        demoRouterRef.current = cvRouter;
        
        cvRouter.setInput(cameraEnhancer);

        cvRouter.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;

            let resultText = "";
            for (let item of result.barcodeResultItems) {
              resultText += `${item.formatString}: ${item.text}\n\n`;
            }
            setDemoResults(resultText);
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
          const errMsg = ex.message || String(ex);
          console.error(ex);
          setDemoError(errMsg);
        }
      }
    };

    initDemo();

    return () => {
      isDestroyed = true;
      
      try {
        demoRouterRef.current?.dispose();
        demoRouterRef.current = null;
      } catch (e) {
        console.error("Error disposing demo router:", e);
      }

      try {
        demoCameraEnhancerRef.current?.dispose();
        demoCameraEnhancerRef.current = null;
      } catch (e) {
        console.error("Error disposing demo camera enhancer:", e);
      }

      try {
        demoCameraViewRef.current?.dispose();
        demoCameraViewRef.current = null;
      } catch (e) {
        console.error("Error disposing demo camera view:", e);
      }
    };
  }, [showDeviceConfig]);

  const playBeep = () => {
    if (!soundEnabled) return;
    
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

  const startCamera = async () => {
    setIsInitializing(true);
    
    try {
      await initLicense();

      if (!cameraViewRef.current && containerRef.current) {
        cameraViewRef.current = await CameraView.createInstance(containerRef.current);
        await new Promise(resolve => setTimeout(resolve, 500));
      }

      if (!cameraEnhancerRef.current && cameraViewRef.current) {
        cameraEnhancerRef.current = await CameraEnhancer.createInstance(cameraViewRef.current);
        
        // Set higher resolution for better ID scanning on mobile
        try {
          await cameraEnhancerRef.current.setResolution({ width: 1920, height: 1080 });
          console.log("[Dynamsoft] Resolution set to 1920x1080");
          remoteLogger.info("Dynamsoft: Resolution set to 1920x1080");
        } catch (e) {
          console.log("[Dynamsoft] Resolution setting not supported, using default");
          remoteLogger.warn("Dynamsoft: Resolution setting not supported, using default");
        }
        
        // Log camera capabilities
        try {
          const videoSettings = (cameraEnhancerRef.current as any).getVideoSettings();
          console.log("[Dynamsoft] Video settings:", videoSettings);
          remoteLogger.info("Dynamsoft: Video settings retrieved", videoSettings);
        } catch (e) {
          console.log("[Dynamsoft] Could not get video settings");
          remoteLogger.warn("Dynamsoft: Could not get video settings");
        }
        
        // Configure scan region based on mode
        if (scanMode === "zonal") {
          // Focus on the middle-left area where driver's license barcodes typically appear
          cameraEnhancerRef.current.setScanRegion({
            x: 5,
            y: 30,
            width: 90,
            height: 40,
            isMeasuredInPercentage: true
          });
        } else {
          // Full image scanning - set to full region
          cameraEnhancerRef.current.setScanRegion({
            x: 0,
            y: 0,
            width: 100,
            height: 100,
            isMeasuredInPercentage: true
          });
        }
      }

      if (!routerRef.current) {
        routerRef.current = await CaptureVisionRouter.createInstance();
        
        if (cameraEnhancerRef.current) {
          routerRef.current.setInput(cameraEnhancerRef.current);
        }

        const resultReceiver: CapturedResultReceiver = {
          onDecodedBarcodesReceived: (result) => {
            const items = (result as any).barcodeResultItems;
            if (!items || items.length === 0) {
              setLiveData("");
              return;
            }

            const newResults: ScanResult[] = [];
            
            for (const item of items) {
              const text = item.text;
              const format = formatBarcodeType(item.formatString);
              
              // Update live data overlay
              setLiveData(text);
              
              setResults(prev => {
                const isDuplicate = prev.some(r => 
                  r.text === text && 
                  Date.now() - r.timestamp < 2000
                );
                
                if (isDuplicate) return prev;

                playBeep();

                const scanResult: ScanResult = {
                  text,
                  format,
                  timestamp: Date.now(),
                  fields: format === "PDF417" ? parsePDF417Data(text) : undefined
                };

                newResults.push(scanResult);
                
                // Log scan result to remote logger
                remoteLogger.info("Dynamsoft: Barcode scanned", {
                  format,
                  textLength: text.length,
                  fields: scanResult.fields,
                  rawText: text.substring(0, 200)
                });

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

        routerRef.current.addResultReceiver(resultReceiver);
      }

      if (cameraEnhancerRef.current) {
        try {
          await cameraEnhancerRef.current.open();
        } catch (openError) {
          console.warn("Camera open error, retrying:", openError);
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          try {
            await cameraEnhancerRef.current.open();
          } catch (retryError) {
            console.error("Camera open retry failed:", retryError);
            throw new Error("Failed to open camera after retry. Please check permissions and try again.");
          }
        }
      }

      if (routerRef.current) {
        await routerRef.current.startCapturing("ReadBarcodes_Balance");
      }

      setIsScanning(true);
      
      // Log successful camera start
      remoteLogger.info("Dynamsoft: Camera started successfully", {
        scanMode,
        userAgent: navigator.userAgent
      });
      
      toast({
        title: "Camera Started",
        description: "Position a driver's license PDF417 barcode in view",
      });
    } catch (error) {
      console.error("Failed to start camera:", error);
      
      setIsInitializing(false);
      setIsScanning(false);
      
      if (routerRef.current) {
        try {
          routerRef.current.dispose();
          routerRef.current = null;
        } catch (e) {
          console.warn("Router cleanup error:", e);
        }
      }
      
      if (cameraEnhancerRef.current) {
        try {
          cameraEnhancerRef.current.dispose();
          cameraEnhancerRef.current = null;
        } catch (e) {
          console.warn("Camera enhancer cleanup error:", e);
        }
      }
      
      if (cameraViewRef.current) {
        try {
          cameraViewRef.current.dispose();
          cameraViewRef.current = null;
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
      setIsInitializing(false);
    }
  };

  const stopCamera = async () => {
    try {
      if (routerRef.current) {
        routerRef.current.stopCapturing();
      }
      
      if (cameraEnhancerRef.current) {
        await cameraEnhancerRef.current.close();
      }

      if (cameraViewRef.current) {
        cameraViewRef.current.dispose();
        cameraViewRef.current = null;
      }

      setIsScanning(false);
      setLiveData("");
      toast({
        title: "Camera Stopped",
        description: "Scanner has been stopped",
      });
    } catch (error) {
      console.error("Failed to stop camera:", error);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setIsInitializing(true);

      await initLicense();

      if (!routerRef.current) {
        routerRef.current = await CaptureVisionRouter.createInstance();
      }

      const result = await routerRef.current.capture(file, "ReadBarcodes_Balance");
      const items = (result as any).barcodeResultItems;

      if (items && items.length > 0) {
        for (const item of items) {
          const text = item.text;
          const format = formatBarcodeType(item.formatString);
          
          playBeep();

          const scanResult: ScanResult = {
            text,
            format,
            timestamp: Date.now(),
            fields: format === "PDF417" ? parsePDF417Data(text) : undefined
          };

          setResults(prev => [scanResult, ...prev].slice(0, 50));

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
          description: "No PDF417 barcode detected in image",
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
      setIsInitializing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  return (
    <div className="fixed inset-0 flex flex-col bg-black">
      {/* Fullscreen Camera View */}
      <div className="relative flex-1 flex flex-col overflow-hidden">
        {/* Camera Container - Takes full remaining height */}
        <div 
          className="absolute inset-0 bg-black"
          data-testid="video-container"
        >
          <div ref={containerRef} className="dce-video-container"></div>
          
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
                  <h1 className="text-lg font-bold">Dynamsoft II</h1>
                  <p className="text-xs text-white/80">Driver's License Scanner</p>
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
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-white hover:bg-white/20"
                  onClick={() => setShowDeviceConfig(true)}
                  data-testid="button-device-config"
                >
                  <Settings className="h-5 w-5" />
                </Button>
              </div>
            </div>
          </div>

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

          {/* Live Data Overlay */}
          {liveData && (
            <div className="absolute inset-0 flex items-end justify-center p-4 z-30 pointer-events-none">
              <div className="bg-black/80 backdrop-blur-sm text-white p-4 rounded-lg max-w-full overflow-auto max-h-[60%]">
                <div className="text-xs font-mono whitespace-pre-wrap break-all">
                  {liveData}
                </div>
              </div>
            </div>
          )}

          {/* Bottom Controls Overlay */}
          <div className="absolute bottom-0 left-0 right-0 z-40 bg-gradient-to-t from-black/60 to-transparent p-6">
            <div className="flex flex-col items-center gap-4">
              {/* Mode Toggle */}
              <div className="flex items-center gap-2">
                <Badge variant={scanMode === "zonal" ? "default" : "outline"} className="bg-white/20 text-white border-white/40">
                  <button
                    onClick={() => {
                      setScanMode("zonal");
                      if (cameraEnhancerRef.current) {
                        cameraEnhancerRef.current.setScanRegion({
                          x: 5,
                          y: 30,
                          width: 90,
                          height: 40,
                          isMeasuredInPercentage: true
                        });
                      }
                    }}
                    className="px-3 py-1"
                    data-testid="button-zonal-mode"
                    disabled={isInitializing}
                  >
                    Zonal Scan
                  </button>
                </Badge>
                <Badge variant={scanMode === "full" ? "default" : "outline"} className="bg-white/20 text-white border-white/40">
                  <button
                    onClick={() => {
                      setScanMode("full");
                      if (cameraEnhancerRef.current) {
                        cameraEnhancerRef.current.setScanRegion({
                          x: 0,
                          y: 0,
                          width: 100,
                          height: 100,
                          isMeasuredInPercentage: true
                        });
                      }
                    }}
                    className="px-3 py-1"
                    data-testid="button-full-mode"
                    disabled={isInitializing}
                  >
                    Full Image
                  </button>
                </Badge>
              </div>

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
                    variant="destructive"
                    size="lg"
                    data-testid="button-stop-camera"
                  >
                    <CameraOff className="mr-2 h-5 w-5" />
                    Stop Camera
                  </Button>
                )}

                <Button
                  onClick={() => fileInputRef.current?.click()}
                  variant="outline"
                  size="lg"
                  className="bg-white/10 border-white/40 text-white hover:bg-white/20"
                  disabled={isInitializing}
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
            </div>
          </div>
        </div>
      </div>

      {/* Device Config Dialog */}
      <Dialog open={showDeviceConfig} onOpenChange={setShowDeviceConfig}>
        <DialogContent className="max-w-4xl h-[80vh] flex flex-col p-0">
          <DialogHeader className="p-6 pb-4">
            <DialogTitle>Device Config</DialogTitle>
            <DialogDescription>
              Barcode scanner testing and configuration
            </DialogDescription>
          </DialogHeader>
          
          {/* Camera Container */}
          <div 
            ref={demoContainerRef}
            className="flex-1 relative bg-black"
            data-testid="demo-camera-container"
          />

          {/* Results Section */}
          <div className="p-6 pt-4 border-t bg-card">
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
        </DialogContent>
      </Dialog>
    </div>
  );
}
