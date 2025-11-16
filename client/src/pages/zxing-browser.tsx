import { useState, useRef, useEffect } from "react";
import { BrowserQRCodeReader, BrowserMultiFormatReader } from "@zxing/browser";
import { Result } from "@zxing/library";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Camera, CameraOff, Upload, ArrowLeft, Loader2, Zap, ZapOff } from "lucide-react";
import { Link } from "wouter";
import { Badge } from "@/components/ui/badge";
import { MobileQR } from "@/components/mobile-qr";

interface ScanResult {
  text: string;
  format: string;
  timestamp: number;
}

type ReaderType = "qr" | "multi";

export default function ZXingBrowser() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [isSingleShot, setIsSingleShot] = useState(false);
  const [results, setResults] = useState<ScanResult[]>([]);
  const [readerType, setReaderType] = useState<ReaderType>("multi");
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedCamera, setSelectedCamera] = useState<string>("");
  const [hasTorch, setHasTorch] = useState(false);
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [codeReader, setCodeReader] = useState<BrowserMultiFormatReader | BrowserQRCodeReader | null>(null);
  const controlsRef = useRef<any>(null);
  const abortScanRef = useRef(false);
  const { toast } = useToast();

  useEffect(() => {
    loadCameras();
    createReader(readerType);

    return () => {
      stopScanning();
    };
  }, []);

  useEffect(() => {
    stopScanning();
    createReader(readerType);
  }, [readerType]);

  const createReader = (type: ReaderType) => {
    let reader;
    if (type === "qr") {
      reader = new BrowserQRCodeReader();
    } else {
      reader = new BrowserMultiFormatReader();
    }
    setCodeReader(reader);
  };

  const loadCameras = async () => {
    try {
      const devices = await BrowserMultiFormatReader.listVideoInputDevices();
      setCameras(devices);
      if (devices.length > 0 && !selectedCamera) {
        setSelectedCamera(devices[0].deviceId);
      }
    } catch (error) {
      console.error("Error loading cameras:", error);
    }
  };

  const startContinuousScanning = async () => {
    if (!codeReader || !videoRef.current) return;

    setIsInitializing(true);
    try {
      const controls = await codeReader.decodeFromVideoDevice(
        selectedCamera || undefined,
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
      
      checkTorchCapability(controls);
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

  const startSingleShotScanning = async () => {
    if (!codeReader || !videoRef.current) return;

    abortScanRef.current = false;
    setIsInitializing(true);
    setIsSingleShot(true);
    try {
      const result = await codeReader.decodeOnceFromVideoDevice(
        selectedCamera || undefined,
        videoRef.current
      );

      if (abortScanRef.current) {
        return;
      }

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

      setIsScanning(false);
      setIsSingleShot(false);
      setIsInitializing(false);
    } catch (error) {
      if (abortScanRef.current) {
        return;
      }
      console.error("Error in single shot scan:", error);
      toast({
        title: "No Barcode Found",
        description: "Point camera at a barcode and try again",
        variant: "destructive",
      });
      setIsScanning(false);
      setIsSingleShot(false);
      setIsInitializing(false);
    }
  };

  const checkTorchCapability = async (controls: any) => {
    try {
      if (controls && controls.switchTorch) {
        setHasTorch(true);
      }
    } catch (error) {
      setHasTorch(false);
    }
  };

  const toggleTorch = async () => {
    if (controlsRef.current && controlsRef.current.switchTorch) {
      try {
        await controlsRef.current.switchTorch(!torchEnabled);
        setTorchEnabled(!torchEnabled);
      } catch (error) {
        console.error("Error toggling torch:", error);
      }
    }
  };

  const stopScanning = () => {
    abortScanRef.current = true;

    if (controlsRef.current) {
      try {
        controlsRef.current.stop();
      } catch (e) {
        console.error("Error stopping controls:", e);
      }
      controlsRef.current = null;
    }

    if (codeReader) {
      try {
        (codeReader as any).reset?.();
      } catch (e) {
        console.error("Error resetting code reader:", e);
      }
    }

    if (videoRef.current) {
      const stream = videoRef.current.srcObject as MediaStream | null;
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
      videoRef.current.srcObject = null;
    }

    setIsScanning(false);
    setIsSingleShot(false);
    setHasTorch(false);
    setTorchEnabled(false);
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

  const getReaderName = (type: ReaderType) => {
    switch (type) {
      case "qr": return "QR Code Reader";
      case "multi": return "Multi-Format Reader";
    }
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
            <h1 className="text-2xl font-bold text-foreground">ZXing Browser</h1>
          </div>
          <p className="text-sm text-muted-foreground hidden sm:block">Advanced Features</p>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-8 max-w-4xl">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Scanner Configuration</CardTitle>
              <CardDescription>
                Choose scanner type and camera device
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Reader Type</label>
                  <Select value={readerType} onValueChange={(v) => setReaderType(v as ReaderType)} disabled={isScanning}>
                    <SelectTrigger data-testid="select-reader-type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="multi">Multi-Format (All Types)</SelectItem>
                      <SelectItem value="qr">QR Code Only</SelectItem>
                    </SelectContent>
                  </Select>
                  <Badge variant="outline" className="mt-1">
                    {getReaderName(readerType)}
                  </Badge>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Camera</label>
                  <Select value={selectedCamera} onValueChange={setSelectedCamera} disabled={isScanning}>
                    <SelectTrigger data-testid="select-camera">
                      <SelectValue placeholder="Select camera" />
                    </SelectTrigger>
                    <SelectContent>
                      {cameras.map((camera) => (
                        <SelectItem key={camera.deviceId} value={camera.deviceId}>
                          {camera.label || `Camera ${camera.deviceId.slice(0, 8)}`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Scanner View</CardTitle>
              <CardDescription>
                Continuous scanning or single-shot mode
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative bg-muted rounded-lg overflow-hidden aspect-video flex items-center justify-center">
                {isScanning || isSingleShot ? (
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
                {!isScanning && !isSingleShot ? (
                  <>
                    <Button
                      onClick={startContinuousScanning}
                      disabled={isInitializing}
                      data-testid="button-continuous-scan"
                    >
                      {isInitializing ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin mr-2" />
                          Starting...
                        </>
                      ) : (
                        <>
                          <Camera className="h-4 w-4 mr-2" />
                          Continuous Scan
                        </>
                      )}
                    </Button>
                    <Button
                      onClick={startSingleShotScanning}
                      disabled={isInitializing}
                      variant="outline"
                      data-testid="button-single-shot"
                    >
                      <Camera className="h-4 w-4 mr-2" />
                      Single Shot
                    </Button>
                  </>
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

                {isScanning && hasTorch && (
                  <Button
                    onClick={toggleTorch}
                    variant="outline"
                    data-testid="button-torch"
                  >
                    {torchEnabled ? (
                      <>
                        <ZapOff className="h-4 w-4 mr-2" />
                        Torch Off
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4 mr-2" />
                        Torch On
                      </>
                    )}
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

          <MobileQR path="/zxing-browser" />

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
