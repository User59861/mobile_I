import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Camera, CameraOff, Upload, ArrowLeft, Loader2, Volume2, VolumeX, ScanLine } from "lucide-react";
import { MobileQR } from "@/components/mobile-qr";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView,
  type CapturedResultReceiver
} from "dynamsoft-barcode-reader-bundle";
import { initLicense, formatBarcodeType } from "@/lib/barcode";

interface ScanResult {
  text: string;
  format: string;
  timestamp: number;
  fields?: Record<string, string>;
}

export default function DynamsoftII() {
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scanMode, setScanMode] = useState<"zonal" | "full">("zonal");
  const [results, setResults] = useState<ScanResult[]>([]);
  const [liveData, setLiveData] = useState<string>("");
  const { toast } = useToast();

  const cameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const routerRef = useRef<CaptureVisionRouter | null>(null);
  const cameraViewRef = useRef<CameraView | null>(null);

  useEffect(() => {
    return () => {
      if (routerRef.current) {
        routerRef.current.dispose();
      }
      if (cameraEnhancerRef.current) {
        cameraEnhancerRef.current.dispose();
      }
      if (cameraViewRef.current) {
        cameraViewRef.current.dispose();
      }
    };
  }, []);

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
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-3 flex-1">
            <ScanLine className="h-6 w-6 text-primary" />
            <div>
              <h1 className="text-2xl font-bold text-foreground">Dynamsoft II</h1>
              <p className="text-xs text-muted-foreground">Driver's License Scanner</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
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
      </header>

      <main className="flex-1 container mx-auto px-4 py-8 max-w-6xl">
        <div className="space-y-8">
          <Card data-testid="card-scanner">
            <CardHeader>
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div>
                  <CardTitle>PDF417 Barcode Scanner</CardTitle>
                  <CardDescription>
                    Scan driver's licenses and ID cards
                  </CardDescription>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={scanMode === "zonal" ? "default" : "outline"}>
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
                      className="px-2 py-1"
                      data-testid="button-zonal-mode"
                      disabled={isInitializing}
                    >
                      Zonal Scan
                    </button>
                  </Badge>
                  <Badge variant={scanMode === "full" ? "default" : "outline"}>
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
                      className="px-2 py-1"
                      data-testid="button-full-mode"
                      disabled={isInitializing}
                    >
                      Full Image
                    </button>
                  </Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-wrap gap-4">
                {!isScanning ? (
                  <Button
                    onClick={startCamera}
                    disabled={isInitializing}
                    size="lg"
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

              <div 
                className="relative bg-muted rounded-lg overflow-hidden aspect-video"
                data-testid="video-container"
              >
                <div ref={containerRef} className="dce-video-container w-full h-full"></div>
                {!isScanning && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 z-10 pointer-events-none">
                    <ScanLine className="h-16 w-16 text-muted-foreground" />
                    <div className="text-center px-4">
                      <p className="text-lg font-semibold mb-1">Ready to Scan</p>
                      <p className="text-sm text-muted-foreground">
                        Click Camera to start scanning driver's licenses
                      </p>
                    </div>
                  </div>
                )}
                {isScanning && liveData && (
                  <div className="absolute inset-0 flex items-end justify-center p-4 z-10 pointer-events-none">
                    <div className="bg-black/70 backdrop-blur-sm text-white p-4 rounded-lg max-w-full overflow-auto max-h-[60%]">
                      <div className="text-xs font-mono whitespace-pre-wrap break-all">
                        {liveData}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Badge variant="secondary">PDF417</Badge>
                <span>Optimized for driver's licenses and ID cards</span>
              </div>
            </CardContent>
          </Card>

          <MobileQR path="/dynamsoft-ii" />

          {results.length > 0 && (
            <Card data-testid="card-results">
              <CardHeader>
                <CardTitle>Scan Results ({results.length})</CardTitle>
                <CardDescription>Decoded barcode information</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {results.map((result, index) => (
                    <Card key={index} className="hover-elevate" data-testid={`result-${index}`}>
                      <CardContent className="p-4">
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <Badge variant="default">{result.format}</Badge>
                            <span className="text-xs text-muted-foreground">
                              {new Date(result.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          
                          {result.fields && Object.keys(result.fields).length > 0 ? (
                            <div className="grid gap-2">
                              {Object.entries(result.fields).map(([key, value]) => (
                                <div key={key} className="flex gap-2 text-sm">
                                  <span className="font-medium text-muted-foreground min-w-32">{key}:</span>
                                  <span className="font-mono">{value}</span>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="font-mono text-sm break-all bg-muted p-2 rounded">
                              {result.text}
                            </p>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
