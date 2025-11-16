import { Camera, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "./theme-toggle";
import { QRShare } from "./qr-share";
import { type ScanMode } from "@shared/schema";

interface ScannerHeaderProps {
  mode: ScanMode;
  onModeChange: (mode: ScanMode) => void;
}

export function ScannerHeader({ mode, onModeChange }: ScannerHeaderProps) {
  return (
    <header className="sticky top-0 z-50 bg-background border-b border-border">
      <div className="container mx-auto px-4 py-4 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center h-10 w-10 rounded-md bg-primary">
            <Camera className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Barcode Scanner</h1>
            <p className="text-xs text-muted-foreground">Powered by Dynamsoft</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1 bg-muted rounded-md p-1">
            <Button
              variant={mode === "camera" ? "default" : "ghost"}
              size="sm"
              onClick={() => onModeChange("camera")}
              data-testid="button-mode-camera"
              className="h-8 px-3"
            >
              <Camera className="h-4 w-4 mr-2" />
              Camera
            </Button>
            <Button
              variant={mode === "upload" ? "default" : "ghost"}
              size="sm"
              onClick={() => onModeChange("upload")}
              data-testid="button-mode-upload"
              className="h-8 px-3"
            >
              <Settings className="h-4 w-4 mr-2" />
              Upload
            </Button>
          </div>
          
          <QRShare />
          <ThemeToggle />
        </div>
      </div>
      
      <div className="sm:hidden border-t border-border">
        <div className="container mx-auto px-4 py-2 flex gap-2">
          <Button
            variant={mode === "camera" ? "default" : "ghost"}
            size="sm"
            onClick={() => onModeChange("camera")}
            data-testid="button-mode-camera-mobile"
            className="flex-1 h-9"
          >
            <Camera className="h-4 w-4 mr-2" />
            Camera
          </Button>
          <Button
            variant={mode === "upload" ? "default" : "ghost"}
            size="sm"
            onClick={() => onModeChange("upload")}
            data-testid="button-mode-upload-mobile"
            className="flex-1 h-9"
          >
            <Settings className="h-4 w-4 mr-2" />
            Upload
          </Button>
        </div>
      </div>
    </header>
  );
}
