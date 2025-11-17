/**
 * Comprehensive telemetry collection for scan tracking
 */

export interface DeviceTelemetry {
  // Basic device info
  userAgent: string;
  screenWidth: number;
  screenHeight: number;
  pixelRatio: string;
  language: string;
  timezone: string;
  platform: string;
  
  // Hardware fingerprinting
  hardwareConcurrency?: number;
  deviceMemory?: number;
  maxTouchPoints?: number;
  
  // Screen details
  screenAvailWidth?: number;
  screenAvailHeight?: number;
  colorDepth?: number;
  pixelDepth?: number;
  viewportInnerWidth?: number;
  viewportInnerHeight?: number;
  viewportOuterWidth?: number;
  viewportOuterHeight?: number;
  
  // WebGL fingerprinting
  webglRenderer?: string;
  webglVendor?: string;
  webglVersion?: string;
  webglMaxTextureSize?: number;
  
  // Battery status
  batteryCharging?: boolean;
  batteryLevel?: string;
  batteryChargingTime?: string;
  batteryDischargingTime?: string;
  
  // Storage capabilities
  hasLocalStorage?: boolean;
  hasSessionStorage?: boolean;
  hasIndexedDB?: boolean;
  
  // Camera metadata
  cameraResolution?: string;
  cameraFacing?: 'user' | 'environment';
  autofocusDuration?: number;
  captureTimestamp?: string;
  cameraCount?: number;
  
  // Enhanced camera fingerprinting - all cameras on device
  cameraFingerprints?: Array<{
    deviceId: string;
    groupId: string;
    label: string;
    kind: string;
    capabilities?: MediaTrackCapabilities;
    settings?: MediaTrackSettings;
  }>;
  
  // Motion & orientation - Initial (when camera starts)
  initialDeviceOrientation?: { alpha: number; beta: number; gamma: number };
  initialDeviceMotion?: { x: number; y: number; z: number };
  
  // Motion & orientation - Final (at capture moment)
  finalDeviceOrientation?: { alpha: number; beta: number; gamma: number };
  finalDeviceMotion?: { x: number; y: number; z: number };
  finalAcceleration?: { x: number; y: number; z: number };
  finalRotationRate?: { alpha: number; beta: number; gamma: number };
  motionInterval?: number;
  isDeviceStable?: boolean;
  
  // Location data - Enhanced
  gpsLatitude?: string;
  gpsLongitude?: string;
  gpsAccuracy?: string;
  gpsAltitude?: string;
  gpsAltitudeAccuracy?: string;
  gpsHeading?: string;
  gpsSpeed?: string;
  gpsCity?: string;
  gpsState?: string;
  gpsCountry?: string;
  gpsPostalCode?: string;
  ipAddress?: string;
  ipCity?: string;
  ipRegion?: string;
  ipCountry?: string;
  ipLatitude?: string;
  ipLongitude?: string;
  
  // Network - Enhanced
  connectionType?: string;
  connectionDownlink?: string;
  connectionRtt?: number;
  connectionSaveData?: boolean;
  isp?: string;
  
  // Scan metrics
  retryAttempts: number;
  totalScanDuration?: number;
  imageFileSize?: number;
  imageWidth?: number;
  imageHeight?: number;
}

export class TelemetryCollector {
  private startTime: number;
  private motionData: { x: number; y: number; z: number }[] = [];
  private accelerationData: { x: number; y: number; z: number } | null = null;
  private rotationRateData: { alpha: number; beta: number; gamma: number } | null = null;
  private motionIntervalData: number | null = null;
  private orientationData: { alpha: number; beta: number; gamma: number } | null = null;
  private initialMotionData: { x: number; y: number; z: number } | null = null;
  private initialOrientationData: { alpha: number; beta: number; gamma: number } | null = null;
  private motionListener: ((event: DeviceMotionEvent) => void) | null = null;
  private orientationListener: ((event: DeviceOrientationEvent) => void) | null = null;
  private ipData: any = null;
  
  constructor() {
    this.startTime = Date.now();
  }
  
  /**
   * Collect basic device information
   */
  collectBasicInfo(): Partial<DeviceTelemetry> {
    return {
      userAgent: navigator.userAgent,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      pixelRatio: window.devicePixelRatio.toString(),
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      platform: this.detectPlatform(),
    };
  }
  
  /**
   * Collect hardware fingerprinting data
   */
  collectHardwareInfo(): Partial<DeviceTelemetry> {
    const nav = navigator as any;
    return {
      hardwareConcurrency: nav.hardwareConcurrency || undefined,
      deviceMemory: nav.deviceMemory || undefined,
      maxTouchPoints: nav.maxTouchPoints || 0,
    };
  }
  
  /**
   * Collect screen details
   */
  collectScreenDetails(): Partial<DeviceTelemetry> {
    return {
      screenAvailWidth: screen.availWidth,
      screenAvailHeight: screen.availHeight,
      colorDepth: screen.colorDepth,
      pixelDepth: screen.pixelDepth,
      viewportInnerWidth: window.innerWidth,
      viewportInnerHeight: window.innerHeight,
      viewportOuterWidth: window.outerWidth,
      viewportOuterHeight: window.outerHeight,
    };
  }
  
  /**
   * Collect WebGL fingerprinting data (strongest device identifier)
   */
  collectWebGLInfo(): Partial<DeviceTelemetry> {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      
      if (!gl) {
        return {};
      }
      
      const debugInfo = (gl as any).getExtension('WEBGL_debug_renderer_info');
      
      return {
        webglRenderer: debugInfo ? (gl as any).getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : undefined,
        webglVendor: debugInfo ? (gl as any).getParameter(debugInfo.UNMASKED_VENDOR_WEBGL) : undefined,
        webglVersion: (gl as any).getParameter((gl as any).VERSION) || undefined,
        webglMaxTextureSize: (gl as any).getParameter((gl as any).MAX_TEXTURE_SIZE) || undefined,
      };
    } catch (error) {
      console.error('Failed to collect WebGL info:', error);
      return {};
    }
  }
  
  /**
   * Collect battery status (emulator detection)
   */
  async collectBatteryInfo(): Promise<Partial<DeviceTelemetry>> {
    try {
      if (!('getBattery' in navigator)) {
        return {};
      }
      
      const battery = await (navigator as any).getBattery();
      
      return {
        batteryCharging: battery.charging,
        batteryLevel: battery.level.toString(),
        batteryChargingTime: battery.chargingTime === Infinity ? undefined : battery.chargingTime.toString(),
        batteryDischargingTime: battery.dischargingTime === Infinity ? undefined : battery.dischargingTime.toString(),
      };
    } catch (error) {
      // Battery API not supported or permission denied
      return {};
    }
  }
  
  /**
   * Collect storage capabilities
   */
  collectStorageInfo(): Partial<DeviceTelemetry> {
    const testStorage = (type: 'localStorage' | 'sessionStorage'): boolean => {
      try {
        const storage = window[type];
        const test = '__storage_test__';
        storage.setItem(test, test);
        storage.removeItem(test);
        return true;
      } catch (e) {
        return false;
      }
    };
    
    return {
      hasLocalStorage: testStorage('localStorage'),
      hasSessionStorage: testStorage('sessionStorage'),
      hasIndexedDB: !!window.indexedDB,
    };
  }
  
  /**
   * Detect platform from user agent
   */
  private detectPlatform(): string {
    const ua = navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua)) return 'iOS';
    if (/android/.test(ua)) return 'Android';
    if (/windows/.test(ua)) return 'Windows';
    if (/macintosh|mac os x/.test(ua)) return 'macOS';
    if (/linux/.test(ua)) return 'Linux';
    return 'Unknown';
  }
  
  /**
   * Request and collect device motion/orientation data
   * iOS requires user gesture to request permission
   */
  async requestMotionPermission(): Promise<boolean> {
    // Check if DeviceMotionEvent exists
    if (typeof DeviceMotionEvent === 'undefined') {
      console.log('DeviceMotion not supported');
      return false;
    }
    
    // iOS 13+ requires explicit permission
    if (typeof (DeviceMotionEvent as any).requestPermission === 'function') {
      try {
        const permission = await (DeviceMotionEvent as any).requestPermission();
        return permission === 'granted';
      } catch (error) {
        console.error('Motion permission denied:', error);
        return false;
      }
    }
    
    // Android and older iOS - permission granted by default
    return true;
  }
  
  /**
   * Request orientation permission (iOS)
   */
  async requestOrientationPermission(): Promise<boolean> {
    if (typeof DeviceOrientationEvent === 'undefined') {
      return false;
    }
    
    if (typeof (DeviceOrientationEvent as any).requestPermission === 'function') {
      try {
        const permission = await (DeviceOrientationEvent as any).requestPermission();
        return permission === 'granted';
      } catch (error) {
        console.error('Orientation permission denied:', error);
        return false;
      }
    }
    
    return true;
  }
  
  /**
   * Start collecting motion and orientation data
   */
  async startMotionTracking(): Promise<void> {
    const motionGranted = await this.requestMotionPermission();
    const orientationGranted = await this.requestOrientationPermission();
    
    if (motionGranted) {
      this.motionListener = (event: DeviceMotionEvent) => {
        // Capture interval (sampling rate)
        if (event.interval && !this.motionIntervalData) {
          this.motionIntervalData = event.interval;
        }
        
        // Acceleration including gravity
        if (event.accelerationIncludingGravity) {
          const motionReading = {
            x: event.accelerationIncludingGravity.x || 0,
            y: event.accelerationIncludingGravity.y || 0,
            z: event.accelerationIncludingGravity.z || 0,
          };
          
          // Capture initial reading
          if (!this.initialMotionData) {
            this.initialMotionData = motionReading;
          }
          
          this.motionData.push(motionReading);
          
          // Keep only last 10 readings
          if (this.motionData.length > 10) {
            this.motionData.shift();
          }
        }
        
        // Acceleration without gravity (more accurate)
        if (event.acceleration) {
          this.accelerationData = {
            x: event.acceleration.x || 0,
            y: event.acceleration.y || 0,
            z: event.acceleration.z || 0,
          };
        }
        
        // Rotation rate (angular velocity)
        if (event.rotationRate) {
          this.rotationRateData = {
            alpha: event.rotationRate.alpha || 0,
            beta: event.rotationRate.beta || 0,
            gamma: event.rotationRate.gamma || 0,
          };
        }
      };
      
      window.addEventListener('devicemotion', this.motionListener);
    }
    
    if (orientationGranted) {
      this.orientationListener = (event: DeviceOrientationEvent) => {
        if (event.alpha !== null && event.beta !== null && event.gamma !== null) {
          const orientationReading = {
            alpha: event.alpha,
            beta: event.beta,
            gamma: event.gamma,
          };
          
          // Capture initial reading
          if (!this.initialOrientationData) {
            this.initialOrientationData = orientationReading;
          }
          
          this.orientationData = orientationReading;
        }
      };
      
      window.addEventListener('deviceorientation', this.orientationListener);
    }
  }
  
  /**
   * Stop motion tracking and cleanup
   */
  stopMotionTracking(): void {
    if (this.motionListener) {
      window.removeEventListener('devicemotion', this.motionListener);
      this.motionListener = null;
    }
    
    if (this.orientationListener) {
      window.removeEventListener('deviceorientation', this.orientationListener);
      this.orientationListener = null;
    }
  }
  
  /**
   * Calculate if device is stable (low movement)
   */
  private calculateStability(): boolean {
    if (this.motionData.length < 3) return true; // Not enough data
    
    // Calculate variance in motion
    const avgX = this.motionData.reduce((sum, d) => sum + d.x, 0) / this.motionData.length;
    const avgY = this.motionData.reduce((sum, d) => sum + d.y, 0) / this.motionData.length;
    const avgZ = this.motionData.reduce((sum, d) => sum + d.z, 0) / this.motionData.length;
    
    const variance = this.motionData.reduce((sum, d) => {
      return sum + Math.pow(d.x - avgX, 2) + Math.pow(d.y - avgY, 2) + Math.pow(d.z - avgZ, 2);
    }, 0) / this.motionData.length;
    
    // Device is stable if variance is low (< 1.0 is generally stable)
    return variance < 1.0;
  }
  
  /**
   * Get average motion data
   */
  private getAverageMotion(): { x: number; y: number; z: number } | undefined {
    if (this.motionData.length === 0) return undefined;
    
    return {
      x: this.motionData.reduce((sum, d) => sum + d.x, 0) / this.motionData.length,
      y: this.motionData.reduce((sum, d) => sum + d.y, 0) / this.motionData.length,
      z: this.motionData.reduce((sum, d) => sum + d.z, 0) / this.motionData.length,
    };
  }
  
  /**
   * Request GPS location (requires user permission) - Enhanced
   */
  async requestLocation(): Promise<Partial<DeviceTelemetry>> {
    return new Promise((resolve) => {
      if (!('geolocation' in navigator)) {
        resolve({});
        return;
      }
      
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude.toString();
          const lon = position.coords.longitude.toString();
          const acc = position.coords.accuracy.toString();
          
          // Get reverse geocoded address from GPS coordinates
          const address = await this.reverseGeocode(lat, lon);
          
          resolve({
            gpsLatitude: lat,
            gpsLongitude: lon,
            gpsAccuracy: acc,
            gpsAltitude: position.coords.altitude?.toString() || undefined,
            gpsAltitudeAccuracy: position.coords.altitudeAccuracy?.toString() || undefined,
            gpsHeading: position.coords.heading?.toString() || undefined,
            gpsSpeed: position.coords.speed?.toString() || undefined,
            ...address,
          });
        },
        (error) => {
          console.log('GPS location denied or unavailable:', error.message);
          resolve({});
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000,
        }
      );
    });
  }
  
  /**
   * Reverse geocode GPS coordinates to get city, state, country, zip
   */
  async reverseGeocode(lat: string, lon: string): Promise<Partial<DeviceTelemetry>> {
    try {
      const response = await fetch(
        `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`
      );
      const data = await response.json();
      
      return {
        gpsCity: data.city || data.locality || undefined,
        gpsState: data.principalSubdivision || undefined,
        gpsCountry: data.countryName || undefined,
        gpsPostalCode: data.postcode || undefined,
      };
    } catch (error) {
      console.error('Failed to reverse geocode GPS coordinates:', error);
      return {};
    }
  }
  
  /**
   * Fetch IP geolocation data (no permission required)
   */
  async fetchIPGeolocation(): Promise<void> {
    try {
      console.log('[Telemetry] Fetching IP geolocation from ipapi.co...');
      const response = await fetch('https://ipapi.co/json/');
      
      if (!response.ok) {
        console.error(`[Telemetry] IP API returned status ${response.status}:`, await response.text());
        this.ipData = null;
        return;
      }
      
      this.ipData = await response.json();
      console.log('[Telemetry] IP geolocation fetched successfully:', this.ipData?.ip);
    } catch (error) {
      console.error('[Telemetry] Failed to fetch IP geolocation:', error);
      this.ipData = null;
    }
  }
  
  /**
   * Get enhanced network information
   */
  private getNetworkInfo(): Partial<DeviceTelemetry> {
    const nav = navigator as any;
    const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
    
    if (!connection) {
      return {};
    }
    
    return {
      connectionType: connection.effectiveType || connection.type || undefined,
      connectionDownlink: connection.downlink?.toString() || undefined,
      connectionRtt: connection.rtt || undefined,
      connectionSaveData: connection.saveData || undefined,
    };
  }
  
  /**
   * Collect camera metadata
   */
  collectCameraMetadata(video: HTMLVideoElement, facing: 'user' | 'environment', autofocusDuration: number): Partial<DeviceTelemetry> {
    return {
      cameraResolution: `${video.videoWidth}x${video.videoHeight}`,
      cameraFacing: facing,
      autofocusDuration,
      captureTimestamp: new Date().toISOString(),
    };
  }
  
  /**
   * Collect image quality metrics
   */
  async collectImageMetrics(imageDataUrl: string): Promise<Partial<DeviceTelemetry>> {
    // Create temporary image to get dimensions - wait for load
    return new Promise((resolve) => {
      const img = new Image();
      
      img.onload = () => {
        resolve({
          imageFileSize: imageDataUrl.length,
          imageWidth: img.naturalWidth || 0,
          imageHeight: img.naturalHeight || 0,
        });
      };
      
      img.onerror = () => {
        // If image fails to load, return what we can
        resolve({
          imageFileSize: imageDataUrl.length,
          imageWidth: 0,
          imageHeight: 0,
        });
      };
      
      img.src = imageDataUrl;
    });
  }
  
  /**
   * Enumerate all cameras and collect detailed fingerprints
   * (deviceId, groupId, capabilities, settings) for fraud detection
   */
  async enumerateCameras(): Promise<Partial<DeviceTelemetry>> {
    try {
      // Check if getUserMedia is supported
      if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
        return {
          cameraCount: 0,
          cameraFingerprints: [],
        };
      }
      
      // Request camera permission first (needed for device labels on most browsers)
      try {
        const permissionStream = await navigator.mediaDevices.getUserMedia({ video: true });
        permissionStream.getTracks().forEach(track => track.stop());
      } catch (permErr) {
        console.warn('Camera permission denied, limited fingerprint data available:', permErr);
      }
      
      // iOS Safari needs a moment to enumerate all cameras after permission
      const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (isIOS) {
        await new Promise(resolve => setTimeout(resolve, 500));
      }
      
      // Get all media devices
      const devices = await navigator.mediaDevices.enumerateDevices();
      
      // Filter for video input devices (cameras)
      const cameras = devices.filter(device => device.kind === 'videoinput');
      
      const fingerprints = [];
      
      // For each camera, get detailed capabilities and settings
      for (const camera of cameras) {
        try {
          // Open this specific camera
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { deviceId: { exact: camera.deviceId } }
          });
          
          const track = stream.getVideoTracks()[0];
          
          // Get capabilities and settings
          const capabilities = track.getCapabilities ? track.getCapabilities() : undefined;
          const settings = track.getSettings ? track.getSettings() : undefined;
          
          fingerprints.push({
            deviceId: camera.deviceId,
            groupId: camera.groupId || '',
            label: camera.label || 'Unknown Camera',
            kind: camera.kind,
            capabilities,
            settings,
          });
          
          // Stop using this camera
          stream.getTracks().forEach(t => t.stop());
        } catch (camError) {
          console.warn(`Failed to get capabilities for camera ${camera.deviceId}:`, camError);
          
          // Add basic info even if we can't get capabilities
          fingerprints.push({
            deviceId: camera.deviceId,
            groupId: camera.groupId || '',
            label: camera.label || 'Unknown Camera',
            kind: camera.kind,
            capabilities: undefined,
            settings: undefined,
          });
        }
      }
      
      return {
        cameraCount: cameras.length,
        cameraFingerprints: fingerprints,
      };
    } catch (error) {
      console.error('Failed to enumerate cameras:', error);
      return {
        cameraCount: 0,
        cameraFingerprints: [],
      };
    }
  }
  
  /**
   * Collect all telemetry data (enhanced)
   */
  async collectAllTelemetry(retryAttempts: number = 0): Promise<DeviceTelemetry> {
    // Fetch IP data if not already fetched
    if (!this.ipData) {
      await this.fetchIPGeolocation();
    }
    
    // Collect all telemetry categories
    const basicInfo = this.collectBasicInfo();
    const hardwareInfo = this.collectHardwareInfo();
    const screenDetails = this.collectScreenDetails();
    const webglInfo = this.collectWebGLInfo();
    const batteryInfo = await this.collectBatteryInfo();
    const storageInfo = this.collectStorageInfo();
    const location = await this.requestLocation();
    const networkInfo = this.getNetworkInfo();
    const cameraInfo = await this.enumerateCameras();
    const avgMotion = this.getAverageMotion();
    
    return {
      ...basicInfo,
      ...hardwareInfo,
      ...screenDetails,
      ...webglInfo,
      ...batteryInfo,
      ...storageInfo,
      ...location,
      ...networkInfo,
      ...cameraInfo,
      
      // Initial motion & orientation (when camera started)
      initialDeviceOrientation: this.initialOrientationData || undefined,
      initialDeviceMotion: this.initialMotionData || undefined,
      
      // Final motion & orientation (at capture moment)
      finalDeviceOrientation: this.orientationData || undefined,
      finalDeviceMotion: avgMotion,
      finalAcceleration: this.accelerationData || undefined,
      finalRotationRate: this.rotationRateData || undefined,
      motionInterval: this.motionIntervalData || undefined,
      isDeviceStable: this.calculateStability(),
      
      // IP geolocation
      ipAddress: this.ipData?.ip,
      ipCity: this.ipData?.city,
      ipRegion: this.ipData?.region,
      ipCountry: this.ipData?.country_name,
      ipLatitude: this.ipData?.latitude?.toString(),
      ipLongitude: this.ipData?.longitude?.toString(),
      isp: this.ipData?.org,
      
      // Scan metrics
      retryAttempts,
      totalScanDuration: Date.now() - this.startTime,
    } as DeviceTelemetry;
  }
  
  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.stopMotionTracking();
    this.motionData = [];
    this.orientationData = null;
  }
}
