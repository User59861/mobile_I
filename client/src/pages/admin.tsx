import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Edit, Smartphone, Laptop, Monitor, Tablet, Search, Database, History, FileText, ImageIcon, Eye } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { DeviceInfo, Scan } from "@shared/schema";

const getDeviceIcon = (deviceType: string) => {
  switch (deviceType) {
    case 'iOS':
      return <Smartphone className="w-4 h-4" />;
    case 'Android':
      return <Smartphone className="w-4 h-4" />;
    case 'Windows':
      return <Monitor className="w-4 h-4" />;
    case 'macOS':
      return <Laptop className="w-4 h-4" />;
    case 'Linux':
      return <Monitor className="w-4 h-4" />;
    default:
      return <Tablet className="w-4 h-4" />;
  }
};

const getDeviceTypeColor = (deviceType: string) => {
  switch (deviceType) {
    case 'iOS':
      return 'bg-blue-500';
    case 'Android':
      return 'bg-green-500';
    case 'Windows':
      return 'bg-cyan-500';
    case 'macOS':
      return 'bg-purple-500';
    case 'Linux':
      return 'bg-orange-500';
    default:
      return 'bg-gray-500';
  }
};

function EditInstructionsDialog({ device }: { device: DeviceInfo }) {
  const [open, setOpen] = useState(false);
  const [instructionText, setInstructionText] = useState(device.instructionText || "");
  const { toast } = useToast();

  const updateMutation = useMutation({
    mutationFn: async (text: string) => {
      const encodedUA = encodeURIComponent(device.userAgent);
      return await apiRequest(
        'PATCH',
        `/api/devices/${encodedUA}/instructions`,
        { instructionText: text }
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/devices'] });
      toast({
        title: "Instructions updated",
        description: "Device instructions have been saved successfully.",
      });
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Update failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" data-testid={`button-edit-${device.id}`}>
          <Edit className="w-4 h-4 mr-1" />
          Edit
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit Device Instructions</DialogTitle>
          <DialogDescription>
            Set custom instructions for this device. Leave empty to clear.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div>
            <div className="text-sm font-medium mb-2">Device Type</div>
            <div className="flex items-center gap-2">
              {getDeviceIcon(device.deviceType)}
              <Badge>{device.deviceType}</Badge>
            </div>
          </div>
          <div>
            <div className="text-sm font-medium mb-2">User Agent</div>
            <div className="text-xs text-muted-foreground break-all bg-muted p-2 rounded">
              {device.userAgent}
            </div>
          </div>
          <div>
            <label className="text-sm font-medium">Instructions</label>
            <Textarea
              data-testid="input-instructions"
              placeholder="Enter device-specific instructions..."
              value={instructionText}
              onChange={(e) => setInstructionText(e.target.value)}
              rows={4}
              className="mt-2"
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} data-testid="button-cancel">
            Cancel
          </Button>
          <Button
            onClick={() => updateMutation.mutate(instructionText)}
            disabled={updateMutation.isPending}
            data-testid="button-save"
          >
            {updateMutation.isPending ? "Saving..." : "Save Instructions"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ViewDeviceDialog({ device }: { device: DeviceInfo }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" data-testid={`button-view-device-${device.id}`}>
          <Eye className="w-4 h-4 mr-1" />
          View Details
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Device Configuration Details</DialogTitle>
          <DialogDescription>
            {device.deviceType} • ID: {device.id}
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="info" className="w-full">
          <TabsList className="w-full justify-start rounded-none border-b bg-muted/50">
            <TabsTrigger value="info">Device Info</TabsTrigger>
            <TabsTrigger value="capabilities">Camera Capabilities</TabsTrigger>
            <TabsTrigger value="constraints">Optimal Constraints</TabsTrigger>
            <TabsTrigger value="useragent">User Agent</TabsTrigger>
          </TabsList>
          
          <TabsContent value="info" className="p-6 space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <div className="text-sm font-medium mb-1">Device Type</div>
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded ${getDeviceTypeColor(device.deviceType)}`}>
                    {getDeviceIcon(device.deviceType)}
                  </div>
                  <Badge>{device.deviceType}</Badge>
                </div>
              </div>
              <div>
                <div className="text-sm font-medium mb-1">Platform</div>
                <div className="text-sm text-muted-foreground">{device.platform || 'Unknown'}</div>
              </div>
              <div>
                <div className="text-sm font-medium mb-1">Access Count</div>
                <Badge variant="secondary">{device.accessCount} {device.accessCount === 1 ? 'access' : 'accesses'}</Badge>
              </div>
              <div>
                <div className="text-sm font-medium mb-1">First Seen</div>
                <div className="text-sm text-muted-foreground">{new Date(device.firstSeen).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-sm font-medium mb-1">Last Seen</div>
                <div className="text-sm text-muted-foreground">{new Date(device.lastSeen).toLocaleString()}</div>
              </div>
            </div>
            {device.instructionText && (
              <div>
                <div className="text-sm font-medium mb-2">Custom Instructions</div>
                <div className="bg-muted p-3 rounded text-sm">{device.instructionText}</div>
              </div>
            )}
          </TabsContent>
          
          <TabsContent value="capabilities" className="p-6">
            {device.cameraCapabilities ? (
              <div>
                <div className="text-sm font-medium mb-3">Camera Hardware Capabilities</div>
                <pre className="text-xs bg-muted p-4 rounded overflow-x-auto whitespace-pre-wrap break-words">
                  {JSON.stringify(device.cameraCapabilities, null, 2)}
                </pre>
                <p className="text-xs text-muted-foreground mt-3 italic">
                  These are the raw hardware capabilities reported by the device camera
                </p>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No camera capabilities data available yet.
                <br />
                <span className="text-xs">Data will be captured automatically when this device starts the camera.</span>
              </div>
            )}
          </TabsContent>
          
          <TabsContent value="constraints" className="p-6">
            {device.optimalConstraints ? (
              <div className="space-y-4">
                <div className="text-sm font-medium mb-3">Optimal Camera Constraints by Use Case</div>
                <pre className="text-xs bg-muted p-4 rounded overflow-x-auto whitespace-pre-wrap break-words">
                  {JSON.stringify(device.optimalConstraints, null, 2)}
                </pre>
                <p className="text-xs text-muted-foreground mt-3 italic">
                  These are the recommended camera settings for each scanning use case (PDF417, OCR-ID, OCR-Card)
                </p>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No optimal constraints configured yet.
                <br />
                <span className="text-xs">Configuration will be captured automatically when this device starts the camera.</span>
              </div>
            )}
          </TabsContent>
          
          <TabsContent value="useragent" className="p-6">
            <div className="text-sm font-medium mb-3">Full User Agent String</div>
            <pre className="text-xs bg-muted p-4 rounded overflow-x-auto whitespace-pre-wrap break-all">
              {device.userAgent}
            </pre>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

function ViewScanDialog({ scan }: { scan: Scan }) {
  const [open, setOpen] = useState(false);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" data-testid={`button-view-scan-${scan.id}`}>
          <FileText className="w-4 h-4 mr-1" />
          View
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Scan Details</DialogTitle>
          <DialogDescription>
            Scan ID: {scan.id} • {new Date(scan.timestamp).toLocaleString()}
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="fields" className="w-full">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="fields">Parsed Fields</TabsTrigger>
            <TabsTrigger value="raw">Raw Data</TabsTrigger>
            <TabsTrigger value="image">Image</TabsTrigger>
            <TabsTrigger value="telemetry">Telemetry</TabsTrigger>
          </TabsList>
          
          <TabsContent value="fields" className="space-y-3">
            {scan.parsedFields ? (
              <div className="grid grid-cols-2 gap-3">
                {Object.entries(scan.parsedFields).map(([key, value]) => (
                  <div key={key} className="border-b pb-2">
                    <div className="text-xs text-muted-foreground uppercase">{key}</div>
                    <div className="font-mono text-sm">{value || 'N/A'}</div>
                  </div>
                ))}
              </div>
            ) : scan.ocrText ? (
              <div>
                <div className="text-sm font-medium mb-2">OCR Text</div>
                <pre className="text-xs bg-muted p-3 rounded whitespace-pre-wrap">{scan.ocrText}</pre>
              </div>
            ) : scan.cardData ? (
              <div className="space-y-2">
                <div className="text-sm font-medium mb-2">Card Data</div>
                {Object.entries(scan.cardData).map(([key, value]) => (
                  <div key={key} className="border-b pb-2">
                    <div className="text-xs text-muted-foreground uppercase">{key}</div>
                    <div className="font-mono text-sm">{value || 'N/A'}</div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-muted-foreground">No parsed data available</div>
            )}
          </TabsContent>
          
          <TabsContent value="raw">
            <pre className="text-xs bg-muted p-3 rounded whitespace-pre-wrap break-all">
              {scan.rawText || 'No raw text available'}
            </pre>
          </TabsContent>
          
          <TabsContent value="image" className="flex justify-center">
            {scan.imageUrl ? (
              <img 
                src={scan.imageUrl} 
                alt="Scan capture" 
                className="max-w-full max-h-[50vh] object-contain border rounded"
              />
            ) : (
              <div className="text-muted-foreground">No image available</div>
            )}
          </TabsContent>
          
          <TabsContent value="telemetry" className="space-y-3">
            <div>
              <h4 className="font-semibold mb-2">Device Info</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>User Agent:</strong> {scan.userAgent}</div>
                <div><strong>Screen:</strong> {scan.screenWidth}x{scan.screenHeight}</div>
                <div><strong>Platform:</strong> {scan.platform || 'Unknown'}</div>
                <div><strong>Pixel Ratio:</strong> {scan.pixelRatio || 'N/A'}</div>
                <div><strong>Language:</strong> {scan.language || 'N/A'}</div>
                <div><strong>Timezone:</strong> {scan.timezone || 'N/A'}</div>
              </div>
            </div>
            
            {(scan.hardwareConcurrency || scan.deviceMemory || scan.maxTouchPoints !== null) && (
              <div>
                <h4 className="font-semibold mb-2">Hardware Fingerprinting</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.hardwareConcurrency && <div><strong>CPU Cores:</strong> {scan.hardwareConcurrency}</div>}
                  {scan.deviceMemory && <div><strong>RAM:</strong> {scan.deviceMemory} GB</div>}
                  {scan.maxTouchPoints !== null && <div><strong>Max Touch Points:</strong> {scan.maxTouchPoints} {scan.maxTouchPoints === 0 ? '(Desktop)' : '(Mobile/Tablet)'}</div>}
                </div>
              </div>
            )}
            
            {(scan.screenAvailWidth || scan.colorDepth || scan.viewportInnerWidth) && (
              <div>
                <h4 className="font-semibold mb-2">Screen Details</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.screenAvailWidth && scan.screenAvailHeight && (
                    <div><strong>Available Screen:</strong> {scan.screenAvailWidth}x{scan.screenAvailHeight}</div>
                  )}
                  {scan.colorDepth && <div><strong>Color Depth:</strong> {scan.colorDepth}-bit</div>}
                  {scan.pixelDepth && <div><strong>Pixel Depth:</strong> {scan.pixelDepth}-bit</div>}
                  {scan.viewportInnerWidth && scan.viewportInnerHeight && (
                    <div><strong>Viewport (Inner):</strong> {scan.viewportInnerWidth}x{scan.viewportInnerHeight}</div>
                  )}
                  {scan.viewportOuterWidth && scan.viewportOuterHeight && (
                    <div><strong>Viewport (Outer):</strong> {scan.viewportOuterWidth}x{scan.viewportOuterHeight}</div>
                  )}
                </div>
              </div>
            )}
            
            {(scan.webglRenderer || scan.webglVendor) && (
              <div>
                <h4 className="font-semibold mb-2">🔥 WebGL Fingerprinting (Strongest Device ID)</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.webglRenderer && <div><strong>GPU Renderer:</strong> {scan.webglRenderer}</div>}
                  {scan.webglVendor && <div><strong>GPU Vendor:</strong> {scan.webglVendor}</div>}
                  {scan.webglVersion && <div><strong>WebGL Version:</strong> {scan.webglVersion}</div>}
                  {scan.webglMaxTextureSize && <div><strong>Max Texture Size:</strong> {scan.webglMaxTextureSize}px</div>}
                  <div className="text-muted-foreground italic mt-1">GPU fingerprint is unique per device hardware</div>
                </div>
              </div>
            )}
            
            {(scan.batteryCharging !== null || scan.batteryLevel) && (
              <div>
                <h4 className="font-semibold mb-2">⚡ Battery Status (Emulator Detection)</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.batteryCharging !== null && (
                    <div><strong>Charging:</strong> {scan.batteryCharging ? 'Yes' : 'No'}</div>
                  )}
                  {scan.batteryLevel && (
                    <div><strong>Battery Level:</strong> {(parseFloat(scan.batteryLevel) * 100).toFixed(0)}%</div>
                  )}
                  {scan.batteryChargingTime !== null && scan.batteryChargingTime !== undefined && (
                    <div><strong>Time to Full:</strong> {scan.batteryChargingTime === Infinity ? '∞' : `${Math.floor(scan.batteryChargingTime / 60)} min`}</div>
                  )}
                  {scan.batteryDischargingTime !== null && scan.batteryDischargingTime !== undefined && (
                    <div><strong>Time Remaining:</strong> {scan.batteryDischargingTime === Infinity ? '∞' : `${Math.floor(scan.batteryDischargingTime / 60)} min`}</div>
                  )}
                  <div className="text-muted-foreground italic mt-1">Emulators often show unrealistic battery patterns</div>
                </div>
              </div>
            )}
            
            {(scan.hasLocalStorage !== null || scan.hasSessionStorage !== null || scan.hasIndexedDB !== null) && (
              <div>
                <h4 className="font-semibold mb-2">Storage Capabilities</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.hasLocalStorage !== null && (
                    <div><strong>localStorage:</strong> {scan.hasLocalStorage ? '✓ Available' : '✗ Blocked'}</div>
                  )}
                  {scan.hasSessionStorage !== null && (
                    <div><strong>sessionStorage:</strong> {scan.hasSessionStorage ? '✓ Available' : '✗ Blocked'}</div>
                  )}
                  {scan.hasIndexedDB !== null && (
                    <div><strong>IndexedDB:</strong> {scan.hasIndexedDB ? '✓ Available' : '✗ Blocked'}</div>
                  )}
                </div>
              </div>
            )}
            
            {scan.cameraResolution && (
              <div>
                <h4 className="font-semibold mb-2">Camera</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  <div><strong>Resolution:</strong> {scan.cameraResolution}</div>
                  {scan.cameraFacing && <div><strong>Facing:</strong> {scan.cameraFacing}</div>}
                  {scan.autofocusDuration !== null && <div><strong>Autofocus Duration:</strong> {scan.autofocusDuration}ms</div>}
                </div>
              </div>
            )}
            
            {(scan.initialDeviceOrientation || scan.initialDeviceMotion) && (
              <div>
                <h4 className="font-semibold mb-2">Initial Motion & Orientation (Camera Start)</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.initialDeviceOrientation && (
                    <div><strong>Initial Orientation:</strong> {JSON.stringify(scan.initialDeviceOrientation)}</div>
                  )}
                  {scan.initialDeviceMotion && (
                    <div><strong>Initial Motion:</strong> {JSON.stringify(scan.initialDeviceMotion)}</div>
                  )}
                </div>
              </div>
            )}
            
            {(scan.finalDeviceOrientation || scan.finalDeviceMotion || scan.finalAcceleration || scan.finalRotationRate || scan.isDeviceStable !== null) && (
              <div>
                <h4 className="font-semibold mb-2">Final Motion & Orientation (Capture Moment)</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.finalDeviceOrientation && (
                    <div><strong>Final Orientation:</strong> {JSON.stringify(scan.finalDeviceOrientation)}</div>
                  )}
                  {scan.finalDeviceMotion && (
                    <div><strong>Final Motion (with gravity):</strong> {JSON.stringify(scan.finalDeviceMotion)}</div>
                  )}
                  {scan.finalAcceleration && (
                    <div><strong>Acceleration (without gravity):</strong> {JSON.stringify(scan.finalAcceleration)}</div>
                  )}
                  {scan.finalRotationRate && (
                    <div><strong>Rotation Rate (angular velocity):</strong> {JSON.stringify(scan.finalRotationRate)}</div>
                  )}
                  {scan.motionInterval && (
                    <div><strong>Sampling Interval:</strong> {scan.motionInterval}ms</div>
                  )}
                  {scan.isDeviceStable !== null && (
                    <div><strong>Device Stable:</strong> {scan.isDeviceStable ? 'Yes' : 'No'}</div>
                  )}
                </div>
              </div>
            )}
            
            {(scan.initialDeviceOrientation && scan.finalDeviceOrientation && scan.initialDeviceMotion && scan.finalDeviceMotion) && (() => {
              const initialOrient = scan.initialDeviceOrientation as any;
              const finalOrient = scan.finalDeviceOrientation as any;
              const initialMotion = scan.initialDeviceMotion as any;
              const finalMotion = scan.finalDeviceMotion as any;
              
              // Calculate orientation angles (beta is tilt from vertical)
              const initialBeta = initialOrient.beta || 0;
              const finalBeta = finalOrient.beta || 0;
              const betaChange = finalBeta - initialBeta;
              
              // Calculate total rotation change
              const alphaDelta = Math.abs((finalOrient.alpha || 0) - (initialOrient.alpha || 0));
              const betaDelta = Math.abs(betaChange);
              const gammaDelta = Math.abs((finalOrient.gamma || 0) - (initialOrient.gamma || 0));
              const totalRotation = alphaDelta + betaDelta + gammaDelta;
              
              // Calculate motion change
              const motionDelta = Math.sqrt(
                Math.pow((finalMotion.x || 0) - (initialMotion.x || 0), 2) +
                Math.pow((finalMotion.y || 0) - (initialMotion.y || 0), 2) +
                Math.pow((finalMotion.z || 0) - (initialMotion.z || 0), 2)
              );
              
              // Determine initial position (viewing screen)
              let initialPosition = '';
              if (initialBeta >= 45 && initialBeta <= 135) initialPosition = 'Upright (45-90°)';
              else if (initialBeta >= 0 && initialBeta < 45) initialPosition = 'Slightly Tilted (0-45°)';
              else initialPosition = 'Unusual Angle';
              
              // Determine final position (camera pointed at ID)
              let finalPosition = '';
              if (finalBeta >= 0 && finalBeta <= 45) finalPosition = 'Angled Down (0-45°)';
              else if (finalBeta > 45 && finalBeta <= 90) finalPosition = 'Moderately Tilted (45-90°)';
              else if (finalBeta > 90) finalPosition = 'Upright/Vertical (>90°)';
              else finalPosition = 'Unusual Angle';
              
              // Expected workflow: Start upright (45-135°) → End angled down (0-45°)
              const expectedWorkflow = (initialBeta >= 45 && initialBeta <= 135) && (finalBeta >= 0 && finalBeta <= 45);
              const stayedUpright = (initialBeta >= 45) && (finalBeta >= 45); // Suspicious - might be scanning screen
              const stayedFlat = (initialBeta < 45) && (finalBeta < 45); // Unusual - unlikely viewing position
              const excessiveMovement = motionDelta > 3.0;
              const excessiveRotation = totalRotation > 100;
              
              // Risk assessment
              let riskLevel = 'Medium';
              let riskReasons = [];
              
              if (expectedWorkflow && !excessiveMovement && scan.isDeviceStable) {
                riskLevel = 'Low';
                riskReasons.push('Normal scanning workflow detected');
              } else if (stayedUpright) {
                riskLevel = 'High';
                riskReasons.push('Device remained upright - possible screen-to-screen capture');
              } else if (excessiveMovement) {
                riskLevel = 'High';
                riskReasons.push('Excessive device movement during scan');
              } else if (excessiveRotation) {
                riskLevel = 'High';
                riskReasons.push('Unusual rotation pattern detected');
              } else if (stayedFlat) {
                riskLevel = 'Medium';
                riskReasons.push('Device stayed flat - unusual for viewing screen');
              }
              
              const riskColor = riskLevel === 'High' ? 'text-red-600 dark:text-red-400' : riskLevel === 'Low' ? 'text-green-600 dark:text-green-400' : 'text-yellow-600 dark:text-yellow-400';
              
              return (
                <div>
                  <h4 className="font-semibold mb-2">Motion & Orientation Analysis</h4>
                  <div className="bg-muted p-3 rounded space-y-2 text-xs">
                    <div className="pb-2 border-b border-border">
                      <strong className="text-sm">Fraud Risk Assessment: </strong>
                      <span className={`font-bold ${riskColor}`}>{riskLevel}</span>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <strong>Initial (Viewing Screen):</strong>
                        <div className="text-muted-foreground">{initialPosition}</div>
                        <div className="text-muted-foreground text-[10px]">β = {initialBeta.toFixed(1)}°</div>
                      </div>
                      <div>
                        <strong>Final (Capturing ID):</strong>
                        <div className="text-muted-foreground">{finalPosition}</div>
                        <div className="text-muted-foreground text-[10px]">β = {finalBeta.toFixed(1)}°</div>
                      </div>
                    </div>
                    
                    <div>
                      <strong>Tilt Change:</strong> {betaChange > 0 ? '+' : ''}{betaChange.toFixed(1)}° 
                      <span className="text-muted-foreground ml-1">
                        ({betaChange < 0 ? 'Tilted down ✓' : betaChange > 0 ? 'Tilted up ⚠' : 'No tilt change ⚠'})
                      </span>
                    </div>
                    
                    <div>
                      <strong>Total Rotation:</strong> {totalRotation.toFixed(1)}°
                      {excessiveRotation && <span className="text-red-600 dark:text-red-400 ml-2">⚠ Excessive rotation</span>}
                    </div>
                    
                    <div>
                      <strong>Motion Change:</strong> {motionDelta.toFixed(2)} m/s²
                      {excessiveMovement && <span className="text-red-600 dark:text-red-400 ml-2">⚠ Excessive movement</span>}
                    </div>
                    
                    <div>
                      <strong>Workflow Pattern:</strong> 
                      <span className={expectedWorkflow ? 'text-green-600 dark:text-green-400 ml-2' : 'text-yellow-600 dark:text-yellow-400 ml-2'}>
                        {expectedWorkflow ? '✓ Expected pattern' : '⚠ Unusual pattern'}
                      </span>
                    </div>
                    
                    <div className="pt-2 border-t border-border">
                      <strong>Interpretation:</strong>
                      <ul className="list-disc list-inside mt-1 space-y-1 text-muted-foreground">
                        {expectedWorkflow && <li className="text-green-600 dark:text-green-400">Normal behavior: User viewed screen (upright), then tilted device to scan ID on surface</li>}
                        {stayedUpright && <li className="text-red-600 dark:text-red-400">⚠ High fraud risk: Device stayed upright throughout scan - may indicate scanning photo on another device screen</li>}
                        {stayedFlat && <li className="text-yellow-600 dark:text-yellow-400">Unusual: Device stayed flat - user may not have been viewing screen normally</li>}
                        {excessiveMovement && <li className="text-red-600 dark:text-red-400">⚠ Excessive movement detected - possible scanning while in motion or unstable hand position</li>}
                        {!scan.isDeviceStable && <li>Hand shake detected - minor instability during scan</li>}
                        {riskLevel === 'Low' && <li className="text-green-600 dark:text-green-400">✓ Low fraud risk: Scan followed expected workflow pattern with stable device handling</li>}
                        {betaChange < -20 && <li>Good: Device tilted downward significantly, consistent with pointing camera at flat ID</li>}
                        {Math.abs(betaChange) < 10 && <li className="text-yellow-600 dark:text-yellow-400">Minimal tilt change - user may not have repositioned device as expected</li>}
                      </ul>
                    </div>
                    
                    <div className="pt-2 border-t border-border text-[10px] text-muted-foreground">
                      <strong>Expected Pattern:</strong> Start at 45-90° (viewing screen) → End at 0-45° (camera pointed at ID on table)
                    </div>
                  </div>
                </div>
              );
            })()}
            
            {(scan.gpsLatitude && scan.gpsLongitude) && (
              <div>
                <h4 className="font-semibold mb-2">GPS Location (Device Sensor)</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.gpsCity && <div><strong>City:</strong> {scan.gpsCity}</div>}
                  {scan.gpsState && <div><strong>State:</strong> {scan.gpsState}</div>}
                  {scan.gpsPostalCode && <div><strong>Zip Code:</strong> {scan.gpsPostalCode}</div>}
                  {scan.gpsCountry && <div><strong>Country:</strong> {scan.gpsCountry}</div>}
                  <div><strong>Latitude:</strong> {scan.gpsLatitude}</div>
                  <div><strong>Longitude:</strong> {scan.gpsLongitude}</div>
                  {scan.gpsAccuracy && <div><strong>Accuracy:</strong> ±{scan.gpsAccuracy} meters</div>}
                  {scan.gpsAltitude && <div><strong>Altitude:</strong> {scan.gpsAltitude} meters</div>}
                  {scan.gpsAltitudeAccuracy && <div><strong>Altitude Accuracy:</strong> ±{scan.gpsAltitudeAccuracy} meters</div>}
                  {scan.gpsHeading && <div><strong>Heading (direction):</strong> {scan.gpsHeading}° (0=N, 90=E, 180=S, 270=W)</div>}
                  {scan.gpsSpeed && <div><strong>Speed:</strong> {parseFloat(scan.gpsSpeed).toFixed(2)} m/s ({(parseFloat(scan.gpsSpeed) * 3.6).toFixed(1)} km/h)</div>}
                  <div className="mt-2">
                    <a
                      href={`https://www.google.com/maps?q=${scan.gpsLatitude},${scan.gpsLongitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        window.open(
                          `https://www.google.com/maps?q=${scan.gpsLatitude},${scan.gpsLongitude}`,
                          'googlemaps',
                          'width=800,height=600,resizable=yes,scrollbars=yes'
                        );
                      }}
                      className="text-primary hover:underline font-medium"
                      data-testid="link-google-maps"
                    >
                      📍 View on Google Maps
                    </a>
                  </div>
                  <div className="text-muted-foreground italic mt-1">Precise location and movement data from GPS sensor</div>
                </div>
              </div>
            )}
            
            {scan.ipAddress && (
              <div>
                <h4 className="font-semibold mb-2">IP Geolocation (Network-based)</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  <div><strong>IP Address:</strong> {scan.ipAddress}</div>
                  {scan.ipCity && <div><strong>City:</strong> {scan.ipCity}</div>}
                  {scan.ipRegion && <div><strong>Region:</strong> {scan.ipRegion}</div>}
                  {scan.ipCountry && <div><strong>Country:</strong> {scan.ipCountry}</div>}
                  {(scan.ipLatitude && scan.ipLongitude) && (
                    <div><strong>Coordinates:</strong> {scan.ipLatitude}, {scan.ipLongitude}</div>
                  )}
                  {scan.isp && <div><strong>ISP:</strong> {scan.isp}</div>}
                  <div className="text-muted-foreground italic mt-1">Approximate location from IP address</div>
                </div>
              </div>
            )}
            
            {(scan.connectionType || scan.connectionDownlink || scan.connectionRtt !== null || scan.connectionSaveData !== null) && (
              <div>
                <h4 className="font-semibold mb-2">Network Info</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {scan.connectionType && <div><strong>Connection Type:</strong> {scan.connectionType}</div>}
                  {scan.connectionDownlink && <div><strong>Download Speed:</strong> {scan.connectionDownlink} Mbps</div>}
                  {scan.connectionRtt !== null && scan.connectionRtt !== undefined && (
                    <div><strong>Round-Trip Time (latency):</strong> {scan.connectionRtt}ms</div>
                  )}
                  {scan.connectionSaveData !== null && (
                    <div><strong>Data Saver Mode:</strong> {scan.connectionSaveData ? 'Enabled' : 'Disabled'}</div>
                  )}
                </div>
              </div>
            )}
            
            {(scan.imageWidth || scan.retryAttempts !== null || scan.totalScanDuration) && (
              <div>
                <h4 className="font-semibold mb-2">Scan Metrics</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {(scan.imageWidth && scan.imageHeight) && (
                    <div><strong>Image Dimensions:</strong> {scan.imageWidth}x{scan.imageHeight}</div>
                  )}
                  {scan.imageFileSize && (
                    <div><strong>Image Size:</strong> {(scan.imageFileSize / 1024).toFixed(1)} KB</div>
                  )}
                  {scan.retryAttempts !== null && (
                    <div><strong>Retry Attempts:</strong> {scan.retryAttempts}</div>
                  )}
                  {scan.totalScanDuration && (
                    <div><strong>Total Duration:</strong> {(scan.totalScanDuration / 1000).toFixed(1)}s</div>
                  )}
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

export default function Admin() {
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();

  const { data: deviceData, isLoading: devicesLoading } = useQuery<{ devices: DeviceInfo[]; count: number }>({
    queryKey: ['/api/devices'],
  });

  const { data: scanData, isLoading: scansLoading } = useQuery<{ scans: Scan[]; limit: number; offset: number }>({
    queryKey: ['/api/scans'],
  });

  const devices = deviceData?.devices || [];
  const scans = scanData?.scans || [];
  
  const filteredDevices = devices.filter(device => 
    device.userAgent.toLowerCase().includes(searchTerm.toLowerCase()) ||
    device.deviceType.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (device.platform || "").toLowerCase().includes(searchTerm.toLowerCase())
  );

  // Calculate stats
  const stats = {
    total: devices.length,
    ios: devices.filter(d => d.deviceType === 'iOS').length,
    android: devices.filter(d => d.deviceType === 'Android').length,
    desktop: devices.filter(d => ['Windows', 'macOS', 'Linux'].includes(d.deviceType)).length,
    totalAccesses: devices.reduce((sum, d) => sum + d.accessCount, 0),
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-4 max-w-7xl">
        <div className="flex items-center gap-4 mb-6">
          <Link href="/">
            <Button variant="ghost" size="icon" data-testid="button-back">
              <ArrowLeft className="w-5 h-5" />
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <Database className="w-8 h-8" />
              Admin Dashboard
            </h1>
            <p className="text-muted-foreground">View scan history and manage devices</p>
          </div>
        </div>

        <Tabs defaultValue="scans" className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="scans" className="gap-2">
              <History className="w-4 h-4" />
              Scan History
            </TabsTrigger>
            <TabsTrigger value="devices" className="gap-2">
              <Database className="w-4 h-4" />
              Devices
            </TabsTrigger>
          </TabsList>

          <TabsContent value="scans" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Recent Scans ({scans.length})</CardTitle>
                <CardDescription>
                  View all scan records with complete telemetry data
                </CardDescription>
              </CardHeader>
              <CardContent>
                {scansLoading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading scans...
                  </div>
                ) : scans.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No scans recorded yet
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Timestamp</TableHead>
                          <TableHead>Type</TableHead>
                          <TableHead>Preview</TableHead>
                          <TableHead>Attempts</TableHead>
                          <TableHead>Duration</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {scans.map((scan) => (
                          <TableRow key={scan.id} data-testid={`row-scan-${scan.id}`}>
                            <TableCell>
                              <span className="text-sm">
                                {new Date(scan.timestamp).toLocaleString()}
                              </span>
                            </TableCell>
                            <TableCell>
                              {scan.parsedFields ? (
                                <Badge variant="default">PDF417 License</Badge>
                              ) : scan.ocrText ? (
                                <Badge variant="secondary">ID Card OCR</Badge>
                              ) : scan.cardData ? (
                                <Badge>Payment Card</Badge>
                              ) : (
                                <Badge variant="outline">Unknown</Badge>
                              )}
                            </TableCell>
                            <TableCell className="max-w-xs truncate">
                              {scan.parsedFields && typeof scan.parsedFields === 'object' && 'firstName' in scan.parsedFields && 'lastName' in scan.parsedFields ? (
                                <span className="font-mono text-sm">
                                  {String(scan.parsedFields.firstName)} {String(scan.parsedFields.lastName)}
                                </span>
                              ) : scan.rawText ? (
                                <span className="font-mono text-xs text-muted-foreground">
                                  {scan.rawText.substring(0, 50)}...
                                </span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {scan.retryAttempts !== null ? (
                                <Badge variant="secondary">{scan.retryAttempts}</Badge>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {scan.totalScanDuration !== null ? (
                                <span className="text-sm">{(scan.totalScanDuration / 1000).toFixed(1)}s</span>
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <ViewScanDialog scan={scan} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="devices" className="space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Devices</CardDescription>
              <CardTitle className="text-3xl">{stats.total}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>iOS Devices</CardDescription>
              <CardTitle className="text-3xl">{stats.ios}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Android Devices</CardDescription>
              <CardTitle className="text-3xl">{stats.android}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Desktop Devices</CardDescription>
              <CardTitle className="text-3xl">{stats.desktop}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Accesses</CardDescription>
              <CardTitle className="text-3xl">{stats.totalAccesses}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Search and Filters */}
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="flex items-center gap-2">
              <Search className="w-5 h-5 text-muted-foreground" />
              <Input
                data-testid="input-search"
                placeholder="Search by user agent, device type, or platform..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="flex-1"
              />
            </div>
          </CardContent>
        </Card>

        {/* Device Table */}
        <Card>
          <CardHeader>
            <CardTitle>Tracked Devices ({filteredDevices.length})</CardTitle>
            <CardDescription>
              View and manage all devices that have accessed the scanner
            </CardDescription>
          </CardHeader>
          <CardContent>
            {devicesLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading devices...
              </div>
            ) : filteredDevices.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                {searchTerm ? "No devices match your search" : "No devices tracked yet"}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Device Type</TableHead>
                      <TableHead>Platform</TableHead>
                      <TableHead>Access Count</TableHead>
                      <TableHead>First Seen</TableHead>
                      <TableHead>Last Seen</TableHead>
                      <TableHead>Instructions</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDevices.map((device) => (
                      <TableRow key={device.id} data-testid={`row-device-${device.id}`}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className={`p-1.5 rounded ${getDeviceTypeColor(device.deviceType)}`}>
                              {getDeviceIcon(device.deviceType)}
                            </div>
                            <span className="font-medium">{device.deviceType}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {device.platform || "Unknown"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" data-testid={`badge-count-${device.id}`}>
                            {device.accessCount} {device.accessCount === 1 ? 'access' : 'accesses'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">
                            {new Date(device.firstSeen).toLocaleDateString()}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">
                            {new Date(device.lastSeen).toLocaleDateString()}
                          </span>
                        </TableCell>
                        <TableCell>
                          {device.instructionText ? (
                            <div className="max-w-xs truncate text-sm" title={device.instructionText}>
                              {device.instructionText}
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground italic">None</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <ViewDeviceDialog device={device} />
                            <EditInstructionsDialog device={device} />
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
