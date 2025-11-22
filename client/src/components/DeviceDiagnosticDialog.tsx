import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getDeviceDetection } from "@/lib/deviceDetection";
import { Smartphone, Monitor, Chrome, Info } from "lucide-react";

interface DeviceDiagnosticDialogProps {
  open: boolean;
  onContinue: () => void;
}

export function DeviceDiagnosticDialog({ open, onContinue }: DeviceDiagnosticDialogProps) {
  const detection = getDeviceDetection();
  
  // Get icon for platform
  const getPlatformIcon = () => {
    if (detection.platform === 'Android' || detection.platform === 'iOS') {
      return <Smartphone className="h-8 w-8 text-primary" />;
    }
    return <Monitor className="h-8 w-8 text-primary" />;
  };
  
  // Get icon for browser
  const getBrowserIcon = () => {
    return <Chrome className="h-8 w-8 text-primary" />;
  };
  
  return (
    <Dialog open={open}>
      <DialogContent className="sm:max-w-md" data-testid="dialog-device-diagnostic">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Info className="h-5 w-5 text-primary" />
            Device Detection
          </DialogTitle>
          <DialogDescription>
            System detected the following device information before scanning
          </DialogDescription>
        </DialogHeader>
        
        <div className="space-y-6 py-4">
          {/* Platform Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {getPlatformIcon()}
              <div>
                <div className="text-sm font-medium text-muted-foreground">Platform</div>
                <div className="text-2xl font-bold" data-testid="text-platform">
                  {detection.platform}
                </div>
              </div>
            </div>
            <div className="pl-11 text-sm text-muted-foreground" data-testid="text-platform-details">
              {detection.platformDetails}
            </div>
          </div>
          
          {/* Browser Section */}
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              {getBrowserIcon()}
              <div>
                <div className="text-sm font-medium text-muted-foreground">Browser</div>
                <div className="text-2xl font-bold" data-testid="text-browser">
                  {detection.browser}
                </div>
              </div>
            </div>
            <div className="pl-11 text-sm text-muted-foreground" data-testid="text-browser-details">
              {detection.browserDetails}
            </div>
          </div>
        </div>
        
        <DialogFooter>
          <Button 
            onClick={onContinue} 
            className="w-full"
            data-testid="button-continue-scan"
          >
            Continue to Scan
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
