import { useRef, useEffect, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { 
  CaptureVisionRouter,
  CameraEnhancer,
  CameraView,
  MultiFrameResultCrossFilter
} from "dynamsoft-barcode-reader-bundle";
import { initLicense } from "@/lib/barcode";

export default function DemoHelloWorld() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [results, setResults] = useState<string>("");
  const [error, setError] = useState<string>("");
  
  const cameraEnhancerRef = useRef<CameraEnhancer | null>(null);
  const routerRef = useRef<CaptureVisionRouter | null>(null);
  const cameraViewRef = useRef<CameraView | null>(null);

  useEffect(() => {
    let isDestroyed = false;

    const init = async () => {
      try {
        await initLicense();

        // Create CameraView instance for UI control
        const cameraView = await CameraView.createInstance();
        if (isDestroyed) return;
        cameraViewRef.current = cameraView;

        // Create CameraEnhancer instance for camera control
        const cameraEnhancer = await CameraEnhancer.createInstance(cameraView);
        if (isDestroyed) return;
        cameraEnhancerRef.current = cameraEnhancer;

        // Append UI to container
        if (containerRef.current) {
          containerRef.current.appendChild(cameraView.getUIElement());
        }

        // Create CaptureVisionRouter instance
        const cvRouter = await CaptureVisionRouter.createInstance();
        if (isDestroyed) return;
        routerRef.current = cvRouter;
        
        cvRouter.setInput(cameraEnhancer);

        // Define callback for barcode results
        cvRouter.addResultReceiver({
          onDecodedBarcodesReceived: (result: any) => {
            if (!result.barcodeResultItems || result.barcodeResultItems.length === 0) return;

            let resultText = "";
            console.log(result);
            for (let item of result.barcodeResultItems) {
              resultText += `${item.formatString}: ${item.text}\n\n`;
            }
            setResults(resultText);
          }
        });

        // Add result filter for deduplication
        const filter = new MultiFrameResultCrossFilter();
        filter.enableResultCrossVerification("barcode", true);
        filter.enableResultDeduplication("barcode", true);
        await cvRouter.addResultFilter(filter);
        if (isDestroyed) return;

        // Open camera and start scanning
        await cameraEnhancer.open();
        cameraView.setScanLaserVisible(true);
        if (isDestroyed) return;
        
        await cvRouter.startCapturing("ReadBarcodes_SpeedFirst");
      } catch (ex: any) {
        if (!isDestroyed) {
          const errMsg = ex.message || String(ex);
          console.error(ex);
          setError(errMsg);
        }
      }
    };

    init();

    return () => {
      isDestroyed = true;
      
      try {
        routerRef.current?.dispose();
        routerRef.current = null;
      } catch (e) {
        console.error("Error disposing router:", e);
      }

      try {
        cameraEnhancerRef.current?.dispose();
        cameraEnhancerRef.current = null;
      } catch (e) {
        console.error("Error disposing camera enhancer:", e);
      }

      try {
        cameraViewRef.current?.dispose();
        cameraViewRef.current = null;
      } catch (e) {
        console.error("Error disposing camera view:", e);
      }
    };
  }, []);

  return (
    <div className="fixed inset-0 flex flex-col bg-background">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b">
        <div className="flex items-center gap-3">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-lg font-semibold">Hello World Demo</h1>
            <p className="text-sm text-muted-foreground">Decode via Camera</p>
          </div>
        </div>
      </div>

      {/* Camera Container */}
      <div 
        ref={containerRef}
        className="flex-1 relative"
        style={{ width: '100%', height: '80vh' }}
        data-testid="demo-camera-container"
      />

      {/* Results Section */}
      <div className="p-4 border-t bg-card">
        <div className="text-sm font-medium mb-2">Results:</div>
        {error ? (
          <div className="text-sm text-destructive p-3 bg-destructive/10 rounded-md">
            {error}
          </div>
        ) : (
          <div 
            className="text-sm font-mono p-3 bg-muted rounded-md overflow-auto whitespace-pre-wrap min-h-[60px] max-h-[120px]"
            data-testid="demo-results"
          >
            {results || "No barcodes detected yet..."}
          </div>
        )}
      </div>
    </div>
  );
}
