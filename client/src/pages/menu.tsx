import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Camera, ScanBarcode, Laptop, Scan } from "lucide-react";

export default function Menu() {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <header className="border-b border-border bg-card sticky top-0 z-50">
        <div className="container mx-auto px-4 py-4">
          <h1 className="text-2xl font-bold text-foreground">Select an Option</h1>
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
                <CardTitle className="text-2xl">ZXing PDF417</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base">
                  Driver's license scanner (Open Source)
                </CardDescription>
                <Button className="mt-6" size="lg" data-testid="button-zxing-pdf417">
                  Scan License
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/zebra-crossing">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-zebra-crossing">
              <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
                <div className="rounded-full bg-primary/10 p-6">
                  <ScanBarcode className="h-12 w-12 text-primary" />
                </div>
                <CardTitle className="text-2xl">ZXing Crossing</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base">
                  Scan barcodes with ZXing library
                </CardDescription>
                <Button className="mt-6" size="lg" data-testid="button-zebra-crossing">
                  Start Scanning
                </Button>
              </CardContent>
            </Card>
          </Link>

          <Link href="/zxing-browser">
            <Card className="hover-elevate active-elevate-2 cursor-pointer h-full" data-testid="card-zxing-browser">
              <CardHeader className="flex flex-col items-center justify-center gap-4 py-8">
                <div className="rounded-full bg-primary/10 p-6">
                  <Laptop className="h-12 w-12 text-primary" />
                </div>
                <CardTitle className="text-2xl">ZXing Browser</CardTitle>
              </CardHeader>
              <CardContent className="text-center pb-8">
                <CardDescription className="text-base">
                  Advanced browser features demo
                </CardDescription>
                <Button className="mt-6" size="lg" data-testid="button-zxing-browser">
                  Explore Features
                </Button>
              </CardContent>
            </Card>
          </Link>
        </div>
      </main>
    </div>
  );
}
