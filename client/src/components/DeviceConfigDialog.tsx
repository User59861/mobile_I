import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { CheckCircle, HelpCircle, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { 
  collectFingerprintComponents, 
  generateDeviceFingerprintHash, 
  generateStableFingerprintHash, 
  collectDeviceTypeComponents, 
  generateDeviceTypeFingerprint,
  collectUserAgentClientHints
} from "@/lib/deviceFingerprint";
import { 
  discoverAndroidCamerasComprehensive, 
  generateOptimalConstraints, 
  sanitizeCameraCapabilities,
  type CameraCapabilities 
} from "@/lib/cameraConfig";

interface DeviceConfigDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeviceConfigDialog({ open, onOpenChange }: DeviceConfigDialogProps) {
  const { toast } = useToast();
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const [authSuccess, setAuthSuccess] = useState(false);
  const [authError, setAuthError] = useState<string>("");
  const [deviceInfo, setDeviceInfo] = useState<any>(null);
  const [hasStarted, setHasStarted] = useState(false);

  useEffect(() => {
    if (!open) {
      setIsAuthenticating(false);
      setAuthSuccess(false);
      setAuthError("");
      setDeviceInfo(null);
      setHasStarted(false);
    }
  }, [open]);

  const handleDeviceConfig = async () => {
    try {
      setIsAuthenticating(true);
      setAuthError("");
      setAuthSuccess(false);
      
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'environment' } 
        });
        stream.getTracks().forEach(track => track.stop());
        
        stream = await navigator.mediaDevices.getUserMedia({ 
          video: { facingMode: 'user' } 
        });
        stream.getTracks().forEach(track => track.stop());
        
        await new Promise(resolve => setTimeout(resolve, 200));
      } catch (permError) {
        console.warn("Camera permission denied or unavailable:", permError);
      }
      
      const fingerprintComponents = await collectFingerprintComponents();
      const deviceFingerprintHash = await generateDeviceFingerprintHash(fingerprintComponents);
      const stableFingerprintHash = await generateStableFingerprintHash(fingerprintComponents);
      
      if (!deviceFingerprintHash) {
        throw new Error("Unable to generate device fingerprint - insufficient device data");
      }
      
      const cameraCount = fingerprintComponents.cameraDeviceIds?.length || 0;
      const deviceTypeComponents = await collectDeviceTypeComponents(cameraCount);
      const deviceTypeFingerprint = await generateDeviceTypeFingerprint(deviceTypeComponents);
      
      const userAgent = navigator.userAgent;
      let deviceType = 'Unknown';
      if (/iPhone|iPad|iPod/.test(userAgent)) deviceType = 'iOS';
      else if (/Android/.test(userAgent)) deviceType = 'Android';
      else if (/Windows/.test(userAgent)) deviceType = 'Windows';
      else if (/Mac/.test(userAgent)) deviceType = 'macOS';
      else if (/Linux/.test(userAgent)) deviceType = 'Linux';
      
      const deviceTypeData = {
        platform: navigator.platform,
        osVersion: navigator.userAgent,
        hardwareConcurrency: navigator.hardwareConcurrency,
        maxTouchPoints: navigator.maxTouchPoints,
      };
      
      const response = await fetch('/api/device/authenticate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceFingerprintHash,
          stableFingerprintHash,
          deviceTypeFingerprint,
          individualFingerprint: {
            userAgent: navigator.userAgent,
            webglRenderer: fingerprintComponents.webglRenderer,
            webglVendor: fingerprintComponents.webglVendor,
            cameraDeviceIds: fingerprintComponents.cameraDeviceIds,
            clientHints: fingerprintComponents.clientHints,
          },
          deviceTypeData,
          deviceType,
          cameraDeviceIds: fingerprintComponents.cameraDeviceIds || [],
          userAgent: navigator.userAgent,
          clientHints: fingerprintComponents.clientHints,
          cameraCount,
          hardwareConcurrency: navigator.hardwareConcurrency,
          maxTouchPoints: navigator.maxTouchPoints,
        }),
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Authentication failed");
      }
      
      const data = await response.json();
      
      const combinedDeviceInfo = {
        ...data.deviceInfo,
        deviceId: data.deviceId,
      };
      setDeviceInfo(combinedDeviceInfo);
      setAuthSuccess(true);
      
      collectAndSendCameraCapabilities(cameraCount, deviceTypeFingerprint, deviceFingerprintHash).catch(err => {
        console.warn("Failed to collect camera capabilities (non-critical):", err);
      });
    } catch (error) {
      console.error("Device authentication error:", error);
      setAuthError(error instanceof Error ? error.message : "Authentication failed");
    } finally {
      setIsAuthenticating(false);
    }
  };

  const collectAndSendCameraCapabilities = async (cameraCount: number, deviceTypeFingerprintHash: string, deviceFingerprintHash: string) => {
    try {
      console.log("[DeviceConfig] Starting camera capabilities collection");
      
      const clientHintsData = await collectUserAgentClientHints();
      
      const userAgent = navigator.userAgent;
      let deviceType = 'Unknown';
      if (/iPhone|iPad|iPod/.test(userAgent)) deviceType = 'iOS';
      else if (/Android/.test(userAgent)) deviceType = 'Android';
      else if (/Windows/.test(userAgent)) deviceType = 'Windows';
      else if (/Mac/.test(userAgent)) deviceType = 'macOS';
      else if (/Linux/.test(userAgent)) deviceType = 'Linux';
      
      const isAndroid = /Android/i.test(navigator.userAgent);
      
      const allCameraCapabilities: CameraCapabilities[] = [];
      const rejectedCameras: Array<{ index: number; label: string; reason: string }> = [];
      
      let firstCameraDeviceId: string | null = null;
      let firstCameraLabel: string | null = null;
      let rawAndroidProbeResult: any = null;
      
      if (isAndroid) {
        console.log("[DeviceConfig] Android detected - using comprehensive camera probing");
        try {
          const androidProbeResult = await discoverAndroidCamerasComprehensive();
          rawAndroidProbeResult = androidProbeResult;
          
          for (const camera of androidProbeResult.cameras) {
            if (camera.status === 'reject') {
              rejectedCameras.push({
                index: camera.index,
                label: camera.truthLabel || camera.enumeratedLabel,
                reason: camera.rejectReason || 'unknown'
              });
              allCameraCapabilities.push({
                deviceId: undefined,
                enumeratedId: camera.enumeratedId,
                label: camera.truthLabel || camera.enumeratedLabel,
              });
            } else if (camera.status === 'ok' && camera.capabilities) {
              const caps: CameraCapabilities = {
                deviceId: camera.truthId || camera.enumeratedId,
                enumeratedId: camera.enumeratedId,
                label: camera.truthLabel || camera.enumeratedLabel,
                rawCapabilities: camera.capabilities,
                rawSettings: camera.settings,
                width: camera.capabilities.width,
                height: camera.capabilities.height,
                aspectRatio: camera.capabilities.aspectRatio,
                frameRate: camera.capabilities.frameRate,
              };
              allCameraCapabilities.push(caps);
              
              if (firstCameraDeviceId === null) {
                firstCameraDeviceId = camera.truthId || camera.enumeratedId;
                firstCameraLabel = camera.truthLabel || camera.enumeratedLabel;
              }
            }
          }
        } catch (androidError) {
          console.error("[DeviceConfig] Android probe error:", androidError);
        }
      } else {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoDevices = devices.filter(d => d.kind === 'videoinput');
          
          if (videoDevices.length > 0) {
            firstCameraLabel = videoDevices[0].label || 'Camera 0';
            firstCameraDeviceId = videoDevices[0].deviceId;
            
            for (const camera of videoDevices) {
              try {
                const stream = await navigator.mediaDevices.getUserMedia({
                  video: { deviceId: { exact: camera.deviceId } }
                });
                const track = stream.getVideoTracks()[0];
                const caps = track.getCapabilities();
                const settings = track.getSettings();
                
                allCameraCapabilities.push({
                  deviceId: settings.deviceId || camera.deviceId,
                  enumeratedId: camera.deviceId,
                  label: camera.label,
                  rawCapabilities: caps,
                  rawSettings: settings,
                  width: caps.width,
                  height: caps.height,
                  aspectRatio: caps.aspectRatio,
                  frameRate: caps.frameRate,
                });
                
                stream.getTracks().forEach(t => t.stop());
              } catch (err) {
                console.warn(`Failed to get capabilities for camera ${camera.deviceId}:`, err);
              }
            }
          }
        } catch (err) {
          console.warn('Could not get camera permission:', err);
        }
      }
      
      const sanitizedCapabilities = allCameraCapabilities.length > 0 
        ? allCameraCapabilities.map(caps => sanitizeCameraCapabilities(caps))
        : [];
      
      const allCameraConstraints = allCameraCapabilities.map((caps, i) => {
        if (caps.rawCapabilities) {
          const optimal = generateOptimalConstraints(caps, 'pdf417');
          return optimal;
        }
        return null;
      });
      
      const updatedDeviceTypeComponents = await collectDeviceTypeComponents(cameraCount);
      const updatedDeviceTypeFingerprintHash = await generateDeviceTypeFingerprint(updatedDeviceTypeComponents);
      
      const updateResponse = await fetch('/api/device-type/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceTypeFingerprintHash: updatedDeviceTypeFingerprintHash,
          cameraCapabilities: sanitizedCapabilities,
          optimalConstraints: allCameraConstraints,
          cameraCount: allCameraCapabilities.length,
          userAgent: navigator.userAgent,
          clientHints: clientHintsData,
          platform: navigator.platform,
          deviceType,
        }),
      });
      
      if (updateResponse.ok) {
        console.log("[DeviceConfig] Device type updated successfully");
      }
      
      const cameraDeviceIds = allCameraCapabilities.map(c => c.deviceId);
      const cameraEnumeratedIds = allCameraCapabilities.map(c => c.enumeratedId || null);
      
      await fetch('/api/individual-device/camera-capabilities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceFingerprintHash,
          cameraCapabilities: allCameraCapabilities,
          optimalConstraints: allCameraConstraints,
          cameraDeviceIds,
          cameraEnumeratedIds,
          rejectedCameras,
          rawWebRtcResponse: rawAndroidProbeResult,
        }),
      });
      
      if (firstCameraLabel && firstCameraDeviceId) {
        document.cookie = `pdf417Label=${encodeURIComponent(firstCameraLabel)}; path=/; max-age=31536000`;
        document.cookie = `pdf417DeviceId=${encodeURIComponent(firstCameraDeviceId)}; path=/; max-age=31536000`;
      }
      
    } catch (error) {
      console.error("[DeviceConfig] Failed to collect camera capabilities:", error);
    }
  };

  const handleStart = () => {
    setHasStarted(true);
    setIsAuthenticating(true);
    setTimeout(() => handleDeviceConfig(), 100);
  };

  const handleClose = () => {
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-full w-screen h-screen p-0 m-0 border-0" data-testid="dialog-device-config">
        <DialogTitle className="sr-only">Device Configuration</DialogTitle>
        <DialogDescription className="sr-only">
          Authenticating device and collecting camera capabilities
        </DialogDescription>
        <div className="relative w-full h-full flex items-center justify-center bg-black">
          {!hasStarted && !isAuthenticating && !authSuccess && !authError && (
            <div className="flex flex-col items-center justify-center gap-8 px-4">
              <div className="text-center space-y-4 max-w-md">
                <h2 className="text-3xl font-bold text-white">Device Configuration</h2>
                <p className="text-lg text-gray-400">
                  Click "Start" to register this device and collect camera capabilities
                </p>
                <div className="flex gap-4 mt-6 justify-center">
                  <Button 
                    variant="outline" 
                    size="lg" 
                    onClick={handleClose} 
                    className="border-gray-600 text-white hover:bg-gray-800"
                    data-testid="button-cancel-config"
                  >
                    Cancel
                  </Button>
                  <Button 
                    size="lg" 
                    onClick={handleStart}
                    className="bg-[#fe8e14] hover:bg-[#ff9d2e] text-white" 
                    data-testid="button-start-config"
                  >
                    Start
                  </Button>
                </div>
              </div>
            </div>
          )}

          {isAuthenticating && (
            <div className="flex flex-col items-center justify-center gap-8">
              <div className="relative">
                <svg className="animate-spin" width="120" height="120" viewBox="0 0 120 120">
                  <circle cx="60" cy="60" r="50" stroke="#333" strokeWidth="8" fill="none" />
                  <circle cx="60" cy="60" r="50" stroke="#fe8e14" strokeWidth="8" fill="none" strokeDasharray="314" strokeDashoffset="235" strokeLinecap="round" />
                </svg>
              </div>
              <div className="text-center space-y-2">
                <h2 className="text-2xl font-bold text-white">First Time Visit</h2>
                <p className="text-lg text-white">Registering Device</p>
                <p className="text-gray-400">Confirming Configuration</p>
              </div>
            </div>
          )}
          
          {authSuccess && deviceInfo && (
            <div className="flex flex-col items-center justify-center gap-8 px-4">
              <div className="rounded-full bg-green-500/10 p-8">
                <CheckCircle className="h-24 w-24 text-green-500" />
              </div>
              <div className="text-center space-y-4 max-w-md">
                <h2 className="text-3xl font-bold text-white">Device Registered</h2>
                <div className="space-y-2 text-lg text-gray-400">
                  <p>Device ID: <span className="font-mono font-semibold text-white">{deviceInfo.deviceId}</span></p>
                  <p>Cameras Detected: <span className="font-semibold text-white">{deviceInfo.cameraCount}</span></p>
                  <p>Scan Count: <span className="font-semibold text-white">{deviceInfo.scanCount}</span></p>
                  <p className="text-sm mt-4">Secure token saved to browser</p>
                  <p className="text-sm mt-2 text-gray-500">(If you want us to forget your device, you can clear your browser's site data)</p>
                </div>
                <Button size="lg" onClick={handleClose} className="mt-6 bg-[#fe8e14] hover:bg-[#ff9d2e] text-white" data-testid="button-close-success">
                  OK
                </Button>
              </div>
            </div>
          )}
          
          {authError && (
            <div className="flex flex-col items-center justify-center gap-8 px-4">
              <div className="rounded-full bg-red-500/10 p-8">
                <HelpCircle className="h-24 w-24 text-red-500" />
              </div>
              <div className="text-center space-y-4 max-w-md">
                <h2 className="text-3xl font-bold text-red-500">Authentication Failed</h2>
                <p className="text-lg text-gray-400">{authError}</p>
                <div className="flex gap-4 mt-6">
                  <Button variant="outline" size="lg" onClick={handleClose} className="border-gray-600 text-white hover:bg-gray-800">
                    Cancel
                  </Button>
                  <Button size="lg" onClick={handleStart} className="bg-[#fe8e14] hover:bg-[#ff9d2e] text-white" data-testid="button-retry">
                    Retry
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
