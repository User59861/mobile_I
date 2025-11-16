import { useState, useRef, useEffect } from "react";
import { BrowserMultiFormatReader, Result, DecodeHintType, BarcodeFormat } from "@zxing/library";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Camera, CameraOff, Upload, ArrowLeft, Loader2 } from "lucide-react";
import { Link } from "wouter";
import { MobileQR } from "@/components/mobile-qr";

interface ScanResult {
  text: string;
  format: string;
  timestamp: number;
}

export default function ZebraCrossing() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const controlsRef = useRef<any>(null);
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
    if (!codeReader || !videoRef.current) return;

    setIsInitializing(true);
    try {
      // Request camera with same resolution as Dynamsoft (1920x1080)
      const constraints: MediaStreamConstraints = {
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1080 },
          facingMode: 'environment'
        }
      };

      const stream = await navigator.mediaDevices.getUserMedia(constraints);

      // Store the MediaStream for cleanup
      streamRef.current = stream;
      
      // Set the stream to the video element
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      // Start ZXing decoding on the already-streaming video element
      const controls = await codeReader.decodeFromStream(
        stream,
        videoRef.current,
        (result: Result | null, error: Error | undefined) => {
          if (result) {
            const newResult: ScanResult = {
              text: result.getText(),
              format: result.getBarcodeFormat().toString(),
              timestamp: Date.now(),
            };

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
        }
      );

      controlsRef.current = controls;
      setIsScanning(true);
      setIsInitializing(false);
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

    setIsScanning(false);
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
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" size="icon" data-testid="button-back">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <h1 className="text-2xl font-bold text-foreground">Zebra Crossing</h1>
          </div>
          <p className="text-sm text-muted-foreground hidden sm:block">Powered by ZXing</p>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-8 max-w-4xl">
        <div className="space-y-8">
          <Card>
            <CardHeader>
              <CardTitle>Barcode Scanner</CardTitle>
              <CardDescription>
                Scan barcodes using your camera or upload an image
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative bg-muted rounded-lg overflow-hidden aspect-video flex items-center justify-center">
                {isScanning ? (
                  <video
                    ref={videoRef}
                    className="w-full h-full object-cover"
                    playsInline
                    autoPlay
                    muted
                    data-testid="video-scanner"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center gap-4 text-muted-foreground">
                    <Camera className="h-16 w-16" />
                    <p>Camera not active</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3">
                {!isScanning ? (
                  <Button
                    onClick={startScanning}
                    disabled={isInitializing}
                    data-testid="button-start-scan"
                  >
                    {isInitializing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        Initializing...
                      </>
                    ) : (
                      <>
                        <Camera className="h-4 w-4 mr-2" />
                        Start Camera
                      </>
                    )}
                  </Button>
                ) : (
                  <Button
                    onClick={stopScanning}
                    variant="destructive"
                    data-testid="button-stop-scan"
                  >
                    <CameraOff className="h-4 w-4 mr-2" />
                    Stop Camera
                  </Button>
                )}

                <Button
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                  data-testid="button-upload"
                >
                  <Upload className="h-4 w-4 mr-2" />
                  Upload Image
                </Button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={handleFileUpload}
                  data-testid="input-file"
                />
              </div>
            </CardContent>
          </Card>

          <MobileQR path="/zebra-crossing" />

          {results.length > 0 && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <CardTitle>Scan Results ({results.length})</CardTitle>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={clearResults}
                    data-testid="button-clear-results"
                  >
                    Clear All
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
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
              </CardContent>
            </Card>
          )}
        </div>
      </main>
    </div>
  );
}
