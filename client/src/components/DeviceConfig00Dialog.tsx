import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { HelpCircle, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { 
  collectPermissionFreeDeviceInfo,
  collectFingerprintComponents,
  generateStableFingerprintHash,
  generateDeviceFingerprintHash
} from "@/lib/deviceFingerprint";

interface DeviceConfig00DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeviceConfig00Dialog({ open, onOpenChange }: DeviceConfig00DialogProps) {
  const { toast } = useToast();
  const [isCollecting, setIsCollecting] = useState(false);
  const [deviceData, setDeviceData] = useState<any>(null);
  const [saved, setSaved] = useState(false);

  const handleCollect = async () => {
    setIsCollecting(true);
    setDeviceData(null);
    setSaved(false);
    
    try {
      console.log("[DeviceConfig00] Collecting permission-free device information...");
      const info = await collectPermissionFreeDeviceInfo();
      console.log("[DeviceConfig00] Collection complete:", info);
      setDeviceData(info);

      console.log("[DeviceConfig00] Automatically saving to database...");
      try {
        let deviceFingerprintHash: string | null = null;
        let stableFingerprintHash: string | null = null;
        try {
          const components = await collectFingerprintComponents();
          stableFingerprintHash = await generateStableFingerprintHash(components);
          deviceFingerprintHash = await generateDeviceFingerprintHash(components);
          console.log("[DeviceConfig00] Fingerprints generated - stable:", stableFingerprintHash?.substring(0, 12), "full:", deviceFingerprintHash?.substring(0, 12));
        } catch (error) {
          console.warn("[DeviceConfig00] Could not generate fingerprint hash:", error);
        }

        const response = await fetch('/api/device-config-00', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            permissionFreeData: info,
            deviceFingerprintHash,
            stableFingerprintHash,
          }),
        });

        if (!response.ok) {
          throw new Error('Failed to save device configuration');
        }

        const result = await response.json();
        console.log("[DeviceConfig00] Saved successfully:", result);

        setSaved(true);
        toast({
          title: "Success",
          description: `Device data collected and saved. Platform: ${result.parsedInfo?.platform || 'Unknown'}`,
        });
      } catch (saveError) {
        console.error("[DeviceConfig00] Failed to save:", saveError);
        toast({
          title: "Warning",
          description: "Device info collected but failed to save to database",
          variant: "destructive"
        });
      }
    } catch (error) {
      console.error("[DeviceConfig00] Collection error:", error);
      toast({
        title: "Error",
        description: "Failed to collect device information",
        variant: "destructive"
      });
    } finally {
      setIsCollecting(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen && !deviceData && !isCollecting) {
      handleCollect();
    }
    if (!newOpen) {
      setDeviceData(null);
      setIsCollecting(false);
      setSaved(false);
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" data-testid="dialog-device-config-00">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <HelpCircle className="h-5 w-5 text-purple-600" />
            Device Config 0.0 - Permission-Free Information
          </DialogTitle>
          <DialogDescription>
            Comprehensive device information collected without requesting camera permissions
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {isCollecting && (
            <div className="flex items-center justify-center py-12">
              <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-12 w-12 animate-spin text-purple-600" />
                <p className="text-sm text-muted-foreground">Collecting device information...</p>
              </div>
            </div>
          )}

          {!isCollecting && deviceData && (
            <>
              <div className="rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold mb-3">Summary</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <span className="text-muted-foreground">Device Type:</span>{' '}
                    <span className="font-mono font-semibold">{deviceData.computed?.deviceType || 'Unknown'}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Browser:</span>{' '}
                    <span className="font-mono font-semibold">{deviceData.computed?.browser || 'Unknown'}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-muted-foreground">Model:</span>{' '}
                    <span className="font-mono font-semibold">{deviceData.clientHints?.model || 'Not Available'}</span>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border bg-muted p-4">
                <h3 className="text-sm font-semibold mb-3">Complete Device Information (JSON)</h3>
                <pre className="text-xs font-mono whitespace-pre-wrap break-all max-h-[60vh] overflow-y-auto bg-background p-3 rounded border" data-testid="text-device-config-00-data">
                  {JSON.stringify(deviceData, null, 2)}
                </pre>
              </div>

              <div className="flex gap-2">
                <Button
                  onClick={() => {
                    navigator.clipboard.writeText(JSON.stringify(deviceData, null, 2));
                    toast({
                      title: "Copied to clipboard",
                      description: "Device information copied as JSON"
                    });
                  }}
                  variant="outline"
                  className="flex-1"
                  data-testid="button-copy-device-config-00"
                >
                  Copy JSON
                </Button>
                <Button
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(deviceData, null, 2)], { type: 'application/json' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `device-info-${new Date().toISOString()}.json`;
                    a.click();
                    URL.revokeObjectURL(url);
                    toast({
                      title: "Downloaded",
                      description: "Device information saved as JSON file"
                    });
                  }}
                  variant="outline"
                  className="flex-1"
                  data-testid="button-download-device-config-00"
                >
                  Download JSON
                </Button>
              </div>
            </>
          )}
        </div>

        <DialogFooter>
          <Button 
            onClick={() => onOpenChange(false)} 
            variant="default"
            data-testid="button-close-device-config-00"
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
