import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ToastAction } from "@/components/ui/toast";
import { ChevronDown, ChevronRight, CheckCircle, XCircle, AlertCircle, Loader2, Settings, Smartphone, Info, Save, RefreshCw } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import type { DeviceConfiguration, Platform } from "@shared/schema";

interface DeviceLogEntry {
  timestamp: string;
  platform?: string;
  osVersion?: string;
  model?: string;
  make?: string;
  browserName?: string;
  browserVersion?: string;
  deviceFingerprint?: string;
  deviceTypeFingerprint?: string;
  isNewDevice?: boolean;
  cameraCount?: number;
  rawLogLine: string;
}

interface LogResponse {
  logs: string;
  entries: DeviceLogEntry[];
  totalLines: number;
  returnedLines: number;
}

interface VerificationStep {
  type: string;
  description: string;
  code?: string;
}

type TestStatus = "pass" | "fail" | "info" | "warning" | "loading" | "not_run";

interface TestResult {
  status: TestStatus;
  message: string;
  details?: string;
}

interface TestContext {
  deviceConfig: DeviceConfiguration | null;
  logs: LogResponse | null;
  baseline: Platform | null;
}

interface SubTest {
  id: string;
  name: string;
  description: string;
  influences: {
    deviceConfig: boolean;
    individualDevices: boolean;
    deviceTypes: boolean;
    platforms: boolean;
  };
  verificationSteps: VerificationStep[];
  testFunction?: (context: TestContext) => TestResult;
  deviceTests?: DeviceTest[];
}

interface DeviceTest {
  id: string;
  name: string;
  platformToTest: string;
  testFunction: (context: TestContext) => TestResult;
}

interface MainTest {
  id: string;
  name: string;
  description: string;
  color: string;
  subTests: SubTest[];
}

const testingData: MainTest[] = [
  {
    id: "rule-0",
    name: "Rule 0: Foundation - Device Configuration",
    description: "Device configuration data collection from authentication logs",
    color: "blue",
    subTests: [
      {
        id: "0.1",
        name: "Authentication Log Collection",
        description: "Verify system automatically collects device authentication data",
        influences: { deviceConfig: false, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Step 1: Trigger Authentication",
            description: "Navigate to any scan page to trigger device authentication",
            code: `Visit /scan-id-ii or any demo page\nSystem automatically authenticates device`
          },
          {
            type: "Step 2: Check Database",
            description: "Verify log entry was saved to authenticationLogs table",
            code: `SELECT * FROM authentication_logs ORDER BY timestamp DESC LIMIT 1`
          },
          {
            type: "Step 3: Verify Data Captured",
            description: "Confirm all foundation fields were collected without permissions",
            code: `Expected fields:\n- browserName\n- browserVersion\n- platform\n- osVersion\n- model\n- make`
          }
        ]
      },
      {
        id: "0.2",
        name: "Browser Detection",
        description: "Test detection of browser name and version from authentication logs. Test Order: (1) Chrome Client Hints → (2) Chrome Legacy → (3) Safari → (4) Firefox → (5) Edge → (6) Other",
        influences: { deviceConfig: false, individualDevices: false, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Step 1: Fetch Logs",
            description: "Retrieve authentication logs from server",
            code: `GET /api/logs?lines=100`
          },
          {
            type: "Step 2: Extract Browser Data",
            description: "Parse browser name and version from log entries",
            code: `[Auth] Device parsed: Browser {name} {version} ...`
          }
        ],
        deviceTests: [
          {
            id: "0.2.1",
            name: "Chrome with Client Hints",
            platformToTest: "Chrome",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.browserName) {
                return { status: "warning", message: "NOT TESTED - No browser in current log" };
              }
              
              const detected = currentDevice.browserName;
              
              // DETECTION MODE: No baseline - just show detected values
              if (!baseline || !baseline.browserName) {
                if (detected === "Chrome") {
                  const hasClientHints = currentDevice.model && 
                      currentDevice.model !== "Unknown" && 
                      currentDevice.model !== "K" &&
                      !currentDevice.model.includes("Linux");
                  
                  if (hasClientHints) {
                    return { 
                      status: "info", 
                      message: `DETECTED: Chrome ${currentDevice.browserVersion || "Unknown"} (Client Hints)`, 
                      details: `Browser: Chrome ${currentDevice.browserVersion || "Unknown"}\nReal Model: ${currentDevice.model || "Unknown"}\nClient Hints API detected` 
                    };
                  } else {
                    return { status: "warning", message: "NOT TESTED - Chrome detected but no Client Hints (legacy test applies)" };
                  }
                } else {
                  return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, not Chrome` };
                }
              }
              
              // COMPARISON MODE: Baseline exists - compare values
              const expected = baseline.browserName || "Unknown";
              
              // First check baseline match
              if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current browser: ${detected} ${currentDevice.browserVersion || "Unknown"}\nExpected (baseline): ${expected} ${baseline.browserVersion || "Unknown"}` 
                };
              }
              
              // If baseline is Chrome, check for Client Hints
              if (expected === "Chrome") {
                const hasClientHints = currentDevice.model && 
                    currentDevice.model !== "Unknown" && 
                    currentDevice.model !== "K" &&
                    !currentDevice.model.includes("Linux");
                
                if (hasClientHints) {
                  return { 
                    status: "pass", 
                    message: "PASS - Chrome with Client Hints matches baseline", 
                    details: `Current: Chrome ${currentDevice.browserVersion || "Unknown"}\nBaseline: Chrome ${baseline.browserVersion || "Unknown"}\nReal Model: ${currentDevice.model || "Unknown"}\nClient Hints API successfully bypassed UA spoofing` 
                  };
                } else {
                  return { status: "warning", message: "NOT TESTED - Chrome detected but no Client Hints (legacy detection applies)" };
                }
              }
              
              return { status: "warning", message: `NOT TESTED - Baseline is ${expected}, not Chrome` };
            }
          },
          {
            id: "0.2.2",
            name: "Chrome (Legacy Detection)",
            platformToTest: "Chrome",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.browserName) {
                return { status: "warning", message: "NOT TESTED - No browser in current log" };
              }
              
              const detected = currentDevice.browserName;
              
              // Check if Client Hints are available on current device
              const hasClientHints = currentDevice.browserName === "Chrome" && 
                  currentDevice.model && 
                  currentDevice.model !== "Unknown" && 
                  currentDevice.model !== "K" &&
                  !currentDevice.model.includes("Linux");
              
              // DETECTION MODE: No baseline - just show detected values
              if (!baseline || !baseline.browserName) {
                if (detected === "Chrome") {
                  if (hasClientHints) {
                    return { 
                      status: "warning", 
                      message: "NOT TESTED - Client Hints available (test 0.2.1 applies)", 
                      details: `Client Hints test (0.2.1) applies, legacy detection not needed\nBrowser: Chrome ${currentDevice.browserVersion || "Unknown"}\nReal Model: ${currentDevice.model || "Unknown"}` 
                    };
                  } else {
                    return { 
                      status: "info", 
                      message: `DETECTED: Chrome ${currentDevice.browserVersion || "Unknown"} (Legacy UA)`, 
                      details: `Browser: Chrome ${currentDevice.browserVersion || "Unknown"}\nMethod: User-Agent string parsing` 
                    };
                  }
                } else {
                  return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, not Chrome` };
                }
              }
              
              // COMPARISON MODE: Baseline exists - compare values
              const expected = baseline.browserName || "Unknown";
              
              // First check baseline match
              if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current browser: ${detected} ${currentDevice.browserVersion || "Unknown"}\nExpected (baseline): ${expected} ${baseline.browserVersion || "Unknown"}` 
                };
              }
              
              if (hasClientHints) {
                return { 
                  status: "warning", 
                  message: "NOT TESTED - Client Hints available", 
                  details: `Client Hints test (0.2.1) applies, legacy detection not needed\nBrowser: Chrome ${currentDevice.browserVersion || "Unknown"}\nReal Model: ${currentDevice.model || "Unknown"}` 
                };
              }
              
              // Client Hints not available, baseline matches
              if (expected === "Chrome") {
                return { 
                  status: "pass", 
                  message: "PASS - Chrome (legacy) matches baseline", 
                  details: `Current: Chrome ${currentDevice.browserVersion || "Unknown"}\nBaseline: Chrome ${baseline.browserVersion || "Unknown"}\nMethod: User-Agent string parsing` 
                };
              }
              
              return { status: "warning", message: `NOT TESTED - Baseline is ${expected}, not Chrome` };
            }
          },
          {
            id: "0.2.3",
            name: "Safari Browser Test",
            platformToTest: "Safari",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.browserName) {
                return { status: "warning", message: "NOT TESTED - No browser in current log" };
              }
              
              const detected = currentDevice.browserName;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.browserName) {
                if (detected === "Safari") {
                  return { 
                    status: "info", 
                    message: `DETECTED: Safari ${currentDevice.browserVersion || "Unknown"}`, 
                    details: `Browser: Safari ${currentDevice.browserVersion || "Unknown"}\nMethod: User-Agent string parsing` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, not Safari` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.browserName || "Unknown";
              
              if (detected === expected && expected === "Safari") {
                return { 
                  status: "pass", 
                  message: "PASS - Matches baseline (Safari)", 
                  details: `Current: Safari ${currentDevice.browserVersion || "Unknown"}\nBaseline: Safari ${baseline.browserVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current browser: ${detected} ${currentDevice.browserVersion || "Unknown"}\nExpected (baseline): ${expected} ${baseline.browserVersion || "Unknown"}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, baseline is ${expected}` };
              }
            }
          },
          {
            id: "0.2.4",
            name: "Firefox Browser Test",
            platformToTest: "Firefox",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.browserName) {
                return { status: "warning", message: "NOT TESTED - No browser in current log" };
              }
              
              const detected = currentDevice.browserName;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.browserName) {
                if (detected === "Firefox") {
                  return { 
                    status: "info", 
                    message: `DETECTED: Firefox ${currentDevice.browserVersion || "Unknown"}`, 
                    details: `Browser: Firefox ${currentDevice.browserVersion || "Unknown"}\nMethod: User-Agent string parsing` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, not Firefox` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.browserName || "Unknown";
              
              if (detected === expected && expected === "Firefox") {
                return { 
                  status: "pass", 
                  message: "PASS - Matches baseline (Firefox)", 
                  details: `Current: Firefox ${currentDevice.browserVersion || "Unknown"}\nBaseline: Firefox ${baseline.browserVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current browser: ${detected} ${currentDevice.browserVersion || "Unknown"}\nExpected (baseline): ${expected} ${baseline.browserVersion || "Unknown"}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, baseline is ${expected}` };
              }
            }
          },
          {
            id: "0.2.5",
            name: "Edge Browser Test",
            platformToTest: "Edge",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.browserName) {
                return { status: "warning", message: "NOT TESTED - No browser in current log" };
              }
              
              const detected = currentDevice.browserName;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.browserName) {
                if (detected === "Edge") {
                  return { 
                    status: "info", 
                    message: `DETECTED: Edge ${currentDevice.browserVersion || "Unknown"}`, 
                    details: `Browser: Edge ${currentDevice.browserVersion || "Unknown"}\nMethod: User-Agent string parsing` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, not Edge` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.browserName || "Unknown";
              
              if (detected === expected && expected === "Edge") {
                return { 
                  status: "pass", 
                  message: "PASS - Matches baseline (Edge)", 
                  details: `Current: Edge ${currentDevice.browserVersion || "Unknown"}\nBaseline: Edge ${baseline.browserVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current browser: ${detected} ${currentDevice.browserVersion || "Unknown"}\nExpected (baseline): ${expected} ${baseline.browserVersion || "Unknown"}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, baseline is ${expected}` };
              }
            }
          },
          {
            id: "0.2.6",
            name: "Other Browser Test",
            platformToTest: "Other",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.browserName) {
                return { status: "warning", message: "NOT TESTED - No browser in current log" };
              }
              
              const detected = currentDevice.browserName;
              const knownBrowsers = ["Chrome", "Safari", "Firefox", "Edge"];
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.browserName) {
                if (!knownBrowsers.includes(detected)) {
                  return { 
                    status: "info", 
                    message: `DETECTED: ${detected} ${currentDevice.browserVersion || "Unknown"}`, 
                    details: `Browser: ${detected} ${currentDevice.browserVersion || "Unknown"}\nMethod: User-Agent string parsing` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, handled by specific test` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.browserName || "Unknown";
              
              if (detected === expected && !knownBrowsers.includes(expected)) {
                return { 
                  status: "pass", 
                  message: `PASS - Matches baseline (${expected})`, 
                  details: `Current: ${detected} ${currentDevice.browserVersion || "Unknown"}\nBaseline: ${expected} ${baseline.browserVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current browser: ${detected} ${currentDevice.browserVersion || "Unknown"}\nExpected (baseline): ${expected} ${baseline.browserVersion || "Unknown"}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current browser is ${detected}, baseline is ${expected}` };
              }
            }
          }
        ]
      },
      {
        id: "0.3",
        name: "Device Type Recognition",
        description: "Test detection of different device platforms from authentication logs. Test Order: (1) iOS → (2) Android → (3) Windows → (4) Linux → (5) macOS → (6) Other",
        influences: { deviceConfig: false, individualDevices: false, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Step 1: Fetch Logs",
            description: "Retrieve authentication logs from server",
            code: `GET /api/logs?lines=100`
          },
          {
            type: "Step 2: Extract Platform",
            description: "Parse platform information from log entries",
            code: `[Auth] Device parsed: ... Platform {platform} ...`
          }
        ],
        deviceTests: [
          {
            id: "0.3.1",
            name: "iOS Device Type Test",
            platformToTest: "iOS",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              const detected = currentDevice.platform;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name) {
                if (detected === "iOS") {
                  const modelInfo = currentDevice.model || "Unknown";
                  return { 
                    status: "info", 
                    message: `DETECTED: iOS ${modelInfo}`, 
                    details: `Platform: iOS\nModel: ${modelInfo}\nOS Version: ${currentDevice.osVersion || "Unknown"}` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, not iOS` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.name || "Unknown";
              
              if (detected === expected && expected === "iOS") {
                return { 
                  status: "pass", 
                  message: "PASS - Matches baseline (iOS)", 
                  details: `Current: iOS ${currentDevice.osVersion || "Unknown"}\nBaseline: iOS ${baseline.osVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current platform: ${detected}\nExpected (baseline): ${expected}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, baseline is ${expected}` };
              }
            }
          },
          {
            id: "0.3.2",
            name: "Android Device Type Test",
            platformToTest: "Android",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              const detected = currentDevice.platform;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name) {
                if (detected === "Android") {
                  const modelInfo = currentDevice.model || "Unknown";
                  return { 
                    status: "info", 
                    message: `DETECTED: Android ${modelInfo}`, 
                    details: `Platform: Android\nModel: ${modelInfo}\nOS Version: ${currentDevice.osVersion || "Unknown"}` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, not Android` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.name || "Unknown";
              
              if (detected === expected && expected === "Android") {
                return { 
                  status: "pass", 
                  message: "PASS - Matches baseline (Android)", 
                  details: `Current: Android ${currentDevice.osVersion || "Unknown"}\nBaseline: Android ${baseline.osVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current platform: ${detected}\nExpected (baseline): ${expected}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, baseline is ${expected}` };
              }
            }
          },
          {
            id: "0.3.3",
            name: "Windows Device Type Test",
            platformToTest: "Windows",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              const detected = currentDevice.platform;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name) {
                if (detected === "Windows") {
                  const modelInfo = currentDevice.model || "Unknown";
                  return { 
                    status: "info", 
                    message: `DETECTED: Windows ${modelInfo}`, 
                    details: `Platform: Windows\nModel: ${modelInfo}\nOS Version: ${currentDevice.osVersion || "Unknown"}` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, not Windows` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.name || "Unknown";
              
              if (detected === expected && expected === "Windows") {
                return { 
                  status: "pass", 
                  message: "PASS - Matches baseline (Windows)", 
                  details: `Current: Windows ${currentDevice.osVersion || "Unknown"}\nBaseline: Windows ${baseline.osVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current platform: ${detected}\nExpected (baseline): ${expected}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, baseline is ${expected}` };
              }
            }
          },
          {
            id: "0.3.4",
            name: "Linux Device Type Test",
            platformToTest: "Linux",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              const detected = currentDevice.platform;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name) {
                if (detected === "Linux") {
                  const modelInfo = currentDevice.model || "Unknown";
                  return { 
                    status: "info", 
                    message: `DETECTED: Linux ${modelInfo}`, 
                    details: `Platform: Linux\nModel: ${modelInfo}\nOS Version: ${currentDevice.osVersion || "Unknown"}` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, not Linux` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.name || "Unknown";
              
              if (detected === expected && expected === "Linux") {
                return { 
                  status: "pass", 
                  message: "PASS - Matches baseline (Linux)", 
                  details: `Current: Linux ${currentDevice.osVersion || "Unknown"}\nBaseline: Linux ${baseline.osVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current platform: ${detected}\nExpected (baseline): ${expected}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, baseline is ${expected}` };
              }
            }
          },
          {
            id: "0.3.5",
            name: "macOS Device Type Test",
            platformToTest: "macOS",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              const detected = currentDevice.platform;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name) {
                if (detected === "macOS") {
                  const modelInfo = currentDevice.model || "Unknown";
                  return { 
                    status: "info", 
                    message: `DETECTED: macOS ${modelInfo}`, 
                    details: `Platform: macOS\nModel: ${modelInfo}\nOS Version: ${currentDevice.osVersion || "Unknown"}` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, not macOS` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.name || "Unknown";
              
              if (detected === expected && expected === "macOS") {
                return { 
                  status: "pass", 
                  message: "PASS - Matches baseline (macOS)", 
                  details: `Current: macOS ${currentDevice.osVersion || "Unknown"}\nBaseline: macOS ${baseline.osVersion || "Unknown"}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current platform: ${detected}\nExpected (baseline): ${expected}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, baseline is ${expected}` };
              }
            }
          },
          {
            id: "0.3.6",
            name: "Other Device Type Test",
            platformToTest: "Other",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              const detected = currentDevice.platform;
              const knownPlatforms = ["iOS", "Android", "Windows", "Linux", "macOS"];
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name) {
                if (!knownPlatforms.includes(detected)) {
                  return { 
                    status: "info", 
                    message: `DETECTED: ${detected} ${currentDevice.osVersion || "Unknown"}`, 
                    details: `Platform: ${detected}\nOS Version: ${currentDevice.osVersion || "Unknown"}` 
                  };
                } else {
                  return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, handled by specific test` };
                }
              }
              
              // Comparison mode: baseline exists
              const expected = baseline.name || "Unknown";
              
              if (detected === expected && !knownPlatforms.includes(expected)) {
                return { 
                  status: "pass", 
                  message: `PASS - Matches baseline (${expected})`, 
                  details: `Current: ${detected}\nBaseline: ${expected}` 
                };
              } else if (detected !== expected) {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected ${expected}, got ${detected}`, 
                  details: `Current platform: ${detected}\nExpected (baseline): ${expected}` 
                };
              } else {
                return { status: "warning", message: `NOT TESTED - Current platform is ${detected}, baseline is ${expected}` };
              }
            }
          }
        ]
      },
      {
        id: "0.4",
        name: "OS Version Detection",
        description: "Test detection of operating system version from authentication logs. Test Order: (1) Android → (2) iOS → (3) Windows → (4) Linux → (5) macOS",
        influences: { deviceConfig: false, individualDevices: false, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Step 1: Fetch Logs",
            description: "Retrieve authentication logs from server",
            code: `GET /api/logs?lines=100`
          },
          {
            type: "Step 2: Extract OS Version",
            description: "Parse OS version from log entries",
            code: `[Auth] Device parsed: ... Platform {platform}, OS Version {version} ...`
          }
        ],
        deviceTests: [
          {
            id: "0.4.1",
            name: "Android OS Version Test",
            platformToTest: "Android",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              // Check if current device is Android
              if (currentDevice.platform !== "Android") {
                return { status: "warning", message: `NOT TESTED - Current device is ${currentDevice.platform}, not Android` };
              }
              
              if (!currentDevice.osVersion || currentDevice.osVersion === "Unknown") {
                return { status: "warning", message: "NOT TESTED - No Android OS version in current log" };
              }
              
              const currentVersion = currentDevice.osVersion;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name || !baseline.osVersion) {
                return { 
                  status: "info", 
                  message: `DETECTED: Android ${currentVersion}`, 
                  details: `Platform: Android\nOS Version: ${currentVersion}` 
                };
              }
              
              // Comparison mode: baseline exists
              // Check if baseline is also Android
              if (baseline.name !== "Android") {
                return { status: "warning", message: `NOT TESTED - Baseline is ${baseline.name}, not Android` };
              }
              
              const baselineVersion = baseline.osVersion || "Unknown";
              
              if (currentVersion === baselineVersion) {
                return { 
                  status: "pass", 
                  message: `PASS - Matches baseline (Android ${currentVersion})`, 
                  details: `Current: Android ${currentVersion}\nBaseline: Android ${baselineVersion}` 
                };
              } else {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected Android ${baselineVersion}, got Android ${currentVersion}`, 
                  details: `Current OS version: ${currentVersion}\nExpected (baseline): ${baselineVersion}` 
                };
              }
            }
          },
          {
            id: "0.4.2",
            name: "iOS OS Version Test",
            platformToTest: "iOS",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              // Check if current device is iOS
              if (currentDevice.platform !== "iOS") {
                return { status: "warning", message: `NOT TESTED - Current device is ${currentDevice.platform}, not iOS` };
              }
              
              if (!currentDevice.osVersion || currentDevice.osVersion === "Unknown") {
                return { status: "warning", message: "NOT TESTED - No iOS OS version in current log" };
              }
              
              const currentVersion = currentDevice.osVersion;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name || !baseline.osVersion) {
                return { 
                  status: "info", 
                  message: `DETECTED: iOS ${currentVersion}`, 
                  details: `Platform: iOS\nOS Version: ${currentVersion}` 
                };
              }
              
              // Comparison mode: baseline exists
              // Check if baseline is also iOS
              if (baseline.name !== "iOS") {
                return { status: "warning", message: `NOT TESTED - Baseline is ${baseline.name}, not iOS` };
              }
              
              const baselineVersion = baseline.osVersion || "Unknown";
              
              if (currentVersion === baselineVersion) {
                return { 
                  status: "pass", 
                  message: `PASS - Matches baseline (iOS ${currentVersion})`, 
                  details: `Current: iOS ${currentVersion}\nBaseline: iOS ${baselineVersion}` 
                };
              } else {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected iOS ${baselineVersion}, got iOS ${currentVersion}`, 
                  details: `Current OS version: ${currentVersion}\nExpected (baseline): ${baselineVersion}` 
                };
              }
            }
          },
          {
            id: "0.4.3",
            name: "Windows OS Version Test",
            platformToTest: "Windows",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              // Check if current device is Windows
              if (currentDevice.platform !== "Windows") {
                return { status: "warning", message: `NOT TESTED - Current device is ${currentDevice.platform}, not Windows` };
              }
              
              if (!currentDevice.osVersion || currentDevice.osVersion === "Unknown") {
                return { status: "warning", message: "NOT TESTED - No Windows OS version in current log" };
              }
              
              const currentVersion = currentDevice.osVersion;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name || !baseline.osVersion) {
                return { 
                  status: "info", 
                  message: `DETECTED: Windows ${currentVersion}`, 
                  details: `Platform: Windows\nOS Version: ${currentVersion}` 
                };
              }
              
              // Comparison mode: baseline exists
              // Check if baseline is also Windows
              if (baseline.name !== "Windows") {
                return { status: "warning", message: `NOT TESTED - Baseline is ${baseline.name}, not Windows` };
              }
              
              const baselineVersion = baseline.osVersion || "Unknown";
              
              if (currentVersion === baselineVersion) {
                return { 
                  status: "pass", 
                  message: `PASS - Matches baseline (Windows ${currentVersion})`, 
                  details: `Current: Windows ${currentVersion}\nBaseline: Windows ${baselineVersion}` 
                };
              } else {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected Windows ${baselineVersion}, got Windows ${currentVersion}`, 
                  details: `Current OS version: ${currentVersion}\nExpected (baseline): ${baselineVersion}` 
                };
              }
            }
          },
          {
            id: "0.4.4",
            name: "Linux OS Version Test",
            platformToTest: "Linux",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              // Check if current device is Linux
              if (currentDevice.platform !== "Linux") {
                return { status: "warning", message: `NOT TESTED - Current device is ${currentDevice.platform}, not Linux` };
              }
              
              if (!currentDevice.osVersion || currentDevice.osVersion === "Unknown") {
                return { status: "warning", message: "NOT TESTED - No Linux OS version in current log" };
              }
              
              const currentVersion = currentDevice.osVersion;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name || !baseline.osVersion) {
                return { 
                  status: "info", 
                  message: `DETECTED: Linux ${currentVersion}`, 
                  details: `Platform: Linux\nOS Version: ${currentVersion}` 
                };
              }
              
              // Comparison mode: baseline exists
              // Check if baseline is also Linux
              if (baseline.name !== "Linux") {
                return { status: "warning", message: `NOT TESTED - Baseline is ${baseline.name}, not Linux` };
              }
              
              const baselineVersion = baseline.osVersion || "Unknown";
              
              if (currentVersion === baselineVersion) {
                return { 
                  status: "pass", 
                  message: `PASS - Matches baseline (Linux ${currentVersion})`, 
                  details: `Current: Linux ${currentVersion}\nBaseline: Linux ${baselineVersion}` 
                };
              } else {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected Linux ${baselineVersion}, got Linux ${currentVersion}`, 
                  details: `Current OS version: ${currentVersion}\nExpected (baseline): ${baselineVersion}` 
                };
              }
            }
          },
          {
            id: "0.4.5",
            name: "macOS OS Version Test",
            platformToTest: "macOS",
            testFunction: (context: TestContext) => {
              const { logs, baseline } = context;
              
              if (!logs || logs.entries.length === 0) {
                return { status: "warning", message: "NOT TESTED - No logs available" };
              }
              
              const currentDevice = logs.entries[0];
              if (!currentDevice || !currentDevice.platform) {
                return { status: "warning", message: "NOT TESTED - No platform in current log" };
              }
              
              // Check if current device is macOS
              if (currentDevice.platform !== "macOS") {
                return { status: "warning", message: `NOT TESTED - Current device is ${currentDevice.platform}, not macOS` };
              }
              
              if (!currentDevice.osVersion || currentDevice.osVersion === "Unknown") {
                return { status: "warning", message: "NOT TESTED - No macOS OS version in current log" };
              }
              
              const currentVersion = currentDevice.osVersion;
              
              // Detection mode: no baseline comparison
              if (!baseline || !baseline.name || !baseline.osVersion) {
                return { 
                  status: "info", 
                  message: `DETECTED: macOS ${currentVersion}`, 
                  details: `Platform: macOS\nOS Version: ${currentVersion}` 
                };
              }
              
              // Comparison mode: baseline exists
              // Check if baseline is also macOS
              if (baseline.name !== "macOS") {
                return { status: "warning", message: `NOT TESTED - Baseline is ${baseline.name}, not macOS` };
              }
              
              const baselineVersion = baseline.osVersion || "Unknown";
              
              if (currentVersion === baselineVersion) {
                return { 
                  status: "pass", 
                  message: `PASS - Matches baseline (macOS ${currentVersion})`, 
                  details: `Current: macOS ${currentVersion}\nBaseline: macOS ${baselineVersion}` 
                };
              } else {
                return { 
                  status: "fail", 
                  message: `MISMATCH - Expected macOS ${baselineVersion}, got macOS ${currentVersion}`, 
                  details: `Current OS version: ${currentVersion}\nExpected (baseline): ${baselineVersion}` 
                };
              }
            }
          }
        ]
      },
      {
        id: "0.6",
        name: "Detection Drives Collection Strategy",
        description: "Verify platform-specific collection strategies used (iOS camera patterns, Android multi-camera, etc.)",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: true, platforms: true },
        verificationSteps: [
          {
            type: "Console Log Verification",
            description: "Check logs show detection-driven strategy selection",
            code: `console.log("[Device Config] Platform: Android, Browser: Chrome 142");\nconsole.log("[Camera Config] Using Android multi-camera strategy");\nconsole.log("[Camera Config] Prioritizing Back Camera 0");`
          },
          {
            type: "iOS Strategy Check",
            description: "If iOS detected, verify iOS-specific camera requirements",
            code: `If platform = "iOS" and browser = "Safari":\n  → Require camera permission BEFORE enumerateDevices()\n  → Use iOS camera label patterns ("Back Camera", "Front Camera")\n  → Apply WebKit-specific workarounds`
          },
          {
            type: "Android Strategy Check",
            description: "If Android detected, verify Android-specific multi-camera handling",
            code: `If platform = "Android" and browser = "Chrome":\n  → Can enumerate cameras without permission first\n  → Handle multiple cameras (4+ common)\n  → Select "Back Camera 0" or lowest numbered rear camera`
          }
        ]
      },
      {
        id: "0.7",
        name: "Detection Stored First",
        description: "Verify browserName, browserVersion, and platform populated BEFORE other data in database records",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: true, platforms: true },
        verificationSteps: [
          {
            type: "Device Type Record Check",
            description: "Verify browser info populated first in tracked_device_types table",
            code: `SELECT id, device_type as platform, browser_name, browser_version, make, model\nFROM tracked_device_types\nWHERE id = <device_type_id>;\n-- browser_name and device_type must NOT be NULL`
          },
          {
            type: "Individual Device Link Check",
            description: "Verify individual device properly links to device type with browser info",
            code: `SELECT id.id, id.browser_name, id.browser_version, dt.device_type as platform\nFROM individual_devices id\nJOIN tracked_device_types dt ON id.device_type_id = dt.id\nWHERE id.id = <individual_device_id>;`
          }
        ]
      },
      {
        id: "0.8",
        name: "Diagnostic Dialog Display",
        description: "Verify diagnostic dialog shows platform and browser detection BEFORE camera access",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: true, platforms: true },
        verificationSteps: [
          {
            type: "UI Flow Verification",
            description: "Check diagnostic dialog appears before camera permission request",
            code: `1. Navigate to /scan-id-ii\n2. Click "Start Demo" on any demo\n3. Diagnostic dialog appears IMMEDIATELY\n4. Check displayed information matches device\n5. Click "Continue to Scan"\n6. Camera access happens AFTER dialog dismissed`
          },
          {
            type: "Detection Accuracy Check",
            description: "Verify displayed platform and browser information is accurate (not spoofed)",
            code: `Dialog should show:\n- Platform: Should match your device (e.g., "Android 16")\n- Browser: Should match your browser (e.g., "Google Chrome 142.0.0.0")\n- Versions: Should be real (not reduced UA spoofed values)`
          }
        ]
      }
    ]
  },
  {
    id: "rule-1",
    name: "Rule 1: Dual Camera ID Collection",
    description: "Individual devices MUST store camera IDs in TWO separate arrays (truthIds and enumeratedIds) with proper merging",
    color: "green",
    subTests: [
      {
        id: "1.1",
        name: "Dual Array Collection",
        description: "Verify cameraDeviceIds (truthIds) and cameraEnumeratedIds collected as separate arrays",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Frontend Extraction Check",
            description: "Verify frontend extracts both arrays from different sources",
            code: `// truthIds from track.getSettings().deviceId\nconst truthIds = tracks.map(t => t.getSettings().deviceId);\n\n// enumeratedIds from enumerateDevices()\nconst devices = await navigator.mediaDevices.enumerateDevices();\nconst enumeratedIds = devices.filter(d => d.kind === 'videoinput').map(d => d.deviceId);`
          },
          {
            type: "Network Payload Check",
            description: "Verify both arrays sent in update-capabilities request",
            code: `POST /api/individual-device/update-capabilities\n{\n  cameraDeviceIds: ["id1", "id2", "id3", "id4"],\n  cameraEnumeratedIds: ["enum1", "enum2", "enum3", "enum4"],\n  // ... other fields\n}`
          },
          {
            type: "Database Verification",
            description: "Verify both arrays stored in separate columns with matching lengths",
            code: `SELECT\n  id,\n  camera_device_ids,\n  camera_enumerated_ids,\n  array_length(camera_device_ids, 1) as truth_count,\n  array_length(camera_enumerated_ids, 1) as enum_count\nFROM individual_devices\nWHERE id = <device_id>;`
          }
        ]
      },
      {
        id: "1.2",
        name: "Backend Prioritization",
        description: "Verify backend uses direct arrays from request (not extracted from capabilities)",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Server Log Check",
            description: "Check backend logs show direct array usage",
            code: `[Individual Device] Using 4 truthIds from request body\n[Individual Device] Using 4 enumeratedIds from request body`
          },
          {
            type: "Code Path Verification",
            description: "Verify backend prioritizes direct arrays over capability extraction",
            code: `// Backend should use this path:\nconst truthIds = req.body.cameraDeviceIds || extractFromCapabilities();\nconst enumIds = req.body.cameraEnumeratedIds || extractFromCapabilities();`
          }
        ]
      },
      {
        id: "1.3",
        name: "Fallback Extraction",
        description: "Verify backward compatibility - extract IDs from capabilities when direct arrays missing",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Old Request Handling",
            description: "Test with legacy request format (no direct arrays)",
            code: `POST /api/individual-device/update-capabilities\n{\n  cameraCapabilities: [\n    { deviceId: "id1", enumeratedId: "enum1", ... },\n    { deviceId: "id2", enumeratedId: "enum2", ... }\n  ]\n  // No cameraDeviceIds or cameraEnumeratedIds\n}`
          },
          {
            type: "Extraction Verification",
            description: "Verify backend extracts IDs from capabilities as fallback",
            code: `// Backend extracts:\ntruthIds = capabilities.map(c => c.deviceId);\nenumIds = capabilities.map(c => c.enumeratedId);`
          }
        ]
      },
      {
        id: "1.4",
        name: "Historical ID Merging",
        description: "Verify Set deduplication preserves historical camera IDs across multiple scans",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Before Update Query",
            description: "Check current camera IDs before update",
            code: `SELECT camera_device_ids, camera_enumerated_ids\nFROM individual_devices\nWHERE id = <device_id>;\n-- Example: ["id1", "id2"], ["enum1", "enum2"]`
          },
          {
            type: "Perform Scan Update",
            description: "Scan with new camera configuration",
            code: `// New scan sends: ["id2", "id3"], ["enum2", "enum3"]\n// (Different camera selected or permissions changed)`
          },
          {
            type: "After Update Verification",
            description: "Verify merged arrays contain union of old and new IDs",
            code: `SELECT camera_device_ids, camera_enumerated_ids\nFROM individual_devices\nWHERE id = <device_id>;\n-- Should be: ["id1", "id2", "id3"], ["enum1", "enum2", "enum3"]`
          }
        ]
      }
    ]
  },
  {
    id: "rule-2",
    name: "Rule 2 (Platform): Full Camera Capabilities Storage",
    description: "Individual devices MUST store complete camera capabilities including device-specific identifiers (unlike Device Types)",
    color: "gray",
    subTests: [
      {
        id: "2.1",
        name: "Full Capability Storage",
        description: "Verify deviceId, enumeratedId, label, rawSettings, rawCapabilities stored (NO sanitization)",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Database Field Check",
            description: "Verify all camera capability fields present in individual device record",
            code: `SELECT\n  camera_capabilities->0->>'deviceId' as truth_id,\n  camera_capabilities->0->>'enumeratedId' as enum_id,\n  camera_capabilities->0->>'label' as label,\n  camera_capabilities->0->'rawSettings' as raw_settings,\n  camera_capabilities->0->'rawCapabilities' as raw_capabilities\nFROM individual_devices\nWHERE id = <device_id>;\n-- All fields should be present (NOT NULL)`
          },
          {
            type: "Capability Count Check",
            description: "Verify camera capabilities array has correct length",
            code: `SELECT\n  id,\n  jsonb_array_length(camera_capabilities) as cam_count,\n  camera_capabilities\nFROM individual_devices\nWHERE id = <device_id>;`
          }
        ]
      },
      {
        id: "2.2",
        name: "Sanitization Contrast",
        description: "Verify Individual Device has full data while Device Type has sanitized capabilities",
        influences: { deviceConfig: false, individualDevices: true, deviceTypes: true, platforms: false },
        verificationSteps: [
          {
            type: "Individual Device Query",
            description: "Check full capabilities stored in individual_devices table",
            code: `SELECT camera_capabilities\nFROM individual_devices\nWHERE id = <individual_device_id>;\n-- Should contain: deviceId, label, rawSettings, rawCapabilities`
          },
          {
            type: "Device Type Query",
            description: "Check sanitized capabilities stored in tracked_device_types table",
            code: `SELECT camera_capabilities\nFROM tracked_device_types\nWHERE id = <device_type_id>;\n-- Should NOT contain: deviceId, label, rawSettings, rawCapabilities\n-- Should preserve: enumeratedId (for linking)`
          },
          {
            type: "Comparison Verification",
            description: "Verify individual device has MORE fields than device type",
            code: `-- Individual capabilities (FULL):\n{\n  "deviceId": "abc123",\n  "enumeratedId": "xyz789",\n  "label": "Back Camera 0",\n  "rawSettings": {...},\n  "rawCapabilities": {...}\n}\n\n-- Device Type capabilities (SANITIZED):\n{\n  "enumeratedId": "xyz789"\n  // deviceId, label, rawSettings removed\n}`
          }
        ]
      }
    ]
  },
  {
    id: "rule-3",
    name: "Rule 3 (Platform): Device Type Linking",
    description: "Every individual device MUST be properly linked to a Device Type via foreign key with no orphans",
    color: "purple",
    subTests: [
      {
        id: "3.1",
        name: "Type Linking on Creation",
        description: "Verify deviceTypeId and deviceTypeFingerprintHash populated when device created",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: true, platforms: false },
        verificationSteps: [
          {
            type: "Foreign Key Check",
            description: "Verify individual device has deviceTypeId populated",
            code: `SELECT\n  id.id as individual_id,\n  id.device_type_id,\n  id.device_type_fingerprint_hash,\n  dt.id as device_type_id,\n  dt.device_type_fingerprint_hash as type_hash\nFROM individual_devices id\nLEFT JOIN tracked_device_types dt ON id.device_type_id = dt.id\nWHERE id.id = <device_id>;\n-- device_type_id should NOT be NULL`
          },
          {
            type: "Hash Match Verification",
            description: "Verify fingerprint hashes match between tables",
            code: `-- Individual device hash should equal Device Type hash\n-- This ensures correct linking`
          }
        ]
      },
      {
        id: "3.2",
        name: "No Orphaned Devices",
        description: "Verify all individual devices have valid deviceTypeId (no orphans or broken foreign keys)",
        influences: { deviceConfig: false, individualDevices: true, deviceTypes: true, platforms: false },
        verificationSteps: [
          {
            type: "Orphan Count Query",
            description: "Check for devices missing deviceTypeId",
            code: `SELECT COUNT(*) as orphan_count\nFROM individual_devices\nWHERE device_type_id IS NULL;\n-- Should return 0`
          },
          {
            type: "Broken Foreign Key Check",
            description: "Check for devices with invalid deviceTypeId references",
            code: `SELECT COUNT(*) as broken_fk_count\nFROM individual_devices id\nLEFT JOIN tracked_device_types dt ON id.device_type_id = dt.id\nWHERE id.device_type_id IS NOT NULL AND dt.id IS NULL;\n-- Should return 0`
          }
        ]
      },
      {
        id: "3.3",
        name: "Orphan Repair Function",
        description: "Verify Admin Panel repair function creates device types and links orphaned devices",
        influences: { deviceConfig: false, individualDevices: true, deviceTypes: true, platforms: false },
        verificationSteps: [
          {
            type: "Before Repair Count",
            description: "Count orphaned devices before repair",
            code: `SELECT COUNT(*) FROM individual_devices WHERE device_type_id IS NULL;`
          },
          {
            type: "Run Repair Function",
            description: "Execute orphan repair via Admin Panel",
            code: `POST /api/individual-devices/repair-orphaned\n// Button in Admin Panel Individual Devices tab`
          },
          {
            type: "After Repair Verification",
            description: "Verify all orphans linked after repair",
            code: `SELECT COUNT(*) FROM individual_devices WHERE device_type_id IS NULL;\n-- Should be 0\n\n// Check repair response:\n{\n  "success": true,\n  "results": {\n    "deviceTypesCreated": 2,\n    "devicesLinked": 5\n  }\n}`
          }
        ]
      }
    ]
  },
  {
    id: "rule-4",
    name: "Rule 4 (Platform): Fraud Detection Data Requirements",
    description: "Individual devices MUST store sufficient data for fraud detection analysis (camera fingerprints, IP tracking, risk scoring)",
    color: "red",
    subTests: [
      {
        id: "4.1",
        name: "Camera Fingerprint Data",
        description: "Verify historical camera IDs and full capabilities stored for fraud detection",
        influences: { deviceConfig: false, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Historical ID Verification",
            description: "Check camera ID arrays grow with device usage",
            code: `SELECT\n  id,\n  device_fingerprint_hash,\n  camera_device_ids,\n  camera_enumerated_ids,\n  camera_capabilities,\n  scan_count\nFROM individual_devices\nWHERE scan_count > 1;\n-- Camera ID arrays should preserve history`
          },
          {
            type: "Anomaly Detection Check",
            description: "Verify system can detect camera hardware changes",
            code: `// If camera IDs suddenly change completely:\n// Old: ["id1", "id2", "id3", "id4"]\n// New: ["id5", "id6", "id7", "id8"]\n// Should trigger fraud detection flag`
          }
        ]
      },
      {
        id: "4.2",
        name: "IP Address Tracking",
        description: "Verify currentIpAddress and ipAddressesSeen array track all locations",
        influences: { deviceConfig: false, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "IP History Query",
            description: "Check IP address tracking across multiple scans",
            code: `SELECT\n  id,\n  current_ip_address,\n  ip_addresses_seen,\n  ip_city,\n  ip_region,\n  ip_country,\n  scan_count\nFROM individual_devices\nWHERE array_length(ip_addresses_seen, 1) > 1;`
          },
          {
            type: "Deduplication Verification",
            description: "Verify no duplicate IPs in history array",
            code: `-- ipAddressesSeen should use Set deduplication\n-- Same IP scanned multiple times should only appear once in array`
          }
        ]
      },
      {
        id: "4.3",
        name: "Risk Scoring",
        description: "Verify riskScore calculated, isFlagged set, and flagReason populated for suspicious behavior",
        influences: { deviceConfig: false, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Flagged Devices Query",
            description: "Check devices flagged for review",
            code: `SELECT\n  id,\n  device_fingerprint_hash,\n  risk_score,\n  is_flagged,\n  flag_reason,\n  scan_count\nFROM individual_devices\nWHERE is_flagged = true\nORDER BY risk_score DESC;`
          },
          {
            type: "Risk Score Range Check",
            description: "Verify risk scores within valid range (0-100)",
            code: `SELECT MIN(risk_score), MAX(risk_score), AVG(risk_score)\nFROM individual_devices\nWHERE risk_score IS NOT NULL;`
          },
          {
            type: "Admin Panel Review",
            description: "Verify flagged devices visible in Fraud Detection tab",
            code: `// Navigate to Admin Panel → Fraud Detection tab\n// Flagged devices should appear with risk scores and reasons`
          }
        ]
      }
    ]
  },
  {
    id: "rule-5",
    name: "Rule 5: Device Authentication & Token Management",
    description: "Individual devices MUST have secure encrypted tokens (AES-256-CBC + HMAC) for device recognition across sessions",
    color: "yellow",
    subTests: [
      {
        id: "5.1",
        name: "Token Generation",
        description: "Verify AES-256-CBC encrypted token created and stored in HTTP-only cookie on first visit",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Cookie Verification",
            description: "Check device token cookie in browser DevTools",
            code: `// Browser DevTools → Application → Cookies\n// Look for device token cookie:\n// - HttpOnly: true\n// - Secure: true\n// - SameSite: Strict\n// - Contains encrypted token`
          },
          {
            type: "Database Token Check",
            description: "Verify token stored in individual_devices table",
            code: `SELECT\n  id,\n  device_fingerprint_hash,\n  current_token,\n  token_created_at,\n  first_seen\nFROM individual_devices\nWHERE id = <device_id>;\n-- current_token should be populated (encrypted string)`
          },
          {
            type: "Encryption Verification",
            description: "Verify token uses AES-256-CBC + HMAC-SHA256",
            code: `// Server-side: Token should be encrypted with:\n// - Algorithm: AES-256-CBC\n// - HMAC: SHA-256 signature\n// - Key: From SESSION_SECRET environment variable`
          }
        ]
      },
      {
        id: "5.2",
        name: "Token Reuse",
        description: "Verify existing device retrieved on return visit (no duplicate created)",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Before Return Visit",
            description: "Record device state before return",
            code: `SELECT id, scan_count, last_seen\nFROM individual_devices\nWHERE device_fingerprint_hash = '<hash>';`
          },
          {
            type: "Return Visit Action",
            description: "Perform scan on same device after clearing cache (but keep cookies)",
            code: `// Keep cookies intact, clear other browser data\n// Initiate new scan`
          },
          {
            type: "After Return Verification",
            description: "Verify same device record updated (not duplicated)",
            code: `SELECT id, scan_count, last_seen\nFROM individual_devices\nWHERE device_fingerprint_hash = '<hash>';\n-- Same id, scan_count +1, last_seen updated`
          }
        ]
      },
      {
        id: "5.3",
        name: "Token Validation Failure",
        description: "Verify corrupted tokens handled gracefully with new token generation",
        influences: { deviceConfig: true, individualDevices: true, deviceTypes: false, platforms: false },
        verificationSteps: [
          {
            type: "Corrupt Token Test",
            description: "Manually corrupt token cookie value",
            code: `// Browser DevTools → Application → Cookies\n// Edit device token cookie to invalid value\n// Example: Change last few characters`
          },
          {
            type: "Graceful Handling Check",
            description: "Verify system doesn't crash on invalid token",
            code: `// Initiate scan with corrupted token\n// Should:\n// 1. Detect validation failure\n// 2. Generate new token\n// 3. Continue normally (may create new device if fingerprint doesn't match)`
          },
          {
            type: "Server Log Verification",
            description: "Check server logs show token validation error handling",
            code: `[Device Auth] Token decryption error: ...\n[Device Auth] Generating new device token\n[Device Auth] New device token created`
          }
        ]
      }
    ]
  }
];

interface TestingHierarchyProps {
  className?: string;
}

export function TestingHierarchy({ className }: TestingHierarchyProps) {
  const [, setLocation] = useLocation();
  const [openMainTests, setOpenMainTests] = useState<string[]>(["rule-0"]);
  const [openSubTests, setOpenSubTests] = useState<string[]>(["0.1"]);
  const [openVerifications, setOpenVerifications] = useState<string[]>(["0.1-0"]);
  const [logCheckResults, setLogCheckResults] = useState<Record<string, TestResult>>({});
  const [checkingLogs, setCheckingLogs] = useState<Set<string>>(new Set());
  const [lastDeviceConfigId, setLastDeviceConfigId] = useState<number | null>(null);
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [hasInitialized, setHasInitialized] = useState(false);
  const [isSavingBaseline, setIsSavingBaseline] = useState(false);
  const [selectedPlatformId, setSelectedPlatformId] = useState<string>("");
  const { toast } = useToast();
  
  // Fetch most recent device configuration using existing endpoint
  const { data: deviceConfigData, isLoading: isLoadingConfig } = useQuery<{ configurations: DeviceConfiguration[], count: number }>({
    queryKey: ["/api/device-configurations?limit=1"],
  });
  
  // Extract the first (most recent) configuration
  const deviceConfig = deviceConfigData?.configurations?.[0] || null;
  
  // Fetch active session for the current device configuration (for test isolation)
  const { data: sessionData, isLoading: isLoadingSession } = useQuery<{ session: { sessionId: string, deviceConfigId: number } | null }>({
    queryKey: ["/api/device-configurations", deviceConfig?.id, "active-session"],
    enabled: !!deviceConfig?.id,
  });
  
  // Fetch server logs for validation, filtered by session ID for test isolation
  const sessionId = sessionData?.session?.sessionId;
  const { data: logsData, isLoading: isLoadingLogs, refetch: refetchLogs } = useQuery<LogResponse>({
    queryKey: sessionId ? [`/api/logs?sessionId=${sessionId}`] : ["/api/logs?lines=100"],
    // Always fetch logs - needed for both detection mode and comparison mode
  });
  
  // Fetch all device configurations for baseline selector
  const { data: allConfigsData } = useQuery<{ configurations: DeviceConfiguration[], count: number }>({
    queryKey: ["/api/device-configurations"],
  });
  
  // Fetch baseline test device
  const { data: baselineData } = useQuery<{ baseline: { id: number, platformId: number } | null, platform: Platform | null }>({
    queryKey: ["/api/baseline-device"],
  });
  
  // Fetch all platforms for comparison selector
  const { data: platformsData, isLoading: isLoadingPlatforms } = useQuery<{ platforms: Platform[] }>({
    queryKey: ["/api/platforms"],
  });
  
  
  const isLoading = isLoadingConfig || isLoadingSession || isLoadingLogs;
  
  // Clear log check results when device config changes (different device detected)
  useEffect(() => {
    if (deviceConfig && deviceConfig.id !== lastDeviceConfigId) {
      console.log(`[TestingHierarchy] Device changed from ${lastDeviceConfigId} to ${deviceConfig.id} - clearing cached log check results`);
      setLogCheckResults({});
      setLastDeviceConfigId(deviceConfig.id);
    }
  }, [deviceConfig, lastDeviceConfigId]);
  
  // Initialize baseline state
  useEffect(() => {
    if (!hasInitialized && baselineData !== undefined) {
      setHasInitialized(true);
    }
  }, [baselineData, hasInitialized]);
  
  // Helper to render log check result badge
  const renderLogCheckResult = (subTest: SubTest) => {
    if (isLoading) {
      return (
        <div className="flex items-center gap-1">
          <Loader2 className="w-3 h-3 animate-spin text-muted-foreground" />
          <span className="text-xs text-muted-foreground">Loading logs...</span>
        </div>
      );
    }
    
    if (!subTest.testFunction) {
      return <span className="text-xs text-muted-foreground">Manual check</span>;
    }
    
    const result = subTest.testFunction({
      deviceConfig,
      logs: logsData || null,
      baseline: baselineData?.platform || null
    });
    
    switch (result.status) {
      case "pass":
        return (
          <div className="flex items-center gap-1" data-testid={`test-result-${subTest.id}`}>
            <CheckCircle className="w-3 h-3 text-green-600" />
            <span className="text-xs text-green-600 font-medium">{result.message}</span>
          </div>
        );
      case "fail":
        return (
          <div className="flex items-center gap-1" data-testid={`test-result-${subTest.id}`}>
            <XCircle className="w-3 h-3 text-red-600" />
            <span className="text-xs text-red-600 font-medium">{result.message}</span>
          </div>
        );
      case "info":
        return (
          <div className="flex items-center gap-1" data-testid={`test-result-${subTest.id}`}>
            <Info className="w-3 h-3 text-blue-600" />
            <span className="text-xs text-blue-600 font-medium">{result.message}</span>
          </div>
        );
      case "warning":
        return (
          <div className="flex items-center gap-1" data-testid={`test-result-${subTest.id}`}>
            <AlertCircle className="w-3 h-3 text-yellow-600" />
            <span className="text-xs text-yellow-600 font-medium">{result.message}</span>
          </div>
        );
      default:
        return <span className="text-xs text-muted-foreground">{result.message}</span>;
    }
  };

  const toggleMainTest = (id: string) => {
    setOpenMainTests(prev =>
      prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
    );
  };

  const toggleSubTest = (id: string) => {
    setOpenSubTests(prev =>
      prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
    );
  };

  const toggleVerification = (id: string) => {
    setOpenVerifications(prev =>
      prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
    );
  };

  const getColorClass = (color: string) => {
    switch (color) {
      case "blue": return "bg-blue-500/10 border-blue-500/30";
      case "green": return "bg-green-500/10 border-green-500/30";
      case "purple": return "bg-purple-500/10 border-purple-500/30";
      case "red": return "bg-red-500/10 border-red-500/30";
      case "yellow": return "bg-yellow-500/10 border-yellow-500/30";
      default: return "bg-gray-500/10 border-gray-500/30";
    }
  };

  const handleBaselineChange = async (platformId: string) => {
    try {
      await apiRequest("POST", "/api/baseline-device", { platformId: parseInt(platformId) });
      // Invalidate queries to refetch baseline data
      queryClient.invalidateQueries({ queryKey: ["/api/baseline-device"] });
    } catch (error) {
      console.error("Failed to set baseline platform:", error);
    }
  };

  const handleDeviceModeChange = async (value: string) => {
    if (value === "detect-new") {
      // Clear baseline - detection mode
      try {
        await apiRequest("DELETE", "/api/baseline-device");
        queryClient.invalidateQueries({ queryKey: ["/api/baseline-device"] });
      } catch (error) {
        console.error("Failed to clear baseline device:", error);
      }
    } else {
      // Set baseline - comparison mode
      await handleBaselineChange(value);
    }
  };

  const getCurrentDeviceMode = () => {
    if (!baselineData?.baseline) {
      return "detect-new";
    }
    return baselineData.baseline.platformId.toString();
  };

  return (
    <div className={className}>
      {/* Device Setup Section */}
      <div className="mb-6 rounded-lg border-2 border-primary/30 bg-primary/5">
        <div className="p-4 bg-primary/10 border-b border-primary/20">
          <h2 className="font-semibold text-lg flex items-center gap-2">
            <Settings className="w-5 h-5" />
            Device Setup
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Choose your testing mode: measure your device independently or compare against a baseline
          </p>
        </div>
        <div className="p-4">
          <div className="space-y-3">
            {/* Status Display */}
            <div className="p-3 bg-blue-500/10 border border-blue-500/30 rounded text-sm" data-testid="status-detection-mode">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-blue-600" />
                <span className="font-semibold text-blue-700 dark:text-blue-400">Detection Mode Active</span>
              </div>
              <p className="text-blue-600 dark:text-blue-300 text-xs mt-1">
                Click the button below to discover your current device capabilities.
              </p>
            </div>
            
            
                {/* Discover Device Button */}
                <Button
                  onClick={async () => {
                    // STATE MACHINE: Unified discovery handler with validation gates and guaranteed cleanup
                    
                    // GATE 1: Prevent concurrent executions
                    if (isDiscovering) {
                      return;
                    }
                    
                    // GATE 2: Validate test data structure (before ANY state mutation)
                    const rule0 = testingData.find(t => t.id === "rule-0");
                    if (!rule0 || !rule0.subTests) {
                      toast({
                        title: "Configuration error",
                        description: "Foundation test structure not found. Please refresh the page.",
                        variant: "destructive",
                      });
                      return;  // Exit clean - no state mutated
                    }
                    
                    // GATE 3: Derive and validate test IDs (before ANY state mutation)
                    const allTestIds = rule0.subTests
                      .filter(st => ["0.2", "0.3", "0.4"].includes(st.id))
                      .flatMap(st => st.deviceTests?.map(dt => dt.id) || []);
                    
                    if (allTestIds.length === 0) {
                      toast({
                        title: "Configuration error",
                        description: "No foundation tests found. Please refresh the page.",
                        variant: "destructive",
                      });
                      return;  // Exit clean - no state mutated
                    }
                    
                    // ENTER GUARDED BLOCK: Lock button and show loading (validation passed)
                    setIsDiscovering(true);
                    setCheckingLogs(prev => {
                      const next = new Set(prev);
                      allTestIds.forEach(id => next.add(id));
                      return next;
                    });
                    
                    // Cleanup helper: clears loading state (used in all exit paths)
                    const clearLoading = () => setCheckingLogs(new Set());
                    
                    try {
                      // Fetch fresh logs
                      const { data: freshLogs } = await refetchLogs();
                      
                      // Validate fresh logs before proceeding
                      if (!freshLogs || !freshLogs.entries || freshLogs.entries.length === 0) {
                        clearLoading();
                        toast({
                          title: "No device logs found",
                          description: "Please authenticate with a device first. Go to a demo page (e.g., ZXing PDF417) to authenticate.",
                          variant: "destructive",
                        });
                        return;  // Early exit with cleanup
                      }
                      
                      // Expand UI for test display
                      if (!openMainTests.includes("rule-0")) {
                        setOpenMainTests(prev => [...prev, "rule-0"]);
                      }
                      
                      const foundationTests = ["0.2", "0.3", "0.4"];
                      setOpenSubTests(prev => {
                        const next = [...prev];
                        foundationTests.forEach(id => {
                          if (!next.includes(id)) next.push(id);
                        });
                        return next;
                      });
                      
                      // Build fresh test results (pure computation)
                      const newResults: Record<string, TestResult> = {};
                      
                      rule0.subTests
                        .filter(st => foundationTests.includes(st.id))
                        .forEach(subTest => {
                          subTest.deviceTests?.forEach(deviceTest => {
                            newResults[deviceTest.id] = deviceTest.testFunction({
                              deviceConfig: null,
                              logs: freshLogs,  // Only fresh data
                              baseline: null
                            });
                          });
                        });
                      
                      // ATOMIC UPDATE: Clone prev, delete old IDs, merge fresh results
                      setLogCheckResults(prev => {
                        const nextResults = { ...prev };
                        allTestIds.forEach(id => delete nextResults[id]);  // Remove stale
                        return { ...nextResults, ...newResults };  // Insert fresh
                      });
                      
                      // SUCCESS PATH: Clear loading after results are set
                      clearLoading();
                      
                    } catch (error) {
                      // ERROR PATH: Clear loading and show error
                      clearLoading();
                      console.error("Failed to discover device:", error);
                      const errorMsg = error instanceof Error ? error.message : "Unknown error";
                      toast({
                        title: "Discovery failed",
                        description: `Failed to fetch device logs: ${errorMsg}. Please try again.`,
                        variant: "destructive",
                      });
                    } finally {
                      // ALWAYS: Unlock button (loading already cleared in try/catch paths)
                      setIsDiscovering(false);
                    }
                  }}
                  variant="default"
                  size="default"
                  className="w-full"
                  disabled={isDiscovering}
                  data-testid="button-discover-device"
                >
                  {isDiscovering ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Discovering Device...
                    </>
                  ) : (
                    <>
                      <Smartphone className="w-4 h-4 mr-2" />
                      Discover This Device
                    </>
                  )}
                </Button>
                
                {/* Divider */}
                <div className="flex items-center gap-3 my-4">
                  <div className="flex-1 h-px bg-border"></div>
                  <span className="text-xs text-muted-foreground uppercase tracking-wide">or</span>
                  <div className="flex-1 h-px bg-border"></div>
                </div>
                
                {/* Platform Selector for Comparison */}
                <div className="space-y-3">
                  <Label className="text-sm font-medium">Compare Against Existing Platform</Label>
                  
                  {/* Show current baseline if set */}
                  {baselineData?.platform && (
                    <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-md" data-testid="status-baseline-active">
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1 flex-1">
                          <div className="flex items-center gap-2">
                            <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
                            <span className="text-sm font-semibold text-green-700 dark:text-green-400">Baseline Active</span>
                          </div>
                          <div className="text-xs space-y-0.5 ml-6">
                            <div className="flex items-center gap-2">
                              <span className="text-muted-foreground min-w-[80px]">Device:</span>
                              <span className="font-medium">{baselineData.platform.deviceModelFriendly || baselineData.platform.deviceModel || "Unknown"}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-muted-foreground min-w-[80px]">Browser:</span>
                              <span className="font-medium">{baselineData.platform.browserName} {baselineData.platform.browserVersion}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-muted-foreground min-w-[80px]">OS:</span>
                              <span className="font-medium">{baselineData.platform.name} {baselineData.platform.osVersion}</span>
                            </div>
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={async () => {
                            try {
                              await apiRequest("DELETE", "/api/baseline-device", {});
                              await queryClient.refetchQueries({ queryKey: ["/api/baseline-device"] });
                              setSelectedPlatformId("");
                              toast({
                                title: "Baseline Cleared",
                                description: "Detection mode is now active.",
                              });
                            } catch (error) {
                              console.error("Failed to clear baseline:", error);
                              toast({
                                title: "Clear Failed",
                                description: "Failed to clear baseline. Please try again.",
                                variant: "destructive",
                              });
                            }
                          }}
                          data-testid="button-clear-baseline"
                        >
                          Clear
                        </Button>
                      </div>
                    </div>
                  )}
                  
                  {/* Platform selector dropdown (only show when no baseline is active) */}
                  {!baselineData?.platform && (
                    <div className="space-y-3">
                      <select
                        className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
                        value={selectedPlatformId}
                        onChange={(e) => setSelectedPlatformId(e.target.value)}
                        disabled={isLoadingPlatforms || !platformsData?.platforms?.length}
                        data-testid="select-platform"
                      >
                        <option value="">Select a platform to compare against</option>
                        {isLoadingPlatforms && (
                          <option disabled>Loading platforms...</option>
                        )}
                        {!isLoadingPlatforms && platformsData?.platforms && platformsData.platforms.length > 0 && 
                          platformsData.platforms.map((platform) => (
                            <option 
                              key={platform.id} 
                              value={platform.id.toString()}
                              data-testid={`platform-option-${platform.id}`}
                            >
                              {platform.deviceModelFriendly || platform.deviceModel || "Unknown"} - {platform.browserName} {platform.browserVersion}
                            </option>
                          ))
                        }
                      </select>
                      
                      <Button
                        onClick={async () => {
                          if (!selectedPlatformId) {
                            toast({
                              title: "No Platform Selected",
                              description: "Please select a platform from the dropdown first.",
                              variant: "destructive",
                            });
                            return;
                          }
                          
                          try {
                            await apiRequest("POST", "/api/baseline-device", { 
                              platformId: parseInt(selectedPlatformId) 
                            });
                            await queryClient.refetchQueries({ queryKey: ["/api/baseline-device"] });
                            
                            toast({
                              title: "Baseline Set",
                              description: "Platform baseline has been set successfully.",
                            });
                          } catch (error) {
                            console.error("Failed to set baseline:", error);
                            toast({
                              title: "Set Baseline Failed",
                              description: error instanceof Error ? error.message : "Failed to set baseline platform.",
                              variant: "destructive",
                            });
                          }
                        }}
                        variant="default"
                        size="default"
                        className="w-full"
                        disabled={!selectedPlatformId}
                        data-testid="button-set-baseline"
                      >
                        Set as Baseline
                      </Button>
                    </div>
                  )}
                </div>
                
                {/* Save Current Platform as Baseline Button (only show after device is discovered and has valid platform) */}
                {(() => {
                  // Find the first valid log entry with complete device info
                  const validEntry = logsData?.entries?.find(entry => 
                    entry.platform && entry.browserName && entry.osVersion
                  );
                  
                  if (!validEntry) return null;
                  
                  return (
                    <Button
                      onClick={async () => {
                        if (isSavingBaseline) return;
                        
                        setIsSavingBaseline(true);
                        try {
                          // Validate we have all required fields
                          if (!validEntry.platform || !validEntry.browserName || !validEntry.osVersion) {
                            toast({
                              title: "Incomplete Device Info",
                              description: "Device detection incomplete. Please try discovering the device again.",
                              variant: "destructive",
                            });
                            return;
                          }
                          
                          const deviceInfo = {
                            platform: validEntry.platform,
                            osVersion: validEntry.osVersion,
                            model: validEntry.model || "Unknown",
                            make: validEntry.make || "Unknown",
                            browserName: validEntry.browserName,
                            browserVersion: validEntry.browserVersion || "Unknown",
                          };
                          
                          await apiRequest("POST", "/api/baseline-device/save-current", { deviceInfo });
                          
                          // Refetch queries immediately to ensure UI transitions to comparison mode
                          await queryClient.refetchQueries({ queryKey: ["/api/baseline-device"] });
                          await queryClient.refetchQueries({ queryKey: ["/api/platforms"] });
                          
                          toast({
                            title: "Platform Saved as Baseline",
                            description: `${deviceInfo.platform} has been set as the baseline platform for testing.`,
                          });
                        } catch (error) {
                          console.error("Failed to save platform as baseline:", error);
                          
                          // Parse error message for better user feedback
                          let errorMessage = "Failed to save platform as baseline";
                          if (error instanceof Error) {
                            // Check if it's a platform not found error
                            if (error.message.includes("not found in platform catalog")) {
                              errorMessage = "This device platform has not been registered yet. Please authenticate with this device first to register it.";
                            } else {
                              errorMessage = error.message;
                            }
                          }
                          
                          toast({
                            title: "Save Failed",
                            description: errorMessage,
                            variant: "destructive",
                          });
                        } finally {
                          setIsSavingBaseline(false);
                        }
                      }}
                      variant="outline"
                      size="default"
                      className="w-full"
                      disabled={isSavingBaseline}
                      data-testid="button-save-as-baseline"
                    >
                      {isSavingBaseline ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Saving...
                        </>
                      ) : (
                        <>
                          <Save className="w-4 h-4 mr-2" />
                          Save Current Platform as Baseline
                        </>
                      )}
                    </Button>
                  );
                })()}
          </div>
        </div>
      </div>

      {/* Device Setup II Section */}
      <div className="mb-6 rounded-lg border-2 border-purple-500/30 bg-purple-500/5">
        <div className="p-4 bg-purple-500/10 border-b border-purple-500/20">
          <h2 className="font-semibold text-lg flex items-center gap-2">
            <Settings className="w-5 h-5" />
            Device Setup II
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            View all platforms in the database
          </p>
        </div>
        <div className="p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium">
                Platform List (Total: {platformsData?.platforms?.length || 0})
              </label>
              <Button
                onClick={async () => {
                  try {
                    const response = await apiRequest("POST", "/api/platforms/auto-update-names", {});
                    await queryClient.refetchQueries({ queryKey: ["/api/platforms"] });
                    
                    toast({
                      title: "Names Updated",
                      description: `Updated ${response.updated} platforms, skipped ${response.skipped}`,
                    });
                  } catch (error) {
                    console.error("Failed to auto-update names:", error);
                    toast({
                      title: "Update Failed",
                      description: error instanceof Error ? error.message : "Failed to update platform names",
                      variant: "destructive",
                    });
                  }
                }}
                variant="outline"
                size="sm"
                data-testid="button-auto-update-names"
              >
                <RefreshCw className="w-4 h-4 mr-1" />
                Auto-Update Names
              </Button>
            </div>
            <select
              className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              size={10}
              data-testid="platform-listbox"
            >
              {isLoadingPlatforms && (
                <option disabled>Loading platforms...</option>
              )}
              {!isLoadingPlatforms && (!platformsData?.platforms || platformsData.platforms.length === 0) && (
                <option disabled>No platforms available</option>
              )}
              {!isLoadingPlatforms && platformsData?.platforms && platformsData.platforms.length > 0 && 
                platformsData.platforms.map((platform) => (
                  <option 
                    key={platform.id} 
                    value={platform.id.toString()}
                    data-testid={`platform-list-item-${platform.id}`}
                  >
                    ID: {platform.id} | {platform.deviceModelFriendly || platform.deviceModel || "Unknown"} - {platform.browserName} {platform.browserVersion} ({platform.name} {platform.osVersion})
                  </option>
                ))
              }
            </select>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        {testingData.map((mainTest) => (
          <Collapsible
            key={mainTest.id}
            open={openMainTests.includes(mainTest.id)}
            onOpenChange={() => toggleMainTest(mainTest.id)}
          >
            <div className={`rounded-lg border-2 ${getColorClass(mainTest.color)} overflow-hidden`}>
              <CollapsibleTrigger className="w-full" data-testid={`main-test-${mainTest.id}`}>
                <div className="flex items-center justify-between p-4 hover-elevate cursor-pointer">
                  <div className="flex items-center gap-3 text-left">
                    {openMainTests.includes(mainTest.id) ? (
                      <ChevronDown className="w-5 h-5 flex-shrink-0" />
                    ) : (
                      <ChevronRight className="w-5 h-5 flex-shrink-0" />
                    )}
                    <div>
                      <h3 className="font-semibold text-lg">{mainTest.name}</h3>
                      <p className="text-sm text-muted-foreground mt-1">{mainTest.description}</p>
                    </div>
                  </div>
                  <Badge variant="secondary">{mainTest.subTests.length} tests</Badge>
                </div>
              </CollapsibleTrigger>
              
              <CollapsibleContent>
                {/* Run All Foundation Tests Button for Rule 0 */}
                {mainTest.id === "rule-0" && (
                  <div className="px-4 pb-2 pt-4">
                    <Button
                      size="default"
                      variant="default"
                      onClick={async (e) => {
                        e.stopPropagation();
                        
                        // Expand all relevant test sections (0.2, 0.3, 0.4)
                        setOpenSubTests(prev => {
                          const next = [...prev];
                          ["0.2", "0.3", "0.4"].forEach(id => {
                            if (!next.includes(id)) {
                              next.push(id);
                            }
                          });
                          return next;
                        });
                        
                        // Collect all device test IDs from tests 0.2, 0.3, 0.4
                        const allTestIds: string[] = [];
                        mainTest.subTests.forEach(subTest => {
                          if (subTest.deviceTests && (subTest.id === "0.2" || subTest.id === "0.3" || subTest.id === "0.4")) {
                            subTest.deviceTests.forEach(dt => allTestIds.push(dt.id));
                          }
                        });
                        
                        // Mark all as checking
                        setCheckingLogs(prev => {
                          const next = new Set(prev);
                          allTestIds.forEach(id => next.add(id));
                          return next;
                        });
                        
                        // Refetch logs
                        await refetchLogs();
                        
                        // Check all logs
                        setTimeout(() => {
                          const results: Record<string, TestResult> = {};
                          
                          // Check device logs from 0.2, 0.3, 0.4
                          mainTest.subTests.forEach(subTest => {
                            if (subTest.deviceTests && (subTest.id === "0.2" || subTest.id === "0.3" || subTest.id === "0.4")) {
                              subTest.deviceTests.forEach(deviceTest => {
                                results[deviceTest.id] = deviceTest.testFunction({
                                  deviceConfig,
                                  logs: logsData || null,
                                  baseline: baselineData?.platform || null
                                });
                              });
                            }
                          });
                          
                          setLogCheckResults(prev => ({
                            ...prev,
                            ...results
                          }));
                          
                          setCheckingLogs(prev => {
                            const next = new Set(prev);
                            allTestIds.forEach(id => next.delete(id));
                            return next;
                          });
                        }, 300);
                      }}
                      disabled={Array.from(checkingLogs).some(id => id.startsWith("0."))}
                      data-testid="button-check-all-foundation-logs"
                      className="w-full"
                    >
                      {Array.from(checkingLogs).some(id => id.startsWith("0.")) ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Checking All Foundation Logs...
                        </>
                      ) : (
                        "Check All Foundation Logs (Browser, Device Type, OS Version)"
                      )}
                    </Button>
                  </div>
                )}
                
                <div className="p-4 pt-0 space-y-2">
                  {mainTest.subTests.map((subTest, subIdx) => (
                    <Collapsible
                      key={subTest.id}
                      open={openSubTests.includes(subTest.id)}
                      onOpenChange={() => toggleSubTest(subTest.id)}
                    >
                      <div className="rounded-lg border bg-card">
                        <CollapsibleTrigger className="w-full" data-testid={`sub-test-${subTest.id}`}>
                          <div className="flex items-center justify-between p-3 hover-elevate cursor-pointer">
                            <div className="flex items-center gap-3 text-left flex-1">
                              {openSubTests.includes(subTest.id) ? (
                                <ChevronDown className="w-4 h-4 flex-shrink-0" />
                              ) : (
                                <ChevronRight className="w-4 h-4 flex-shrink-0" />
                              )}
                              <Badge variant="outline" className="font-mono text-xs">{subTest.id}</Badge>
                              <div className="flex-1 space-y-1">
                                <div className="font-semibold text-sm">{subTest.name}</div>
                                <div className="text-xs text-muted-foreground">{subTest.description}</div>
                                <div>{renderLogCheckResult(subTest)}</div>
                              </div>
                            </div>
                            <div className="flex gap-1 ml-2">
                              {subTest.influences.deviceConfig && (
                                <div className="w-2 h-2 rounded-full bg-blue-500" title="Device Config" />
                              )}
                              {subTest.influences.individualDevices && (
                                <div className="w-2 h-2 rounded-full bg-green-500" title="Individual Devices" />
                              )}
                              {subTest.influences.deviceTypes && (
                                <div className="w-2 h-2 rounded-full bg-purple-500" title="Device Types" />
                              )}
                              {subTest.influences.platforms && (
                                <div className="w-2 h-2 rounded-full bg-orange-500" title="Platforms" />
                              )}
                            </div>
                          </div>
                        </CollapsibleTrigger>
                        
                        <CollapsibleContent>
                          <div className="px-3 pb-3 space-y-2">
                            {subTest.verificationSteps.map((step, stepIdx) => {
                              const verificationId = `${subTest.id}-${stepIdx}`;
                              return (
                                <Collapsible
                                  key={verificationId}
                                  open={openVerifications.includes(verificationId)}
                                  onOpenChange={() => toggleVerification(verificationId)}
                                >
                                  <div className="rounded border bg-muted/30">
                                    <CollapsibleTrigger className="w-full" data-testid={`verification-${verificationId}`}>
                                      <div className="flex items-center gap-2 p-2 hover-elevate cursor-pointer text-left">
                                        {openVerifications.includes(verificationId) ? (
                                          <ChevronDown className="w-3 h-3 flex-shrink-0" />
                                        ) : (
                                          <ChevronRight className="w-3 h-3 flex-shrink-0" />
                                        )}
                                        <Badge variant="secondary" className="text-xs">{step.type}</Badge>
                                        <span className="text-xs text-muted-foreground flex-1">{step.description}</span>
                                      </div>
                                    </CollapsibleTrigger>
                                    
                                    <CollapsibleContent>
                                      {step.code && (
                                        <div className="px-2 pb-2">
                                          <pre className="text-xs bg-black/5 dark:bg-white/5 p-2 rounded overflow-x-auto">
                                            {step.code}
                                          </pre>
                                        </div>
                                      )}
                                    </CollapsibleContent>
                                  </div>
                                </Collapsible>
                              );
                            })}
                            
                            {/* Render device tests if they exist */}
                            {subTest.deviceTests && subTest.deviceTests.length > 0 && (
                              <div className="mt-4 space-y-2">
                                <div className="flex items-center justify-between px-2 mb-2">
                                  <div className="text-xs font-semibold text-muted-foreground">
                                    {subTest.id === "0.2" ? "Browser Tests:" : 
                                     subTest.id === "0.3" ? "Device Type Tests:" :
                                     subTest.id === "0.4" ? "OS Version Tests:" :
                                     "Tests:"}
                                  </div>
                                  {(subTest.id === "0.2" || subTest.id === "0.3" || subTest.id === "0.4") && (
                                    <Button
                                      size="sm"
                                      variant="default"
                                      onClick={async () => {
                                        // Mark all as checking
                                        const allTestIds = subTest.deviceTests!.map(t => t.id);
                                        setCheckingLogs(prev => {
                                          const next = new Set(prev);
                                          allTestIds.forEach(id => next.add(id));
                                          return next;
                                        });
                                        
                                        // Refetch logs
                                        await refetchLogs();
                                        
                                        // Check all logs
                                        setTimeout(() => {
                                          const results: Record<string, TestResult> = {};
                                          subTest.deviceTests!.forEach(deviceTest => {
                                            results[deviceTest.id] = deviceTest.testFunction({
                                              deviceConfig,
                                              logs: logsData || null,
                                              baseline: baselineData?.platform || null
                                            });
                                          });
                                          
                                          setLogCheckResults(prev => ({
                                            ...prev,
                                            ...results
                                          }));
                                          
                                          setCheckingLogs(prev => {
                                            const next = new Set(prev);
                                            allTestIds.forEach(id => next.delete(id));
                                            return next;
                                          });
                                        }, 300);
                                      }}
                                      disabled={Array.from(checkingLogs).some(id => id.startsWith(subTest.id + "."))}
                                      data-testid={`button-check-all-${subTest.id}-logs`}
                                      className="h-7 text-xs"
                                    >
                                      {Array.from(checkingLogs).some(id => id.startsWith(subTest.id + ".")) ? (
                                        <>
                                          <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                          Checking All Logs...
                                        </>
                                      ) : (
                                        subTest.id === "0.2" ? "Check All Browser Logs" : 
                                        subTest.id === "0.3" ? "Check All Device Type Logs" :
                                        subTest.id === "0.4" ? "Check All OS Version Logs" :
                                        "Check All Logs"
                                      )}
                                    </Button>
                                  )}
                                </div>
                                {subTest.deviceTests.map((deviceTest) => {
                                  const isChecking = checkingLogs.has(deviceTest.id);
                                  const result = logCheckResults[deviceTest.id];
                                  
                                  const handleCheckLog = async () => {
                                    setCheckingLogs(prev => new Set(prev).add(deviceTest.id));
                                    
                                    // Refetch logs to get latest data
                                    await refetchLogs();
                                    
                                    // Check the log after a brief delay to ensure logs are fetched
                                    setTimeout(() => {
                                      const testResult = deviceTest.testFunction({
                                        deviceConfig,
                                        logs: logsData || null,
                                        baseline: baselineData?.platform || null
                                      });
                                      
                                      setLogCheckResults(prev => ({
                                        ...prev,
                                        [deviceTest.id]: testResult
                                      }));
                                      
                                      setCheckingLogs(prev => {
                                        const next = new Set(prev);
                                        next.delete(deviceTest.id);
                                        return next;
                                      });
                                    }, 300);
                                  };
                                  
                                  return (
                                    <div key={deviceTest.id} className="rounded border bg-muted/50 p-3" data-testid={`device-test-${deviceTest.id}`}>
                                      <div className="flex items-center justify-between gap-3">
                                        <div className="flex items-center gap-2 flex-1">
                                          <Badge variant="outline" className="font-mono text-xs">{deviceTest.id}</Badge>
                                          <span className="text-sm font-medium">{deviceTest.name}</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          <Button 
                                            size="sm" 
                                            variant="outline"
                                            onClick={handleCheckLog}
                                            disabled={isChecking}
                                            data-testid={`button-check-log-${deviceTest.id}`}
                                            className="h-7 text-xs"
                                          >
                                            {isChecking ? (
                                              <>
                                                <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                                                Checking...
                                              </>
                                            ) : (
                                              "Check Log"
                                            )}
                                          </Button>
                                          {result && (
                                            <>
                                              {result.status === "pass" && (
                                                <>
                                                  <CheckCircle className="w-4 h-4 text-green-600" />
                                                  <span className="text-xs text-green-600 font-bold">{result.message}</span>
                                                </>
                                              )}
                                              {result.status === "fail" && (
                                                <>
                                                  <XCircle className="w-4 h-4 text-red-600" />
                                                  <span className="text-xs text-red-600 font-bold">{result.message}</span>
                                                </>
                                              )}
                                              {result.status === "warning" && (
                                                <>
                                                  <AlertCircle className="w-4 h-4 text-yellow-600" />
                                                  <span className="text-xs text-yellow-600 font-bold">{result.message}</span>
                                                </>
                                              )}
                                              {result.status === "info" && (
                                                <>
                                                  <AlertCircle className="w-4 h-4 text-blue-600" />
                                                  <span className="text-xs text-blue-600 font-bold">{result.message}</span>
                                                </>
                                              )}
                                            </>
                                          )}
                                        </div>
                                      </div>
                                      {result?.details && (
                                        <div className="mt-2 text-xs text-muted-foreground pl-2 border-l-2 border-muted">
                                          {result.details}
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </CollapsibleContent>
                      </div>
                    </Collapsible>
                  ))}
                </div>
              </CollapsibleContent>
            </div>
          </Collapsible>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4 mt-6">
        <div className="rounded-lg border p-4">
          <h3 className="font-semibold mb-2 text-sm">Influence Indicators</h3>
          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-blue-500" />
              <span>Device Configuration</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-green-500" />
              <span>Individual Devices</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-purple-500" />
              <span>Device Types</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-orange-500" />
              <span>Platforms</span>
            </div>
          </div>
        </div>
        <div className="rounded-lg border p-4">
          <h3 className="font-semibold mb-2 text-sm">Testing Hierarchy</h3>
          <div className="space-y-1 text-xs text-muted-foreground">
            <div>Level 1: Main Rules (6 rules)</div>
            <div>Level 2: Sub Tests (23 tests)</div>
            <div>Level 3: Verification Steps (60+ methods)</div>
          </div>
        </div>
      </div>

    </div>
  );
}
