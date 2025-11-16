import { useState } from "react";
import { type BarcodeResult, type ScanMode } from "@shared/schema";
import { ScannerHeader } from "@/components/scanner-header";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { ImageUploader } from "@/components/image-uploader";
import { ResultsList } from "@/components/results-list";
import { Separator } from "@/components/ui/separator";

export default function Home() {
  const [mode, setMode] = useState<ScanMode>("camera");
  const [results, setResults] = useState<BarcodeResult[]>([]);

  const handleScan = (newResults: BarcodeResult[]) => {
    setResults((prev) => {
      const allResults = [...newResults, ...prev];
      // Keep only unique results based on text and format
      const unique = allResults.filter(
        (result, index, self) =>
          index ===
          self.findIndex(
            (r) => r.text === result.text && r.format === result.format
          )
      );
      return unique.slice(0, 50); // Keep max 50 results
    });
  };

  const handleClearResults = () => {
    setResults([]);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <ScannerHeader mode={mode} onModeChange={setMode} />

      <main className="flex-1 container mx-auto px-4 py-6 max-w-4xl">
        <div className="space-y-8">
          <div>
            {mode === "camera" ? (
              <BarcodeScanner onScan={handleScan} />
            ) : (
              <ImageUploader onScan={handleScan} />
            )}
          </div>

          <Separator />

          <div>
            <ResultsList results={results} onClear={handleClearResults} />
          </div>
        </div>
      </main>

      <footer className="border-t border-border bg-card">
        <div className="container mx-auto px-4 py-4 text-center">
          <p className="text-xs text-muted-foreground">
            Powered by{" "}
            <a
              href="https://www.dynamsoft.com/barcode-reader/overview/"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium hover:text-foreground transition-colors underline"
            >
              Dynamsoft Barcode Reader
            </a>
          </p>
        </div>
      </footer>
    </div>
  );
}
