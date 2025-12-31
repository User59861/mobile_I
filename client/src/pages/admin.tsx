import { useState, useEffect } from "react";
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
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ArrowLeft, Edit, Smartphone, Laptop, Monitor, Tablet, Search, Database, History, FileText, ImageIcon, Eye, Shield, AlertTriangle, CheckCircle, Fingerprint, Trash2, Camera, List, Wrench, ChevronDown, ChevronRight, Upload, Loader2, RefreshCw, Cookie } from "lucide-react";
import { SiGithub } from "react-icons/si";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { DeviceInfo, Scan, Platform, DeviceConfiguration, IndividualDevice, DeviceCamera } from "@shared/mobile-api-types";
import { TestingHierarchy } from "@/components/TestingHierarchy";
import DeviceHistory from "@/components/DeviceHistory";


// Extended type for individual device with normalized data included
interface IndividualDeviceWithNormalized extends IndividualDevice {
  deviceType?: string;
  platform?: string | null;
  userAgent?: string | null;
  // WebGL data
  webglVendor?: string | null;
  webglRenderer?: string | null;
  webglVersion?: string | null;
  webglMaxTextureSize?: number | null;
  webglMaxViewportDims?: string | null;
  webglShadingLanguageVersion?: string | null;
  // Screen data
  screenWidth?: number | null;
  screenHeight?: number | null;
  screenAvailWidth?: number | null;
  screenAvailHeight?: number | null;
  screenColorDepth?: number | null;
  screenPixelDepth?: number | null;
  orientation?: string | null;
  devicePixelRatio?: number | null;
  // Battery data
  batteryLevel?: number | null;
  batteryCharging?: boolean | null;
  batteryChargingTime?: number | null;
  batteryDischargingTime?: number | null;
  // Navigator data
  hardwareConcurrency?: number | null;
  deviceMemory?: number | null;
  maxTouchPoints?: number | null;
  navigatorPlatform?: string | null;
  navigatorUserAgent?: string | null;
  language?: string | null;
  languages?: string[] | null;
  vendor?: string | null;
  onLine?: boolean | null;
  navigatorCookieEnabled?: boolean | null;
  navigatorVendorSub?: string | null;
  navigatorProductSub?: string | null;
  navigatorAppName?: string | null;
  navigatorAppVersion?: string | null;
  navigatorAppCodeName?: string | null;
  navigatorDoNotTrack?: string | null;
  // Window data
  windowInnerWidth?: number | null;
  windowInnerHeight?: number | null;
  windowOuterWidth?: number | null;
  windowOuterHeight?: number | null;
  isSecureContext?: boolean | null;
  // Client Hints data (normalized table)
  clientHintsPlatform?: string | null;
  clientHintsPlatformVersion?: string | null;
  clientHintsModel?: string | null;
  clientHintsArchitecture?: string | null;
  clientHintsBitness?: string | null;
  clientHintsMobile?: boolean | null;
  clientHintsUaFullVersion?: string | null;
  clientHintsBrands?: any | null;
  clientHintsFullVersionList?: any | null;
  // Connection data (normalized table)
  connectionEffectiveType?: string | null;
  connectionDownlink?: string | null;
  connectionRtt?: number | null;
  connectionSaveData?: boolean | null;
}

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

/**
 * Derive marketing OS label (e.g., "iOS 17", "Android 13") from permission-free snapshot
 * @param permFreeData Permission-free snapshot data
 * @param device Stored device data (fallback)
 * @param userAgentFromSnapshot User agent string (final fallback)
 * @returns Marketing OS label like "iOS 17" or "Android 13"
 */
const deriveMarketingOsLabel = (
  permFreeData: any, 
  device: any, 
  userAgentFromSnapshot: string
): string => {
  // Step 1: Derive canonical platform name (iOS, Android, Windows, macOS, etc.)
  let platformName = '';
  
  // Priority 1: Client Hints platform (Chrome 90+) - normalize to canonical OS names
  if (permFreeData?.clientHints?.platform) {
    const chPlatform = permFreeData.clientHints.platform;
    // Map Client Hints platform values to canonical OS names
    const platformMap: Record<string, string> = {
      'Android': 'Android',
      'iOS': 'iOS',
      'iPadOS': 'iPadOS',
      'macOS': 'macOS',
      'Windows': 'Windows',
      'Linux': 'Linux',
      'Chrome OS': 'ChromeOS',
      'ChromeOS': 'ChromeOS',
    };
    platformName = platformMap[chPlatform] || '';
    // If not in map, leave empty to fall through to next priority
  }
  // Priority 2: navigator.platform with mapping
  else if (permFreeData?.navigator?.platform) {
    const navPlatform = permFreeData.navigator.platform;
    // Map navigator.platform values to canonical OS names (strict mapping only)
    if (navPlatform.includes('iPhone') || navPlatform === 'iPhone') {
      platformName = 'iOS';
    } else if (navPlatform.includes('iPad') || navPlatform === 'iPad') {
      platformName = 'iPadOS';
    } else if (navPlatform.includes('Mac') || navPlatform === 'MacIntel') {
      platformName = 'macOS';
    } else if (navPlatform.includes('Win')) {
      platformName = 'Windows';
    } else if (navPlatform.includes('Linux')) {
      // Try to detect Android from UA since navigator.platform says "Linux armv8l"
      if (userAgentFromSnapshot && /Android/.test(userAgentFromSnapshot)) {
        platformName = 'Android';
      } else {
        platformName = 'Linux';
      }
    }
    // If no mapping found, leave platformName empty to fall through to next priority
  }
  // Priority 3: computed.platform (only if it's a valid OS name, not a device model)
  else if (permFreeData?.computed?.platform) {
    const computedPlatform = permFreeData.computed.platform;
    const validOSNames = ['iOS', 'iPadOS', 'Android', 'Windows', 'macOS', 'Linux', 'ChromeOS'];
    // Only use if it matches a known OS name (case-insensitive)
    if (validOSNames.some(os => os.toLowerCase() === computedPlatform.toLowerCase())) {
      platformName = computedPlatform;
    }
  }
  // Priority 4: Stored device platform (only if it's a valid OS name)
  else if (device?.platform) {
    const storedPlatform = device.platform;
    const validOSNames = ['iOS', 'iPadOS', 'Android', 'Windows', 'macOS', 'Linux', 'ChromeOS'];
    // Only use if it matches a known OS name (case-insensitive)
    if (validOSNames.some(os => os.toLowerCase() === storedPlatform.toLowerCase())) {
      platformName = storedPlatform;
    }
  }
  // Priority 5: Parse from user agent
  else if (userAgentFromSnapshot) {
    if (/iPhone/.test(userAgentFromSnapshot)) platformName = 'iOS';
    else if (/iPad/.test(userAgentFromSnapshot)) platformName = 'iPadOS';
    else if (/Android/.test(userAgentFromSnapshot)) platformName = 'Android';
    else if (/Windows/.test(userAgentFromSnapshot)) platformName = 'Windows';
    else if (/Macintosh|Mac OS X/.test(userAgentFromSnapshot)) platformName = 'macOS';
    else if (/Linux/.test(userAgentFromSnapshot)) platformName = 'Linux';
  }
  
  // Step 2: Derive OS version
  let osVersion = '';
  
  // Priority 1: Client Hints platformVersion (real OS version - e.g., "13.0.0")
  if (permFreeData?.clientHints?.platformVersion) {
    const majorVersion = permFreeData.clientHints.platformVersion.split('.')[0];
    
    // Windows-specific normalization: map version to marketing names
    if (platformName === 'Windows') {
      // Windows 11 uses platformVersion "10.0.22000" or higher
      // Windows 10 uses platformVersion "10.0.xxxxx" (below 22000)
      const fullVersion = permFreeData.clientHints.platformVersion;
      if (fullVersion.startsWith('10.0.')) {
        const buildNumber = parseInt(fullVersion.split('.')[2] || '0');
        osVersion = buildNumber >= 22000 ? '11' : '10';
      } else if (majorVersion === '11' || majorVersion === '12') {
        // Known future Windows versions
        osVersion = majorVersion;
      }
      // For any other version (e.g., "15.0.0" which is invalid), leave empty to fall through
    } else {
      osVersion = majorVersion;
    }
  }
  // Priority 2: computed.osVersion (may be frozen at "10" for Android on Chrome)
  else if (permFreeData?.computed?.osVersion) {
    // Strip platform prefix if present (e.g., "Android 13" → "13")
    const computedVersion = permFreeData.computed.osVersion;
    const versionMatch = computedVersion.match(/(\d+(?:\.\d+)?)/);
    osVersion = versionMatch ? versionMatch[1] : computedVersion;
  }
  // Priority 3: Stored device OS version
  else if (device?.osVersion) {
    // Strip platform prefix if present (e.g., "iOS 17" → "17")
    const storedVersion = device.osVersion;
    const versionMatch = storedVersion.match(/(\d+(?:\.\d+)?)/);
    osVersion = versionMatch ? versionMatch[1] : storedVersion;
  }
  // Priority 4: Extract from user agent (legacy fallback)
  else if (userAgentFromSnapshot) {
    const extracted = extractOsVersion(userAgentFromSnapshot);
    if (extracted && extracted !== 'Unknown') {
      // If extractOsVersion returns a complete marketing label (includes platform name), use as-is
      // Examples: "Windows 10/11", "Android 13", "iOS 17"
      if (extracted.includes(' ') || extracted.includes('/')) {
        return extracted;
      }
      // Otherwise, extract just the version number
      const versionMatch = extracted.match(/(\d+(?:\.\d+)?)/);
      if (versionMatch) {
        osVersion = versionMatch[1];
      }
    }
  }
  
  // Step 3: Combine platform and version into marketing label
  if (platformName && osVersion) {
    return `${platformName} ${osVersion}`;
  } else if (platformName) {
    return platformName;
  } else if (osVersion) {
    return osVersion;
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
          <TabsList className="w-full justify-start rounded-none border-b bg-muted/50 flex-wrap">
            <TabsTrigger value="fingerprint">Device Fingerprint</TabsTrigger>
            <TabsTrigger value="info">Device Info</TabsTrigger>
            <TabsTrigger value="capabilities">Camera Capabilities</TabsTrigger>
            <TabsTrigger value="constraints">Optimal Constraints</TabsTrigger>
            <TabsTrigger value="webrtc">WebRTC Response</TabsTrigger>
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
                <div className="border-l-2 border-destructive pl-3">
                  <div className="text-xs text-muted-foreground mb-1">Rejected Cameras</div>
                  <div className="font-mono text-sm text-destructive">
                    {device.rejectedCamerasCount !== null && device.rejectedCamerasCount !== undefined ? 
                      `${device.rejectedCamerasCount} rejected` : 
                      '0 rejected'}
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
                <pre className="text-xs text-foreground bg-muted p-4 rounded overflow-x-auto whitespace-pre-wrap break-words">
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
                <div className="text-sm font-medium mb-3">Optimal Camera Constraints</div>
                {(() => {
                  // Check if this is the new array format (ordered by camera index)
                  const isArrayFormat = Array.isArray(device.optimalConstraints);
                  
                  if (isArrayFormat) {
                    // NEW ARRAY FORMAT: Display per-camera constraints in correct order
                    return (
                      <div className="space-y-6">
                        <p className="text-xs text-muted-foreground">
                          Optimal constraints for each camera (ordered by camera index)
                        </p>
                        {device.optimalConstraints.map((cameraEntry: any, idx: number) => (
                          <Card key={idx} data-testid={`card-camera-${cameraEntry.index}`}>
                            <CardHeader className="pb-3">
                              <CardTitle className="text-sm flex items-center gap-2">
                                <Camera className="w-4 h-4" />
                                Camera {cameraEntry.index + 1}
                              </CardTitle>
                              <CardDescription className="text-xs">
                                <div className="space-y-1">
                                  <div className="font-mono">{cameraEntry.label}</div>
                                  {cameraEntry.enumeratedId && (
                                    <div className="text-[10px] opacity-70">ID: {cameraEntry.enumeratedId.substring(0, 32)}...</div>
                                  )}
                                </div>
                              </CardDescription>
                            </CardHeader>
                            <CardContent>
                              <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto whitespace-pre-wrap break-words">
                                {JSON.stringify(cameraEntry.constraints, null, 2)}
                              </pre>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    );
                  }
                  
                  // Check if this is the old nested object format (per-camera)
                  const firstKey = Object.keys(device.optimalConstraints)[0];
                  const firstValue = (device.optimalConstraints as any)[firstKey];
                  const isNestedFormat = firstValue && typeof firstValue === 'object' && 
                    ('pdf417' in firstValue || 'ocrId' in firstValue || 'ocrCard' in firstValue);
                  
                  if (isNestedFormat) {
                    // OLD OBJECT FORMAT: Display per-camera constraints (legacy - order not guaranteed)
                    return (
                      <div className="space-y-6">
                        <p className="text-xs text-muted-foreground text-orange-500">
                          ⚠️ Legacy format - camera order may not be accurate. Reconfigure device to update.
                        </p>
                        {Object.entries(device.optimalConstraints).map(([cameraHash, constraints], idx) => (
                          <Card key={cameraHash}>
                            <CardHeader className="pb-3">
                              <CardTitle className="text-sm flex items-center gap-2">
                                <Camera className="w-4 h-4" />
                                Camera {idx + 1}
                              </CardTitle>
                              <CardDescription className="text-xs font-mono">
                                {cameraHash.substring(0, 32)}...
                              </CardDescription>
                            </CardHeader>
                            <CardContent>
                              <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto whitespace-pre-wrap break-words">
                                {JSON.stringify(constraints, null, 2)}
                              </pre>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                    );
                  } else {
                    // OLDEST FORMAT: Display as before
                    return (
                      <>
                        <pre className="text-xs text-foreground bg-muted p-4 rounded overflow-x-auto whitespace-pre-wrap break-words">
                          {JSON.stringify(device.optimalConstraints, null, 2)}
                        </pre>
                        <p className="text-xs text-muted-foreground mt-3 italic">
                          These are the recommended camera settings for each scanning use case (PDF417, OCR-ID, OCR-Card)
                        </p>
                      </>
                    );
                  }
                })()}
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No optimal constraints configured yet.
                <br />
                <span className="text-xs">Configuration will be captured automatically when this device starts the camera.</span>
              </div>
            )}
          </TabsContent>
          
          <TabsContent value="webrtc" className="p-6">
            {(device as any).rawWebrtcResponse ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-medium">Raw WebRTC Camera Probe Response</div>
                  <Badge variant="outline" className="text-xs">
                    {((device as any).rawWebrtcResponse?.cameras?.length || 0)} cameras probed
                  </Badge>
                </div>
                
                {/* Environment Info - supports both new (modern.env) and old (env) structures */}
                {(() => {
                  const webrtc = (device as any).rawWebrtcResponse;
                  const env = webrtc?.modern?.env || webrtc?.env;
                  const legacy = webrtc?.legacy;
                  const browserInfo = webrtc?.browserDeviceInfo;
                  
                  if (!env && !legacy && !browserInfo) return null;
                  
                  return (
                    <div className="border rounded-lg p-4 bg-card">
                      <h4 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">Probe Environment</h4>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        {/* Device Type - CRITICAL */}
                        {legacy?.deviceType && (
                          <div>
                            <span className="text-muted-foreground">Device Type:</span>{' '}
                            <Badge>{legacy.deviceType}</Badge>
                          </div>
                        )}
                        {/* Platform */}
                        {legacy?.platform && (
                          <div>
                            <span className="text-muted-foreground">Platform:</span>{' '}
                            <span className="font-mono">{legacy.platform}</span>
                          </div>
                        )}
                        {/* Origin */}
                        {env?.origin && (
                          <div>
                            <span className="text-muted-foreground">Origin:</span>{' '}
                            <span className="font-mono">{env.origin}</span>
                          </div>
                        )}
                        {/* Secure Context */}
                        {env?.secureContext !== undefined && (
                          <div>
                            <span className="text-muted-foreground">Secure Context:</span>{' '}
                            <Badge variant={env.secureContext ? 'default' : 'destructive'}>
                              {env.secureContext ? 'Yes' : 'No'}
                            </Badge>
                          </div>
                        )}
                        {/* Enumerated Count */}
                        {(legacy?.enumeratedCount || env?.enumeratedCount) && (
                          <div>
                            <span className="text-muted-foreground">Enumerated Count:</span>{' '}
                            <span className="font-mono">{legacy?.enumeratedCount || env?.enumeratedCount}</span>
                          </div>
                        )}
                        {/* Android/iOS flags */}
                        {legacy?.isAndroid !== undefined && (
                          <div>
                            <span className="text-muted-foreground">Android:</span>{' '}
                            <Badge variant={legacy.isAndroid ? 'default' : 'secondary'}>
                              {legacy.isAndroid ? 'Yes' : 'No'}
                            </Badge>
                          </div>
                        )}
                        {legacy?.isIOS !== undefined && (
                          <div>
                            <span className="text-muted-foreground">iOS:</span>{' '}
                            <Badge variant={legacy.isIOS ? 'default' : 'secondary'}>
                              {legacy.isIOS ? 'Yes' : 'No'}
                            </Badge>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Fingerprints Section */}
                {(() => {
                  const fingerprints = (device as any).rawWebrtcResponse?.fingerprints;
                  if (!fingerprints) return null;
                  
                  return (
                    <div className="border rounded-lg p-4 bg-card">
                      <h4 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">Device Fingerprints</h4>
                      <div className="space-y-4">
                        {/* WebGL */}
                        {fingerprints.webgl && (
                          <div className="border-l-2 border-blue-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">WebGL</div>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                              {fingerprints.webgl.unmaskedRenderer && (
                                <div className="col-span-2">
                                  <span className="text-muted-foreground">Renderer:</span>{' '}
                                  <span className="font-mono text-xs">{fingerprints.webgl.unmaskedRenderer}</span>
                                </div>
                              )}
                              {fingerprints.webgl.unmaskedVendor && (
                                <div>
                                  <span className="text-muted-foreground">Vendor:</span>{' '}
                                  <span className="font-mono text-xs">{fingerprints.webgl.unmaskedVendor}</span>
                                </div>
                              )}
                              {fingerprints.webgl.version && (
                                <div>
                                  <span className="text-muted-foreground">Version:</span>{' '}
                                  <span className="font-mono text-xs">{fingerprints.webgl.version}</span>
                                </div>
                              )}
                              {fingerprints.webgl.maxTextureSize && (
                                <div>
                                  <span className="text-muted-foreground">Max Texture:</span>{' '}
                                  <span className="font-mono">{fingerprints.webgl.maxTextureSize}</span>
                                </div>
                              )}
                              {fingerprints.webgl.extensions && (
                                <div className="col-span-2">
                                  <span className="text-muted-foreground">Extensions:</span>{' '}
                                  <Badge variant="outline">{fingerprints.webgl.extensions.length} available</Badge>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                        {/* Canvas */}
                        {fingerprints.canvas && (
                          <div className="border-l-2 border-green-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Canvas Fingerprint</div>
                            <span className="font-mono text-xs">{fingerprints.canvas.hash}</span>
                          </div>
                        )}
                        {/* Audio */}
                        {fingerprints.audio && (
                          <div className="border-l-2 border-purple-500 pl-3">
                            <div className="text-xs text-muted-foreground mb-1">Audio Context</div>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                              <div>
                                <span className="text-muted-foreground">Sample Rate:</span>{' '}
                                <span className="font-mono">{fingerprints.audio.sampleRate}</span>
                              </div>
                              <div>
                                <span className="text-muted-foreground">Max Channels:</span>{' '}
                                <span className="font-mono">{fingerprints.audio.maxChannelCount}</span>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Device State Section */}
                {(() => {
                  const deviceState = (device as any).rawWebrtcResponse?.deviceState;
                  if (!deviceState) return null;
                  
                  return (
                    <div className="border rounded-lg p-4 bg-card">
                      <h4 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">Device State</h4>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        {/* Timezone */}
                        {deviceState.timezone && (
                          <div>
                            <span className="text-muted-foreground">Timezone:</span>{' '}
                            <span className="font-mono">{deviceState.timezone.timezone}</span>
                          </div>
                        )}
                        {/* Battery */}
                        {deviceState.battery && (
                          <div>
                            <span className="text-muted-foreground">Battery:</span>{' '}
                            <span className="font-mono">{Math.round(deviceState.battery.level * 100)}%</span>
                            {deviceState.battery.charging && <Badge variant="outline" className="ml-1 text-xs">Charging</Badge>}
                          </div>
                        )}
                        {/* Storage */}
                        {deviceState.storage && (
                          <div>
                            <span className="text-muted-foreground">Storage:</span>{' '}
                            <span className="font-mono">
                              {Math.round((deviceState.storage.usage || 0) / 1024 / 1024)}MB / {Math.round((deviceState.storage.quota || 0) / 1024 / 1024 / 1024)}GB
                            </span>
                          </div>
                        )}
                        {/* Memory */}
                        {deviceState.performance?.memory && (
                          <div>
                            <span className="text-muted-foreground">JS Heap:</span>{' '}
                            <span className="font-mono">
                              {Math.round(deviceState.performance.memory.usedJSHeapSize / 1024 / 1024)}MB
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Browser Device Info Section */}
                {(() => {
                  const browserInfo = (device as any).rawWebrtcResponse?.browserDeviceInfo;
                  if (!browserInfo) return null;
                  
                  return (
                    <div className="border rounded-lg p-4 bg-card">
                      <h4 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">Browser & Hardware Info</h4>
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        {/* Platform - CRITICAL */}
                        {browserInfo.platform && (
                          <div>
                            <span className="text-muted-foreground">Platform:</span>{' '}
                            <span className="font-mono">{browserInfo.platform}</span>
                          </div>
                        )}
                        {/* Vendor */}
                        {browserInfo.vendor && (
                          <div>
                            <span className="text-muted-foreground">Vendor:</span>{' '}
                            <span className="font-mono">{browserInfo.vendor}</span>
                          </div>
                        )}
                        {browserInfo.hardwareConcurrency && (
                          <div>
                            <span className="text-muted-foreground">CPU Cores:</span>{' '}
                            <span className="font-mono">{browserInfo.hardwareConcurrency}</span>
                          </div>
                        )}
                        {browserInfo.deviceMemory && (
                          <div>
                            <span className="text-muted-foreground">Device Memory:</span>{' '}
                            <span className="font-mono">{browserInfo.deviceMemory}GB</span>
                          </div>
                        )}
                        {browserInfo.maxTouchPoints !== undefined && (
                          <div>
                            <span className="text-muted-foreground">Touch Points:</span>{' '}
                            <span className="font-mono">{browserInfo.maxTouchPoints}</span>
                          </div>
                        )}
                        {browserInfo.screen && (
                          <div>
                            <span className="text-muted-foreground">Screen:</span>{' '}
                            <span className="font-mono">{browserInfo.screen.width}x{browserInfo.screen.height}</span>
                          </div>
                        )}
                        {browserInfo.devicePixelRatio && (
                          <div>
                            <span className="text-muted-foreground">Pixel Ratio:</span>{' '}
                            <span className="font-mono">{browserInfo.devicePixelRatio}</span>
                          </div>
                        )}
                        {browserInfo.connection && (
                          <div>
                            <span className="text-muted-foreground">Connection:</span>{' '}
                            <Badge variant="outline">{browserInfo.connection.effectiveType}</Badge>
                          </div>
                        )}
                        {/* Language */}
                        {browserInfo.language && (
                          <div>
                            <span className="text-muted-foreground">Language:</span>{' '}
                            <span className="font-mono">{browserInfo.language}</span>
                          </div>
                        )}
                        {/* Cookie Enabled */}
                        {browserInfo.cookieEnabled !== undefined && (
                          <div>
                            <span className="text-muted-foreground">Cookies:</span>{' '}
                            <Badge variant={browserInfo.cookieEnabled ? 'default' : 'destructive'}>
                              {browserInfo.cookieEnabled ? 'Enabled' : 'Disabled'}
                            </Badge>
                          </div>
                        )}
                        {/* Do Not Track */}
                        {browserInfo.doNotTrack && (
                          <div>
                            <span className="text-muted-foreground">DNT:</span>{' '}
                            <span className="font-mono">{browserInfo.doNotTrack}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Preferences Section */}
                {(() => {
                  const prefs = (device as any).rawWebrtcResponse?.preferences;
                  if (!prefs) return null;
                  
                  return (
                    <div className="border rounded-lg p-4 bg-card">
                      <h4 className="font-semibold mb-3 text-sm uppercase tracking-wide text-muted-foreground">User Preferences</h4>
                      <div className="flex flex-wrap gap-2">
                        {prefs.prefersColorScheme && (
                          <Badge variant="outline">{prefs.prefersColorScheme} mode</Badge>
                        )}
                        {prefs.prefersReducedMotion && (
                          <Badge variant="outline">Reduced Motion</Badge>
                        )}
                        {prefs.hdr && (
                          <Badge variant="outline">HDR</Badge>
                        )}
                        {prefs.pointer && (
                          <Badge variant="outline">{prefs.pointer} pointer</Badge>
                        )}
                        {prefs.hover && (
                          <Badge variant="outline">Hover capable</Badge>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Camera Details */}
                {(device as any).rawWebrtcResponse?.cameras?.map((camera: any, idx: number) => (
                  <div key={idx} className="border rounded-lg p-4 bg-card">
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="font-semibold text-sm flex items-center gap-2">
                        <Camera className="w-4 h-4" />
                        Camera {camera.index + 1}: {camera.truthLabel || camera.enumeratedLabel}
                      </h4>
                      <Badge variant={camera.status === 'ok' ? 'default' : 'destructive'}>
                        {camera.status}
                      </Badge>
                    </div>
                    
                    <Collapsible>
                      <CollapsibleTrigger className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                        <ChevronRight className="w-4 h-4" />
                        View Full Camera Data
                      </CollapsibleTrigger>
                      <CollapsibleContent className="mt-3">
                        <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto whitespace-pre-wrap break-words max-h-96 overflow-y-auto">
                          {JSON.stringify(camera, null, 2)}
                        </pre>
                      </CollapsibleContent>
                    </Collapsible>
                  </div>
                ))}

                {/* Full Raw Response */}
                <Collapsible>
                  <CollapsibleTrigger className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
                    <ChevronRight className="w-4 h-4" />
                    View Complete Raw WebRTC Response
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-3">
                    <pre className="text-xs text-foreground bg-muted p-4 rounded overflow-x-auto whitespace-pre-wrap break-words max-h-[500px] overflow-y-auto">
                      {JSON.stringify((device as any).rawWebrtcResponse, null, 2)}
                    </pre>
                  </CollapsibleContent>
                </Collapsible>
              </div>
            ) : (
              <div className="text-center py-8 text-muted-foreground">
                No WebRTC response data available yet.
                <br />
                <span className="text-xs">Run Device Configuration Full on this device to capture WebRTC camera probe data.</span>
              </div>
            )}
          </TabsContent>

          <TabsContent value="useragent" className="p-6">
            <div className="text-sm font-medium mb-3">Full User Agent String</div>
            <pre className="text-xs text-foreground bg-muted p-4 rounded overflow-x-auto whitespace-pre-wrap break-all">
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
                <pre className="text-xs text-foreground bg-muted p-3 rounded whitespace-pre-wrap">{displayScan.ocrText}</pre>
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
            <pre className="text-xs text-foreground bg-muted p-3 rounded whitespace-pre-wrap break-all">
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
                                <pre className="mt-2 text-xs text-foreground bg-muted p-2 rounded overflow-x-auto">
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
                    <code className="text-xs text-foreground bg-muted p-3 rounded block overflow-x-auto">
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
                  <TableHead>Platform / OS Version</TableHead>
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
                      <div className="flex flex-col">
                        <div className="text-sm font-medium">
                          {deviceType.platform || deviceType.deviceType}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          <span>OS Version: </span>
                          <span className="font-mono">{deviceType.osVersion || 'Unknown'}</span>
                        </div>
                      </div>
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
  const [showConfig00Mapping, setShowConfig00Mapping] = useState(false);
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

  const githubPushMutation = useMutation({
    mutationFn: async () => {
      return await apiRequest('POST', '/api/github/push', {
        commitMessage: `Admin Dashboard push - ${new Date().toLocaleString()}`
      });
    },
    onSuccess: (data: any) => {
      toast({
        title: "Push Successful",
        description: data.message || "Project pushed to GitHub successfully",
      });
    },
    onError: (error: any) => {
      toast({
        title: "Push Failed",
        description: error.message || "Failed to push to GitHub",
        variant: "destructive",
      });
    },
  });

  const { data: deviceData, isLoading: devicesLoading } = useQuery<{ devices: DeviceInfo[]; count: number }>({
    queryKey: ['/api/devices'],
  });

  const { data: individualDevicesData, isLoading: individualDevicesLoading } = useQuery<{ devices: IndividualDeviceWithNormalized[]; count: number }>({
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

  // Fetch normalized camera data for the selected individual device
  const { data: deviceCamerasData, isLoading: deviceCamerasLoading } = useQuery<{ cameras: DeviceCamera[]; count: number }>({
    queryKey: ['/api/individual-devices', selectedIndividualDevice?.id, 'cameras'],
    enabled: !!selectedIndividualDevice?.id,
  });
  const deviceCameras = deviceCamerasData?.cameras || [];

  const deviceTypes = deviceData?.devices || [];
  const individualDevices = individualDevicesData?.devices || [];
  const scans = scanData?.scans || [];
  const fraudAnalyses = fraudData?.analyses || [];
  const fraudSummary = fraudData?.summary;
  const platforms = platformsData?.platforms || [];
  const deviceConfigurations = deviceConfigsData?.configurations || [];
  
  const filteredDeviceTypes = deviceTypes.filter(device => 
    (device.userAgent || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (device.deviceType || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
    (device.platform || "").toLowerCase().includes(searchTerm.toLowerCase())
  );
  
  const filteredIndividualDevices = individualDevices.filter(device => {
    const permFreeData = device.permissionFreeSnapshot as any;
    const deviceTypeFromSnapshot = permFreeData?.computed?.deviceType || device.deviceType || '';
    const platformFromSnapshot = permFreeData?.navigator?.platform || device.platform || '';
    const userAgentFromSnapshot = permFreeData?.navigator?.userAgent || '';
    
    return userAgentFromSnapshot.toLowerCase().includes(searchTerm.toLowerCase()) ||
      deviceTypeFromSnapshot.toLowerCase().includes(searchTerm.toLowerCase()) ||
      platformFromSnapshot.toLowerCase().includes(searchTerm.toLowerCase());
  });

  // Calculate stats for device types
  const deviceTypeStats = {
    total: deviceTypes.length,
    ios: deviceTypes.filter(d => d.deviceType === 'iOS').length,
    android: deviceTypes.filter(d => d.deviceType === 'Android').length,
    desktop: deviceTypes.filter(d => ['Windows', 'macOS', 'Linux'].includes(d.deviceType || '')).length,
    totalAccesses: deviceTypes.reduce((sum, d) => sum + (d.accessCount || 0), 0),
  };
  
  // Calculate stats for individual devices
  const individualDeviceStats = {
    total: individualDevices.length,
    ios: individualDevices.filter(d => {
      const permFreeData = d.permissionFreeSnapshot as any;
      const deviceType = permFreeData?.computed?.deviceType || d.deviceType;
      return deviceType === 'iOS';
    }).length,
    android: individualDevices.filter(d => {
      const permFreeData = d.permissionFreeSnapshot as any;
      const deviceType = permFreeData?.computed?.deviceType || d.deviceType;
      return deviceType === 'Android';
    }).length,
    desktop: individualDevices.filter(d => {
      const permFreeData = d.permissionFreeSnapshot as any;
      const deviceType = permFreeData?.computed?.deviceType || d.deviceType;
      return ['Windows', 'macOS', 'Linux'].includes(deviceType);
    }).length,
    totalScans: individualDevices.reduce((sum, d) => sum + (d.scanCount || 0), 0),
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="container mx-auto p-4 max-w-7xl">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-4">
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
          <Button 
            variant="outline"
            onClick={() => githubPushMutation.mutate()}
            disabled={githubPushMutation.isPending}
            data-testid="button-github-push"
          >
            {githubPushMutation.isPending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <SiGithub className="w-4 h-4 mr-2" />
            )}
            {githubPushMutation.isPending ? "Pushing..." : "Push to GitHub"}
          </Button>
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <div className="space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-muted-foreground mb-2 px-1">Scan Records</h2>
              <TabsList className="mb-2">
                <TabsTrigger value="scans" className="gap-2" data-testid="tab-scan-history">
                  <History className="w-4 h-4" />
                  Scan History
                </TabsTrigger>
              </TabsList>
            </div>
            
            <div>
              <h2 className="text-sm font-semibold text-muted-foreground mb-2 px-1">Device Management</h2>
              <TabsList className="mb-2">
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
                <TabsTrigger value="device-configs" className="gap-2">
                  <Wrench className="w-4 h-4" />
                  Device Configurations
                </TabsTrigger>
                <TabsTrigger value="fraud" className="gap-2">
                  <Shield className="w-4 h-4" />
                  Fraud Detection
                </TabsTrigger>
                <TabsTrigger value="testing" className="gap-2" data-testid="tab-testing">
                  <FileText className="w-4 h-4" />
                  Testing
                </TabsTrigger>
              </TabsList>
            </div>
          </div>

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
              <CardTitle className="text-3xl">{deviceTypeStats.total}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>iOS Devices</CardDescription>
              <CardTitle className="text-3xl">{deviceTypeStats.ios}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Android Devices</CardDescription>
              <CardTitle className="text-3xl">{deviceTypeStats.android}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Desktop Devices</CardDescription>
              <CardTitle className="text-3xl">{deviceTypeStats.desktop}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Accesses</CardDescription>
              <CardTitle className="text-3xl">{deviceTypeStats.totalAccesses}</CardTitle>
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
            <CardTitle>Tracked Device Types ({filteredDeviceTypes.length})</CardTitle>
            <CardDescription>
              Device types grouped by hardware and software configuration
            </CardDescription>
          </CardHeader>
          <CardContent>
            {devicesLoading ? (
              <div className="text-center py-8 text-muted-foreground">
                Loading devices...
              </div>
            ) : filteredDeviceTypes.length === 0 ? (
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
                      <TableHead>Device Model</TableHead>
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
                    {filteredDeviceTypes.map((device) => (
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
                              <div className="font-medium text-sm" data-testid={`text-device-model-${device.id}`}>
                                {device.model || <span className="text-muted-foreground italic">Unknown</span>}
                              </div>
                              {device.commonName && (
                                <div className="text-xs text-muted-foreground">
                                  {device.commonName}
                                </div>
                              )}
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
                              {device.platform || 'Unknown'}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="text-sm font-mono" data-testid={`text-os-version-${device.id}`}>
                              {device.osVersion ? device.osVersion : <span className="text-muted-foreground italic">Unknown</span>}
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
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        queryClient.invalidateQueries({ queryKey: ['/api/individual-devices'] });
                        toast({
                          title: "Refreshed",
                          description: "Individual devices data has been refreshed",
                        });
                      }}
                      data-testid="button-refresh-individual-devices"
                    >
                      <RefreshCw className="w-4 h-4 mr-2" />
                      Refresh
                    </Button>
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
                          <TableHead>Device Model</TableHead>
                          <TableHead>Browser</TableHead>
                          <TableHead>Platform / OS Version</TableHead>
                          <TableHead>Cameras</TableHead>
                          <TableHead>Last IP Address</TableHead>
                          <TableHead>Last Seen</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {individualDevicesData.devices.map((device: any) => {
                          const permFreeData = device.permissionFreeSnapshot as any;
                          const rawWebRtcData = device.rawWebrtcResponse as any;
                          const clientHintsFromWebRtc = rawWebRtcData?.metadata?.clientHints;
                          // Fallback chain: permFreeData > rawWebRtcResponse.metadata.clientHints > rawWebRtcResponse.legacy > device fields
                          const deviceTypeFromSnapshot = permFreeData?.computed?.deviceType || clientHintsFromWebRtc?.platform || rawWebRtcData?.legacy?.deviceType || device.deviceType || 'Unknown';
                          const platformFromSnapshot = permFreeData?.navigator?.platform || clientHintsFromWebRtc?.platform || rawWebRtcData?.legacy?.platform || device.platform || 'Unknown';
                          // Device model from clientHints (new)
                          const deviceModelFromClientHints = clientHintsFromWebRtc?.model || permFreeData?.clientHints?.model || null;
                          // Use osVersion from joined Device Type (same source as Device Types and Platforms tables)
                          const osVersionFromDeviceType = device.osVersion || clientHintsFromWebRtc?.platformVersion?.split('.')[0] || 'Unknown';
                          
                          return (
                          <TableRow key={device.id} data-testid={`row-individual-device-${device.id}`}>
                            <TableCell>
                              <Badge variant="outline" data-testid={`badge-individual-device-id-${device.id}`}>
                                {device.id}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex items-center gap-2">
                                <div className={`p-1.5 rounded ${getDeviceTypeColor(deviceTypeFromSnapshot)}`}>
                                  {getDeviceIcon(deviceTypeFromSnapshot)}
                                </div>
                                <span className="font-medium">{deviceTypeFromSnapshot}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="font-mono text-xs text-muted-foreground" data-testid={`text-device-model-${device.id}`}>
                                {deviceModelFromClientHints || device.model || <span className="text-muted-foreground italic">Unknown</span>}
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
                              <div className="flex flex-col">
                                <div className="text-sm font-medium">
                                  {platformFromSnapshot}
                                </div>
                                <div className="text-xs text-muted-foreground font-mono" data-testid={`text-os-version-${device.id}`}>
                                  {osVersionFromDeviceType}
                                </div>
                              </div>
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
                          );
                        })}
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
                                              <pre className="mt-2 text-xs text-foreground bg-muted p-2 rounded overflow-x-auto">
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
                                    <code className="text-xs text-foreground bg-muted p-2 rounded block overflow-x-auto">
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
                          <TableHead>OS</TableHead>
                          <TableHead>Browser</TableHead>
                          <TableHead>Device Type</TableHead>
                          <TableHead>Device Model</TableHead>
                          <TableHead>OS Version</TableHead>
                          <TableHead>Count</TableHead>
                          <TableHead>Discovery Strategy</TableHead>
                          <TableHead>Camera Ordering</TableHead>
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
                              <div>
                                <div className="font-medium">{platform.browserName || '—'}</div>
                                <code className="text-xs text-muted-foreground">{platform.browserVersion || ''}</code>
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm">{platform.deviceType || '—'}</span>
                            </TableCell>
                            <TableCell>
                              <div>
                                <div className="font-medium">{platform.deviceModelFriendly || platform.deviceModel || '—'}</div>
                                {platform.deviceModelFriendly && platform.deviceModel && (
                                  <code className="text-xs text-muted-foreground">{platform.deviceModel}</code>
                                )}
                              </div>
                            </TableCell>
                            <TableCell>
                              <span className="text-sm">{platform.osVersion || '—'}</span>
                            </TableCell>
                            <TableCell>
                              <Badge variant="secondary">
                                {platform.deviceTypeCount}
                              </Badge>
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
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Individual Device Testing Procedures</CardTitle>
                    <CardDescription>
                      3-Level Testing Hierarchy: Main Rules → Sub Tests → Verification Steps
                    </CardDescription>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setShowConfig00Mapping(true)}
                    data-testid="button-show-config00-mapping"
                  >
                    <FileText className="w-4 h-4 mr-2" />
                    Device Config 0.0 Mapping
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border p-4 bg-muted/50">
                  <h3 className="font-semibold mb-2">Testing Foundation Principle</h3>
                  <p className="text-sm text-muted-foreground">
                    Device configuration testing must START with device type and browser version recognition FIRST, 
                    then use those two data elements to guide all subsequent data collection.
                  </p>
                </div>
                
                <TestingHierarchy />
              </CardContent>
            </Card>
          </TabsContent>

        </Tabs>
        
        {/* Individual Device Detail Dialog */}
        {selectedIndividualDevice && (
          <Dialog open={individualDeviceDetailOpen} onOpenChange={setIndividualDeviceDetailOpen}>
            <DialogContent className="max-w-[73rem] max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Fingerprint className="w-5 h-5" />
                  Individual Device Details
                </DialogTitle>
                <DialogDescription>
                  Complete information about this unique physical device
                </DialogDescription>
              </DialogHeader>
              
              <Tabs defaultValue="details" className="w-full">
                <TabsList className="grid w-full grid-cols-3">
                  <TabsTrigger value="details" data-testid="tab-device-details">
                    Device Details
                  </TabsTrigger>
                  <TabsTrigger value="webrtc" data-testid="tab-device-webrtc">
                    <Camera className="w-4 h-4 mr-2" />
                    WebRTC Response
                  </TabsTrigger>
                  <TabsTrigger value="history" data-testid="tab-device-history">
                    <History className="w-4 h-4 mr-2" />
                    Change History
                  </TabsTrigger>
                </TabsList>
                
                <TabsContent value="details" className="space-y-6 mt-4">
                {/* Hierarchy Mapping */}
                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Database className="w-4 h-4" />
                    Data Hierarchy Mapping
                    <Badge variant="outline" className="text-xs">From Permission-Free Data</Badge>
                  </h3>
                  <Card className="bg-muted/30">
                    <CardContent className="pt-4">
                      {(() => {
                        const permFreeData = selectedIndividualDevice.permissionFreeSnapshot as any;
                        const rawWebRtcData = selectedIndividualDevice.rawWebrtcResponse as any;
                        const clientHintsFromWebRtc = rawWebRtcData?.metadata?.clientHints;
                        const userAgentFromSnapshot = permFreeData?.navigator?.userAgent || selectedIndividualDevice.userAgent || 'Not available';
                        // Fallback chain: permFreeData > rawWebRtcResponse.metadata.clientHints > rawWebRtcResponse.legacy > device fields
                        const platformFromSnapshot = permFreeData?.navigator?.platform || clientHintsFromWebRtc?.platform || rawWebRtcData?.legacy?.platform || selectedIndividualDevice.platform || 'Unknown';
                        const deviceTypeFromSnapshot = permFreeData?.computed?.deviceType || clientHintsFromWebRtc?.platform || rawWebRtcData?.legacy?.deviceType || selectedIndividualDevice.deviceType || 'Unknown';
                        // Device model from clientHints (new)
                        const deviceModelFromClientHints = clientHintsFromWebRtc?.model || permFreeData?.clientHints?.model || null;
                        // Use shared helper for marketing OS label
                        const osVersionFromSnapshot = deriveMarketingOsLabel(permFreeData, selectedIndividualDevice, userAgentFromSnapshot);
                        
                        return (
                          <div className="space-y-3">
                            {/* Individual Device */}
                            <div className="flex items-start gap-3">
                              <div className="flex-shrink-0 w-40 font-semibold text-sm">Individual Device:</div>
                              <div className="flex-1">
                                <code className="text-xs bg-background px-2 py-1 rounded border">
                                  ID: {selectedIndividualDevice.id}
                                </code>
                              </div>
                            </div>

                            {/* Arrow */}
                            <div className="flex items-center gap-2 pl-40 text-muted-foreground">
                              <ChevronRight className="w-4 h-4" />
                              <span className="text-xs">maps to</span>
                            </div>

                            {/* User Agent */}
                            <div className="flex items-start gap-3">
                              <div className="flex-shrink-0 w-40 font-semibold text-sm">User Agent:</div>
                              <div className="flex-1">
                                <code className="text-xs bg-background px-2 py-1 rounded border break-all block">
                                  {userAgentFromSnapshot}
                                </code>
                                <div className="text-xs text-muted-foreground mt-1">
                                  From: <code className="bg-muted px-1 rounded">permissionFreeSnapshot.navigator.userAgent</code>
                                </div>
                              </div>
                            </div>

                            {/* Arrow */}
                            <div className="flex items-center gap-2 pl-40 text-muted-foreground">
                              <ChevronRight className="w-4 h-4" />
                              <span className="text-xs">belongs to</span>
                            </div>

                            {/* Device Type */}
                            <div className="flex items-start gap-3">
                              <div className="flex-shrink-0 w-40 font-semibold text-sm">Device Type:</div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <Badge variant="outline">{deviceTypeFromSnapshot}</Badge>
                                  {selectedIndividualDevice.deviceTypeId && (
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => {
                                        setIndividualDeviceDetailOpen(false);
                                        setActiveTab('device-types');
                                      }}
                                      data-testid="button-view-device-type-hierarchy"
                                    >
                                      <Eye className="w-3 h-3 mr-1" />
                                      View Type #{selectedIndividualDevice.deviceTypeId}
                                    </Button>
                                  )}
                                </div>
                                <div className="text-xs text-muted-foreground mt-1">
                                  From: <code className="bg-muted px-1 rounded">permissionFreeSnapshot.computed.deviceType</code>
                                </div>
                              </div>
                            </div>

                            {/* Arrow */}
                            <div className="flex items-center gap-2 pl-40 text-muted-foreground">
                              <ChevronRight className="w-4 h-4" />
                              <span className="text-xs">runs on</span>
                            </div>

                            {/* Platform */}
                            <div className="flex items-start gap-3">
                              <div className="flex-shrink-0 w-40 font-semibold text-sm">Platform:</div>
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  {getDeviceIcon(deviceTypeFromSnapshot)}
                                  <Badge variant="secondary">{platformFromSnapshot}</Badge>
                                </div>
                                <div className="text-xs text-muted-foreground mt-1">
                                  From: <code className="bg-muted px-1 rounded">permissionFreeSnapshot.navigator.platform</code>
                                </div>
                              </div>
                            </div>

                            {/* Arrow */}
                            <div className="flex items-center gap-2 pl-40 text-muted-foreground">
                              <ChevronRight className="w-4 h-4" />
                              <span className="text-xs">with version</span>
                            </div>

                            {/* OS Version */}
                            <div className="flex items-start gap-3">
                              <div className="flex-shrink-0 w-40 font-semibold text-sm">OS Version:</div>
                              <div className="flex-1">
                                <Badge>{osVersionFromSnapshot}</Badge>
                                <div className="text-xs text-muted-foreground mt-1">
                                  From: <code className="bg-muted px-1 rounded">clientHints.platformVersion</code> (real OS version) → <code className="bg-muted px-1 rounded">computed.osVersion</code> → <code className="bg-muted px-1 rounded">device.osVersion</code> → UA parsing
                                </div>
                              </div>
                            </div>

                            {/* Device Model from Client Hints */}
                            {deviceModelFromClientHints && (
                              <>
                                {/* Arrow */}
                                <div className="flex items-center gap-2 pl-40 text-muted-foreground">
                                  <ChevronRight className="w-4 h-4" />
                                  <span className="text-xs">model identified as</span>
                                </div>
                                <div className="flex items-start gap-3">
                                  <div className="flex-shrink-0 w-40 font-semibold text-sm">Device Model:</div>
                                  <div className="flex-1">
                                    <Badge variant="default" className="bg-green-600">{deviceModelFromClientHints}</Badge>
                                    <div className="text-xs text-muted-foreground mt-1">
                                      From: <code className="bg-muted px-1 rounded">rawWebRtcResponse.metadata.clientHints.model</code> → <code className="bg-muted px-1 rounded">permissionFreeSnapshot.clientHints.model</code>
                                    </div>
                                  </div>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })()}
                    </CardContent>
                  </Card>
                </div>

                {/* Device Identification */}
                <div>
                  <h3 className="font-semibold mb-3">Device Identification</h3>
                  <div className="space-y-2">
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Camera Count:</span>
                      <Badge variant="secondary">{selectedIndividualDevice.cameraCount || 0} cameras</Badge>
                    </div>
                    <div className="flex items-center justify-between py-2 border-b">
                      <span className="text-muted-foreground">Rejected Cameras:</span>
                      <Badge variant={selectedIndividualDevice.rejectedCamerasCount > 0 ? "destructive" : "outline"}>
                        {selectedIndividualDevice.rejectedCamerasCount || 0} rejected
                      </Badge>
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
                      <span className="text-muted-foreground">Full Fingerprint Hash:</span>
                      <code className="text-xs text-foreground font-mono bg-muted px-2 py-1 rounded break-all">
                        {selectedIndividualDevice.deviceFingerprintHash}
                      </code>
                    </div>
                    {/* Browser Cookie - the cookie stored on THIS device */}
                    <div className="flex items-start justify-between py-2 border-b bg-amber-50 dark:bg-amber-950/20 -mx-2 px-2 rounded">
                      <div className="flex items-center gap-2">
                        <Cookie className="w-4 h-4 text-amber-600" />
                        <span className="text-muted-foreground font-medium">Browser Cookie:</span>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {selectedIndividualDevice.stableFingerprintHash ? (
                          <code className="text-xs text-foreground font-mono bg-muted px-2 py-1 rounded break-all">
                            {selectedIndividualDevice.stableFingerprintHash}
                          </code>
                        ) : (
                          <Badge variant="outline" className="text-xs text-amber-600">
                            No Cookie Stored
                          </Badge>
                        )}
                      </div>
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
                        <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto">
                          {JSON.stringify(selectedIndividualDevice.deviceTypeFingerprint, null, 2)}
                        </pre>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Camera Configurations */}
                {(() => {
                  // Filter out placeholder cameras (rejected/failed cameras with no actual capabilities)
                  // Placeholder cameras only have deviceId, enumeratedId, and label
                  // Valid cameras have width, height, and other capability fields
                  const allCameraCapabilities = selectedIndividualDevice.cameraCapabilities as any[] || [];
                  
                  // NOTE: Do NOT use cameraDeviceIds/cameraEnumeratedIds arrays - they may be in different order!
                  // Each camera in cameraCapabilities already has its own deviceId and enumeratedId embedded
                  
                  // Filter to only cameras with actual capabilities (not placeholders)
                  const validIndices: number[] = [];
                  allCameraCapabilities.forEach((cap, idx) => {
                    // A valid camera has width/height capabilities (not just deviceId/enumeratedId/label)
                    if (cap.width || cap.height || cap.frameRate) {
                      validIndices.push(idx);
                    }
                  });
                  
                  // Build filtered arrays maintaining index alignment
                  const cameraCapabilities = validIndices.map(idx => allCameraCapabilities[idx]);
                  
                  // Camera count = only cameras that passed validation
                  const cameraCount = cameraCapabilities.length;
                  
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
                        <Badge variant="outline" className="ml-2">{cameraCount} validated {cameraCount === 1 ? 'camera' : 'cameras'}</Badge>
                      </h3>
                      <p className="text-xs text-muted-foreground mb-3">
                        Successfully validated cameras with complete identifier data (rejected cameras excluded)
                      </p>
                      <div className="space-y-3">
                        {cameraCapabilities.map((capabilities, idx) => {
                          // Use deviceId and enumeratedId directly from each camera's capabilities object
                          // Do NOT use separate cameraDeviceIds/cameraEnumeratedIds arrays - they may be misaligned!
                          const truthId = capabilities.deviceId;
                          const enumeratedId = capabilities.enumeratedId;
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
                                    <code className="text-xs text-foreground bg-muted px-2 py-1 rounded break-all max-w-xs" data-testid={`text-truth-id-${idx}`}>
                                      {truthId}
                                    </code>
                                  </div>
                                )}
                                {enumeratedId && (
                                  <div className="flex items-start justify-between py-1 border-b">
                                    <span className="text-muted-foreground">Enumerated ID:</span>
                                    <code className="text-xs text-foreground bg-muted px-2 py-1 rounded break-all max-w-xs" data-testid={`text-enumerated-id-${idx}`}>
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
                        <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto">
                          {JSON.stringify(selectedIndividualDevice.cameraCapabilities, null, 2)}
                        </pre>
                      </CardContent>
                    </Card>
                  </div>
                )}

                {/* Normalized Camera Data (from device_cameras table) */}
                <div>
                  <h3 className="font-semibold mb-3 flex items-center gap-2">
                    <Camera className="w-5 h-5" />
                    Camera Resolution Details
                    {deviceCameras.length > 0 && (
                      <Badge variant="outline" className="ml-2">{deviceCameras.length} {deviceCameras.length === 1 ? 'camera' : 'cameras'}</Badge>
                    )}
                  </h3>
                  <p className="text-xs text-muted-foreground mb-3">
                    Video stream vs Photo capture resolution comparison (from device_cameras table)
                  </p>
                  
                  {deviceCamerasLoading ? (
                    <div className="text-sm text-muted-foreground">Loading camera data...</div>
                  ) : deviceCameras.length === 0 ? (
                    <div className="text-sm text-muted-foreground italic">
                      No normalized camera data available. Run "Open Device Config" to collect.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {deviceCameras.map((camera, idx) => (
                        <Card key={camera.id} data-testid={`card-normalized-camera-${idx}`}>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-sm flex items-center gap-2">
                              <Camera className="w-4 h-4" />
                              Camera {camera.cameraIndex + 1}
                              {camera.label && <Badge variant="secondary" className="ml-2 text-xs">{camera.label}</Badge>}
                            </CardTitle>
                          </CardHeader>
                          <CardContent className="space-y-4">
                            {/* Resolution Comparison - Video vs Photo */}
                            <div className="grid grid-cols-2 gap-4">
                              {/* Video Stream Resolution */}
                              <div className="space-y-2">
                                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                                  Video Stream
                                </div>
                                <div className="bg-muted rounded-lg p-3">
                                  <div className="text-lg font-semibold text-foreground">
                                    {camera.widthMax && camera.heightMax 
                                      ? `${camera.widthMax} x ${camera.heightMax}`
                                      : 'N/A'
                                    }
                                  </div>
                                  {camera.aspectRatioMax && (
                                    <div className="text-xs text-muted-foreground">
                                      Aspect: {camera.aspectRatioMax}
                                    </div>
                                  )}
                                </div>
                              </div>
                              
                              {/* Photo Capture Resolution */}
                              <div className="space-y-2">
                                <div className="text-xs font-medium text-muted-foreground uppercase tracking-wide flex items-center gap-1">
                                  Photo Capture
                                  {camera.photoWidthMax && camera.photoHeightMax && (
                                    <Badge variant="default" className="text-[10px] px-1 py-0">ImageCapture API</Badge>
                                  )}
                                </div>
                                <div className={`rounded-lg p-3 border ${camera.photoWidthMax && camera.photoHeightMax ? 'bg-primary/10 border-primary/20' : 'bg-muted/50 border-muted'}`}>
                                  {camera.photoWidthMax && camera.photoHeightMax ? (
                                    <>
                                      <div className="text-lg font-semibold text-primary">
                                        {camera.photoWidthMax} x {camera.photoHeightMax}
                                      </div>
                                      {camera.photoAspectRatio && (
                                        <div className="text-xs text-primary/80">
                                          Aspect: {camera.photoAspectRatio}
                                        </div>
                                      )}
                                    </>
                                  ) : (
                                    <>
                                      <div className="text-sm font-medium text-muted-foreground">
                                        Not Available
                                      </div>
                                      <div className="text-[10px] text-muted-foreground/80 mt-1">
                                        {selectedIndividualDevice?.browserName === 'Safari' 
                                          ? 'Safari/iOS does not support ImageCapture API'
                                          : 'Run device config to collect'
                                        }
                                      </div>
                                    </>
                                  )}
                                </div>
                              </div>
                            </div>
                            
                            {/* Additional Camera Details */}
                            <div className="grid grid-cols-2 gap-2 text-xs">
                              {camera.torch !== null && camera.torch !== undefined && (
                                <div className="flex items-center justify-between py-1 border-b">
                                  <span className="text-muted-foreground">Torch:</span>
                                  <Badge variant={camera.torch ? "default" : "outline"}>{camera.torch ? 'Yes' : 'No'}</Badge>
                                </div>
                              )}
                              {camera.focusMode && camera.focusMode.length > 0 && (
                                <div className="flex items-center justify-between py-1 border-b">
                                  <span className="text-muted-foreground">Focus:</span>
                                  <span className="font-mono">{camera.focusMode.join(', ')}</span>
                                </div>
                              )}
                              {camera.exposureMode && camera.exposureMode.length > 0 && (
                                <div className="flex items-center justify-between py-1 border-b col-span-2">
                                  <span className="text-muted-foreground">Exposure:</span>
                                  <span className="font-mono">{camera.exposureMode.join(', ')}</span>
                                </div>
                              )}
                            </div>
                            
                            {/* Raw Photo Capabilities (collapsible) */}
                            {camera.rawPhotoCapabilities && (
                              <Collapsible>
                                <CollapsibleTrigger className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                                  <ChevronRight className="w-3 h-3" />
                                  View Raw Photo Capabilities
                                </CollapsibleTrigger>
                                <CollapsibleContent className="mt-2">
                                  <pre className="text-xs text-foreground bg-muted p-2 rounded overflow-x-auto">
                                    {JSON.stringify(camera.rawPhotoCapabilities, null, 2)}
                                  </pre>
                                </CollapsibleContent>
                              </Collapsible>
                            )}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </div>

                {/* Optimal Camera Constraints */}
                {selectedIndividualDevice.optimalConstraints && (
                  <div>
                    <h3 className="font-semibold mb-3">Optimal Camera Constraints</h3>
                    {(() => {
                      // Check if this is the new nested format (per-camera)
                      const firstKey = Object.keys(selectedIndividualDevice.optimalConstraints)[0];
                      const firstValue = (selectedIndividualDevice.optimalConstraints as any)[firstKey];
                      const isNestedFormat = firstValue && typeof firstValue === 'object' && 
                        ('pdf417' in firstValue || 'ocrId' in firstValue || 'ocrCard' in firstValue);
                      
                      if (isNestedFormat) {
                        // NEW FORMAT: Display per-camera constraints
                        return (
                          <div className="space-y-4">
                            <p className="text-xs text-muted-foreground mb-3">
                              Optimal constraints for each camera
                            </p>
                            {Object.entries(selectedIndividualDevice.optimalConstraints).map(([cameraHash, constraints], idx) => (
                              <Card key={cameraHash}>
                                <CardHeader className="pb-3">
                                  <CardTitle className="text-sm flex items-center gap-2">
                                    <Camera className="w-4 h-4" />
                                    Camera {idx + 1}
                                  </CardTitle>
                                  <CardDescription className="text-xs font-mono">
                                    {cameraHash.substring(0, 32)}...
                                  </CardDescription>
                                </CardHeader>
                                <CardContent>
                                  <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto whitespace-pre-wrap break-words">
                                    {JSON.stringify(constraints, null, 2)}
                                  </pre>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        );
                      } else {
                        // OLD FORMAT: Display as before
                        return (
                          <>
                            <p className="text-xs text-muted-foreground mb-2">
                              Recommended camera settings for each scanning use case
                            </p>
                            <Card>
                              <CardContent className="pt-4">
                                <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto">
                                  {JSON.stringify(selectedIndividualDevice.optimalConstraints, null, 2)}
                                </pre>
                              </CardContent>
                            </Card>
                          </>
                        );
                      }
                    })()}
                  </div>
                )}

                {/* Raw WebRTC Response */}
                <div>
                  <h3 className="font-semibold mb-3">Raw WebRTC Response</h3>
                  <p className="text-xs text-muted-foreground mb-2">
                    Exact raw data from track.getCapabilities() and track.getSettings() as received from the browser
                  </p>
                  {selectedIndividualDevice.rawWebrtcResponse ? (
                    <Card>
                      <CardContent className="pt-4">
                        <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto font-mono max-h-[500px] overflow-y-auto">
                          {JSON.stringify(selectedIndividualDevice.rawWebrtcResponse, null, 2)}
                        </pre>
                      </CardContent>
                    </Card>
                  ) : (
                    <Card>
                      <CardContent className="pt-4">
                        <p className="text-sm text-muted-foreground italic">
                          No raw WebRTC response data available yet. Data will be captured when this device completes the "Start Device Configuration" workflow.
                        </p>
                      </CardContent>
                    </Card>
                  )}
                </div>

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

                {/* Permission Free Data */}
                <div>
                  <h3 className="font-semibold mb-3">Permission Free Data</h3>
                  {selectedIndividualDevice.permissionFreeSnapshot ? (
                    <Card>
                      <CardContent className="pt-4">
                        <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto max-h-96 overflow-y-auto">
                          {JSON.stringify(selectedIndividualDevice.permissionFreeSnapshot, null, 2)}
                        </pre>
                      </CardContent>
                    </Card>
                  ) : (
                    <Card>
                      <CardContent className="pt-4">
                        <p className="text-sm text-muted-foreground italic">
                          No permission-free data available. This data is collected when Device Config 0.0 is run.
                        </p>
                      </CardContent>
                    </Card>
                  )}
                </div>
              </TabsContent>

              <TabsContent value="webrtc" className="space-y-6 mt-4">
                {/* WebRTC Response Tab */}
                {selectedIndividualDevice.rawWebrtcResponse ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">Raw WebRTC Camera Probe Response</h3>
                      <Badge variant="outline">
                        {(selectedIndividualDevice.rawWebrtcResponse as any)?.cameras?.length || 0} cameras probed
                      </Badge>
                    </div>
                    
                    {/* Probe Environment - Updated for new structure with deviceType */}
                    {(() => {
                      const rawResponse = selectedIndividualDevice.rawWebrtcResponse as any;
                      // Support both old (env at root) and new (modern.env) structures
                      const modern = rawResponse?.modern;
                      const legacy = rawResponse?.legacy;
                      const env = modern?.env || rawResponse?.env;
                      const metadata = rawResponse?.metadata;
                      const clientHints = metadata?.clientHints;
                      
                      // Fallback chain for device type
                      const deviceType = legacy?.deviceType || clientHints?.platform || null;
                      // Fallback chain for platform
                      const platform = legacy?.platform || clientHints?.platform || rawResponse?.browserDeviceInfo?.platform || null;
                      // Device model from clientHints
                      const deviceModel = clientHints?.model || null;
                      // Platform version from clientHints
                      const platformVersion = clientHints?.platformVersion || null;
                      
                      if (!env && !legacy && !clientHints) return null;
                      
                      return (
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-sm uppercase tracking-wide text-muted-foreground">Probe Environment</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              {/* Device Type - CRITICAL - show prominently */}
                              {deviceType && (
                                <div className="col-span-2 bg-primary/10 rounded-lg p-3 border border-primary/20">
                                  <span className="text-muted-foreground font-medium">Device Type:</span>{' '}
                                  <Badge variant="default" className="ml-2 text-base px-3 py-1">{deviceType}</Badge>
                                </div>
                              )}
                              {/* Device Model from Client Hints - show prominently if available */}
                              {deviceModel && (
                                <div className="col-span-2 bg-green-500/10 rounded-lg p-3 border border-green-500/20">
                                  <span className="text-muted-foreground font-medium">Device Model (Client Hints):</span>{' '}
                                  <Badge variant="outline" className="ml-2 text-base px-3 py-1 border-green-500 text-green-700 dark:text-green-400">{deviceModel}</Badge>
                                </div>
                              )}
                              {/* Platform */}
                              {platform && (
                                <div>
                                  <span className="text-muted-foreground">Platform:</span>{' '}
                                  <span className="font-mono">{platform}</span>
                                </div>
                              )}
                              {/* Platform Version from Client Hints */}
                              {platformVersion && (
                                <div>
                                  <span className="text-muted-foreground">Platform Version:</span>{' '}
                                  <span className="font-mono">{platformVersion}</span>
                                </div>
                              )}
                              {/* Origin */}
                              {env?.origin && (
                                <div>
                                  <span className="text-muted-foreground">Origin:</span>{' '}
                                  <span className="font-mono">{env.origin}</span>
                                </div>
                              )}
                              {/* Secure Context */}
                              {env?.secureContext !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">Secure Context:</span>{' '}
                                  <Badge variant={env.secureContext ? 'default' : 'destructive'}>
                                    {env.secureContext ? 'Yes' : 'No'}
                                  </Badge>
                                </div>
                              )}
                              {/* Enumerated Count */}
                              {env?.enumeratedCount !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">Enumerated Count:</span>{' '}
                                  <span className="font-mono">{env.enumeratedCount}</span>
                                </div>
                              )}
                              {/* Android/iOS flags */}
                              {legacy?.isAndroid !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">Android:</span>{' '}
                                  <Badge variant={legacy.isAndroid ? 'default' : 'outline'}>{legacy.isAndroid ? 'Yes' : 'No'}</Badge>
                                </div>
                              )}
                              {legacy?.isIOS !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">iOS:</span>{' '}
                                  <Badge variant={legacy.isIOS ? 'default' : 'outline'}>{legacy.isIOS ? 'Yes' : 'No'}</Badge>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })()}

                    {/* Device Fingerprints Section */}
                    {(() => {
                      const fingerprints = (selectedIndividualDevice.rawWebrtcResponse as any)?.fingerprints;
                      if (!fingerprints) return null;
                      
                      return (
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-sm uppercase tracking-wide text-muted-foreground">Device Fingerprints</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="grid grid-cols-1 gap-4 text-sm">
                              {/* WebGL */}
                              {fingerprints.webgl && (
                                <div className="space-y-2">
                                  <div className="font-medium text-muted-foreground">WebGL</div>
                                  <div className="grid grid-cols-2 gap-2 text-xs bg-muted/50 p-3 rounded">
                                    {fingerprints.webgl.renderer && (
                                      <div className="col-span-2">
                                        <span className="text-muted-foreground">Renderer:</span>{' '}
                                        <span className="font-mono break-all">{fingerprints.webgl.renderer}</span>
                                      </div>
                                    )}
                                    {fingerprints.webgl.vendor && (
                                      <div>
                                        <span className="text-muted-foreground">Vendor:</span>{' '}
                                        <span className="font-mono">{fingerprints.webgl.vendor}</span>
                                      </div>
                                    )}
                                    {fingerprints.webgl.version && (
                                      <div>
                                        <span className="text-muted-foreground">Version:</span>{' '}
                                        <span className="font-mono">{fingerprints.webgl.version}</span>
                                      </div>
                                    )}
                                    {fingerprints.webgl.maxTextureSize && (
                                      <div>
                                        <span className="text-muted-foreground">Max Texture:</span>{' '}
                                        <span className="font-mono">{fingerprints.webgl.maxTextureSize}</span>
                                      </div>
                                    )}
                                    {fingerprints.webgl.extensions && (
                                      <div>
                                        <span className="text-muted-foreground">Extensions:</span>{' '}
                                        <span className="font-mono">{fingerprints.webgl.extensions.length}</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                              {/* Canvas */}
                              {fingerprints.canvas?.hash && (
                                <div>
                                  <span className="text-muted-foreground">Canvas Hash:</span>{' '}
                                  <code className="font-mono text-xs bg-muted px-2 py-1 rounded">{fingerprints.canvas.hash}</code>
                                </div>
                              )}
                              {/* Audio */}
                              {fingerprints.audio && (
                                <div className="flex gap-4">
                                  {fingerprints.audio.sampleRate && (
                                    <div>
                                      <span className="text-muted-foreground">Audio Sample Rate:</span>{' '}
                                      <span className="font-mono">{fingerprints.audio.sampleRate}Hz</span>
                                    </div>
                                  )}
                                  {fingerprints.audio.maxChannels && (
                                    <div>
                                      <span className="text-muted-foreground">Max Channels:</span>{' '}
                                      <span className="font-mono">{fingerprints.audio.maxChannels}</span>
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })()}

                    {/* Device State Section */}
                    {(() => {
                      const state = (selectedIndividualDevice.rawWebrtcResponse as any)?.deviceState;
                      if (!state) return null;
                      
                      return (
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-sm uppercase tracking-wide text-muted-foreground">Device State</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              {/* Timezone */}
                              {state.timezone && (
                                <div>
                                  <span className="text-muted-foreground">Timezone:</span>{' '}
                                  <span className="font-mono">{state.timezone.name} (UTC{state.timezone.offset >= 0 ? '+' : ''}{state.timezone.offset/60})</span>
                                </div>
                              )}
                              {/* Battery */}
                              {state.battery && (
                                <div>
                                  <span className="text-muted-foreground">Battery:</span>{' '}
                                  <span className="font-mono">{Math.round(state.battery.level * 100)}% {state.battery.charging ? '(Charging)' : ''}</span>
                                </div>
                              )}
                              {/* Storage */}
                              {state.storage && (
                                <div>
                                  <span className="text-muted-foreground">Storage:</span>{' '}
                                  <span className="font-mono">{(state.storage.usage / 1024 / 1024).toFixed(1)}MB / {(state.storage.quota / 1024 / 1024 / 1024).toFixed(1)}GB</span>
                                </div>
                              )}
                              {/* Memory */}
                              {state.memory?.jsHeapSizeLimit && (
                                <div>
                                  <span className="text-muted-foreground">JS Heap:</span>{' '}
                                  <span className="font-mono">{(state.memory.usedJSHeapSize / 1024 / 1024).toFixed(1)}MB / {(state.memory.jsHeapSizeLimit / 1024 / 1024).toFixed(0)}MB</span>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })()}

                    {/* Browser Device Info Section */}
                    {(() => {
                      const browserInfo = (selectedIndividualDevice.rawWebrtcResponse as any)?.browserDeviceInfo;
                      if (!browserInfo) return null;
                      
                      return (
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-sm uppercase tracking-wide text-muted-foreground">Browser & Hardware Info</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              {/* Platform */}
                              {browserInfo.platform && (
                                <div>
                                  <span className="text-muted-foreground">Platform:</span>{' '}
                                  <span className="font-mono">{browserInfo.platform}</span>
                                </div>
                              )}
                              {/* Vendor */}
                              {browserInfo.vendor && (
                                <div>
                                  <span className="text-muted-foreground">Vendor:</span>{' '}
                                  <span className="font-mono">{browserInfo.vendor}</span>
                                </div>
                              )}
                              {browserInfo.hardwareConcurrency && (
                                <div>
                                  <span className="text-muted-foreground">CPU Cores:</span>{' '}
                                  <span className="font-mono">{browserInfo.hardwareConcurrency}</span>
                                </div>
                              )}
                              {browserInfo.deviceMemory && (
                                <div>
                                  <span className="text-muted-foreground">Device Memory:</span>{' '}
                                  <span className="font-mono">{browserInfo.deviceMemory}GB</span>
                                </div>
                              )}
                              {browserInfo.maxTouchPoints !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">Touch Points:</span>{' '}
                                  <span className="font-mono">{browserInfo.maxTouchPoints}</span>
                                </div>
                              )}
                              {browserInfo.screen && (
                                <div>
                                  <span className="text-muted-foreground">Screen:</span>{' '}
                                  <span className="font-mono">{browserInfo.screen.width}x{browserInfo.screen.height}</span>
                                </div>
                              )}
                              {browserInfo.devicePixelRatio && (
                                <div>
                                  <span className="text-muted-foreground">Pixel Ratio:</span>{' '}
                                  <span className="font-mono">{browserInfo.devicePixelRatio}</span>
                                </div>
                              )}
                              {browserInfo.connection && (
                                <div>
                                  <span className="text-muted-foreground">Connection:</span>{' '}
                                  <Badge variant="outline">{browserInfo.connection.effectiveType}</Badge>
                                </div>
                              )}
                              {browserInfo.language && (
                                <div>
                                  <span className="text-muted-foreground">Language:</span>{' '}
                                  <span className="font-mono">{browserInfo.language}</span>
                                </div>
                              )}
                              {browserInfo.cookieEnabled !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">Cookies:</span>{' '}
                                  <Badge variant={browserInfo.cookieEnabled ? 'default' : 'destructive'}>
                                    {browserInfo.cookieEnabled ? 'Enabled' : 'Disabled'}
                                  </Badge>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })()}

                    {/* User Preferences Section */}
                    {(() => {
                      const prefs = (selectedIndividualDevice.rawWebrtcResponse as any)?.preferences;
                      if (!prefs) return null;
                      
                      return (
                        <Card>
                          <CardHeader className="pb-3">
                            <CardTitle className="text-sm uppercase tracking-wide text-muted-foreground">User Preferences</CardTitle>
                          </CardHeader>
                          <CardContent>
                            <div className="grid grid-cols-2 gap-4 text-sm">
                              {prefs.colorScheme && (
                                <div>
                                  <span className="text-muted-foreground">Color Scheme:</span>{' '}
                                  <Badge variant={prefs.colorScheme === 'dark' ? 'default' : 'secondary'}>{prefs.colorScheme}</Badge>
                                </div>
                              )}
                              {prefs.reducedMotion !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">Reduced Motion:</span>{' '}
                                  <Badge variant={prefs.reducedMotion ? 'default' : 'outline'}>{prefs.reducedMotion ? 'Yes' : 'No'}</Badge>
                                </div>
                              )}
                              {prefs.hdr !== undefined && (
                                <div>
                                  <span className="text-muted-foreground">HDR:</span>{' '}
                                  <Badge variant={prefs.hdr ? 'default' : 'outline'}>{prefs.hdr ? 'Supported' : 'No'}</Badge>
                                </div>
                              )}
                              {prefs.pointer && (
                                <div>
                                  <span className="text-muted-foreground">Pointer:</span>{' '}
                                  <span className="font-mono">{prefs.pointer}</span>
                                </div>
                              )}
                              {prefs.hover && (
                                <div>
                                  <span className="text-muted-foreground">Hover:</span>{' '}
                                  <span className="font-mono">{prefs.hover}</span>
                                </div>
                              )}
                            </div>
                          </CardContent>
                        </Card>
                      );
                    })()}

                    {/* Camera Details */}
                    {(selectedIndividualDevice.rawWebrtcResponse as any)?.cameras?.map((camera: any, idx: number) => (
                      <Card key={idx}>
                        <CardHeader className="pb-3">
                          <div className="flex items-center justify-between">
                            <CardTitle className="text-sm flex items-center gap-2">
                              <Camera className="w-4 h-4" />
                              Camera {camera.index + 1}: {camera.truthLabel || camera.enumeratedLabel}
                            </CardTitle>
                            <Badge variant={camera.status === 'ok' ? 'default' : 'destructive'}>
                              {camera.status}
                            </Badge>
                          </div>
                        </CardHeader>
                        <CardContent>
                          <Collapsible>
                            <CollapsibleTrigger className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
                              <ChevronRight className="w-4 h-4" />
                              View Full Camera Data
                            </CollapsibleTrigger>
                            <CollapsibleContent className="mt-3">
                              <pre className="text-xs text-foreground bg-muted p-3 rounded overflow-x-auto whitespace-pre-wrap break-words max-h-96 overflow-y-auto">
                                {JSON.stringify(camera, null, 2)}
                              </pre>
                            </CollapsibleContent>
                          </Collapsible>
                        </CardContent>
                      </Card>
                    ))}

                    {/* Full Raw Response */}
                    <Card>
                      <CardHeader className="pb-3">
                        <CardTitle className="text-sm">Complete Raw WebRTC Response</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <Collapsible>
                          <CollapsibleTrigger className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
                            <ChevronRight className="w-4 h-4" />
                            Expand Full JSON
                          </CollapsibleTrigger>
                          <CollapsibleContent className="mt-3">
                            <pre className="text-xs text-foreground bg-muted p-4 rounded overflow-x-auto whitespace-pre-wrap break-words max-h-[500px] overflow-y-auto">
                              {JSON.stringify(selectedIndividualDevice.rawWebrtcResponse, null, 2)}
                            </pre>
                          </CollapsibleContent>
                        </Collapsible>
                      </CardContent>
                    </Card>
                  </div>
                ) : (
                  <Card>
                    <CardContent className="py-8 text-center text-muted-foreground">
                      No WebRTC response data available yet.
                      <br />
                      <span className="text-xs">Run Device Configuration Full on this device to capture WebRTC camera probe data.</span>
                    </CardContent>
                  </Card>
                )}
              </TabsContent>
              
              <TabsContent value="history" className="mt-4">
                <DeviceHistory deviceId={selectedIndividualDevice.id} />
              </TabsContent>
            </Tabs>
              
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

        {/* Device Config 0.0 Mapping Dialog */}
        <DeviceConfig00MappingDialog 
          open={showConfig00Mapping} 
          onOpenChange={setShowConfig00Mapping}
        />
      </div>
    </div>
  );
}

function DeviceConfig00MappingDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  // Fetch raw log data and database values from the 2 most recent mobile device log entries
  const { data: mappingData } = useQuery<{
    permissionFreeSnapshot: any;
    permissionFreeDeviceId: number | null;
    permissionFreeDeviceOS: string | null;
    permissionFreeDeviceModel: string | null;
    authenticationLog: string | null;
    openConfigDeviceId: number | null;
    openConfigDeviceOS: string | null;
    openConfigDeviceModel: string | null;
    authLogTimestamp: string | null;
    databaseValues: IndividualDeviceWithNormalized;
    rawWebRtcResponse: any;
  }>({
    queryKey: ['/api/device-config-mapping'],
  });

  // Parse the authentication log JSON if available
  let authLogData: any = null;
  if (mappingData?.authenticationLog) {
    try {
      authLogData = JSON.parse(mappingData.authenticationLog);
    } catch (e) {
      console.error('Failed to parse authentication log:', e);
    }
  }

  // Extract data from the new mapping structure
  const permissionFreeData = mappingData?.permissionFreeSnapshot;
  const openDeviceConfigData = authLogData; // Raw JSON from authentication log
  const deviceWithOpenConfig = mappingData?.databaseValues;
  
  // Build database values object from normalized tables
  const databaseValues = deviceWithOpenConfig ? {
    // Data from device_webgl table
    device_webgl: {
      vendor: deviceWithOpenConfig.webglVendor,
      renderer: deviceWithOpenConfig.webglRenderer,
      version: deviceWithOpenConfig.webglVersion,
      max_texture_size: deviceWithOpenConfig.webglMaxTextureSize,
      max_viewport_dims_width: deviceWithOpenConfig.webglMaxViewportDims?.[0],
      max_viewport_dims_height: deviceWithOpenConfig.webglMaxViewportDims?.[1],
      shading_language_version: deviceWithOpenConfig.webglShadingLanguageVersion,
    },
    // Data from device_screen table
    device_screen: {
      width: deviceWithOpenConfig.screenWidth,
      height: deviceWithOpenConfig.screenHeight,
      avail_width: deviceWithOpenConfig.screenAvailWidth,
      avail_height: deviceWithOpenConfig.screenAvailHeight,
      color_depth: deviceWithOpenConfig.screenColorDepth,
      pixel_depth: deviceWithOpenConfig.screenPixelDepth,
      orientation: deviceWithOpenConfig.orientation,
      device_pixel_ratio: deviceWithOpenConfig.devicePixelRatio,
    },
    // Data from device_battery table
    device_battery: {
      level: deviceWithOpenConfig.batteryLevel,
      charging: deviceWithOpenConfig.batteryCharging,
      charging_time: deviceWithOpenConfig.batteryChargingTime,
      discharging_time: deviceWithOpenConfig.batteryDischargingTime,
    },
    // Data from device_navigator table
    device_navigator: {
      hardware_concurrency: deviceWithOpenConfig.hardwareConcurrency,
      device_memory: deviceWithOpenConfig.deviceMemory,
      max_touch_points: deviceWithOpenConfig.maxTouchPoints,
      platform: deviceWithOpenConfig.platform,
      user_agent: deviceWithOpenConfig.userAgent,
      language: deviceWithOpenConfig.language,
      languages: deviceWithOpenConfig.languages,
      vendor: deviceWithOpenConfig.vendor,
      on_line: deviceWithOpenConfig.onLine,
      cookie_enabled: deviceWithOpenConfig.navigatorCookieEnabled,
      vendor_sub: deviceWithOpenConfig.navigatorVendorSub,
      product_sub: deviceWithOpenConfig.navigatorProductSub,
      app_name: deviceWithOpenConfig.navigatorAppName,
      app_version: deviceWithOpenConfig.navigatorAppVersion,
      app_code_name: deviceWithOpenConfig.navigatorAppCodeName,
      do_not_track: deviceWithOpenConfig.navigatorDoNotTrack,
    },
    // Data from device_window table
    device_window: {
      inner_width: deviceWithOpenConfig.windowInnerWidth,
      inner_height: deviceWithOpenConfig.windowInnerHeight,
      outer_width: deviceWithOpenConfig.windowOuterWidth,
      outer_height: deviceWithOpenConfig.windowOuterHeight,
      is_secure_context: deviceWithOpenConfig.isSecureContext,
    },
    // Data from device_client_hints table (normalized)
    device_client_hints: {
      platform: deviceWithOpenConfig.clientHintsPlatform,
      platform_version: deviceWithOpenConfig.clientHintsPlatformVersion,
      model: deviceWithOpenConfig.clientHintsModel,
      architecture: deviceWithOpenConfig.clientHintsArchitecture,
      bitness: deviceWithOpenConfig.clientHintsBitness,
      mobile: deviceWithOpenConfig.clientHintsMobile,
      ua_full_version: deviceWithOpenConfig.clientHintsUaFullVersion,
      brands: deviceWithOpenConfig.clientHintsBrands,
      full_version_list: deviceWithOpenConfig.clientHintsFullVersionList,
    },
    // Data from device_connection table (normalized)
    device_connection: {
      effective_type: deviceWithOpenConfig.connectionEffectiveType,
      downlink: deviceWithOpenConfig.connectionDownlink,
      rtt: deviceWithOpenConfig.connectionRtt,
      save_data: deviceWithOpenConfig.connectionSaveData,
    },
    // Data from individual_devices table
    browser_name: deviceWithOpenConfig.browserName,
    browser_version: deviceWithOpenConfig.browserVersion,
    operating_system: deviceWithOpenConfig.operatingSystem,
    os_kernel: deviceWithOpenConfig.osKernel,
    cpu_architecture: deviceWithOpenConfig.cpuArchitecture,
    device_fingerprint_hash: deviceWithOpenConfig.deviceFingerprintHash,
    stable_fingerprint_hash: deviceWithOpenConfig.stableFingerprintHash,
    device_type_fingerprint_hash: deviceWithOpenConfig.deviceTypeFingerprintHash,
    camera_device_ids: deviceWithOpenConfig.cameraDeviceIds,
    camera_enumerated_ids: deviceWithOpenConfig.cameraEnumeratedIds,
    camera_count: deviceWithOpenConfig.cameraCount,
    rejected_cameras_count: deviceWithOpenConfig.rejectedCamerasCount ?? 0,
    permission_free_snapshot: deviceWithOpenConfig.permissionFreeSnapshot,
    individual_fingerprint: deviceWithOpenConfig.individualFingerprint,
    camera_capabilities: deviceWithOpenConfig.cameraCapabilities,
    optimal_constraints: deviceWithOpenConfig.optimalConstraints,
    raw_webrtc_response: deviceWithOpenConfig.rawWebRtcResponse,
    // Legacy format for backward compatibility
    individualFingerprint: {
      webglVendor: deviceWithOpenConfig.webglVendor,
      webglVersion: deviceWithOpenConfig.webglVersion,
      webglRenderer: deviceWithOpenConfig.webglRenderer,
      webglMaxTextureSize: deviceWithOpenConfig.webglMaxTextureSize,
      webglMaxViewportDims: deviceWithOpenConfig.webglMaxViewportDims,
      webglShadingLanguageVersion: deviceWithOpenConfig.webglShadingLanguageVersion,
      screenWidth: deviceWithOpenConfig.screenWidth,
      screenHeight: deviceWithOpenConfig.screenHeight,
      screenAvailWidth: deviceWithOpenConfig.screenAvailWidth,
      screenAvailHeight: deviceWithOpenConfig.screenAvailHeight,
      screenColorDepth: deviceWithOpenConfig.screenColorDepth,
      screenPixelDepth: deviceWithOpenConfig.screenPixelDepth,
      orientation: deviceWithOpenConfig.orientation,
      devicePixelRatio: deviceWithOpenConfig.devicePixelRatio,
      batteryLevel: deviceWithOpenConfig.batteryLevel,
      batteryCharging: deviceWithOpenConfig.batteryCharging,
      batteryChargingTime: deviceWithOpenConfig.batteryChargingTime,
      batteryDischargingTime: deviceWithOpenConfig.batteryDischargingTime,
      hardwareConcurrency: deviceWithOpenConfig.hardwareConcurrency,
      deviceMemory: deviceWithOpenConfig.deviceMemory,
      maxTouchPoints: deviceWithOpenConfig.maxTouchPoints,
    },
    browserName: deviceWithOpenConfig.browserName,
    browserVersion: deviceWithOpenConfig.browserVersion,
    userAgent: deviceWithOpenConfig.userAgent,
    permissionFreeSnapshot: deviceWithOpenConfig.permissionFreeSnapshot,
  } : null;
  
  // Debug logging
  console.log('[Config00Mapping] Permission Free Data:', permissionFreeData);
  console.log('[Config00Mapping] Auth Log Data:', authLogData);
  console.log('[Config00Mapping] Database Values:', databaseValues);
  console.log('[Config00Mapping] Has webgl in Permission Free?', !!permissionFreeData?.webgl);
  console.log('[Config00Mapping] webgl.vendor:', permissionFreeData?.webgl?.vendor);

  // Helper to safely get nested value
  const getValue = (obj: any, path: string): string => {
    try {
      // Handle empty path - return N/A when no path is assigned
      if (!path || path === '') {
        return 'N/A';
      }
      
      const value = path.split('.').reduce((acc, part) => {
        if (acc === null || acc === undefined) return 'N/A';
        return acc[part];
      }, obj);
      
      if (value === null || value === undefined) return 'N/A';
      if (typeof value === 'object') return JSON.stringify(value);
      return String(value);
    } catch {
      return 'N/A';
    }
  };

  // Mapping structure - ALL database fields from individual_devices and normalized tables
  // NOTE: Open Device Config (auth log) only captures: webglVendor, webglRenderer, cameraDeviceIds, clientHints, userAgent
  // Screen, Battery, Navigator, Window data is ONLY collected during Permission Free (Device Config 0.0)
  const mappingGroups = [
    {
      category: "WebGL Data (device_webgl table)",
      items: [
        { path: "webgl.vendor", dbField: "device_webgl.vendor", openConfigPath: "individualFingerprint.webglVendor" },
        { path: "webgl.renderer", dbField: "device_webgl.renderer", openConfigPath: "individualFingerprint.webglRenderer" },
        { path: "webgl.version", dbField: "device_webgl.version", openConfigPath: "" },
        { path: "webgl.maxTextureSize", dbField: "device_webgl.max_texture_size", openConfigPath: "" },
        { path: "webgl.maxViewportDims[0]", dbField: "device_webgl.max_viewport_dims_width", openConfigPath: "" },
        { path: "webgl.maxViewportDims[1]", dbField: "device_webgl.max_viewport_dims_height", openConfigPath: "" },
        { path: "webgl.shadingLanguageVersion", dbField: "device_webgl.shading_language_version", openConfigPath: "" },
      ]
    },
    {
      category: "Screen Data (device_screen table) - Permission Free Only",
      items: [
        { path: "screen.width", dbField: "device_screen.width", openConfigPath: "" },
        { path: "screen.height", dbField: "device_screen.height", openConfigPath: "" },
        { path: "screen.availWidth", dbField: "device_screen.avail_width", openConfigPath: "" },
        { path: "screen.availHeight", dbField: "device_screen.avail_height", openConfigPath: "" },
        { path: "screen.colorDepth", dbField: "device_screen.color_depth", openConfigPath: "" },
        { path: "screen.pixelDepth", dbField: "device_screen.pixel_depth", openConfigPath: "" },
        { path: "screen.orientation", dbField: "device_screen.orientation", openConfigPath: "" },
        { path: "screen.devicePixelRatio", dbField: "device_screen.device_pixel_ratio", openConfigPath: "" },
      ]
    },
    {
      category: "Battery Data (device_battery table) - Permission Free Only",
      items: [
        { path: "battery.level", dbField: "device_battery.level", openConfigPath: "" },
        { path: "battery.charging", dbField: "device_battery.charging", openConfigPath: "" },
        { path: "battery.chargingTime", dbField: "device_battery.charging_time", openConfigPath: "" },
        { path: "battery.dischargingTime", dbField: "device_battery.discharging_time", openConfigPath: "" },
      ]
    },
    {
      category: "Navigator Data (device_navigator table)",
      items: [
        { path: "navigator.hardwareConcurrency", dbField: "device_navigator.hardware_concurrency", openConfigPath: "" },
        { path: "navigator.deviceMemory", dbField: "device_navigator.device_memory", openConfigPath: "" },
        { path: "navigator.maxTouchPoints", dbField: "device_navigator.max_touch_points", openConfigPath: "" },
        { path: "navigator.platform", dbField: "device_navigator.platform", openConfigPath: "" },
        { path: "navigator.userAgent", dbField: "device_navigator.user_agent", openConfigPath: "userAgent" },
        { path: "navigator.language", dbField: "device_navigator.language", openConfigPath: "" },
        { path: "navigator.languages", dbField: "device_navigator.languages", openConfigPath: "" },
        { path: "navigator.vendor", dbField: "device_navigator.vendor", openConfigPath: "" },
        { path: "navigator.onLine", dbField: "device_navigator.on_line", openConfigPath: "" },
        { path: "navigator.cookieEnabled", dbField: "device_navigator.cookie_enabled", openConfigPath: "" },
        { path: "navigator.vendorSub", dbField: "device_navigator.vendor_sub", openConfigPath: "" },
        { path: "navigator.productSub", dbField: "device_navigator.product_sub", openConfigPath: "" },
        { path: "navigator.appName", dbField: "device_navigator.app_name", openConfigPath: "" },
        { path: "navigator.appVersion", dbField: "device_navigator.app_version", openConfigPath: "" },
        { path: "navigator.appCodeName", dbField: "device_navigator.app_code_name", openConfigPath: "" },
        { path: "navigator.doNotTrack", dbField: "device_navigator.do_not_track", openConfigPath: "" },
      ]
    },
    {
      category: "Window Data (device_window table) - Permission Free Only",
      items: [
        { path: "window.innerWidth", dbField: "device_window.inner_width", openConfigPath: "" },
        { path: "window.innerHeight", dbField: "device_window.inner_height", openConfigPath: "" },
        { path: "window.outerWidth", dbField: "device_window.outer_width", openConfigPath: "" },
        { path: "window.outerHeight", dbField: "device_window.outer_height", openConfigPath: "" },
        { path: "window.isSecureContext", dbField: "device_window.is_secure_context", openConfigPath: "" },
      ]
    },
    {
      category: "Device Identification (individual_devices table)",
      items: [
        { path: "computed.browser", dbField: "browser_name", openConfigPath: "browserName" },
        { path: "computed.osVersion", dbField: "", openConfigPath: "" },
        { path: "computed.deviceType", dbField: "operating_system", openConfigPath: "" },
        { path: "", dbField: "os_kernel", openConfigPath: "" },
        { path: "", dbField: "cpu_architecture", openConfigPath: "" },
        { path: "", dbField: "browser_version", openConfigPath: "browserVersion" },
      ]
    },
    {
      category: "Device Fingerprints (individual_devices table)",
      items: [
        { path: "", dbField: "device_fingerprint_hash", openConfigPath: "" },
        { path: "", dbField: "stable_fingerprint_hash", openConfigPath: "" },
        { path: "", dbField: "device_type_fingerprint_hash", openConfigPath: "" },
      ]
    },
    {
      category: "Client Hints (device_client_hints table) - Chrome 90+",
      items: [
        { path: "clientHints.platform", dbField: "device_client_hints.platform", openConfigPath: "individualFingerprint.clientHints.platform" },
        { path: "clientHints.platformVersion", dbField: "device_client_hints.platform_version", openConfigPath: "individualFingerprint.clientHints.platformVersion" },
        { path: "clientHints.model", dbField: "device_client_hints.model", openConfigPath: "individualFingerprint.clientHints.model" },
        { path: "clientHints.architecture", dbField: "device_client_hints.architecture", openConfigPath: "individualFingerprint.clientHints.architecture" },
        { path: "clientHints.bitness", dbField: "device_client_hints.bitness", openConfigPath: "individualFingerprint.clientHints.bitness" },
        { path: "clientHints.mobile", dbField: "device_client_hints.mobile", openConfigPath: "individualFingerprint.clientHints.mobile" },
        { path: "clientHints.brands", dbField: "device_client_hints.brands", openConfigPath: "individualFingerprint.clientHints.brands" },
        { path: "clientHints.fullVersionList", dbField: "device_client_hints.full_version_list", openConfigPath: "individualFingerprint.clientHints.fullVersionList" },
        { path: "clientHints.uaFullVersion", dbField: "device_client_hints.ua_full_version", openConfigPath: "individualFingerprint.clientHints.uaFullVersion" },
      ]
    },
    {
      category: "Connection Data (device_connection table) - Permission Free Only",
      items: [
        { path: "connection.effectiveType", dbField: "device_connection.effective_type", openConfigPath: "" },
        { path: "connection.downlink", dbField: "device_connection.downlink", openConfigPath: "" },
        { path: "connection.rtt", dbField: "device_connection.rtt", openConfigPath: "" },
        { path: "connection.saveData", dbField: "device_connection.save_data", openConfigPath: "" },
      ]
    },
    {
      category: "Camera Data (individual_devices table)",
      items: [
        { path: "", dbField: "camera_device_ids", openConfigPath: "individualFingerprint.cameraDeviceIds" },
        { path: "", dbField: "camera_count", openConfigPath: "" },
        { path: "", dbField: "rejected_cameras_count", openConfigPath: "" },
      ]
    },
    {
      category: "Rejected Cameras (device_rejected_cameras table) - WebRTC Phase - One row per rejected camera",
      items: [
        { path: "", dbField: "device_rejected_cameras.camera_index", openConfigPath: "rejectedCameras[].index" },
        { path: "", dbField: "device_rejected_cameras.label", openConfigPath: "rejectedCameras[].label" },
        { path: "", dbField: "device_rejected_cameras.reason", openConfigPath: "rejectedCameras[].reason" },
        { path: "", dbField: "device_rejected_cameras.avg_brightness", openConfigPath: "rejectedCameras[].avgBrightness" },
        { path: "", dbField: "device_rejected_cameras.frame_diff", openConfigPath: "rejectedCameras[].frameDiff" },
      ]
    },
    {
      category: "Optimal Constraints (device_optimal_constraints table) - WebRTC Phase - One row per camera",
      items: [
        { path: "", dbField: "device_optimal_constraints.camera_index", openConfigPath: "optimalConstraints[].index" },
        { path: "", dbField: "device_optimal_constraints.device_id", openConfigPath: "optimalConstraints[].deviceId" },
        { path: "", dbField: "device_optimal_constraints.enumerated_id", openConfigPath: "optimalConstraints[].enumeratedId" },
        { path: "", dbField: "device_optimal_constraints.label", openConfigPath: "optimalConstraints[].label" },
        { path: "", dbField: "device_optimal_constraints.constraints", openConfigPath: "optimalConstraints[].constraints (JSON)" },
      ]
    },
    {
      category: "Android Probe (device_android_probe table) - WebRTC Phase - One row per device",
      items: [
        { path: "", dbField: "device_android_probe.secure_context", openConfigPath: "androidProbeResult.environment.secureContext" },
        { path: "", dbField: "device_android_probe.user_agent", openConfigPath: "androidProbeResult.environment.userAgent" },
        { path: "", dbField: "device_android_probe.origin", openConfigPath: "androidProbeResult.environment.origin" },
        { path: "", dbField: "device_android_probe.total_cameras_found", openConfigPath: "androidProbeResult.cameras.length (computed)" },
        { path: "", dbField: "device_android_probe.front_cameras_count", openConfigPath: "(computed: count where facingMode=user)" },
        { path: "", dbField: "device_android_probe.back_cameras_count", openConfigPath: "(computed: count where facingMode=environment)" },
        { path: "", dbField: "device_android_probe.probe_strategy", openConfigPath: "androidProbeResult.strategy" },
        { path: "", dbField: "device_android_probe.probe_results", openConfigPath: "androidProbeResult.cameras (JSON array)" },
        { path: "", dbField: "device_android_probe.errors", openConfigPath: "androidProbeResult.errors (JSON)" },
      ]
    },
    {
      category: "Raw WebRTC Response (from rawWebRtcResponse - Full JSON)",
      items: [
        { path: "", dbField: "raw_webrtc_response", openConfigPath: "rawWebRtcResponse" },
        { path: "", dbField: "", openConfigPath: "rawWebRtcResponse.cameras" },
        { path: "", dbField: "", openConfigPath: "rawWebRtcResponse.rejectedCameras" },
        { path: "", dbField: "", openConfigPath: "rawWebRtcResponse.androidProbeResult" },
        { path: "", dbField: "", openConfigPath: "rawWebRtcResponse.optimalConstraints" },
      ]
    },
    {
      category: "Complete Raw Snapshots (individual_devices table - JSON fields)",
      items: [
        { path: "", dbField: "permission_free_snapshot", openConfigPath: "" },
        { path: "", dbField: "individual_fingerprint", openConfigPath: "individualFingerprint" },
        { path: "", dbField: "camera_capabilities", openConfigPath: "" },
        { path: "", dbField: "optimal_constraints", openConfigPath: "" },
      ]
    },
  ];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[1500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="w-5 h-5" />
            Device Config 0.0 Data Mapping
          </DialogTitle>
          <DialogDescription>
            Shows how permission-free data is collected and stored in the database
          </DialogDescription>
        </DialogHeader>

        {!mappingData ? (
          <Card>
            <CardContent className="pt-6">
              <p className="text-center text-muted-foreground">
                No device data available. Please authenticate a device first.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-4">
              <Card className="bg-blue-50 dark:bg-blue-950/30 border-blue-200 dark:border-blue-800">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                    Permission Free Data Source
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {mappingData?.permissionFreeDeviceOS ? (
                      <>
                        Device ID: {mappingData.permissionFreeDeviceId} | 
                        OS: {mappingData.permissionFreeDeviceOS} | 
                        Model: {mappingData.permissionFreeDeviceModel || 'Unknown'}
                      </>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">No mobile device with Permission Free data found</span>
                    )}
                  </CardDescription>
                </CardHeader>
              </Card>
              
              <Card className="bg-green-50 dark:bg-green-950/30 border-green-200 dark:border-green-800">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-green-500" />
                    Open Device Config Data Source
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {mappingData?.openConfigDeviceOS ? (
                      <>
                        Device ID: {mappingData.openConfigDeviceId} | 
                        OS: {mappingData.openConfigDeviceOS} | 
                        Model: {mappingData.openConfigDeviceModel || 'Unknown'}
                      </>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400">No mobile device with Open Config data found</span>
                    )}
                  </CardDescription>
                </CardHeader>
              </Card>
            </div>

            {mappingGroups.map((group, idx) => (
              <div key={idx}>
                <h3 className="font-semibold mb-3 text-sm flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${
                    idx === 0 ? 'bg-blue-500' :
                    idx === 1 ? 'bg-green-500' :
                    idx === 2 ? 'bg-yellow-500' :
                    idx === 3 ? 'bg-purple-500' :
                    idx === 4 ? 'bg-pink-500' :
                    idx === 5 ? 'bg-orange-500' :
                    idx === 6 ? 'bg-red-500' :
                    idx === 7 ? 'bg-cyan-500' :
                    idx === 8 ? 'bg-indigo-500' :
                    'bg-gray-500'
                  }`} />
                  {group.category}
                </h3>
                <Card>
                  <CardContent className="pt-4">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead className="w-[15%]">JSON Path (Permission Free)</TableHead>
                          <TableHead className="w-[15%]">Value (Permission Free)</TableHead>
                          <TableHead className="w-[15%]">JSON Path (Open Device Config)</TableHead>
                          <TableHead className="w-[15%]">Value (Open Device Config)</TableHead>
                          <TableHead className="w-[20%]">Database Field</TableHead>
                          <TableHead className="w-[20%]">Database Value</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {group.items.map((item, itemIdx) => {
                          const permFreeValue = getValue(permissionFreeData, item.path);
                          const openConfigValue = getValue(authLogData, item.openConfigPath || '');
                          const dbValue = getValue(databaseValues, item.dbField);
                          const isPermFreeLong = permFreeValue.length > 50;
                          const isOpenConfigLong = openConfigValue.length > 50;
                          const isDbValueLong = dbValue.length > 50;
                          
                          return (
                            <TableRow key={itemIdx}>
                              <TableCell className="font-mono text-xs">
                                {item.path ? (
                                  <code className="text-blue-600 dark:text-blue-400">
                                    {item.path}
                                  </code>
                                ) : (
                                  <span className="text-muted-foreground italic">Not Assigned</span>
                                )}
                              </TableCell>
                              <TableCell className="text-xs">
                                {isPermFreeLong ? (
                                  <details>
                                    <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                                      View data ({permFreeValue.length} chars)
                                    </summary>
                                    <pre className="mt-2 text-xs bg-muted p-2 rounded overflow-x-auto max-h-48 overflow-y-auto">
                                      {permFreeValue}
                                    </pre>
                                  </details>
                                ) : (
                                  <code className="text-foreground bg-muted px-2 py-1 rounded">
                                    {permFreeValue}
                                  </code>
                                )}
                              </TableCell>
                              <TableCell className="font-mono text-xs">
                                {item.openConfigPath ? (
                                  <code className="text-orange-600 dark:text-orange-400">
                                    {item.openConfigPath}
                                  </code>
                                ) : (
                                  <span className="text-muted-foreground italic">Not Assigned</span>
                                )}
                              </TableCell>
                              <TableCell className="text-xs">
                                {isOpenConfigLong ? (
                                  <details>
                                    <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                                      View data ({openConfigValue.length} chars)
                                    </summary>
                                    <pre className="mt-2 text-xs bg-muted p-2 rounded overflow-x-auto max-h-48 overflow-y-auto">
                                      {openConfigValue}
                                    </pre>
                                  </details>
                                ) : (
                                  <code className="text-foreground bg-muted px-2 py-1 rounded">
                                    {openConfigValue}
                                  </code>
                                )}
                              </TableCell>
                              <TableCell className="font-mono text-xs">
                                {item.dbField ? (
                                  <code className="text-green-600 dark:text-green-400">
                                    {item.dbField}
                                  </code>
                                ) : (
                                  <span className="text-muted-foreground italic">Not Assigned</span>
                                )}
                              </TableCell>
                              <TableCell className="text-xs">
                                {isDbValueLong ? (
                                  <details>
                                    <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                                      View data ({dbValue.length} chars)
                                    </summary>
                                    <pre className="mt-2 text-xs bg-muted p-2 rounded overflow-x-auto max-h-48 overflow-y-auto">
                                      {dbValue}
                                    </pre>
                                  </details>
                                ) : (
                                  <code className="text-foreground bg-muted px-2 py-1 rounded">
                                    {dbValue}
                                  </code>
                                )}
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-4">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            data-testid="button-close-config00-mapping"
          >
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
