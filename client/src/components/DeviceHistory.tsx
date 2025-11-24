import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Clock, AlertCircle, GitBranch, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface DeviceHistoryRecord {
  id: number;
  individualDeviceId: number;
  operation: 'insert' | 'update' | 'delete';
  changedFields: string[] | null;
  changeReason: string | null;
  recordedAt: string;
  [key: string]: any;
}

interface DeviceHistoryProps {
  deviceId: number;
}

function formatCellValue(value: any, maxLength: number = 30): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      if (value.length === 0) return '[]';
      return `[${value.length} items]`;
    }
    return '{...}';
  }
  const str = String(value);
  if (str.length > maxLength) return str.substring(0, maxLength) + '...';
  return str;
}

function FullValuePopover({ value, label }: { value: any; label: string }) {
  if (value === null || value === undefined || typeof value === 'boolean' || (typeof value !== 'object' && String(value).length < 30)) {
    return <span>{formatCellValue(value, 1000)}</span>;
  }

  let displayContent: string;
  if (typeof value === 'object') {
    displayContent = JSON.stringify(value, null, 2);
  } else {
    displayContent = String(value);
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="text-left hover:underline cursor-pointer">
          {formatCellValue(value)}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-[500px] max-h-[400px] overflow-auto" align="start">
        <div className="space-y-2">
          <div className="font-semibold text-sm">{label}</div>
          <pre className="text-xs bg-muted p-2 rounded overflow-auto">
            {displayContent}
          </pre>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export default function DeviceHistory({ deviceId }: DeviceHistoryProps) {
  const { data, isLoading, error } = useQuery<{ history: DeviceHistoryRecord[]; count: number }>({
    queryKey: [`/api/individual-devices/${deviceId}/history`],
    enabled: !!deviceId,
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (error) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-2 text-destructive">
            <AlertCircle className="w-5 h-5" />
            <p>Failed to load device history</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  const history = data?.history || [];

  if (history.length === 0) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="text-center text-muted-foreground py-8">
            <Clock className="w-12 h-12 mx-auto mb-3 opacity-50" />
            <p>No history records found for this device</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  // Build comparison data: current record vs previous record
  const rowsWithComparison = history.map((record, index) => {
    const previousRecord = index < history.length - 1 ? history[index + 1] : null;
    return {
      current: record,
      previous: previousRecord,
      changedFields: new Set(record.changedFields || [])
    };
  });

  const operationColors = {
    insert: 'bg-blue-500/10 border-blue-500/30 text-blue-700 dark:text-blue-400',
    update: 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-400',
    delete: 'bg-destructive/10 border-destructive/30 text-destructive'
  };

  const operationIcons = {
    insert: '+',
    update: '~',
    delete: '×'
  };

  // Define all columns we want to display
  const columns = [
    // Audit columns
    { key: 'recordId', label: 'Record ID', group: 'Audit' },
    { key: 'operation', label: 'Operation', group: 'Audit' },
    { key: 'recordedAt', label: 'Timestamp', group: 'Audit' },
    { key: 'changeReason', label: 'Reason', group: 'Audit' },
    
    // Identity columns
    { key: 'deviceFingerprintHash', label: 'Device Fingerprint', group: 'Identity' },
    { key: 'stableFingerprintHash', label: 'Stable Fingerprint', group: 'Identity' },
    { key: 'deviceTypeId', label: 'Device Type ID', group: 'Identity' },
    { key: 'deviceTypeFingerprintHash', label: 'Device Type Fingerprint', group: 'Identity' },
    
    // Browser columns
    { key: 'browserName', label: 'Browser Name', group: 'Browser' },
    { key: 'browserVersion', label: 'Browser Version', group: 'Browser' },
    
    // OS columns
    { key: 'operatingSystem', label: 'Operating System', group: 'Operating System' },
    { key: 'osKernel', label: 'OS Kernel', group: 'Operating System' },
    { key: 'cpuArchitecture', label: 'CPU Architecture', group: 'Operating System' },
    
    // WebGL columns (from normalized data)
    { key: 'webgl_vendor', label: 'WebGL Vendor', group: 'WebGL' },
    { key: 'webgl_renderer', label: 'WebGL Renderer', group: 'WebGL' },
    { key: 'webgl_version', label: 'WebGL Version', group: 'WebGL' },
    { key: 'webgl_maxTextureSize', label: 'Max Texture Size', group: 'WebGL' },
    { key: 'webgl_maxViewportDimsWidth', label: 'Max Viewport Width', group: 'WebGL' },
    { key: 'webgl_maxViewportDimsHeight', label: 'Max Viewport Height', group: 'WebGL' },
    { key: 'webgl_shadingLanguageVersion', label: 'Shading Language Version', group: 'WebGL' },
    
    // Screen columns (from normalized data)
    { key: 'screen_width', label: 'Screen Width', group: 'Screen' },
    { key: 'screen_height', label: 'Screen Height', group: 'Screen' },
    { key: 'screen_availWidth', label: 'Available Width', group: 'Screen' },
    { key: 'screen_availHeight', label: 'Available Height', group: 'Screen' },
    { key: 'screen_colorDepth', label: 'Color Depth', group: 'Screen' },
    { key: 'screen_pixelDepth', label: 'Pixel Depth', group: 'Screen' },
    { key: 'screen_orientation', label: 'Orientation', group: 'Screen' },
    { key: 'screen_devicePixelRatio', label: 'Device Pixel Ratio', group: 'Screen' },
    
    // Battery columns (from normalized data)
    { key: 'battery_level', label: 'Battery Level', group: 'Battery' },
    { key: 'battery_charging', label: 'Charging', group: 'Battery' },
    { key: 'battery_chargingTime', label: 'Charging Time', group: 'Battery' },
    { key: 'battery_dischargingTime', label: 'Discharging Time', group: 'Battery' },
    
    // Navigator columns (from normalized data)
    { key: 'navigator_hardwareConcurrency', label: 'Hardware Concurrency', group: 'Navigator' },
    { key: 'navigator_deviceMemory', label: 'Device Memory', group: 'Navigator' },
    { key: 'navigator_maxTouchPoints', label: 'Max Touch Points', group: 'Navigator' },
    { key: 'navigator_platform', label: 'Platform', group: 'Navigator' },
    { key: 'navigator_userAgent', label: 'User Agent', group: 'Navigator' },
    { key: 'navigator_language', label: 'Language', group: 'Navigator' },
    { key: 'navigator_languages', label: 'Languages', group: 'Navigator' },
    { key: 'navigator_vendor', label: 'Vendor', group: 'Navigator' },
    { key: 'navigator_onLine', label: 'Online', group: 'Navigator' },
    
    // Window columns (from normalized data)
    { key: 'window_innerWidth', label: 'Inner Width', group: 'Window' },
    { key: 'window_innerHeight', label: 'Inner Height', group: 'Window' },
    { key: 'window_outerWidth', label: 'Outer Width', group: 'Window' },
    { key: 'window_outerHeight', label: 'Outer Height', group: 'Window' },
    { key: 'window_isSecureContext', label: 'Secure Context', group: 'Window' },
    
    // Camera columns
    { key: 'cameraCount', label: 'Camera Count', group: 'Camera Summary' },
    { key: 'rejectedCamerasCount', label: 'Rejected Cameras', group: 'Camera Summary' },
    { key: 'cameraDeviceIds', label: 'Camera Device IDs', group: 'Camera Summary' },
    { key: 'cameraEnumeratedIds', label: 'Camera Enumerated IDs', group: 'Camera Summary' },
    { key: 'cameraCapabilities', label: 'Camera Capabilities (Full)', group: 'Camera Summary' },
    { key: 'optimalConstraints', label: 'Optimal Constraints', group: 'Camera Summary' },
    { key: 'rawWebRtcResponse', label: 'Raw WebRTC Response', group: 'Camera Summary' },
    
    // Legacy snapshot columns
    { key: 'permissionFreeSnapshot', label: 'Permission-Free Snapshot (Legacy)', group: 'Legacy' },
    { key: 'individualFingerprint', label: 'Individual Fingerprint (Legacy)', group: 'Legacy' },
    
    // Network columns
    { key: 'currentIpAddress', label: 'Current IP', group: 'Network' },
    { key: 'ipAddressesSeen', label: 'IP Addresses Seen', group: 'Network' },
    { key: 'ipCity', label: 'IP City', group: 'Network' },
    { key: 'ipRegion', label: 'IP Region', group: 'Network' },
    { key: 'ipCountry', label: 'IP Country', group: 'Network' },
    
    // Security columns
    { key: 'riskScore', label: 'Risk Score', group: 'Security' },
    { key: 'isFlagged', label: 'Is Flagged', group: 'Security' },
    { key: 'flagReason', label: 'Flag Reason', group: 'Security' },
    { key: 'currentToken', label: 'Current Token', group: 'Security' },
    { key: 'tokenCreatedAt', label: 'Token Created At', group: 'Security' },
    
    // Activity columns
    { key: 'scanCount', label: 'Scan Count', group: 'Activity' },
    { key: 'firstSeen', label: 'First Seen', group: 'Activity' },
    { key: 'lastSeen', label: 'Last Seen', group: 'Activity' },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <GitBranch className="w-5 h-5" />
                Change History
              </CardTitle>
              <p className="text-sm text-muted-foreground mt-1">
                Complete audit trail with {history.length} {history.length === 1 ? 'record' : 'records'} for device #{deviceId}
              </p>
            </div>
            <Badge variant="outline">
              {history.length} records
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="rounded border">
            <ScrollArea className="h-[600px] w-full">
              <div className="min-w-max">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/50">
                      {columns.map((col) => (
                        <TableHead 
                          key={col.key}
                          className="sticky top-0 bg-muted/95 backdrop-blur z-10 border-r last:border-r-0 min-w-[120px] font-semibold"
                        >
                          <div className="flex flex-col gap-1">
                            <div className="text-xs text-muted-foreground">{col.group}</div>
                            <div className="text-sm">{col.label}</div>
                          </div>
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rowsWithComparison.map(({ current, previous, changedFields }) => {
                      const isInsert = current.operation === 'insert';
                      const isDelete = current.operation === 'delete';
                      
                      return (
                        <TableRow 
                          key={current.id}
                          data-testid={`history-row-${current.id}`}
                          className="hover-elevate"
                        >
                          {columns.map((col) => {
                            let cellValue: any;
                            let isChanged = false;
                            
                            // Handle special audit columns
                            if (col.key === 'recordId') {
                              cellValue = current.id;
                            } else if (col.key === 'operation') {
                              cellValue = (
                                <Badge 
                                  variant="outline" 
                                  className={`${operationColors[current.operation]} font-mono text-xs`}
                                >
                                  {operationIcons[current.operation]} {current.operation.toUpperCase()}
                                </Badge>
                              );
                            } else if (col.key === 'recordedAt') {
                              cellValue = format(new Date(current.recordedAt), 'MMM d, yyyy h:mm:ss a');
                            } else if (col.key === 'changeReason') {
                              cellValue = current.changeReason;
                            } else if (col.key.startsWith('webgl_')) {
                              // Extract from permissionFreeSnapshot.webgl
                              const field = col.key.replace('webgl_', '');
                              cellValue = current.permissionFreeSnapshot?.webgl?.[field];
                              isChanged = changedFields.has('permissionFreeSnapshot');
                            } else if (col.key.startsWith('screen_')) {
                              // Extract from permissionFreeSnapshot.screen
                              const field = col.key.replace('screen_', '');
                              cellValue = current.permissionFreeSnapshot?.screen?.[field];
                              isChanged = changedFields.has('permissionFreeSnapshot');
                            } else if (col.key.startsWith('battery_')) {
                              // Extract from permissionFreeSnapshot.battery
                              const field = col.key.replace('battery_', '');
                              cellValue = current.permissionFreeSnapshot?.battery?.[field];
                              isChanged = changedFields.has('permissionFreeSnapshot');
                            } else if (col.key.startsWith('navigator_')) {
                              // Extract from permissionFreeSnapshot.navigator
                              const field = col.key.replace('navigator_', '');
                              cellValue = current.permissionFreeSnapshot?.navigator?.[field];
                              isChanged = changedFields.has('permissionFreeSnapshot');
                            } else if (col.key.startsWith('window_')) {
                              // Extract from permissionFreeSnapshot.window
                              const field = col.key.replace('window_', '');
                              cellValue = current.permissionFreeSnapshot?.window?.[field];
                              isChanged = changedFields.has('permissionFreeSnapshot');
                            } else {
                              // Regular data column - show current value
                              cellValue = current[col.key];
                              isChanged = changedFields.has(col.key);
                              
                              // Format special values
                              if (col.key === 'currentToken' && cellValue) {
                                cellValue = '••••••';
                              } else if ((col.key === 'tokenCreatedAt' || col.key === 'firstSeen' || col.key === 'lastSeen') && cellValue) {
                                cellValue = format(new Date(cellValue), 'MMM d, yyyy h:mm a');
                              }
                            }
                            
                            return (
                              <TableCell 
                                key={col.key}
                                className={`border-r last:border-r-0 ${
                                  isChanged ? 'bg-amber-500/10 border-amber-500/20' : ''
                                }`}
                              >
                                {col.key === 'operation' ? (
                                  cellValue
                                ) : (
                                  <FullValuePopover value={cellValue} label={col.label} />
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </ScrollArea>
          </div>
          
          <div className="flex items-start gap-2 mt-4 text-xs text-muted-foreground bg-muted/30 rounded p-3">
            <Info className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <div>
              <div className="font-semibold mb-1">How to use this table:</div>
              <ul className="list-disc list-inside space-y-1">
                <li>Scroll horizontally to view all {columns.length} columns</li>
                <li>Changed fields are highlighted with amber background</li>
                <li>Click on truncated values to see full content in a popup</li>
                <li>Each row represents one complete snapshot of the device at that point in time</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
