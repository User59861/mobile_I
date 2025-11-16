import { useState, useRef, useEffect } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Camera, CameraOff, Upload, ArrowLeft, Loader2 } from "lucide-react";
import { createBarcodeRouter } from "@/lib/barcode";
import { MobileQR } from "@/components/mobile-qr";
import type { CaptureVisionRouter } from "dynamsoft-barcode-reader-bundle";

interface ScanResult {
  text: string;
  format: string;
  timestamp: number;
}

export default function Dynamsoft() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [results, setResults] = useState<ScanResult[]>([]);
  const { toast } = useToast();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="h-5 w-5" />
            </Button>
          </Link>
          <div className="flex items-center gap-3">
            <Camera className="h-6 w-6 text-primary" />
            <h1 className="text-2xl font-bold text-foreground">Dynamsoft Demo Code</h1>
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-8 max-w-6xl">
        <div className="space-y-8">
          <Card data-testid="card-scanner">
            <CardHeader>
              <CardTitle>Dynamsoft Barcode Reader</CardTitle>
              <CardDescription>
                Professional barcode scanning using Dynamsoft SDK
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="p-8 text-center bg-muted rounded-lg">
                <Camera className="h-16 w-16 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">Dynamsoft Barcode Reader</h3>
                <p className="text-muted-foreground">
                  Enterprise-grade barcode scanning solution
                </p>
              </div>
              
              <div className="text-sm text-muted-foreground space-y-2">
                <p><strong>Features:</strong></p>
                <ul className="list-disc list-inside space-y-1">
                  <li>High-speed barcode recognition</li>
                  <li>Support for 50+ barcode formats</li>
                  <li>Advanced image processing</li>
                  <li>Mobile and desktop optimization</li>
                </ul>
              </div>
            </CardContent>
          </Card>

          <MobileQR path="/dynamsoft" />

          {results.length > 0 && (
            <Card data-testid="card-results">
              <CardHeader>
                <CardTitle>Scan Results ({results.length})</CardTitle>
                <CardDescription>Recent barcode detections</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {results.map((result, index) => (
                    <Card key={index} className="hover-elevate" data-testid={`result-${index}`}>
                      <CardContent className="p-4">
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-muted-foreground">
                              {result.format}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {new Date(result.timestamp).toLocaleTimeString()}
                            </span>
                          </div>
                          <p className="font-mono text-sm break-all">{result.text}</p>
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
