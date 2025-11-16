import { useState, useRef, useEffect } from "react";
import { BrowserMultiFormatReader, Result, DecodeHintType, BarcodeFormat } from "@zxing/library";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Camera, CameraOff, Upload, ArrowLeft, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { MobileQR } from "@/components/mobile-qr";
import { remoteLogger } from "@/lib/remoteLogger";

interface ScanResult {
  text: string;
  format: string;
  timestamp: number;
}

export default function ZebraCrossing() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<any>(null);
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const lastDetectionRef = useRef<number>(0);
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [codeReader, setCodeReader] = useState<BrowserMultiFormatReader | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    const hints = new Map();
    const formats = [
      BarcodeFormat.QR_CODE,
      BarcodeFormat.PDF_417,
      BarcodeFormat.DATA_MATRIX,
      BarcodeFormat.AZTEC,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
    ];
    hints.set(DecodeHintType.POSSIBLE_FORMATS, formats);
    hints.set(DecodeHintType.TRY_HARDER, true);

    const reader = new BrowserMultiFormatReader(hints);
    setCodeReader(reader);

    return () => {
      // Cleanup on unmount
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      if (controlsRef.current) {
        controlsRef.current.stop();
      }
      reader.reset();
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const startScanning = async () => {
    if (!codeReader || !videoRef.current) {
      remoteLogger.error("Zebra Crossing: Code reader or video ref not available");
      return;
    }

    setIsInitializing(true);
    remoteLogger.info("Zebra Crossing: Starting camera initialization with still-frame capture mode");
    
    try {
      // Request camera with same resolution as Dynamsoft (1920x1080)
      const constraints: MediaStreamConstraints = {
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: 'environment'
        }
      };

      remoteLogger.info("Zebra Crossing: Requesting camera", constraints);
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      remoteLogger.info("Zebra Crossing: Camera stream obtained");

      // Store the MediaStream for cleanup
      streamRef.current = stream;
      
      // Set the stream to the video element
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
        
        // Wait for video metadata to load
        await new Promise<void>((resolve) => {
          if (videoRef.current!.videoWidth > 0) {
            resolve();
          } else {
            videoRef.current!.addEventListener('loadedmetadata', () => resolve(), { once: true });
          }
        });
      }

      // Create off-screen canvas for capturing still frames
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvasRef.current = canvas;

      remoteLogger.info("Zebra Crossing: Canvas created for still-frame capture", {
        width: canvas.width,
        height: canvas.height
      });

      let scanAttempts = 0;
      let successfulScans = 0;
      let lastErrorLog = 0;
      
      // Start periodic still-frame capture and decode (every 400ms)
      const interval = setInterval(async () => {
        if (!videoRef.current || !canvasRef.current || !codeReader) {
          return;
        }

        scanAttempts++;
        
        try {
          // Capture still frame from video
          const ctx = canvasRef.current.getContext('2d');
          if (!ctx) return;
          
          ctx.drawImage(videoRef.current, 0, 0, canvasRef.current.width, canvasRef.current.height);
          
          // Decode the still frame
          const result = await codeReader.decodeFromCanvas(canvasRef.current);
          
          if (result) {
            successfulScans++;
            
            const newResult: ScanResult = {
              text: result.getText(),
              format: result.getBarcodeFormat().toString(),
              timestamp: Date.now(),
            };

            // Prevent duplicate notifications within 2 seconds
            const now = Date.now();
            if (now - lastDetectionRef.current < 2000) {
              return;
            }
            lastDetectionRef.current = now;

            remoteLogger.info("Zebra Crossing: Barcode detected from still frame!", {
              format: newResult.format,
              textLength: newResult.text.length,
              scanAttempts,
              successfulScans
            });

            setResults((prev) => {
              const isDuplicate = prev.some(
                (r) => r.text === newResult.text && r.format === newResult.format
              );
              if (!isDuplicate) {
                toast({
                  title: "Barcode Detected!",
                  description: `${newResult.format}: ${newResult.text}`,
                });
                return [newResult, ...prev].slice(0, 50);
              }
              return prev;
            });
          }
        } catch (error: any) {
          // Log errors periodically (every 5 seconds) to avoid spam
          const now = Date.now();
          if (now - lastErrorLog > 5000) {
            remoteLogger.info("Zebra Crossing: Still-frame scanning ongoing", {
              scanAttempts,
              successfulScans,
              frameSize: `${canvasRef.current.width}x${canvasRef.current.height}`
            });
            lastErrorLog = now;
          }
        }
      }, 400); // Capture and decode every 400ms

      intervalRef.current = interval;
      setIsScanning(true);
      setIsInitializing(false);
      
      remoteLogger.info("Zebra Crossing: Still-frame capture mode started successfully");
    } catch (error) {
      console.error("Error starting scanner:", error);
      toast({
        title: "Scanner Error",
        description: error instanceof Error ? error.message : "Failed to start camera",
        variant: "destructive",
      });
      setIsInitializing(false);
    }
  };

  const stopScanning = () => {
    // Stop still-frame capture interval
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }

    // Stop ZXing controls
    if (controlsRef.current) {
      controlsRef.current.stop();
      controlsRef.current = null;
    }

    // Reset ZXing reader
    if (codeReader) {
      codeReader.reset();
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

    // Clear canvas
    canvasRef.current = null;

    setIsScanning(false);
    
    remoteLogger.info("Zebra Crossing: Scanner stopped");
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !codeReader) return;

    const objectUrl = URL.createObjectURL(file);
    try {
      const result = await codeReader.decodeFromImageUrl(objectUrl);
      const newResult: ScanResult = {
        text: result.getText(),
        format: result.getBarcodeFormat().toString(),
        timestamp: Date.now(),
      };

      setResults((prev) => [newResult, ...prev].slice(0, 50));
      toast({
        title: "Barcode Detected!",
        description: `${newResult.format}: ${newResult.text}`,
      });
    } catch (error) {
      toast({
        title: "No Barcode Found",
        description: "Could not detect a barcode in the image",
        variant: "destructive",
      });
    } finally {
      URL.revokeObjectURL(objectUrl);
      if (event.target) {
        event.target.value = '';
      }
    }
  };

  const clearResults = () => {
    setResults([]);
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
          <video
            ref={videoRef}
            className="absolute inset-0 w-full h-full object-cover"
            playsInline
            autoPlay
            muted
            data-testid="video-scanner"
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
                  <h1 className="text-lg font-bold">Zebra Crossing</h1>
                  <p className="text-xs text-white/80">Multi-Format Scanner</p>
                </div>
              </div>
            </div>
          </div>

          {/* Center Controls Overlay */}
          {!isScanning && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 z-10 pointer-events-none">
              <Camera className="h-20 w-20 text-white/60" />
              <div className="text-center px-4">
                <p className="text-xl font-semibold mb-2 text-white">Ready to Scan</p>
                <p className="text-sm text-white/80">
                  Click Camera to start scanning barcodes
                </p>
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
                    onClick={startScanning}
                    disabled={isInitializing}
                    size="lg"
                    className="bg-primary hover:bg-primary/90"
                    data-testid="button-start-scan"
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
                    onClick={stopScanning}
                    size="lg"
                    variant="destructive"
                    data-testid="button-stop-scan"
                  >
                    <CameraOff className="mr-2 h-5 w-5" />
                    Stop Camera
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
                <MobileQR path="/zebra-crossing" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Results Panel - Slides up from bottom */}
      {results.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 max-h-[40vh] bg-card border-t border-border overflow-hidden z-50">
          <div className="flex flex-col h-full">
            <div className="flex items-center justify-between p-4 border-b border-border bg-card/95 backdrop-blur-sm sticky top-0">
              <h3 className="font-semibold text-foreground">Scan Results ({results.length})</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={clearResults}
                data-testid="button-clear-results"
              >
                Clear All
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {results.map((result, index) => (
                <Card key={index} data-testid={`result-${index}`}>
                  <CardContent className="pt-4">
                    <div className="flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <p className="font-mono text-sm break-all">{result.text}</p>
                        </div>
                        <span className="px-2 py-1 bg-primary/10 text-primary text-xs rounded-md whitespace-nowrap">
                          {result.format}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {new Date(result.timestamp).toLocaleString()}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
