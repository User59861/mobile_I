import { useEffect, useRef, useState } from "react";
import { BarcodeReader } from "dynamsoft-javascript-barcode";
import { initBarcodeReader, convertToAppResult } from "@/lib/barcode";
import { type BarcodeResult } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Camera, CameraOff, Loader2, SwitchCamera, Zap, ZapOff } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface BarcodeScannerProps {
  onScan: (results: BarcodeResult[]) => void;
}

export function BarcodeScanner({ onScan }: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [reader, setReader] = useState<BarcodeReader | null>(null);
  const [hasFlash, setHasFlash] = useState(false);
  const [flashEnabled, setFlashEnabled] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const scanIntervalRef = useRef<number | null>(null);
  const { toast } = useToast();

  useEffect(() => {
    return () => {
      stopScanning();
    };
  }, []);

  const startScanning = async () => {
    try {
      setIsInitializing(true);
      
      // Initialize barcode reader
      const barcodeReader = await initBarcodeReader();
      setReader(barcodeReader);

      // Get video stream
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode,
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Check if flash is available
      const track = stream.getVideoTracks()[0];
      const capabilities = track.getCapabilities() as any;
      setHasFlash(!!capabilities.torch);

      setIsScanning(true);
      setIsInitializing(false);

      // Start continuous scanning
      startContinuousScan(barcodeReader);
    } catch (error) {
      console.error("Error starting scanner:", error);
      setIsInitializing(false);
      toast({
        title: "Camera Error",
        description: "Could not access camera. Please check permissions.",
        variant: "destructive",
      });
    }
  };

  const stopScanning = () => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }

    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }

    setIsScanning(false);
    setFlashEnabled(false);
  };

  const startContinuousScan = (barcodeReader: BarcodeReader) => {
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
    }

    scanIntervalRef.current = window.setInterval(async () => {
      if (!videoRef.current || !overlayRef.current) return;

      try {
        const results = await barcodeReader.decode(videoRef.current);
        
        if (results.length > 0) {
          const appResults = results.map((r, i) => convertToAppResult(r, i));
          onScan(appResults);
          
          // Visual feedback
          overlayRef.current.classList.add("border-green-500");
          setTimeout(() => {
            overlayRef.current?.classList.remove("border-green-500");
          }, 500);
        }
      } catch (error) {
        console.error("Scanning error:", error);
      }
    }, 100);
  };

  const toggleFlash = async () => {
    if (!videoRef.current?.srcObject) return;

    const stream = videoRef.current.srcObject as MediaStream;
    const track = stream.getVideoTracks()[0];

    try {
      await track.applyConstraints({
        advanced: [{ torch: !flashEnabled } as any],
      });
      setFlashEnabled(!flashEnabled);
    } catch (error) {
      console.error("Flash toggle error:", error);
    }
  };

  const switchCamera = async () => {
    stopScanning();
    setFacingMode(facingMode === "environment" ? "user" : "environment");
    setTimeout(startScanning, 100);
  };

  return (
    <div className="space-y-4">
      <div className="relative aspect-[4/3] sm:aspect-video bg-muted rounded-lg overflow-hidden">
        <video
          ref={videoRef}
          className="w-full h-full object-cover"
          playsInline
          muted
        />
        
        {isScanning && (
          <>
            <div
              ref={overlayRef}
              className="absolute inset-8 border-4 border-primary/50 rounded-lg transition-colors duration-300 pointer-events-none"
            >
              <div className="absolute top-0 left-0 w-8 h-8 border-t-4 border-l-4 border-primary rounded-tl-lg" />
              <div className="absolute top-0 right-0 w-8 h-8 border-t-4 border-r-4 border-primary rounded-tr-lg" />
              <div className="absolute bottom-0 left-0 w-8 h-8 border-b-4 border-l-4 border-primary rounded-bl-lg" />
              <div className="absolute bottom-0 right-0 w-8 h-8 border-b-4 border-r-4 border-primary rounded-br-lg" />
            </div>
            
            <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-primary text-primary-foreground px-4 py-2 rounded-full text-sm font-medium shadow-lg animate-pulse">
              Scanning...
            </div>
          </>
        )}
        
        {!isScanning && !isInitializing && (
          <div className="absolute inset-0 flex items-center justify-center bg-muted/50">
            <div className="text-center space-y-3 p-6">
              <Camera className="h-16 w-16 mx-auto text-muted-foreground" />
              <p className="text-sm text-muted-foreground">Camera not active</p>
            </div>
          </div>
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
              Stop Scan
            </Button>

            <Button
              onClick={switchCamera}
              variant="outline"
              size="icon"
              data-testid="button-switch-camera"
            >
              <SwitchCamera className="h-5 w-5" />
            </Button>

            {hasFlash && (
              <Button
                onClick={toggleFlash}
                variant="outline"
                size="icon"
                data-testid="button-toggle-flash"
              >
                {flashEnabled ? (
                  <Zap className="h-5 w-5" />
                ) : (
                  <ZapOff className="h-5 w-5" />
                )}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
