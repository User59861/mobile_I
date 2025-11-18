import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowLeft, Camera, Upload, Settings, HelpCircle, ScanBarcode } from "lucide-react";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView,
  MultiFrameResultCrossFilter
} from "dynamsoft-barcode-reader-bundle";
import { initLicense } from "@/lib/barcode";

export default function ScanIdII() {
  const [showDeviceConfig, setShowDeviceConfig] = useState(false);
  
  // Device Config demo scanner refs
  const demoContainerRef = useRef<HTMLDivElement>(null);
  const demoCameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const demoRouterRef = useRef<CaptureVisionRouter | null>(null);
  const demoCameraViewRef = useRef<CameraView | null>(null);
  const [demoResults, setDemoResults] = useState<string>("");
  const [demoError, setDemoError] = useState<string>("");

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

      <main className="flex-1 container mx-auto px-4 py-12 max-w-4xl">
        <div className="mb-8 text-center">
          <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-purple-500/10 mb-4">
            <ScanBarcode className="h-10 w-10 text-purple-600" />
          </div>
          <h2 className="text-3xl font-bold mb-2">Welcome to Scan ID II</h2>
          <p className="text-muted-foreground max-w-2xl mx-auto">
            Enhanced scanning experience with improved autofocus, Device Type 422 support, and advanced camera configuration options.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <Link href="/scan-id-ii/scan">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-start-scan">
              <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
                <div className="rounded-full bg-primary/10 p-6">
                  <Camera className="h-12 w-12 text-primary" />
                </div>
                <CardTitle className="text-2xl">Start Camera Scan</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base mb-4">
                  Launch the camera to scan driver's licenses with automatic barcode detection
                </CardDescription>
                <Button size="lg" data-testid="button-start-scan">
                  Open Camera Scanner
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-upload-image">
            <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
              <div className="rounded-full bg-blue-500/10 p-6">
                <Upload className="h-12 w-12 text-blue-600" />
              </div>
              <CardTitle className="text-2xl">Upload Image</CardTitle>
            </CardHeader>
            <CardContent className="text-center pb-8">
              <CardDescription className="text-base mb-4">
                Upload a photo of a driver's license from your device gallery
              </CardDescription>
              <Link href="/scan-id-ii/scan">
                <Button variant="outline" size="lg" data-testid="button-upload-image">
                  Choose Image
                </Button>
              </Link>
            </CardContent>
          </Card>

          <Card 
            className="hover-elevate active-elevate-2 cursor-pointer h-full" 
            data-testid="card-device-config"
            onClick={() => setShowDeviceConfig(true)}
          >
            <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
              <div className="rounded-full bg-green-500/10 p-6">
                <Settings className="h-12 w-12 text-green-600" />
              </div>
              <CardTitle className="text-2xl">Device Configuration</CardTitle>
            </CardHeader>
            <CardContent className="text-center pb-8">
              <CardDescription className="text-base mb-4">
                Test and configure camera settings with barcode scanner demo
              </CardDescription>
              <Button variant="outline" size="lg" data-testid="button-device-config">
                Open Device Config
              </Button>
            </CardContent>
          </Card>

          <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-help">
            <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
              <div className="rounded-full bg-orange-500/10 p-6">
                <HelpCircle className="h-12 w-12 text-orange-600" />
              </div>
              <CardTitle className="text-2xl">Help & Tips</CardTitle>
            </CardHeader>
            <CardContent className="text-center pb-8">
              <CardDescription className="text-base">
                View scanning tips, troubleshooting guides, and feature documentation
              </CardDescription>
            </CardContent>
          </Card>
        </div>

        <Card className="bg-muted/50">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HelpCircle className="h-5 w-5" />
              Quick Tips
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-muted-foreground">
            <p>• <strong>Camera Scan:</strong> Best for real-time scanning with auto-detection</p>
            <p>• <strong>Upload Image:</strong> Use when scanning from photos or screenshots</p>
            <p>• <strong>Device Config:</strong> Opens barcode scanner test tool to verify camera functionality</p>
            <p>• <strong>iOS Safari (Device 422):</strong> Uses Dynamsoft II architecture for optimal compatibility</p>
          </CardContent>
        </Card>
      </main>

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
