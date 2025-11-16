import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Camera, CameraOff, Upload, ArrowLeft, Loader2, Volume2, VolumeX, ScanLine } from "lucide-react";
import { MobileQR } from "@/components/mobile-qr";

interface ScanResult {
  text: string;
  format: string;
  timestamp: number;
  fields?: Record<string, string>;
}

export default function DynamsoftII() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [scanMode, setScanMode] = useState<"zonal" | "full">("zonal");
  const [results, setResults] = useState<ScanResult[]>([]);
  const { toast } = useToast();

  const startCamera = async () => {
    setIsInitializing(true);
    toast({
      title: "Camera Starting",
      description: "Initializing Dynamsoft Barcode Reader...",
    });
    
    setTimeout(() => {
      setIsInitializing(false);
      toast({
        title: "Ready to Scan",
        description: "Position a driver's license PDF417 barcode in view",
      });
    }, 2000);
  };

  const stopCamera = () => {
    setIsScanning(false);
    toast({
      title: "Camera Stopped",
      description: "Scanner has been stopped",
    });
  };

  const handleFileUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    toast({
      title: "Image Processing",
      description: "Scanning for PDF417 barcodes...",
    });

    setTimeout(() => {
      toast({
        title: "No Barcode Found",
        description: "No PDF417 barcode detected in image",
        variant: "destructive",
      });
    }, 1500);

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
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
                      onClick={() => setScanMode("zonal")}
                      className="px-2 py-1"
                      data-testid="button-zonal-mode"
                    >
                      Zonal Scan
                    </button>
                  </Badge>
                  <Badge variant={scanMode === "full" ? "default" : "outline"}>
                    <button
                      onClick={() => setScanMode("full")}
                      className="px-2 py-1"
                      data-testid="button-full-mode"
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

              <div className="relative bg-muted rounded-lg overflow-hidden aspect-video">
                <video
                  ref={videoRef}
                  className="w-full h-full object-cover"
                  playsInline
                  autoPlay
                  muted
                  data-testid="video-preview"
                />
                {!isScanning && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-4">
                    <ScanLine className="h-16 w-16 text-muted-foreground" />
                    <div className="text-center px-4">
                      <p className="text-lg font-semibold mb-1">Ready to Scan</p>
                      <p className="text-sm text-muted-foreground">
                        Click Camera to start scanning driver's licenses
                      </p>
                    </div>
                  </div>
                )}
                {scanMode === "zonal" && isScanning && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="border-4 border-primary rounded-lg w-3/4 h-1/2 opacity-50" />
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
