import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ArrowLeft, Edit, Smartphone, Laptop, Monitor, Tablet, Search, Database, History, FileText, ImageIcon, Eye, Shield, AlertTriangle, CheckCircle, Fingerprint, Trash2, Camera, List, Wrench } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { DeviceInfo, Scan, Platform, DeviceConfiguration } from "@shared/schema";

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

const extractOsVersion = (userAgent: string | null): string => {
  if (!userAgent) return 'Unknown';
  
  const ua = userAgent;
  
  // iOS/iPadOS detection (both iPhone and iPad)
  if (/iPhone/.test(ua) || /iPad/.test(ua)) {
    // Modern iPadOS format: "CPU iPad OS 15_0 like Mac OS X" or older "CPU OS 15_0"
    const iosVersionMatch = ua.match(/(?:CPU iPad OS|CPU iPhone OS|OS) ([\d_]+)/);
    if (iosVersionMatch) {
      const version = iosVersionMatch[1].replace(/_/g, '.');
      return /iPad/.test(ua) ? 'iPadOS ' + version : 'iOS ' + version;
    }
    return /iPad/.test(ua) ? 'iPadOS' : 'iOS';
  }
  
  // Android detection (handles both standard and WebView formats)
  if (/Android/.test(ua)) {
    // Standard format: "Android 13" or WebView format: "Android 13;"
    const androidVersionMatch = ua.match(/Android\s+([\d.]+)[;\s)]/);
    if (androidVersionMatch) {
      return 'Android ' + androidVersionMatch[1];
    }
    return 'Android';
  }
  
  // Windows detection (Windows 10 and 11 share NT 10.0, cannot reliably distinguish without build number)
  if (/Windows/.test(ua)) {
    if (/Windows NT 10/.test(ua)) {
      return 'Windows 10/11';
    } else if (/Windows NT 6.3/.test(ua)) {
      return 'Windows 8.1';
    } else if (/Windows NT 6.2/.test(ua)) {
      return 'Windows 8';
    } else if (/Windows NT 6.1/.test(ua)) {
      return 'Windows 7';
    }
    return 'Windows';
  }
  
  // macOS detection
  if (/Macintosh/.test(ua) || /Mac OS X/.test(ua)) {
    const macVersionMatch = ua.match(/Mac OS X ([\d_]+)/);
    if (macVersionMatch) {
      return 'macOS ' + macVersionMatch[1].replace(/_/g, '.');
    }
    return 'macOS';
  }
  
  // Linux distribution detection
  if (/Linux/.test(ua)) {
    // ChromeOS detection
    if (/CrOS/.test(ua)) {
      const crosVersionMatch = ua.match(/CrOS\s+[\w]+\s+([\d.]+)/);
      return crosVersionMatch ? 'ChromeOS ' + crosVersionMatch[1] : 'ChromeOS';
    }
    // Ubuntu detection
    if (/Ubuntu/.test(ua)) {
      const ubuntuVersionMatch = ua.match(/Ubuntu[\/\s]?([\d.]+)?/);
      return ubuntuVersionMatch && ubuntuVersionMatch[1] ? 'Ubuntu ' + ubuntuVersionMatch[1] : 'Ubuntu';
    }
    // Fedora detection
    if (/Fedora/.test(ua)) {
      return 'Fedora';
    }
    // Debian detection
    if (/Debian/.test(ua)) {
      return 'Debian';
    }
    return 'Linux';
  }
  
  return 'Unknown';
};

function DeleteDeviceTypeButton({ device }: { device: DeviceInfo }) {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  const deleteMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest('DELETE', `/api/device-types/${device.id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/devices'] });
      toast({
        title: "Device type deleted",
        description: "The device type has been removed successfully.",
      });
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Delete failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button size="sm" variant="destructive" data-testid={`button-delete-${device.id}`}>
          <Trash2 className="w-4 h-4 mr-1" />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Device Type?</AlertDialogTitle>
          <AlertDialogDescription>
            This will permanently delete this device type entry. This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 py-4">
          <div className="text-sm">
            <span className="font-medium">Device Type:</span>{" "}
            <Badge>{device.deviceType}</Badge>
          </div>
          <div className="text-sm">
            <span className="font-medium">Access Count:</span> {device.accessCount}
          </div>
          <div className="text-sm">
            <span className="font-medium">User Agent:</span>
            <div className="text-xs text-muted-foreground break-all bg-muted p-2 rounded mt-1">
              {device.userAgent}
            </div>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => deleteMutation.mutate()}
            disabled={deleteMutation.isPending}
            className="bg-destructive hover:bg-destructive/90"
            data-testid="button-confirm-delete"
          >
            {deleteMutation.isPending ? "Deleting..." : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeletePlatformButton({ platform }: { platform: Platform }) {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();

  const deleteMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest('DELETE', `/api/platforms/${platform.id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/platforms'] });
      toast({
        title: "Platform deleted",
        description: `${platform.displayName} has been deleted successfully`,
      });
      setOpen(false);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: "Failed to delete platform",
        variant: "destructive",
      });
      setOpen(false);
    },
  });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button 
          size="sm" 
          variant="destructive" 
          disabled={deleteMutation.isPending}
          data-testid={`button-delete-platform-${platform.id}`}
        >
          <Trash2 className="w-4 h-4 mr-1" />
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete Platform?</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete the {platform.displayName} platform? This action cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="space-y-2 py-4">
          <div className="text-sm">
            <span className="font-medium">Platform:</span>{" "}
            <Badge>{platform.displayName}</Badge>
          </div>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel data-testid="button-cancel-delete-platform" disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => deleteMutation.mutate()}
            disabled={deleteMutation.isPending}
            className="bg-destructive hover:bg-destructive/90"
            data-testid="button-confirm-delete-platform"
          >
            {deleteMutation.isPending ? "Deleting..." : "Delete"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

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
        <Tabs defaultValue="fingerprint" className="w-full">
          <TabsList className="w-full justify-start rounded-none border-b bg-muted/50">
            <TabsTrigger value="fingerprint">Device Fingerprint</TabsTrigger>
            <TabsTrigger value="info">Device Info</TabsTrigger>
            <TabsTrigger value="capabilities">Camera Capabilities</TabsTrigger>
            <TabsTrigger value="constraints">Optimal Constraints</TabsTrigger>
            <TabsTrigger value="useragent">User Agent</TabsTrigger>
          </TabsList>
          
          <TabsContent value="fingerprint" className="p-6 space-y-6">
            <div>
              <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
                <Fingerprint className="w-5 h-5" />
                What Makes This Device Type Unique
              </h3>
              <p className="text-sm text-muted-foreground mb-6">
                These characteristics distinguish this device type from others and enable device fingerprinting.
              </p>
            </div>

            {/* Core Device Identification */}
            <div className="border rounded-lg p-4 bg-card">
              <h4 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">Core Identification</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="border-l-2 border-primary pl-3">
                  <div className="text-xs text-muted-foreground mb-1">Device Type</div>
                  <Badge className="font-mono">{device.deviceType}</Badge>
                </div>
                <div className="border-l-2 border-primary pl-3">
                  <div className="text-xs text-muted-foreground mb-1">Platform</div>
                  <div className="font-mono text-sm">{device.platform || 'Unknown'}</div>
                </div>
                <div className="border-l-2 border-primary pl-3">
                  <div className="text-xs text-muted-foreground mb-1">OS Version</div>
                  <div className="font-mono text-sm">{extractOsVersion(device.userAgent) || 'Unknown'}</div>
                </div>
                <div className="border-l-2 border-primary pl-3">
                  <div className="text-xs text-muted-foreground mb-1">Camera Count</div>
                  <div className="font-mono text-sm">
                    {device.cameraCount !== null && device.cameraCount !== undefined ? 
                      `${device.cameraCount} camera${device.cameraCount !== 1 ? 's' : ''}` : 
                      'Unknown'}
                  </div>
                </div>
              </div>
            </div>

            {/* Camera Hardware Fingerprint */}
            {device.cameraCapabilities && (
              <div className="border rounded-lg p-4 bg-card">
                <h4 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">Camera Hardware Fingerprint</h4>
                <div className="space-y-3">
                  {(() => {
                    const caps = device.cameraCapabilities as any;
                    return (
                      <div className="grid grid-cols-2 gap-4">
                        {caps.width && (
                          <div className="border-l-2 border-blue-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Resolution Width</div>
                            <div className="font-mono text-sm">
                              {caps.width.min} - {caps.width.max} px
                            </div>
                          </div>
                        )}
                        {caps.height && (
                          <div className="border-l-2 border-blue-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Resolution Height</div>
                            <div className="font-mono text-sm">
                              {caps.height.min} - {caps.height.max} px
                            </div>
                          </div>
                        )}
                        {caps.frameRate && (
                          <div className="border-l-2 border-blue-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Frame Rate</div>
                            <div className="font-mono text-sm">
                              {caps.frameRate.min} - {caps.frameRate.max} fps
                            </div>
                          </div>
                        )}
                        {caps.aspectRatio && (
                          <div className="border-l-2 border-blue-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Aspect Ratio</div>
                            <div className="font-mono text-sm">
                              {caps.aspectRatio.min?.toFixed(2)} - {caps.aspectRatio.max?.toFixed(2)}
                            </div>
                          </div>
                        )}
                        {caps.facingMode && (
                          <div className="border-l-2 border-blue-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Facing Mode</div>
                            <div className="font-mono text-sm">
                              {Array.isArray(caps.facingMode) ? caps.facingMode.join(', ') : caps.facingMode}
                            </div>
                          </div>
                        )}
                        {caps.focusMode && (
                          <div className="border-l-2 border-blue-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Focus Modes</div>
                            <div className="font-mono text-sm">
                              {Array.isArray(caps.focusMode) ? caps.focusMode.join(', ') : caps.focusMode}
                            </div>
                          </div>
                        )}
                        {caps.torch !== undefined && (
                          <div className="border-l-2 border-blue-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Torch/Flash</div>
                            <Badge variant={caps.torch ? 'default' : 'secondary'}>
                              {caps.torch ? 'Available' : 'Not Available'}
                            </Badge>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Device Type Fingerprint (if available) */}
            {device.deviceTypeFingerprint && (
              <div className="border rounded-lg p-4 bg-card">
                <h4 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">Additional Hardware Fingerprint</h4>
                <div className="space-y-2">
                  {(() => {
                    const fingerprint = device.deviceTypeFingerprint as any;
                    return (
                      <div className="grid grid-cols-2 gap-4">
                        {fingerprint.cpuCores && (
                          <div className="border-l-2 border-green-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">CPU Cores</div>
                            <div className="font-mono text-sm">{fingerprint.cpuCores} cores</div>
                          </div>
                        )}
                        {fingerprint.ramGB && (
                          <div className="border-l-2 border-green-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">RAM</div>
                            <div className="font-mono text-sm">{fingerprint.ramGB} GB</div>
                          </div>
                        )}
                        {fingerprint.maxTouchPoints !== undefined && (
                          <div className="border-l-2 border-green-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Touch Points</div>
                            <div className="font-mono text-sm">
                              {fingerprint.maxTouchPoints} {fingerprint.maxTouchPoints === 0 ? '(Desktop)' : '(Mobile/Tablet)'}
                            </div>
                          </div>
                        )}
                        {fingerprint.screenResolution && (
                          <div className="border-l-2 border-green-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Screen Resolution</div>
                            <div className="font-mono text-sm">{fingerprint.screenResolution}</div>
                          </div>
                        )}
                        {fingerprint.webglRenderer && (
                          <div className="border-l-2 border-green-500 pl-3 col-span-2">
                            <div className="text-xs text-muted-foreground mb-1">GPU Renderer</div>
                            <div className="font-mono text-sm">{fingerprint.webglRenderer}</div>
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {/* Fingerprint Summary */}
            <div className="border rounded-lg p-4 bg-muted/50">
              <h4 className="font-semibold mb-2 text-sm">Fingerprint Summary</h4>
              <p className="text-xs text-muted-foreground">
                This device type can be uniquely identified by the combination of:
              </p>
              <ul className="text-xs text-muted-foreground mt-2 space-y-1 list-disc list-inside">
                <li>Operating System: <span className="font-mono">{device.deviceType} {extractOsVersion(device.userAgent)}</span></li>
                <li>Platform: <span className="font-mono">{device.platform || 'Unknown'}</span></li>
                {device.cameraCount && (
                  <li>Camera Count: <span className="font-mono">{device.cameraCount}</span></li>
                )}
                {device.cameraCapabilities && (
                  <li>Camera Resolution: <span className="font-mono">
                    {(device.cameraCapabilities as any).width?.max}x{(device.cameraCapabilities as any).height?.max}
                  </span></li>
                )}
                <li>User Agent Hash: <span className="font-mono">{device.userAgent.substring(0, 50)}...</span></li>
              </ul>
              <p className="text-xs text-muted-foreground mt-3 italic">
                These combined attributes create a unique signature that distinguishes this device type from all others in the system.
              </p>
            </div>
          </TabsContent>
          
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

function ViewScanDialog({ scan, onNavigateToTab }: { scan: any; onNavigateToTab: (tab: string) => void }) {
  const [open, setOpen] = useState(false);
  
  // Fetch full scan details when dialog opens
  const { data: fullScan, isLoading } = useQuery<Scan>({
    queryKey: ['/api/scans', scan.scanId],
    enabled: open, // Only fetch when dialog is open
  });
  
  // Use full scan data if available, otherwise fall back to list data
  const displayScan = fullScan || scan;
  
  const handleNavigateToDeviceType = () => {
    setOpen(false);
    onNavigateToTab('device-types');
  };
  
  const handleNavigateToIndividualDevice = () => {
    setOpen(false);
    onNavigateToTab('individual-devices');
  };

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
          <DialogTitle>Scan Details {isLoading && <span className="text-xs text-muted-foreground">(Loading...)</span>}</DialogTitle>
          <DialogDescription>
            Scan ID: {displayScan.id} • {new Date(displayScan.timestamp).toLocaleString()}
          </DialogDescription>
        </DialogHeader>
        <Tabs defaultValue="journey" className="w-full">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="journey">Transaction Journey</TabsTrigger>
            <TabsTrigger value="fields">Parsed Fields</TabsTrigger>
            <TabsTrigger value="raw">Raw Data</TabsTrigger>
            <TabsTrigger value="image">Image</TabsTrigger>
            <TabsTrigger value="telemetry">Telemetry</TabsTrigger>
            <TabsTrigger value="fraud">Fraud Detection</TabsTrigger>
          </TabsList>
          
          <TabsContent value="journey" className="space-y-4">
            {/* Transaction Overview */}
            <div>
              <h4 className="font-semibold mb-3 text-base">Transaction Overview</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Transaction ID</div>
                  <div className="font-mono text-sm break-all">{displayScan.scanId}</div>
                </div>
                <div className="border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Use Case</div>
                  <Badge variant="secondary" className="text-sm">
                    {displayScan.useCase === 'pdf417' ? 'PDF417 Driver License' : 
                     displayScan.useCase === 'pdf417-instant' ? 'PDF417 Instant Capture' :
                     displayScan.useCase === 'ocr-id' ? 'ID Card Front (OCR)' : 
                     displayScan.useCase === 'ocr-card' ? 'Payment Card (OCR)' : 
                     displayScan.useCase || 'Unknown'}
                  </Badge>
                </div>
                <div className="border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Status</div>
                  <Badge 
                    variant={
                      displayScan.status === 'completed' ? 'default' : 
                      displayScan.status === 'failed' ? 'destructive' : 
                      displayScan.status === 'cancelled' ? 'secondary' : 
                      'outline'
                    }
                    className="text-sm"
                  >
                    {displayScan.status === 'completed' && '✓ '}
                    {displayScan.status === 'failed' && '✗ '}
                    {displayScan.status === 'cancelled' && '⊗ '}
                    {displayScan.status?.toUpperCase() || 'UNKNOWN'}
                  </Badge>
                </div>
                <div className="border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Success</div>
                  <Badge variant={(displayScan.status === 'completed' && displayScan.isSuccessful) ? 'default' : 'destructive'} className="text-sm">
                    {(displayScan.status === 'completed' && displayScan.isSuccessful) ? '✓ Successful' : '✗ Unsuccessful'}
                  </Badge>
                </div>
              </div>
            </div>

            {/* Device Information */}
            <div>
              <h4 className="font-semibold mb-3 text-base">Device Information</h4>
              <div className="grid grid-cols-2 gap-4">
                <div className="border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-2">Device Type</div>
                  {scan.deviceTypeId ? (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">#{scan.deviceTypeId}</Badge>
                        {scan.deviceType && (
                          <span className="text-sm">{scan.deviceType}</span>
                        )}
                      </div>
                      <Button 
                        size="sm" 
                        variant="secondary" 
                        onClick={handleNavigateToDeviceType}
                        data-testid="button-navigate-device-type"
                      >
                        <Database className="w-3 h-3 mr-1" />
                        View Device Type
                      </Button>
                    </div>
                  ) : (
                    <span className="text-muted-foreground text-sm">Not tracked</span>
                  )}
                </div>
                <div className="border rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-2">Individual Device</div>
                  {scan.individualDeviceId ? (
                    <div className="space-y-2">
                      <Badge variant="secondary">ID #{scan.individualDeviceId}</Badge>
                      <Button 
                        size="sm" 
                        variant="secondary" 
                        onClick={handleNavigateToIndividualDevice}
                        data-testid="button-navigate-individual-device"
                      >
                        <Fingerprint className="w-3 h-3 mr-1" />
                        View Individual Device
                      </Button>
                    </div>
                  ) : (
                    <span className="text-muted-foreground text-sm">Not tracked</span>
                  )}
                </div>
              </div>
            </div>

            {/* Timeline */}
            <div>
              <h4 className="font-semibold mb-3 text-base">Transaction Timeline</h4>
              <div className="space-y-2">
                <div className="flex items-start gap-3 border-l-2 border-primary pl-4 py-2">
                  <div className="flex-shrink-0 w-2 h-2 bg-primary rounded-full mt-1.5"></div>
                  <div className="flex-1">
                    <div className="font-medium text-sm">Transaction Initiated</div>
                    <div className="text-xs text-muted-foreground">
                      {new Date(displayScan.timestamp).toLocaleString()} • 
                      Camera access requested, telemetry collection started
                    </div>
                  </div>
                </div>

                {displayScan.imageUrl && (
                  <div className="flex items-start gap-3 border-l-2 border-primary pl-4 py-2">
                    <div className="flex-shrink-0 w-2 h-2 bg-primary rounded-full mt-1.5"></div>
                    <div className="flex-1">
                      <div className="font-medium text-sm">Image Captured</div>
                      <div className="text-xs text-muted-foreground">
                        {displayScan.autofocusDuration ? `After ${(displayScan.autofocusDuration / 1000).toFixed(1)}s autofocus delay` : 'Image captured'} • 
                        {displayScan.captureResolutionWidth && displayScan.captureResolutionHeight ? ` ${displayScan.captureResolutionWidth}x${displayScan.captureResolutionHeight}` : ''}
                        {displayScan.retryAttempts ? ` (Attempt ${displayScan.retryAttempts})` : ''}
                      </div>
                    </div>
                  </div>
                )}

                {displayScan.status === 'completed' && (
                  <div className="flex items-start gap-3 border-l-2 border-green-500 pl-4 py-2">
                    <div className="flex-shrink-0 w-2 h-2 bg-green-500 rounded-full mt-1.5"></div>
                    <div className="flex-1">
                      <div className="font-medium text-sm text-green-700 dark:text-green-400">Transaction Completed</div>
                      <div className="text-xs text-muted-foreground">
                        Data processed and saved successfully
                        {displayScan.totalDuration && ` • Total: ${(displayScan.totalDuration / 1000).toFixed(1)}s`}
                      </div>
                    </div>
                  </div>
                )}

                {displayScan.status === 'failed' && (
                  <div className="flex items-start gap-3 border-l-2 border-red-500 pl-4 py-2">
                    <div className="flex-shrink-0 w-2 h-2 bg-red-500 rounded-full mt-1.5"></div>
                    <div className="flex-1">
                      <div className="font-medium text-sm text-red-700 dark:text-red-400">Transaction Failed</div>
                      <div className="text-xs text-muted-foreground">
                        {displayScan.errorMessage || 'Processing failed'}
                        {displayScan.totalDuration && ` • After ${(displayScan.totalDuration / 1000).toFixed(1)}s`}
                      </div>
                    </div>
                  </div>
                )}

                {displayScan.status === 'cancelled' && (
                  <div className="flex items-start gap-3 border-l-2 border-yellow-500 pl-4 py-2">
                    <div className="flex-shrink-0 w-2 h-2 bg-yellow-500 rounded-full mt-1.5"></div>
                    <div className="flex-1">
                      <div className="font-medium text-sm text-yellow-700 dark:text-yellow-400">Transaction Cancelled</div>
                      <div className="text-xs text-muted-foreground">
                        {displayScan.errorMessage || 'User cancelled or session aborted'}
                        {displayScan.totalDuration && ` • After ${(displayScan.totalDuration / 1000).toFixed(1)}s`}
                      </div>
                    </div>
                  </div>
                )}

                {displayScan.status === 'initiated' && (
                  <div className="flex items-start gap-3 border-l-2 border-blue-500 pl-4 py-2">
                    <div className="flex-shrink-0 w-2 h-2 bg-blue-500 rounded-full mt-1.5 animate-pulse"></div>
                    <div className="flex-1">
                      <div className="font-medium text-sm text-blue-700 dark:text-blue-400">Transaction In Progress</div>
                      <div className="text-xs text-muted-foreground">
                        Awaiting completion or cancellation
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Performance Metrics */}
            {(displayScan.autofocusDuration || displayScan.totalDuration || displayScan.retryAttempts) && (
              <div>
                <h4 className="font-semibold mb-3 text-base">Performance Metrics</h4>
                <div className="grid grid-cols-3 gap-3">
                  {displayScan.autofocusDuration && (
                    <div className="border rounded-lg p-3">
                      <div className="text-xs text-muted-foreground mb-1">Autofocus Duration</div>
                      <div className="font-mono text-lg font-semibold">
                        {(displayScan.autofocusDuration / 1000).toFixed(1)}s
                      </div>
                    </div>
                  )}
                  {displayScan.totalDuration && (
                    <div className="border rounded-lg p-3">
                      <div className="text-xs text-muted-foreground mb-1">Total Duration</div>
                      <div className="font-mono text-lg font-semibold">
                        {(displayScan.totalDuration / 1000).toFixed(1)}s
                      </div>
                    </div>
                  )}
                  {displayScan.retryAttempts !== null && displayScan.retryAttempts !== undefined && (
                    <div className="border rounded-lg p-3">
                      <div className="text-xs text-muted-foreground mb-1">Retry Attempts</div>
                      <div className="font-mono text-lg font-semibold">
                        {displayScan.retryAttempts}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Error Details */}
            {displayScan.errorMessage && (
              <div>
                <h4 className="font-semibold mb-3 text-base text-red-700 dark:text-red-400">Error Details</h4>
                <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 rounded-lg p-4">
                  <pre className="text-xs whitespace-pre-wrap break-all text-red-900 dark:text-red-200">
                    {displayScan.errorMessage}
                  </pre>
                </div>
              </div>
            )}

            {/* Data Collection Summary */}
            <div>
              <h4 className="font-semibold mb-3 text-base">Data Collection Summary</h4>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="flex items-center gap-2">
                  {displayScan.imageUrl ? (
                    <span className="text-green-600 dark:text-green-400">✓ Image captured</span>
                  ) : (
                    <span className="text-muted-foreground">✗ No image</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {displayScan.parsedFields ? (
                    <span className="text-green-600 dark:text-green-400">✓ Fields parsed</span>
                  ) : (
                    <span className="text-muted-foreground">✗ No parsed fields</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {displayScan.ocrText ? (
                    <span className="text-green-600 dark:text-green-400">✓ OCR text extracted</span>
                  ) : (
                    <span className="text-muted-foreground">✗ No OCR text</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {displayScan.cardData ? (
                    <span className="text-green-600 dark:text-green-400">✓ Card data extracted</span>
                  ) : (
                    <span className="text-muted-foreground">✗ No card data</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {displayScan.gpsLatitude && displayScan.gpsLongitude ? (
                    <span className="text-green-600 dark:text-green-400">✓ GPS location</span>
                  ) : (
                    <span className="text-muted-foreground">✗ No GPS data</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {displayScan.cameraFingerprints ? (
                    <span className="text-green-600 dark:text-green-400">✓ Camera fingerprints</span>
                  ) : (
                    <span className="text-muted-foreground">✗ No camera data</span>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>
          
          <TabsContent value="fields" className="space-y-3">
            {displayScan.parsedFields ? (
              <div className="grid grid-cols-2 gap-3">
                {Object.entries(displayScan.parsedFields).map(([key, value]) => (
                  <div key={key} className="border-b pb-2">
                    <div className="text-xs text-muted-foreground uppercase">{key}</div>
                    <div className="font-mono text-sm">{value || 'N/A'}</div>
                  </div>
                ))}
              </div>
            ) : displayScan.ocrText ? (
              <div>
                <div className="text-sm font-medium mb-2">OCR Text</div>
                <pre className="text-xs bg-muted p-3 rounded whitespace-pre-wrap">{displayScan.ocrText}</pre>
              </div>
            ) : displayScan.cardData ? (
              <div className="space-y-2">
                <div className="text-sm font-medium mb-2">Card Data</div>
                {Object.entries(displayScan.cardData).map(([key, value]) => (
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
              {displayScan.rawText || 'No raw text available'}
            </pre>
          </TabsContent>
          
          <TabsContent value="image" className="flex justify-center">
            {displayScan.imageUrl ? (
              <img 
                src={displayScan.imageUrl} 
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
                <div><strong>User Agent:</strong> {displayScan.userAgent || 'N/A'}</div>
                <div><strong>Screen:</strong> {displayScan.screenWidth && displayScan.screenHeight ? `${displayScan.screenWidth}x${displayScan.screenHeight}` : 'N/A'}</div>
                <div><strong>Platform:</strong> {displayScan.platform || 'Unknown'}</div>
                <div><strong>Pixel Ratio:</strong> {displayScan.pixelRatio || 'N/A'}</div>
                <div><strong>Language:</strong> {displayScan.language || 'N/A'}</div>
                <div><strong>Timezone:</strong> {displayScan.timezone || 'N/A'}</div>
              </div>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">Hardware Fingerprinting</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>CPU Cores:</strong> {displayScan.hardwareConcurrency || 'N/A'}</div>
                <div><strong>RAM:</strong> {displayScan.deviceMemory ? `${displayScan.deviceMemory} GB` : 'N/A'}</div>
                <div><strong>Max Touch Points:</strong> {displayScan.maxTouchPoints !== null ? `${displayScan.maxTouchPoints} ${displayScan.maxTouchPoints === 0 ? '(Desktop)' : '(Mobile/Tablet)'}` : 'N/A'}</div>
              </div>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">Screen Details</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>Available Screen:</strong> {displayScan.screenAvailWidth && displayScan.screenAvailHeight ? `${displayScan.screenAvailWidth}x${displayScan.screenAvailHeight}` : 'N/A'}</div>
                <div><strong>Color Depth:</strong> {displayScan.colorDepth ? `${displayScan.colorDepth}-bit` : 'N/A'}</div>
                <div><strong>Pixel Depth:</strong> {displayScan.pixelDepth ? `${displayScan.pixelDepth}-bit` : 'N/A'}</div>
                <div><strong>Viewport (Inner):</strong> {displayScan.viewportInnerWidth && displayScan.viewportInnerHeight ? `${displayScan.viewportInnerWidth}x${displayScan.viewportInnerHeight}` : 'N/A'}</div>
                <div><strong>Viewport (Outer):</strong> {displayScan.viewportOuterWidth && displayScan.viewportOuterHeight ? `${displayScan.viewportOuterWidth}x${displayScan.viewportOuterHeight}` : 'N/A'}</div>
              </div>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">🔥 WebGL Fingerprinting (Strongest Device ID)</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>GPU Renderer:</strong> {displayScan.webglRenderer || 'N/A'}</div>
                <div><strong>GPU Vendor:</strong> {displayScan.webglVendor || 'N/A'}</div>
                <div><strong>WebGL Version:</strong> {displayScan.webglVersion || 'N/A'}</div>
                <div><strong>Max Texture Size:</strong> {displayScan.webglMaxTextureSize ? `${displayScan.webglMaxTextureSize}px` : 'N/A'}</div>
                <div className="text-muted-foreground italic mt-1">GPU fingerprint is unique per device hardware</div>
              </div>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">⚡ Battery Status (Emulator Detection)</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>Charging:</strong> {displayScan.batteryCharging !== null ? (displayScan.batteryCharging ? 'Yes' : 'No') : 'N/A'}</div>
                <div><strong>Battery Level:</strong> {displayScan.batteryLevel ? `${(parseFloat(displayScan.batteryLevel) * 100).toFixed(0)}%` : 'N/A'}</div>
                <div><strong>Time to Full:</strong> {displayScan.batteryChargingTime ? (displayScan.batteryChargingTime === 'Infinity' ? '∞' : `${Math.floor(parseFloat(displayScan.batteryChargingTime) / 60)} min`) : 'N/A'}</div>
                <div><strong>Time Remaining:</strong> {displayScan.batteryDischargingTime ? (displayScan.batteryDischargingTime === 'Infinity' ? '∞' : `${Math.floor(parseFloat(displayScan.batteryDischargingTime) / 60)} min`) : 'N/A'}</div>
                <div className="text-muted-foreground italic mt-1">Emulators often show unrealistic battery patterns</div>
              </div>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">Storage Capabilities</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>localStorage:</strong> {displayScan.hasLocalStorage !== null ? (displayScan.hasLocalStorage ? '✓ Available' : '✗ Blocked') : 'N/A'}</div>
                <div><strong>sessionStorage:</strong> {displayScan.hasSessionStorage !== null ? (displayScan.hasSessionStorage ? '✓ Available' : '✗ Blocked') : 'N/A'}</div>
                <div><strong>IndexedDB:</strong> {displayScan.hasIndexedDB !== null ? (displayScan.hasIndexedDB ? '✓ Available' : '✗ Blocked') : 'N/A'}</div>
              </div>
            </div>
            
            {displayScan.cameraResolution && (
              <div>
                <h4 className="font-semibold mb-2">Camera</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  <div><strong>Resolution:</strong> {displayScan.cameraResolution}</div>
                  {displayScan.cameraFacing && <div><strong>Facing:</strong> {displayScan.cameraFacing}</div>}
                  {displayScan.autofocusDuration !== null && <div><strong>Autofocus Duration:</strong> {displayScan.autofocusDuration}ms</div>}
                </div>
              </div>
            )}
            
            {(displayScan.initialDeviceOrientation || displayScan.initialDeviceMotion) && (
              <div>
                <h4 className="font-semibold mb-2">Initial Motion & Orientation (Camera Start)</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {displayScan.initialDeviceOrientation && (
                    <div><strong>Initial Orientation:</strong> {JSON.stringify(displayScan.initialDeviceOrientation)}</div>
                  )}
                  {displayScan.initialDeviceMotion && (
                    <div><strong>Initial Motion:</strong> {JSON.stringify(displayScan.initialDeviceMotion)}</div>
                  )}
                </div>
              </div>
            )}
            
            {(displayScan.finalDeviceOrientation || displayScan.finalDeviceMotion || displayScan.finalAcceleration || displayScan.finalRotationRate || displayScan.isDeviceStable !== null) && (
              <div>
                <h4 className="font-semibold mb-2">Final Motion & Orientation (Capture Moment)</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {displayScan.finalDeviceOrientation && (
                    <div><strong>Final Orientation:</strong> {JSON.stringify(displayScan.finalDeviceOrientation)}</div>
                  )}
                  {displayScan.finalDeviceMotion && (
                    <div><strong>Final Motion (with gravity):</strong> {JSON.stringify(displayScan.finalDeviceMotion)}</div>
                  )}
                  {displayScan.finalAcceleration && (
                    <div><strong>Acceleration (without gravity):</strong> {JSON.stringify(displayScan.finalAcceleration)}</div>
                  )}
                  {displayScan.finalRotationRate && (
                    <div><strong>Rotation Rate (angular velocity):</strong> {JSON.stringify(displayScan.finalRotationRate)}</div>
                  )}
                  {displayScan.motionInterval && (
                    <div><strong>Sampling Interval:</strong> {displayScan.motionInterval}ms</div>
                  )}
                  {displayScan.isDeviceStable !== null && (
                    <div><strong>Device Stable:</strong> {displayScan.isDeviceStable ? 'Yes' : 'No'}</div>
                  )}
                </div>
              </div>
            )}
            
            {(displayScan.initialDeviceOrientation && displayScan.finalDeviceOrientation && displayScan.initialDeviceMotion && displayScan.finalDeviceMotion) && (() => {
              const initialOrient = displayScan.initialDeviceOrientation as any;
              const finalOrient = displayScan.finalDeviceOrientation as any;
              const initialMotion = displayScan.initialDeviceMotion as any;
              const finalMotion = displayScan.finalDeviceMotion as any;
              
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
              
              if (expectedWorkflow && !excessiveMovement && displayScan.isDeviceStable) {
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
                        {!displayScan.isDeviceStable && <li>Hand shake detected - minor instability during scan</li>}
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
            
            <div>
              <h4 className="font-semibold mb-2">GPS Location (Device Sensor)</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>City:</strong> {displayScan.gpsCity || 'N/A'}</div>
                <div><strong>State:</strong> {displayScan.gpsState || 'N/A'}</div>
                <div><strong>Zip Code:</strong> {displayScan.gpsPostalCode || 'N/A'}</div>
                <div><strong>Country:</strong> {displayScan.gpsCountry || 'N/A'}</div>
                <div><strong>Latitude:</strong> {displayScan.gpsLatitude || 'N/A'}</div>
                <div><strong>Longitude:</strong> {displayScan.gpsLongitude || 'N/A'}</div>
                <div><strong>Accuracy:</strong> {displayScan.gpsAccuracy ? `±${displayScan.gpsAccuracy} meters` : 'N/A'}</div>
                <div><strong>Altitude:</strong> {displayScan.gpsAltitude ? `${displayScan.gpsAltitude} meters` : 'N/A'}</div>
                <div><strong>Altitude Accuracy:</strong> {displayScan.gpsAltitudeAccuracy ? `±${displayScan.gpsAltitudeAccuracy} meters` : 'N/A'}</div>
                <div><strong>Heading (direction):</strong> {displayScan.gpsHeading ? `${displayScan.gpsHeading}° (0=N, 90=E, 180=S, 270=W)` : 'N/A'}</div>
                <div><strong>Speed:</strong> {displayScan.gpsSpeed ? `${parseFloat(displayScan.gpsSpeed).toFixed(2)} m/s (${(parseFloat(displayScan.gpsSpeed) * 3.6).toFixed(1)} km/h)` : 'N/A'}</div>
                {(displayScan.gpsLatitude && displayScan.gpsLongitude) && (
                  <div className="mt-2">
                    <a
                      href={`https://www.google.com/maps?q=${displayScan.gpsLatitude},${displayScan.gpsLongitude}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        e.preventDefault();
                        window.open(
                          `https://www.google.com/maps?q=${displayScan.gpsLatitude},${displayScan.gpsLongitude}`,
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
                )}
                <div className="text-muted-foreground italic mt-1">{(displayScan.gpsLatitude && displayScan.gpsLongitude) ? 'Precise location and movement data from GPS sensor' : 'Location permission denied or unavailable'}</div>
              </div>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">IP Geolocation (Network-based)</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>Client IP:</strong> {displayScan.ipAddress || 'N/A'}</div>
                <div><strong>Server IP:</strong> {displayScan.serverIp || 'N/A'} {displayScan.serverIp && displayScan.ipAddress && displayScan.serverIp !== displayScan.ipAddress ? <span className="text-yellow-600 dark:text-yellow-400">(differs from client)</span> : ''}</div>
                <div><strong>City:</strong> {displayScan.ipCity || 'N/A'}</div>
                <div><strong>Region:</strong> {displayScan.ipRegion || 'N/A'}</div>
                <div><strong>Country:</strong> {displayScan.ipCountry || 'N/A'}</div>
                <div><strong>Coordinates:</strong> {(displayScan.ipLatitude && displayScan.ipLongitude) ? `${displayScan.ipLatitude}, ${displayScan.ipLongitude}` : 'N/A'}</div>
                <div><strong>ISP:</strong> {displayScan.isp || 'N/A'}</div>
                <div className="text-muted-foreground italic mt-1">Approximate location from IP address</div>
              </div>
            </div>
            
            <div>
              <h4 className="font-semibold mb-2">Network Info</h4>
              <div className="bg-muted p-3 rounded space-y-1 text-xs">
                <div><strong>Connection Type:</strong> {displayScan.connectionType || 'N/A'}</div>
                <div><strong>Download Speed:</strong> {displayScan.connectionDownlink ? `${displayScan.connectionDownlink} Mbps` : 'N/A'}</div>
                <div><strong>Round-Trip Time (latency):</strong> {displayScan.connectionRtt !== null && displayScan.connectionRtt !== undefined ? `${displayScan.connectionRtt}ms` : 'N/A'}</div>
                <div><strong>Data Saver Mode:</strong> {displayScan.connectionSaveData !== null ? (displayScan.connectionSaveData ? 'Enabled' : 'Disabled') : 'N/A'}</div>
              </div>
            </div>
            
            {(displayScan.imageWidth || displayScan.retryAttempts !== null || displayScan.totalScanDuration) && (
              <div>
                <h4 className="font-semibold mb-2">Scan Metrics</h4>
                <div className="bg-muted p-3 rounded space-y-1 text-xs">
                  {(displayScan.imageWidth && displayScan.imageHeight) && (
                    <div><strong>Image Dimensions:</strong> {displayScan.imageWidth}x{displayScan.imageHeight}</div>
                  )}
                  {displayScan.imageFileSize && (
                    <div><strong>Image Size:</strong> {(displayScan.imageFileSize / 1024).toFixed(1)} KB</div>
                  )}
                  {displayScan.retryAttempts !== null && (
                    <div><strong>Retry Attempts:</strong> {displayScan.retryAttempts}</div>
                  )}
                  {displayScan.totalScanDuration && (
                    <div><strong>Total Duration:</strong> {(displayScan.totalScanDuration / 1000).toFixed(1)}s</div>
                  )}
                </div>
              </div>
            )}
          </TabsContent>
          
          <TabsContent value="fraud" className="space-y-4">
            {(() => {
              const { data: fraudAnalysis, isLoading: fraudLoading } = useQuery<FraudAnalysis>({
                queryKey: ['/api/fraud-analysis', displayScan.scanId],
                enabled: open,
              });

              if (fraudLoading) {
                return (
                  <div className="text-center py-8 text-muted-foreground">
                    Analyzing scan for fraud patterns...
                  </div>
                );
              }

              if (!fraudAnalysis) {
                return (
                  <div className="text-center py-8 text-muted-foreground">
                    No fraud analysis available
                  </div>
                );
              }

              return (
                <>
                  <div>
                    <h4 className="font-semibold mb-2">Device Information</h4>
                    <div className="bg-muted p-3 rounded-md space-y-2">
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div>
                          <span className="text-muted-foreground">Manufacturer:</span>
                          <span className="ml-2 font-medium">{fraudAnalysis.deviceInfo.manufacturer}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Model:</span>
                          <span className="ml-2 font-medium">{fraudAnalysis.deviceInfo.model}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">OS:</span>
                          <span className="ml-2 font-medium">{fraudAnalysis.deviceInfo.osVersion}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Browser:</span>
                          <span className="ml-2 font-medium">{fraudAnalysis.deviceInfo.browserName} {fraudAnalysis.deviceInfo.browserVersion}</span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Form Factor:</span>
                          <span className="ml-2 font-medium capitalize">{fraudAnalysis.deviceInfo.formFactor}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-semibold mb-2">Risk Assessment</h4>
                    <div className="bg-muted p-4 rounded-md">
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-lg font-semibold">Risk Score:</span>
                        <div className="flex items-center gap-3">
                          <Badge 
                            variant={
                              fraudAnalysis.riskScore >= 75 ? 'destructive' : 
                              fraudAnalysis.riskScore >= 50 ? 'default' : 
                              fraudAnalysis.riskScore >= 25 ? 'secondary' : 
                              'outline'
                            }
                            className="text-lg px-4 py-1"
                          >
                            {fraudAnalysis.riskScore}/100
                          </Badge>
                          {fraudAnalysis.isHighRisk && (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="w-3 h-3" />
                              High Risk
                            </Badge>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {fraudAnalysis.isHighRisk 
                          ? 'This scan has been flagged as high risk and requires review.' 
                          : 'This scan appears to be within normal parameters.'}
                      </p>
                    </div>
                  </div>

                  {fraudAnalysis.flags.length > 0 ? (
                    <div>
                      <h4 className="font-semibold mb-2">Anomaly Flags ({fraudAnalysis.flags.length})</h4>
                      <div className="space-y-3">
                        {fraudAnalysis.flags.map((flag, idx) => (
                          <div key={idx} className="p-3 border rounded-md">
                            <div className="flex items-center gap-2 mb-1">
                              <Badge variant={
                                flag.severity === 'critical' ? 'destructive' :
                                flag.severity === 'high' ? 'default' :
                                flag.severity === 'medium' ? 'secondary' :
                                'outline'
                              }>
                                {flag.severity.toUpperCase()}
                              </Badge>
                              <span className="font-medium">{flag.type.replace(/_/g, ' ').toUpperCase()}</span>
                            </div>
                            <p className="text-sm text-muted-foreground mb-2">{flag.description}</p>
                            {flag.details && (
                              <details className="mt-2">
                                <summary className="text-xs text-muted-foreground cursor-pointer hover:underline">
                                  View technical details
                                </summary>
                                <pre className="mt-2 text-xs bg-muted p-2 rounded overflow-x-auto">
                                  {JSON.stringify(flag.details, null, 2)}
                                </pre>
                              </details>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-900 rounded-md p-4">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-5 h-5 text-green-600 dark:text-green-400" />
                        <span className="font-medium text-green-900 dark:text-green-100">
                          No anomalies detected
                        </span>
                      </div>
                      <p className="text-sm text-green-700 dark:text-green-300 mt-1">
                        This scan passed all fraud detection checks.
                      </p>
                    </div>
                  )}

                  <div>
                    <h4 className="font-semibold mb-2">Device Fingerprint</h4>
                    <code className="text-xs bg-muted p-3 rounded block overflow-x-auto">
                      {fraudAnalysis.deviceFingerprint}
                    </code>
                    <p className="text-xs text-muted-foreground mt-2">
                      Unique identifier based on hardware and software characteristics
                    </p>
                  </div>
                </>
              );
            })()}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
}

interface FraudFlag {
  type: 'emulator' | 'gps_mismatch' | 'hardware_inconsistent' | 'motion_anomaly' | 'user_agent_spoof' | 'camera_mismatch';
  severity: 'low' | 'medium' | 'high' | 'critical';
  description: string;
  details?: Record<string, any>;
}

interface FraudDeviceInfo {
  manufacturer: string;
  model: string;
  osVersion: string;
  browserName: string;
  browserVersion: string;
  formFactor: 'mobile' | 'tablet' | 'desktop' | 'unknown';
}

interface FraudAnalysis {
  scanId: string;
  timestamp: string | null;
  riskScore: number;
  flags: FraudFlag[];
  deviceFingerprint: string;
  isHighRisk: boolean;
  deviceInfo: FraudDeviceInfo;
}

interface FraudAnalysisResponse {
  analyses: FraudAnalysis[];
  summary: {
    totalScans: number;
    highRiskScans: number;
    totalFlags: number;
    averageRiskScore: number;
  };
}

// Platform Device Types Dialog Component
function PlatformDeviceTypesDialog({ platformName, platformDisplayName }: { platformName: string; platformDisplayName: string }) {
  const [open, setOpen] = useState(false);
  
  const { data: deviceTypesData, isLoading } = useQuery<{ deviceTypes: DeviceInfo[]; count: number }>({
    queryKey: ['/api/platforms', platformName, 'device-types'],
    queryFn: async () => {
      const response = await fetch(`/api/platforms/${platformName}/device-types`);
      if (!response.ok) throw new Error('Failed to fetch device types');
      return response.json();
    },
    enabled: open,
  });
  
  const deviceTypes = deviceTypesData?.deviceTypes || [];
  
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" data-testid={`button-view-device-types-${platformName}`}>
          <List className="w-4 h-4 mr-1" />
          Device Types
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {getDeviceIcon(platformName)}
            {platformDisplayName} - Device Types ({deviceTypes.length})
          </DialogTitle>
          <DialogDescription>
            Tracked device types for this platform with make, model, OS version, and browser information
          </DialogDescription>
        </DialogHeader>
        
        {isLoading ? (
          <div className="text-center py-8 text-muted-foreground">
            Loading device types...
          </div>
        ) : deviceTypes.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            No device types found for this platform
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Make</TableHead>
                  <TableHead>Technical Model</TableHead>
                  <TableHead>Common Name</TableHead>
                  <TableHead>Platform</TableHead>
                  <TableHead>OS Version</TableHead>
                  <TableHead>Browser</TableHead>
                  <TableHead>Browser Version</TableHead>
                  <TableHead>Cameras</TableHead>
                  <TableHead>Last Seen</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {deviceTypes.map((deviceType) => (
                  <TableRow key={deviceType.id} data-testid={`device-type-row-${deviceType.id}`}>
                    <TableCell className="font-medium">
                      {deviceType.make || <span className="text-muted-foreground">Unknown</span>}
                    </TableCell>
                    <TableCell>
                      <div className="font-mono text-xs text-muted-foreground">
                        {deviceType.model || <span className="text-muted-foreground">Unknown</span>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">
                        {deviceType.commonName || <span className="text-muted-foreground italic">Not set</span>}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {deviceType.platform || deviceType.deviceType}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {deviceType.osVersion ? (
                        <Badge variant="outline" className="font-mono text-xs">
                          {deviceType.osVersion}
                        </Badge>
                      ) : (
                        <span className="text-muted-foreground text-xs">Not specified</span>
                      )}
                    </TableCell>
                    <TableCell>
                      {deviceType.browserName || <span className="text-muted-foreground">Unknown</span>}
                    </TableCell>
                    <TableCell>
                      {deviceType.browserVersion ? (
                        <code className="text-xs text-muted-foreground">{deviceType.browserVersion}</code>
                      ) : (
                        <span className="text-muted-foreground text-xs">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">{deviceType.cameraCount}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(deviceType.lastSeen).toLocaleDateString()}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function Admin() {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedIndividualDevice, setSelectedIndividualDevice] = useState<any | null>(null);
  const [individualDeviceDetailOpen, setIndividualDeviceDetailOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("individual-devices");
  const [isLoadingAction, setIsLoadingAction] = useState(false);
  const { toast } = useToast();

  const deleteIndividualDeviceMutation = useMutation({
    mutationFn: async (deviceId: number) => {
      return await apiRequest('DELETE', `/api/individual-devices/${deviceId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/individual-devices'] });
      toast({
        title: "Device deleted",
        description: "The individual device has been removed successfully.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Delete failed",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const { data: deviceData, isLoading: devicesLoading } = useQuery<{ devices: DeviceInfo[]; count: number }>({
    queryKey: ['/api/devices'],
  });

  const { data: individualDevicesData, isLoading: individualDevicesLoading } = useQuery<{ devices: any[]; count: number }>({
    queryKey: ['/api/individual-devices'],
  });

  const { data: scanData, isLoading: scansLoading } = useQuery<{ scans: Scan[]; limit: number; offset: number }>({
    queryKey: ['/api/scans'],
  });

  const { data: fraudData, isLoading: fraudLoading } = useQuery<FraudAnalysisResponse>({
    queryKey: ['/api/fraud-analysis'],
  });

  const { data: platformsData, isLoading: platformsLoading } = useQuery<{ platforms: Platform[]; count: number }>({
    queryKey: ['/api/platforms'],
  });
  
  const { data: deviceConfigsData, isLoading: deviceConfigsLoading } = useQuery<{ configurations: DeviceConfiguration[]; count: number }>({
    queryKey: ['/api/device-configurations'],
  });

  const devices = deviceData?.devices || [];
  const scans = scanData?.scans || [];
  const fraudAnalyses = fraudData?.analyses || [];
  const fraudSummary = fraudData?.summary;
  const platforms = platformsData?.platforms || [];
  const deviceConfigurations = deviceConfigsData?.configurations || [];
  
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

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="mb-6">
            <TabsTrigger value="individual-devices" className="gap-2">
              <Fingerprint className="w-4 h-4" />
              Individual Devices
            </TabsTrigger>
            <TabsTrigger value="device-types" className="gap-2">
              <Database className="w-4 h-4" />
              Device Types
            </TabsTrigger>
            <TabsTrigger value="platforms" className="gap-2">
              <Camera className="w-4 h-4" />
              Platforms
            </TabsTrigger>
            <TabsTrigger value="scans" className="gap-2">
              <History className="w-4 h-4" />
              Scan History
            </TabsTrigger>
            <TabsTrigger value="fraud" className="gap-2">
              <Shield className="w-4 h-4" />
              Fraud Detection
            </TabsTrigger>
            <TabsTrigger value="device-configs" className="gap-2">
              <Database className="w-4 h-4" />
              Device Configurations
            </TabsTrigger>
            <TabsTrigger value="testing" className="gap-2" data-testid="tab-testing">
              <FileText className="w-4 h-4" />
              Testing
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
                          <TableHead>Device</TableHead>
                          <TableHead>Device Type</TableHead>
                          <TableHead>Individual Device</TableHead>
                          <TableHead>Attempts</TableHead>
                          <TableHead>Duration</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {scans.map((scan: any) => (
                          <TableRow key={scan.id} data-testid={`row-scan-${scan.id}`}>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                <code className="text-xs font-mono text-muted-foreground">
                                  {scan.scanId}
                                </code>
                                <span className="text-sm">
                                  {new Date(scan.timestamp).toLocaleString()}
                                </span>
                              </div>
                            </TableCell>
                            <TableCell>
                              {scan.useCase === 'pdf417' ? (
                                <Badge variant="default">PDF417 Barcode</Badge>
                              ) : scan.useCase === 'pdf417-2' ? (
                                <Badge variant="default">PDF417-2 (Instant)</Badge>
                              ) : scan.useCase === 'ocr-id' ? (
                                <Badge variant="secondary">OCR ID Card</Badge>
                              ) : scan.useCase === 'ocr-card' ? (
                                <Badge>OCR Payment Card</Badge>
                              ) : (
                                <Badge variant="outline">Unknown</Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                {scan.platform ? (
                                  <Badge variant="outline" className="font-mono text-xs" data-testid={`badge-platform-${scan.id}`}>
                                    {scan.platform}
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                                {scan.userAgent && (
                                  <span className="text-xs text-muted-foreground" data-testid={`text-os-version-${scan.id}`}>
                                    {extractOsVersion(scan.userAgent)}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                {scan.deviceTypeId ? (
                                  <Badge variant="outline" data-testid={`badge-device-type-id-${scan.id}`}>
                                    #{scan.deviceTypeId}
                                  </Badge>
                                ) : (
                                  <span className="text-muted-foreground">—</span>
                                )}
                                {scan.deviceType && (
                                  <span className="text-xs text-muted-foreground">
                                    {scan.deviceType}
                                  </span>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              {scan.individualDeviceId ? (
                                <Badge variant="secondary" data-testid={`badge-individual-device-id-${scan.id}`}>
                                  ID #{scan.individualDeviceId}
                                </Badge>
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
                              <ViewScanDialog scan={scan} onNavigateToTab={setActiveTab} />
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

          <TabsContent value="device-types" className="space-y-6">
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Device Types</CardDescription>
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
            <CardTitle>Tracked Device Types ({filteredDevices.length})</CardTitle>
            <CardDescription>
              Device types grouped by hardware and software configuration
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
                      <TableHead>ID</TableHead>
                      <TableHead>Device Type</TableHead>
                      <TableHead>Browser</TableHead>
                      <TableHead>Platform</TableHead>
                      <TableHead>OS Version</TableHead>
                      <TableHead>Cameras</TableHead>
                      <TableHead>Access Count</TableHead>
                      <TableHead>Last Seen</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDevices.map((device) => (
                      <TableRow key={device.id} data-testid={`row-device-${device.id}`}>
                        <TableCell>
                          <Badge variant="outline" data-testid={`badge-device-id-${device.id}`}>
                            {device.id}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className={`p-1.5 rounded ${getDeviceTypeColor(device.deviceType)}`}>
                              {getDeviceIcon(device.deviceType)}
                            </div>
                            <span className="font-medium">{device.deviceType}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="space-y-1">
                            <div className="font-medium">{device.browserName || <span className="text-muted-foreground">Unknown</span>}</div>
                            {device.browserVersion && (
                              <Badge variant="outline" className="text-xs font-mono">
                                {device.browserVersion}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {device.platform || "Unknown"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm font-mono" data-testid={`text-os-version-${device.id}`}>
                            {extractOsVersion(device.userAgent)}
                          </span>
                        </TableCell>
                        <TableCell>
                          {device.cameraCount !== null && device.cameraCount !== undefined ? (
                            <Badge variant="outline" data-testid={`badge-camera-count-${device.id}`}>
                              {device.cameraCount} {device.cameraCount === 1 ? 'camera' : 'cameras'}
                            </Badge>
                          ) : (
                            <span className="text-sm text-muted-foreground italic">Unknown</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" data-testid={`badge-count-${device.id}`}>
                            {device.accessCount} {device.accessCount === 1 ? 'access' : 'accesses'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">
                            {new Date(device.lastSeen).toLocaleDateString()}
                          </span>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <ViewDeviceDialog device={device} />
                            <EditInstructionsDialog device={device} />
                            <DeleteDeviceTypeButton device={device} />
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

          <TabsContent value="individual-devices" className="space-y-6">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Individual Devices ({individualDevicesData?.count || 0})</CardTitle>
                    <CardDescription>
                      Unique physical devices tracked by camera fingerprints and device identifiers
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={async () => {
                      try {
                        setIsLoadingAction(true);
                        const res = await apiRequest('POST', '/api/individual-devices/repair-orphaned');
                        const data = await res.json();
                        
                        if (data.success) {
                          toast({
                            title: "Repair Complete",
                            description: data.message || `Created ${data.results.deviceTypesCreated} device types and linked ${data.results.devicesLinked} devices`,
                          });
                          queryClient.invalidateQueries({ queryKey: ['/api/individual-devices'] });
                          queryClient.invalidateQueries({ queryKey: ['/api/device-types'] });
                        } else {
                          toast({
                            title: "Repair Failed",
                            description: data.error || "Unknown error occurred",
                            variant: "destructive",
                          });
                        }
                      } catch (error) {
                        toast({
                          title: "Error",
                          description: error instanceof Error ? error.message : "Failed to repair orphaned devices",
                          variant: "destructive",
                        });
                      } finally {
                        setIsLoadingAction(false);
                      }
                    }}
                    disabled={isLoadingAction}
                    data-testid="button-repair-orphaned-devices"
                  >
                    <Wrench className="w-4 h-4 mr-2" />
                    {isLoadingAction ? "Repairing..." : "Repair Orphaned Devices"}
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {individualDevicesLoading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading individual devices...
                  </div>
                ) : !individualDevicesData || individualDevicesData.devices.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No individual devices tracked yet. Individual devices will be created when scans include camera fingerprints.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>ID</TableHead>
                          <TableHead>Device Type</TableHead>
                          <TableHead>Browser</TableHead>
                          <TableHead>Platform</TableHead>
                          <TableHead>OS Version</TableHead>
                          <TableHead>Cameras</TableHead>
                          <TableHead>Last IP Address</TableHead>
                          <TableHead>Last Seen</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {individualDevicesData.devices.map((device: any) => (
                          <TableRow key={device.id} data-testid={`row-individual-device-${device.id}`}>
                            <TableCell>
                              <Badge variant="outline" data-testid={`badge-individual-device-id-${device.id}`}>
                                {device.id}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className={`p-1.5 rounded ${getDeviceTypeColor(device.deviceType)}`}>
                                  {getDeviceIcon(device.deviceType)}
                                </div>
                                <span className="font-medium">{device.deviceType || 'Unknown'}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <div className="font-medium">{device.browserName || <span className="text-muted-foreground">Unknown</span>}</div>
                                {device.browserVersion && (
                                  <Badge variant="outline" className="text-xs font-mono">
                                    {device.browserVersion}
                                  </Badge>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm text-muted-foreground">
                                {device.platform || "Unknown"}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm font-mono" data-testid={`text-os-version-${device.id}`}>
                                {device.osVersion || extractOsVersion(device.userAgent)}
                              </span>
                            </TableCell>
                            <TableCell>
                              {device.cameraCount !== null && device.cameraCount !== undefined ? (
                                <Badge variant="outline" data-testid={`badge-camera-count-${device.id}`}>
                                  {device.cameraCount} {device.cameraCount === 1 ? 'camera' : 'cameras'}
                                </Badge>
                              ) : (
                                <span className="text-sm text-muted-foreground italic">Unknown</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="flex flex-col gap-1">
                                <Badge variant="default" data-testid={`badge-ip-address-${device.id}`}>
                                  {device.currentIpAddress || 'Unknown'}
                                </Badge>
                                {device.ipCity || device.ipRegion ? (
                                  <span className="text-xs text-muted-foreground" data-testid={`text-ip-location-${device.id}`}>
                                    {device.ipCity && device.ipRegion 
                                      ? `${device.ipCity}, ${device.ipRegion}`
                                      : device.ipCity || device.ipRegion}
                                  </span>
                                ) : null}
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm">
                                {new Date(device.lastSeen).toLocaleDateString()}
                              </span>
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setSelectedIndividualDevice(device);
                                    setIndividualDeviceDetailOpen(true);
                                  }}
                                  data-testid={`button-view-individual-device-${device.id}`}
                                >
                                  <Eye className="w-4 h-4 mr-2" />
                                  View Details
                                </Button>
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      data-testid={`button-delete-individual-device-${device.id}`}
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Delete Individual Device</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        Are you sure you want to delete this individual device (ID: {device.id})?
                                        This action cannot be undone and will permanently remove the device record.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel data-testid="button-cancel-delete">Cancel</AlertDialogCancel>
                                      <AlertDialogAction
                                        onClick={() => deleteIndividualDeviceMutation.mutate(device.id)}
                                        data-testid="button-confirm-delete"
                                      >
                                        Delete
                                      </AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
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

          <TabsContent value="fraud" className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Analyzed</CardDescription>
              <CardTitle className="text-3xl">{fraudSummary?.totalScans || 0}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                High Risk Scans
              </CardDescription>
              <CardTitle className="text-3xl text-destructive">{fraudSummary?.highRiskScans || 0}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Flags</CardDescription>
              <CardTitle className="text-3xl">{fraudSummary?.totalFlags || 0}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Avg Risk Score</CardDescription>
              <CardTitle className="text-3xl">{fraudSummary?.averageRiskScore || 0}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Fraud Analysis Results</CardTitle>
            <CardDescription>
              Scans analyzed for fraud patterns and anomalies
            </CardDescription>
          </CardHeader>
          <CardContent>
            {fraudLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Analyzing scans for fraud patterns...
              </div>
            ) : fraudAnalyses.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                No scans to analyze
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Timestamp</TableHead>
                      <TableHead>Device</TableHead>
                      <TableHead>Risk Score</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Flags</TableHead>
                      <TableHead>Scan ID</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {fraudAnalyses
                      .sort((a, b) => b.riskScore - a.riskScore)
                      .map((analysis) => (
                        <TableRow 
                          key={analysis.scanId} 
                          data-testid={`row-fraud-${analysis.scanId}`}
                          className={analysis.isHighRisk ? 'bg-destructive/5' : ''}
                        >
                          <TableCell>
                            <span className="text-sm">
                              {analysis.timestamp && !Number.isNaN(Date.parse(analysis.timestamp)) 
                                ? new Date(analysis.timestamp).toLocaleString() 
                                : '—'}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <div className="font-medium text-sm">
                                {analysis.deviceInfo.manufacturer} {analysis.deviceInfo.model}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {analysis.deviceInfo.osVersion} • {analysis.deviceInfo.browserName} {analysis.deviceInfo.browserVersion}
                              </div>
                              <Badge variant="outline" className="text-xs">
                                {analysis.deviceInfo.formFactor}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <div className="w-16">
                                <Badge 
                                  variant={
                                    analysis.riskScore >= 75 ? 'destructive' : 
                                    analysis.riskScore >= 50 ? 'default' : 
                                    analysis.riskScore >= 25 ? 'secondary' : 
                                    'outline'
                                  }
                                  data-testid={`badge-risk-${analysis.scanId}`}
                                >
                                  {analysis.riskScore}
                                </Badge>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            {analysis.isHighRisk ? (
                              <Badge variant="destructive" className="gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                High Risk
                              </Badge>
                            ) : (
                              <Badge variant="outline">Normal</Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {analysis.flags.length === 0 ? (
                                <span className="text-sm text-muted-foreground">None</span>
                              ) : (
                                analysis.flags.map((flag, idx) => (
                                  <Badge 
                                    key={idx}
                                    variant={
                                      flag.severity === 'critical' ? 'destructive' :
                                      flag.severity === 'high' ? 'default' :
                                      'secondary'
                                    }
                                    className="text-xs"
                                  >
                                    {flag.type.replace('_', ' ')}
                                  </Badge>
                                ))
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            <code className="text-xs font-mono text-muted-foreground">{analysis.scanId.substring(0, 20)}...</code>
                          </TableCell>
                          <TableCell>
                            <Dialog>
                              <DialogTrigger asChild>
                                <Button variant="ghost" size="sm" data-testid={`button-view-fraud-${analysis.scanId}`}>
                                  <Eye className="w-4 h-4" />
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
                                <DialogHeader>
                                  <DialogTitle>Fraud Analysis Details</DialogTitle>
                                  <DialogDescription>
                                    Risk assessment for scan {analysis.scanId}
                                  </DialogDescription>
                                </DialogHeader>
                                <div className="space-y-4">
                                  <div>
                                    <h4 className="font-semibold mb-2">Device Information</h4>
                                    <div className="bg-muted p-3 rounded-md space-y-2">
                                      <div className="grid grid-cols-2 gap-2 text-sm">
                                        <div>
                                          <span className="text-muted-foreground">Manufacturer:</span>
                                          <span className="ml-2 font-medium">{analysis.deviceInfo.manufacturer}</span>
                                        </div>
                                        <div>
                                          <span className="text-muted-foreground">Model:</span>
                                          <span className="ml-2 font-medium">{analysis.deviceInfo.model}</span>
                                        </div>
                                        <div>
                                          <span className="text-muted-foreground">OS:</span>
                                          <span className="ml-2 font-medium">{analysis.deviceInfo.osVersion}</span>
                                        </div>
                                        <div>
                                          <span className="text-muted-foreground">Browser:</span>
                                          <span className="ml-2 font-medium">{analysis.deviceInfo.browserName} {analysis.deviceInfo.browserVersion}</span>
                                        </div>
                                        <div>
                                          <span className="text-muted-foreground">Form Factor:</span>
                                          <span className="ml-2 font-medium capitalize">{analysis.deviceInfo.formFactor}</span>
                                        </div>
                                      </div>
                                    </div>
                                  </div>

                                  <div>
                                    <h4 className="font-semibold mb-2">Risk Score: {analysis.riskScore}/100</h4>
                                    <p className="text-sm text-muted-foreground">
                                      {analysis.isHighRisk ? 'This scan has been flagged as high risk and requires review.' : 'This scan appears to be within normal parameters.'}
                                    </p>
                                  </div>
                                  
                                  {analysis.flags.length > 0 && (
                                    <div>
                                      <h4 className="font-semibold mb-2">Anomaly Flags ({analysis.flags.length})</h4>
                                      <div className="space-y-3">
                                        {analysis.flags.map((flag, idx) => (
                                          <div key={idx} className="p-3 border rounded-md">
                                            <div className="flex items-center gap-2 mb-1">
                                              <Badge variant={
                                                flag.severity === 'critical' ? 'destructive' :
                                                flag.severity === 'high' ? 'default' :
                                                flag.severity === 'medium' ? 'secondary' :
                                                'outline'
                                              }>
                                                {flag.severity.toUpperCase()}
                                              </Badge>
                                              <span className="font-medium">{flag.type.replace('_', ' ')}</span>
                                            </div>
                                            <p className="text-sm text-muted-foreground">{flag.description}</p>
                                            {flag.details && (
                                              <pre className="mt-2 text-xs bg-muted p-2 rounded overflow-x-auto">
                                                {JSON.stringify(flag.details, null, 2)}
                                              </pre>
                                            )}
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  <div>
                                    <h4 className="font-semibold mb-2">Device Fingerprint</h4>
                                    <code className="text-xs bg-muted p-2 rounded block overflow-x-auto">
                                      {analysis.deviceFingerprint}
                                    </code>
                                  </div>
                                </div>
                              </DialogContent>
                            </Dialog>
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

          <TabsContent value="platforms" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Supported Platforms ({platforms.length})</CardTitle>
                <CardDescription>
                  Platform-specific camera discovery strategies and configurations
                </CardDescription>
              </CardHeader>
              <CardContent>
                {platformsLoading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading platforms...
                  </div>
                ) : platforms.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No platforms found
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Device Type</TableHead>
                          <TableHead>Browser Version</TableHead>
                          <TableHead>Discovery Strategy</TableHead>
                          <TableHead>Camera Ordering</TableHead>
                          <TableHead>Device Types</TableHead>
                          <TableHead>Total Scans</TableHead>
                          <TableHead>Details</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {platforms.map((platform) => (
                          <TableRow key={platform.id} data-testid={`platform-row-${platform.name}`}>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                {getDeviceIcon(platform.name)}
                                <div>
                                  <div className="font-semibold">{platform.displayName}</div>
                                  <code className="text-xs text-muted-foreground">{platform.name}</code>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm text-muted-foreground">—</span>
                            </TableCell>
                            <TableCell className="max-w-md">
                                  <div className="space-y-2">
                                    {platform.requiresPermissionFirst && (
                                      <Badge variant="outline" className="text-xs">
                                        Permission First
                                      </Badge>
                                    )}
                                    {platform.prioritizeCamera0 && (
                                      <Badge variant="outline" className="text-xs">
                                        Prioritize Camera 0
                                      </Badge>
                                    )}
                                    <p className="text-sm text-muted-foreground">
                                      {platform.discoveryStrategy?.substring(0, 80)}
                                      {platform.discoveryStrategy && platform.discoveryStrategy.length > 80 ? '...' : ''}
                                    </p>
                                  </div>
                                </TableCell>
                                <TableCell className="max-w-xs">
                                  <p className="text-sm text-muted-foreground">
                                    {platform.cameraOrderingStrategy?.substring(0, 60)}
                                    {platform.cameraOrderingStrategy && platform.cameraOrderingStrategy.length > 60 ? '...' : ''}
                                  </p>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="secondary">
                                    {platform.deviceTypeCount}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="secondary">
                                    {platform.totalScans}
                                  </Badge>
                                </TableCell>
                                <TableCell>
                                  <div className="flex gap-2">
                                    <Dialog>
                                      <DialogTrigger asChild>
                                        <Button size="sm" variant="outline" data-testid={`button-view-platform-${platform.name}`}>
                                          <Eye className="w-4 h-4 mr-1" />
                                          View Details
                                        </Button>
                                      </DialogTrigger>
                                      <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                                        <DialogHeader>
                                          <DialogTitle className="flex items-center gap-2">
                                            {getDeviceIcon(platform.name)}
                                            {platform.displayName} Platform Details
                                          </DialogTitle>
                                          <DialogDescription>
                                            Camera discovery strategy and platform-specific configurations
                                          </DialogDescription>
                                        </DialogHeader>
                                        
                                        <div className="space-y-6">
                                          {/* Platform Overview */}
                                          <div className="grid grid-cols-2 gap-4">
                                            <Card>
                                              <CardHeader className="pb-2">
                                                <CardDescription>Device Types</CardDescription>
                                                <CardTitle className="text-3xl">{platform.deviceTypeCount}</CardTitle>
                                              </CardHeader>
                                            </Card>
                                            <Card>
                                              <CardHeader className="pb-2">
                                                <CardDescription>Total Scans</CardDescription>
                                                <CardTitle className="text-3xl">{platform.totalScans}</CardTitle>
                                              </CardHeader>
                                            </Card>
                                          </div>

                                          {/* Discovery Strategy */}
                                          <div>
                                            <h3 className="font-semibold mb-3 flex items-center gap-2">
                                              <Camera className="w-4 h-4" />
                                              Discovery Strategy
                                            </h3>
                                            <div className="space-y-3">
                                              <div className="flex gap-2">
                                                {platform.requiresPermissionFirst && (
                                                  <Badge variant="outline">
                                                    Permission Required First
                                                  </Badge>
                                                )}
                                                {platform.prioritizeCamera0 && (
                                                  <Badge variant="outline">
                                                    Prioritize Camera 0
                                                  </Badge>
                                                )}
                                                {platform.defaultCameraFacing && (
                                                  <Badge variant="secondary">
                                                    Default: {platform.defaultCameraFacing}
                                                  </Badge>
                                                )}
                                              </div>
                                              <div className="bg-muted p-4 rounded-lg">
                                                <p className="text-sm">{platform.discoveryStrategy}</p>
                                              </div>
                                            </div>
                                          </div>

                                          {/* Camera Ordering */}
                                          {platform.cameraOrderingStrategy && (
                                            <div>
                                              <h3 className="font-semibold mb-3">Camera Ordering Strategy</h3>
                                              <div className="bg-muted p-4 rounded-lg">
                                                <p className="text-sm">{platform.cameraOrderingStrategy}</p>
                                              </div>
                                            </div>
                                          )}

                                          {/* Expected Patterns */}
                                          {platform.expectedCameraLabelPattern && (
                                            <div>
                                              <h3 className="font-semibold mb-3">Expected Camera Labels</h3>
                                              <div className="bg-muted p-4 rounded-lg">
                                                <code className="text-sm">{platform.expectedCameraLabelPattern}</code>
                                              </div>
                                            </div>
                                          )}

                                          {/* Platform Notes */}
                                          {platform.platformNotes && (
                                            <div>
                                              <h3 className="font-semibold mb-3">Platform Notes</h3>
                                              <div className="bg-muted p-4 rounded-lg">
                                                <p className="text-sm">{platform.platformNotes}</p>
                                              </div>
                                            </div>
                                          )}

                                          {/* WebKit Issues */}
                                          {platform.webkitIssues && (
                                            <div>
                                              <h3 className="font-semibold mb-3 flex items-center gap-2">
                                                <AlertTriangle className="w-4 h-4 text-yellow-500" />
                                                WebKit-Specific Issues
                                              </h3>
                                              <div className="bg-yellow-50 dark:bg-yellow-950 border border-yellow-200 dark:border-yellow-900 p-4 rounded-lg">
                                                <p className="text-sm">{platform.webkitIssues}</p>
                                              </div>
                                            </div>
                                          )}

                                          {/* Metadata */}
                                          <div>
                                            <h3 className="font-semibold mb-3">Metadata</h3>
                                            <div className="grid grid-cols-2 gap-3 text-sm">
                                              <div>
                                                <div className="text-muted-foreground">Created</div>
                                                <div>{new Date(platform.createdAt).toLocaleDateString()}</div>
                                              </div>
                                              <div>
                                                <div className="text-muted-foreground">Last Updated</div>
                                                <div>{new Date(platform.updatedAt).toLocaleDateString()}</div>
                                              </div>
                                            </div>
                                          </div>
                                        </div>
                                      </DialogContent>
                                    </Dialog>
                                    
                                    <PlatformDeviceTypesDialog platformName={platform.name} platformDisplayName={platform.displayName} />
                                    
                                    <DeletePlatformButton platform={platform} />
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

          <TabsContent value="device-configs" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Device Configurations ({deviceConfigurations.length})</CardTitle>
                <CardDescription>
                  Unique device configurations identified by make, model, platform, browser version, and OS version
                </CardDescription>
              </CardHeader>
              <CardContent>
                {deviceConfigsLoading ? (
                  <div className="text-center py-8 text-muted-foreground">
                    Loading device configurations...
                  </div>
                ) : deviceConfigurations.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No device configurations found. Device configurations are created automatically when devices are tracked.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Make</TableHead>
                          <TableHead>Technical Model</TableHead>
                          <TableHead>Common Name</TableHead>
                          <TableHead>Platform</TableHead>
                          <TableHead>Browser</TableHead>
                          <TableHead>OS Version</TableHead>
                          <TableHead>Device Count</TableHead>
                          <TableHead>Scan Count</TableHead>
                          <TableHead>Review Status</TableHead>
                          <TableHead>Last Seen</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {deviceConfigurations.map((config) => (
                          <TableRow key={config.id} data-testid={`device-config-row-${config.id}`}>
                            <TableCell>
                              <div className="font-semibold">{config.make}</div>
                            </TableCell>
                            <TableCell>
                              <div className="font-mono text-xs text-muted-foreground">{config.model}</div>
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{config.commonName || <span className="text-muted-foreground italic">Not set</span>}</div>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                {getDeviceIcon(config.platform)}
                                <span>{config.platform}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="space-y-1">
                                <div className="font-medium">{config.browserName || 'Unknown'}</div>
                                <Badge variant="outline" className="text-xs font-mono">
                                  {config.browserVersion}
                                </Badge>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary" className="font-mono">
                                {config.osVersion}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">
                                {config.deviceCount}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">
                                {config.scanCount}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              {config.needsManualReview ? (
                                <Badge variant="destructive" className="text-xs">
                                  <AlertTriangle className="w-3 h-3 mr-1" />
                                  Needs Review
                                </Badge>
                              ) : (
                                <Badge variant="default" className="text-xs">
                                  <CheckCircle className="w-3 h-3 mr-1" />
                                  Verified
                                </Badge>
                              )}
                            </TableCell>
                            <TableCell>
                              <div className="text-sm text-muted-foreground">
                                {new Date(config.lastSeen).toLocaleString()}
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

          <TabsContent value="testing" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>Individual Device Testing Procedures</CardTitle>
                <CardDescription>
                  Testing hierarchy: Device Configuration → Individual Devices → Device Types → Platforms
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border p-4 bg-muted/50">
                  <h3 className="font-semibold mb-2">Testing Foundation Principle</h3>
                  <p className="text-sm text-muted-foreground">
                    Device configuration testing must START with device type and browser version recognition FIRST, 
                    then use those two data elements to guide all subsequent data collection.
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-[100px]">Rule #</TableHead>
                        <TableHead className="w-[200px]">Test Step</TableHead>
                        <TableHead className="min-w-[300px]">Description</TableHead>
                        <TableHead className="text-center w-[100px]">Device Config</TableHead>
                        <TableHead className="text-center w-[100px]">Individual Devices</TableHead>
                        <TableHead className="text-center w-[100px]">Device Types</TableHead>
                        <TableHead className="text-center w-[100px]">Platforms</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {/* Rule 0 - Foundation */}
                      <TableRow className="bg-blue-500/10">
                        <TableCell className="font-mono text-sm font-semibold">0.1</TableCell>
                        <TableCell className="font-semibold">Device Type Recognition</TableCell>
                        <TableCell className="text-sm">
                          Verify platform identified (iOS, Android, Windows, Linux, macOS) BEFORE camera enumeration
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                      </TableRow>

                      <TableRow className="bg-blue-500/10">
                        <TableCell className="font-mono text-sm font-semibold">0.2</TableCell>
                        <TableCell className="font-semibold">Browser Version Detection</TableCell>
                        <TableCell className="text-sm">
                          Verify browser name and version extracted (Chrome, Safari, Firefox, Edge) before capability collection
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                      </TableRow>

                      <TableRow className="bg-blue-500/10">
                        <TableCell className="font-mono text-sm font-semibold">0.3</TableCell>
                        <TableCell className="font-semibold">Detection Drives Strategy</TableCell>
                        <TableCell className="text-sm">
                          Verify platform-specific collection strategies used (iOS camera patterns, Android multi-camera, etc.)
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                      </TableRow>

                      <TableRow className="bg-blue-500/10">
                        <TableCell className="font-mono text-sm font-semibold">0.4</TableCell>
                        <TableCell className="font-semibold">Detection Stored First</TableCell>
                        <TableCell className="text-sm">
                          Verify browserName, browserVersion, and platform populated BEFORE other data in database records
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                      </TableRow>

                      <TableRow className="bg-blue-500/10">
                        <TableCell className="font-mono text-sm font-semibold">0.5</TableCell>
                        <TableCell className="font-semibold">Diagnostic Dialog Display</TableCell>
                        <TableCell className="text-sm">
                          Verify diagnostic dialog shows platform and browser detection BEFORE camera access
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                      </TableRow>

                      {/* Rule 1 - Dual Camera IDs */}
                      <TableRow className="bg-green-500/10">
                        <TableCell className="font-mono text-sm font-semibold">1.1</TableCell>
                        <TableCell className="font-semibold">Dual Array Collection</TableCell>
                        <TableCell className="text-sm">
                          Verify cameraDeviceIds (truthIds) and cameraEnumeratedIds collected as separate arrays
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-green-500/10">
                        <TableCell className="font-mono text-sm font-semibold">1.2</TableCell>
                        <TableCell className="font-semibold">Backend Prioritization</TableCell>
                        <TableCell className="text-sm">
                          Verify backend uses direct arrays from request (not extracted from capabilities)
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-green-500/10">
                        <TableCell className="font-mono text-sm font-semibold">1.3</TableCell>
                        <TableCell className="font-semibold">Fallback Extraction</TableCell>
                        <TableCell className="text-sm">
                          Verify backward compatibility - extract IDs from capabilities when direct arrays missing
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-green-500/10">
                        <TableCell className="font-mono text-sm font-semibold">1.4</TableCell>
                        <TableCell className="font-semibold">Historical ID Merging</TableCell>
                        <TableCell className="text-sm">
                          Verify Set deduplication preserves historical camera IDs across multiple scans
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      {/* Rule 2 - Full Capabilities */}
                      <TableRow>
                        <TableCell className="font-mono text-sm font-semibold">2.1</TableCell>
                        <TableCell className="font-semibold">Full Capability Storage</TableCell>
                        <TableCell className="text-sm">
                          Verify deviceId, enumeratedId, label, rawSettings, rawCapabilities stored (NO sanitization)
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow>
                        <TableCell className="font-mono text-sm font-semibold">2.2</TableCell>
                        <TableCell className="font-semibold">Sanitization Contrast</TableCell>
                        <TableCell className="text-sm">
                          Verify Individual Device has full data while Device Type has sanitized capabilities
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      {/* Rule 3 - Device Type Linking */}
                      <TableRow className="bg-purple-500/10">
                        <TableCell className="font-mono text-sm font-semibold">3.1</TableCell>
                        <TableCell className="font-semibold">Type Linking on Creation</TableCell>
                        <TableCell className="text-sm">
                          Verify deviceTypeId and deviceTypeFingerprintHash populated when device created
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-purple-500/10">
                        <TableCell className="font-mono text-sm font-semibold">3.2</TableCell>
                        <TableCell className="font-semibold">No Orphaned Devices</TableCell>
                        <TableCell className="text-sm">
                          Verify all individual devices have valid deviceTypeId (no orphans or broken foreign keys)
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-purple-500/10">
                        <TableCell className="font-mono text-sm font-semibold">3.3</TableCell>
                        <TableCell className="font-semibold">Orphan Repair Function</TableCell>
                        <TableCell className="text-sm">
                          Verify Admin Panel repair function creates device types and links orphaned devices
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      {/* Rule 4 - Fraud Detection */}
                      <TableRow className="bg-red-500/10">
                        <TableCell className="font-mono text-sm font-semibold">4.1</TableCell>
                        <TableCell className="font-semibold">Camera Fingerprint Data</TableCell>
                        <TableCell className="text-sm">
                          Verify historical camera IDs and full capabilities stored for fraud detection
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-red-500/10">
                        <TableCell className="font-mono text-sm font-semibold">4.2</TableCell>
                        <TableCell className="font-semibold">IP Address Tracking</TableCell>
                        <TableCell className="text-sm">
                          Verify currentIpAddress and ipAddressesSeen array track all locations
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-red-500/10">
                        <TableCell className="font-mono text-sm font-semibold">4.3</TableCell>
                        <TableCell className="font-semibold">Risk Scoring</TableCell>
                        <TableCell className="text-sm">
                          Verify riskScore calculated, isFlagged set, and flagReason populated for suspicious behavior
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      {/* Rule 5 - Authentication */}
                      <TableRow className="bg-yellow-500/10">
                        <TableCell className="font-mono text-sm font-semibold">5.1</TableCell>
                        <TableCell className="font-semibold">Token Generation</TableCell>
                        <TableCell className="text-sm">
                          Verify AES-256-CBC encrypted token created and stored in HTTP-only cookie on first visit
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-yellow-500/10">
                        <TableCell className="font-mono text-sm font-semibold">5.2</TableCell>
                        <TableCell className="font-semibold">Token Reuse</TableCell>
                        <TableCell className="text-sm">
                          Verify existing device retrieved on return visit (no duplicate created)
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>

                      <TableRow className="bg-yellow-500/10">
                        <TableCell className="font-mono text-sm font-semibold">5.3</TableCell>
                        <TableCell className="font-semibold">Token Validation Failure</TableCell>
                        <TableCell className="text-sm">
                          Verify corrupted tokens handled gracefully with new token generation
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center">
                          <CheckCircle className="w-5 h-5 mx-auto text-green-600" />
                        </TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                        <TableCell className="text-center text-muted-foreground">—</TableCell>
                      </TableRow>
                    </TableBody>
                  </Table>
                </div>

                <div className="grid grid-cols-2 gap-4 mt-6">
                  <div className="rounded-lg border p-4">
                    <h3 className="font-semibold mb-2 text-sm">Legend</h3>
                    <div className="space-y-2 text-xs">
                      <div className="flex items-center gap-2">
                        <CheckCircle className="w-4 h-4 text-green-600" />
                        <span>Test influences this entity</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">—</span>
                        <span>No influence on this entity</span>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-lg border p-4">
                    <h3 className="font-semibold mb-2 text-sm">Testing Hierarchy</h3>
                    <div className="space-y-1 text-xs text-muted-foreground">
                      <div>1. Device Configuration (foundation)</div>
                      <div>2. Individual Devices (discovered)</div>
                      <div>3. Device Types (groups devices)</div>
                      <div>4. Platforms (platform metadata)</div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

        </Tabs>
        
        {/* Individual Device Detail Dialog */}
        {selectedIndividualDevice && (
          <Dialog open={individualDeviceDetailOpen} onOpenChange={setIndividualDeviceDetailOpen}>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Fingerprint className="w-5 h-5" />
                  Individual Device Details
                </DialogTitle>
                <DialogDescription>
                  Complete information about this unique physical device
                </DialogDescription>
              </DialogHeader>
              
              <div className="space-y-6">
                {/* Device Identification */}
                <div>
                  <h3 className="font-semibold mb-3">Device Identification</h3>
                  <div className="space-y-2">
                    <div className="flex items-start justify-between py-2 border-b">
                      <span className="text-muted-foreground">User Agent:</span>
                      <div className="text-right max-w-md">
                        <code className="text-xs bg-muted px-2 py-1 rounded break-all">
                          {selectedIndividualDevice.userAgent || 'Not available'}
                        </code>
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Device Type:</span>
                      <Badge variant="outline">{selectedIndividualDevice.deviceType || 'Unknown'}</Badge>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Platform:</span>
                      <span className="text-sm font-medium">{selectedIndividualDevice.platform || 'Unknown'}</span>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">OS Version:</span>
                      <Badge>{extractOsVersion(selectedIndividualDevice.userAgent) || 'Unknown'}</Badge>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Camera Count:</span>
                      <Badge variant="secondary">{selectedIndividualDevice.cameraCount || 0} cameras</Badge>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Presenting IP:</span>
                      <Badge variant="default">{selectedIndividualDevice.currentIpAddress || 'Unknown'}</Badge>
                    </div>
                  </div>
                </div>

                {/* Device Fingerprint & Tracking */}
                <div>
                  <h3 className="font-semibold mb-3">Device Fingerprint & Tracking</h3>
                  <div className="space-y-2">
                    <div className="flex items-start justify-between py-2 border-b">
                      <span className="text-muted-foreground">Fingerprint Hash:</span>
                      <code className="text-xs font-mono bg-muted px-2 py-1 rounded break-all">
                        {selectedIndividualDevice.deviceFingerprintHash}
                      </code>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Device Type ID:</span>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{selectedIndividualDevice.deviceTypeId || 'Unknown'}</Badge>
                        {selectedIndividualDevice.deviceTypeId && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setIndividualDeviceDetailOpen(false);
                              setActiveTab('device-types');
                            }}
                            data-testid="button-view-device-type-from-individual"
                          >
                            <Database className="w-3 h-3 mr-1" />
                            View Device Type
                          </Button>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Risk Score:</span>
                      <Badge variant={selectedIndividualDevice.riskScore > 50 ? 'destructive' : selectedIndividualDevice.riskScore > 25 ? 'secondary' : 'default'}>
                        {selectedIndividualDevice.riskScore || 0}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Scan Count:</span>
                      <Badge>{selectedIndividualDevice.scanCount}</Badge>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">First Seen:</span>
                      <span className="text-sm">{new Date(selectedIndividualDevice.firstSeen).toLocaleString()}</span>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Last Seen:</span>
                      <span className="text-sm">{new Date(selectedIndividualDevice.lastSeen).toLocaleString()}</span>
                    </div>
                  </div>
                </div>

                {/* Hardware & Device Capabilities */}
                {selectedIndividualDevice.deviceTypeFingerprint && (
                  <div>
                    <h3 className="font-semibold mb-3">Hardware Capabilities</h3>
                    <Card>
                      <CardContent className="pt-4">
                        <pre className="text-xs bg-muted p-3 rounded overflow-x-auto">
                          {JSON.stringify(selectedIndividualDevice.deviceTypeFingerprint, null, 2)}
                        </pre>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Camera Configurations */}
                {(() => {
                  // Combine camera data from multiple sources
                  const cameraCapabilities = selectedIndividualDevice.cameraCapabilities as any[] || [];
                  const truthIds = selectedIndividualDevice.cameraDeviceIds || [];
                  const enumeratedIds = selectedIndividualDevice.cameraEnumeratedIds || [];
                  
                  // Determine the number of cameras from the maximum length
                  const cameraCount = Math.max(
                    cameraCapabilities.length,
                    truthIds.length,
                    enumeratedIds.length
                  );
                  
                  if (cameraCount === 0) {
                    return (
                      <div>
                        <h3 className="font-semibold mb-3">Camera Unique Identifiers</h3>
                        <p className="text-sm text-muted-foreground italic">
                          No camera identifiers captured yet for this device
                        </p>
                      </div>
                    );
                  }
                  
                  return (
                    <div>
                      <h3 className="font-semibold mb-3">
                        Camera Unique Identifiers
                        <Badge variant="outline" className="ml-2">{cameraCount} physical {cameraCount === 1 ? 'camera' : 'cameras'}</Badge>
                      </h3>
                      <p className="text-xs text-muted-foreground mb-3">
                        All device IDs and labels that uniquely identify this device's physical cameras
                      </p>
                      <div className="space-y-3">
                        {Array.from({ length: cameraCount }).map((_, idx) => {
                          const capabilities = cameraCapabilities[idx] || {};
                          const truthId = truthIds[idx] || capabilities.deviceId;
                          const enumeratedId = enumeratedIds[idx] || capabilities.enumeratedId;
                          const label = capabilities.label;
                          
                          return (
                            <Card key={idx} data-testid={`card-camera-${idx}`}>
                              <CardHeader className="pb-3">
                                <CardTitle className="text-sm flex items-center gap-2">
                                  <Camera className="w-4 h-4" />
                                  Camera {idx + 1}
                                  {label && <Badge variant="secondary" className="ml-2 text-xs">{label}</Badge>}
                                </CardTitle>
                              </CardHeader>
                              <CardContent className="space-y-2 text-sm">
                                {label && (
                                  <div className="flex items-start justify-between py-1 border-b">
                                    <span className="text-muted-foreground">Label:</span>
                                    <span className="text-xs font-medium max-w-xs text-right">
                                      {label}
                                    </span>
                                  </div>
                                )}
                                {truthId && (
                                  <div className="flex items-start justify-between py-1 border-b">
                                    <span className="text-muted-foreground">Truth ID:</span>
                                    <code className="text-xs bg-muted px-2 py-1 rounded break-all max-w-xs" data-testid={`text-truth-id-${idx}`}>
                                      {truthId}
                                    </code>
                                  </div>
                                )}
                                {enumeratedId && (
                                  <div className="flex items-start justify-between py-1 border-b">
                                    <span className="text-muted-foreground">Enumerated ID:</span>
                                    <code className="text-xs bg-muted px-2 py-1 rounded break-all max-w-xs" data-testid={`text-enumerated-id-${idx}`}>
                                      {enumeratedId}
                                    </code>
                                  </div>
                                )}
                                {!truthId && !enumeratedId && !label && (
                                  <div className="py-1 text-muted-foreground italic text-xs">
                                    No identifier data available for this camera
                                  </div>
                                )}
                              </CardContent>
                            </Card>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

                {/* Camera Capabilities (from device type) */}
                {selectedIndividualDevice.cameraCapabilities && (
                  <div>
                    <h3 className="font-semibold mb-3">Camera Capabilities (Device Type)</h3>
                    <p className="text-xs text-muted-foreground mb-2">
                      Hardware capabilities detected for this device type's cameras
                    </p>
                    <Card>
                      <CardContent className="pt-4">
                        <pre className="text-xs bg-muted p-3 rounded overflow-x-auto">
                          {JSON.stringify(selectedIndividualDevice.cameraCapabilities, null, 2)}
                        </pre>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Optimal Camera Constraints */}
                {selectedIndividualDevice.optimalConstraints && (
                  <div>
                    <h3 className="font-semibold mb-3">Optimal Camera Constraints</h3>
                    <p className="text-xs text-muted-foreground mb-2">
                      Recommended camera settings for each scanning use case
                    </p>
                    <Card>
                      <CardContent className="pt-4">
                        <pre className="text-xs bg-muted p-3 rounded overflow-x-auto">
                          {JSON.stringify(selectedIndividualDevice.optimalConstraints, null, 2)}
                        </pre>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* IP Addresses */}
                {selectedIndividualDevice.ipAddressesSeen && selectedIndividualDevice.ipAddressesSeen.length > 0 && (
                  <div>
                    <h3 className="font-semibold mb-3">IP Addresses ({selectedIndividualDevice.ipAddressesSeen.length})</h3>
                    <div className="flex flex-wrap gap-2">
                      {selectedIndividualDevice.ipAddressesSeen.map((ip: string, idx: number) => (
                        <Badge key={idx} variant="secondary">
                          {ip}
                        </Badge>
                      ))}
                    </div>
                  </div>
                )}

                {/* Related Scans */}
                <div>
                  <h3 className="font-semibold mb-3">Related Scans</h3>
                  <p className="text-sm text-muted-foreground mb-3">
                    Scans associated with this device will appear here. Currently showing {selectedIndividualDevice.scanCount} total scans.
                  </p>
                  <div className="text-sm text-muted-foreground italic">
                    Detailed scan list coming soon - use Scan History tab to view scans for this device.
                  </div>
                </div>
              </div>
              
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setIndividualDeviceDetailOpen(false)}
                  data-testid="button-close-device-detail"
                >
                  Close
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </div>
    </div>
  );
}
