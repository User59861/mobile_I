import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Camera, Upload, Settings, HelpCircle, ScanBarcode } from "lucide-react";

export default function ScanIdII() {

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

          <Link href="/scan-id-ii/scan">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-device-config">
              <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
                <div className="rounded-full bg-green-500/10 p-6">
                  <Settings className="h-12 w-12 text-green-600" />
                </div>
                <CardTitle className="text-2xl">Device Configuration</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base mb-4">
                  Test and configure camera settings (accessible from scanner)
                </CardDescription>
                <Button variant="outline" size="lg" data-testid="button-device-config">
                  Go to Scanner
                </Button>
              </CardContent>
            </Card>
          </Link>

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
            <p>• <strong>Device Config:</strong> Access via Settings button in the scanner (top-right corner)</p>
            <p>• <strong>iOS Safari (Device 422):</strong> Uses Dynamsoft II architecture for optimal compatibility</p>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
