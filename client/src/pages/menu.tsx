import { useState } from "react";
import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScanBarcode, Scan, Settings, TestTube, Wrench, Smartphone, HelpCircle } from "lucide-react";
import { MobileQR } from "@/components/mobile-qr";
import { DeviceConfig00Dialog } from "@/components/DeviceConfig00Dialog";
import { DeviceConfigDialog } from "@/components/DeviceConfigDialog";

export default function Menu() {
  const [showDeviceConfig00, setShowDeviceConfig00] = useState(false);
  const [showDeviceConfig, setShowDeviceConfig] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-foreground">Driver's License Scanner Comparison</h1>
          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm" data-testid="button-tools">
                  <Wrench className="w-4 h-4 mr-2" />
                  Tools
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem 
                  className="cursor-pointer" 
                  data-testid="menu-device-config-00"
                  onSelect={() => setShowDeviceConfig00(true)}
                >
                  <HelpCircle className="w-4 h-4 mr-2" />
                  Device Config 0.0
                </DropdownMenuItem>
                <DropdownMenuItem 
                  className="cursor-pointer" 
                  data-testid="menu-device-config"
                  onSelect={() => setShowDeviceConfig(true)}
                >
                  <Smartphone className="w-4 h-4 mr-2" />
                  Device Configuration
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Link href="/admin">
              <Button variant="outline" size="sm" data-testid="button-admin">
                <Settings className="w-4 h-4 mr-2" />
                Admin
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 container mx-auto px-4 py-12 max-w-6xl">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Link href="/dynamsoft-ii">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-dynamsoft-ii">
              <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
                <div className="rounded-full bg-primary/10 p-6">
                  <ScanBarcode className="h-12 w-12 text-primary" />
                </div>
                <CardTitle className="text-2xl">Dynamsoft II</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base">
                  Driver's license scanner (Proprietary SDK)
                </CardDescription>
                <Button className="mt-6" size="lg" data-testid="button-dynamsoft-ii">
                  Scan License
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/zxing-pdf417">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-zxing-pdf417">
              <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
                <div className="rounded-full bg-green-500/10 p-6">
                  <Scan className="h-12 w-12 text-green-600" />
                </div>
                <CardTitle className="text-2xl">Scan ID or Card</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base">
                  Automatic capture when in focus (Open Source)
                </CardDescription>
                <Button className="mt-6" size="lg" data-testid="button-zxing-pdf417">
                  Start Scanning
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/demo-hello-world">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-demo-hello-world">
              <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
                <div className="rounded-full bg-orange-500/10 p-6">
                  <TestTube className="h-12 w-12 text-orange-600" />
                </div>
                <CardTitle className="text-2xl">Hello World Demo</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base">
                  Simple standalone scanner from Dynamsoft SDK samples
                </CardDescription>
                <Button className="mt-6" size="lg" data-testid="button-demo-hello-world">
                  Open Demo
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/scan-id-ii">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-scan-id-ii">
              <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
                <div className="rounded-full bg-purple-500/10 p-6">
                  <ScanBarcode className="h-12 w-12 text-purple-600" />
                </div>
                <CardTitle className="text-2xl">Scan ID II</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base">
                  Enhanced driver's license scanner with improved autofocus
                </CardDescription>
                <Button className="mt-6" size="lg" data-testid="button-scan-id-ii">
                  Scan License
                </Button>
              </CardContent>
            </Card>
          </Link>
        </div>

        {/* QR Code for Scan ID II - Hidden on mobile */}
        <div className="hidden md:flex justify-center mt-12">
          <div className="max-w-sm">
            <MobileQR path="/scan-id-ii" />
          </div>
        </div>
      </main>

      {/* Device Configuration Dialogs */}
      <DeviceConfig00Dialog 
        open={showDeviceConfig00} 
        onOpenChange={setShowDeviceConfig00} 
      />
      <DeviceConfigDialog 
        open={showDeviceConfig} 
        onOpenChange={setShowDeviceConfig} 
      />
    </div>
  );
}
