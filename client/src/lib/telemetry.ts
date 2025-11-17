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
  
  // Camera metadata
  cameraResolution?: string;
  cameraFacing?: 'user' | 'environment';
  autofocusDuration?: number;
  captureTimestamp?: string;
  
  // Motion & orientation - Initial (when camera starts)
  initialDeviceOrientation?: { alpha: number; beta: number; gamma: number };
  initialDeviceMotion?: { x: number; y: number; z: number };
  
  // Motion & orientation - Final (at capture moment)
  finalDeviceOrientation?: { alpha: number; beta: number; gamma: number };
  finalDeviceMotion?: { x: number; y: number; z: number };
  isDeviceStable?: boolean;
  
  // Location data
  gpsLatitude?: string;
  gpsLongitude?: string;
  gpsAccuracy?: string;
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
  
  // Network
  connectionType?: string;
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
    // Get connection type from Network Information API (if available)
    const connection = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    const connectionType = connection?.effectiveType || connection?.type || undefined;
    
    return {
      userAgent: navigator.userAgent,
      screenWidth: window.screen.width,
      screenHeight: window.screen.height,
      pixelRatio: window.devicePixelRatio.toString(),
      language: navigator.language,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      platform: this.detectPlatform(),
      connectionType, // e.g., '4g', 'wifi', 'slow-2g', 'ethernet'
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
   * Request GPS location (requires user permission)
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
      const response = await fetch('https://ipapi.co/json/');
      this.ipData = await response.json();
    } catch (error) {
      console.error('Failed to fetch IP geolocation:', error);
      this.ipData = null;
    }
  }
  
  /**
   * Get connection type
   */
  private getConnectionType(): string | undefined {
    const nav = navigator as any;
    if (nav.connection || nav.mozConnection || nav.webkitConnection) {
      const connection = nav.connection || nav.mozConnection || nav.webkitConnection;
      return connection.effectiveType || connection.type || 'unknown';
    }
    return undefined;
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
   * Collect all telemetry data
   */
  async collectAllTelemetry(retryAttempts: number = 0): Promise<DeviceTelemetry> {
    // Fetch IP data if not already fetched
    if (!this.ipData) {
      await this.fetchIPGeolocation();
    }
    
    const basicInfo = this.collectBasicInfo();
    const location = await this.requestLocation();
    const avgMotion = this.getAverageMotion();
    
    return {
      ...basicInfo,
      ...location,
      
      // Initial motion & orientation (when camera started)
      initialDeviceOrientation: this.initialOrientationData || undefined,
      initialDeviceMotion: this.initialMotionData || undefined,
      
      // Final motion & orientation (at capture moment)
      finalDeviceOrientation: this.orientationData || undefined,
      finalDeviceMotion: avgMotion,
      isDeviceStable: this.calculateStability(),
      
      // IP geolocation
      ipAddress: this.ipData?.ip,
      ipCity: this.ipData?.city,
      ipRegion: this.ipData?.region,
      ipCountry: this.ipData?.country_name,
      ipLatitude: this.ipData?.latitude?.toString(),
      ipLongitude: this.ipData?.longitude?.toString(),
      isp: this.ipData?.org,
      
      // Network
      connectionType: this.getConnectionType(),
      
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
