import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Clock, AlertCircle, GitBranch, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";
import { ScrollArea } from "@/components/ui/scroll-area";

interface DeviceHistoryRecord {
  id: number;
  individualDeviceId: number;
  operation: 'insert' | 'update' | 'delete';
  changedFields: string[] | null;
  changeReason: string | null;
  recordedAt: string;
  changes: Record<string, { old: any; new: any }> | null;
  [key: string]: any;
}

interface DeviceHistoryProps {
  deviceId: number;
}

function formatValue(value: any): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    if (Array.isArray(value)) {
      return value.length > 0 ? `[${value.length} items]` : '[]';
    }
    return '{...}';
  }
  return String(value);
}

export default function DeviceHistory({ deviceId }: DeviceHistoryProps) {
  const [expandedRecords, setExpandedRecords] = useState<Set<number>>(new Set());
  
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

  const toggleExpand = (recordId: number) => {
    setExpandedRecords(prev => {
      const next = new Set(prev);
      if (next.has(recordId)) {
        next.delete(recordId);
      } else {
        next.add(recordId);
      }
      return next;
    });
  };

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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-lg">Change History</h3>
          <p className="text-sm text-muted-foreground">
            Complete audit trail showing {history.length} {history.length === 1 ? 'record' : 'records'} for device #{deviceId}
          </p>
        </div>
        <Badge variant="outline">
          <GitBranch className="w-3 h-3 mr-1" />
          {history.length} records
        </Badge>
      </div>

      <div className="space-y-3">
        {history.map((record) => {
          const isExpanded = expandedRecords.has(record.id);
          const changedCount = record.changedFields?.length || 0;
          
          return (
            <Card key={record.id} data-testid={`history-record-${record.id}`}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <Badge 
                      variant="outline" 
                      className={`${operationColors[record.operation]} font-mono text-xs`}
                    >
                      {operationIcons[record.operation]} {record.operation.toUpperCase()}
                    </Badge>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Clock className="w-3 h-3" />
                      {format(new Date(record.recordedAt), 'MMM d, yyyy h:mm:ss a')}
                    </div>
                    {changedCount > 0 && (
                      <Badge variant="secondary" className="text-xs">
                        {changedCount} {changedCount === 1 ? 'change' : 'changes'}
                      </Badge>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => toggleExpand(record.id)}
                    data-testid={`button-toggle-record-${record.id}`}
                  >
                    {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    {isExpanded ? 'Collapse' : 'Expand'}
                  </Button>
                </div>

                {record.changeReason && (
                  <div className="text-sm text-muted-foreground italic mb-3 bg-muted/50 rounded p-2">
                    {record.changeReason}
                  </div>
                )}

                {isExpanded && (
                  <ScrollArea className="h-[500px] rounded border">
                    <div className="p-4 space-y-3">
                      <div className="grid grid-cols-2 gap-4">
                        {/* Identity */}
                        <div className="col-span-2">
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                            <div className="h-1 w-8 bg-primary rounded" />
                            Identity
                          </h4>
                        </div>
                        <DataField label="Device Fingerprint" value={record.deviceFingerprintHash} isChanged={record.changedFields?.includes('deviceFingerprintHash')} />
                        <DataField label="Stable Fingerprint" value={record.stableFingerprintHash} isChanged={record.changedFields?.includes('stableFingerprintHash')} />
                        <DataField label="Device Type ID" value={record.deviceTypeId} isChanged={record.changedFields?.includes('deviceTypeId')} />
                        <DataField label="Device Type Fingerprint" value={record.deviceTypeFingerprintHash} isChanged={record.changedFields?.includes('deviceTypeFingerprintHash')} />

                        {/* Browser */}
                        <div className="col-span-2 mt-4">
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                            <div className="h-1 w-8 bg-primary rounded" />
                            Browser
                          </h4>
                        </div>
                        <DataField label="Browser Name" value={record.browserName} isChanged={record.changedFields?.includes('browserName')} />
                        <DataField label="Browser Version" value={record.browserVersion} isChanged={record.changedFields?.includes('browserVersion')} />

                        {/* Operating System */}
                        <div className="col-span-2 mt-4">
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                            <div className="h-1 w-8 bg-primary rounded" />
                            Operating System
                          </h4>
                        </div>
                        <DataField label="Operating System" value={record.operatingSystem} isChanged={record.changedFields?.includes('operatingSystem')} />
                        <DataField label="OS Kernel" value={record.osKernel} isChanged={record.changedFields?.includes('osKernel')} />
                        <DataField label="CPU Architecture" value={record.cpuArchitecture} isChanged={record.changedFields?.includes('cpuArchitecture')} />

                        {/* Camera Information */}
                        <div className="col-span-2 mt-4">
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                            <div className="h-1 w-8 bg-primary rounded" />
                            Camera Information
                          </h4>
                        </div>
                        <DataField label="Camera Count" value={record.cameraCount} isChanged={record.changedFields?.includes('cameraCount')} />
                        <DataField label="Rejected Cameras" value={record.rejectedCamerasCount} isChanged={record.changedFields?.includes('rejectedCamerasCount')} />
                        <DataField label="Camera Device IDs" value={record.cameraDeviceIds} isChanged={record.changedFields?.includes('cameraDeviceIds')} isArray />
                        <DataField label="Camera Enumerated IDs" value={record.cameraEnumeratedIds} isChanged={record.changedFields?.includes('cameraEnumeratedIds')} isArray />
                        <DataField label="Camera Capabilities" value={record.cameraCapabilities} isChanged={record.changedFields?.includes('cameraCapabilities')} isJson />
                        <DataField label="Optimal Constraints" value={record.optimalConstraints} isChanged={record.changedFields?.includes('optimalConstraints')} isJson />
                        <DataField label="Raw WebRTC Response" value={record.rawWebRtcResponse} isChanged={record.changedFields?.includes('rawWebRtcResponse')} isJson />
                        <DataField label="Permission-Free Snapshot" value={record.permissionFreeSnapshot} isChanged={record.changedFields?.includes('permissionFreeSnapshot')} isJson />
                        <DataField label="Individual Fingerprint" value={record.individualFingerprint} isChanged={record.changedFields?.includes('individualFingerprint')} isJson />

                        {/* Network & Location */}
                        <div className="col-span-2 mt-4">
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                            <div className="h-1 w-8 bg-primary rounded" />
                            Network & Location
                          </h4>
                        </div>
                        <DataField label="Current IP Address" value={record.currentIpAddress} isChanged={record.changedFields?.includes('currentIpAddress')} />
                        <DataField label="IP Addresses Seen" value={record.ipAddressesSeen} isChanged={record.changedFields?.includes('ipAddressesSeen')} isArray />
                        <DataField label="IP City" value={record.ipCity} isChanged={record.changedFields?.includes('ipCity')} />
                        <DataField label="IP Region" value={record.ipRegion} isChanged={record.changedFields?.includes('ipRegion')} />
                        <DataField label="IP Country" value={record.ipCountry} isChanged={record.changedFields?.includes('ipCountry')} />

                        {/* Security */}
                        <div className="col-span-2 mt-4">
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                            <div className="h-1 w-8 bg-primary rounded" />
                            Security & Risk
                          </h4>
                        </div>
                        <DataField label="Risk Score" value={record.riskScore} isChanged={record.changedFields?.includes('riskScore')} />
                        <DataField label="Is Flagged" value={record.isFlagged} isChanged={record.changedFields?.includes('isFlagged')} />
                        <DataField label="Flag Reason" value={record.flagReason} isChanged={record.changedFields?.includes('flagReason')} />
                        <DataField label="Current Token" value={record.currentToken ? '••••••' : null} isChanged={record.changedFields?.includes('currentToken')} />
                        <DataField label="Token Created At" value={record.tokenCreatedAt ? format(new Date(record.tokenCreatedAt), 'MMM d, yyyy h:mm a') : null} isChanged={record.changedFields?.includes('tokenCreatedAt')} />

                        {/* Activity */}
                        <div className="col-span-2 mt-4">
                          <h4 className="font-semibold text-sm mb-2 flex items-center gap-2">
                            <div className="h-1 w-8 bg-primary rounded" />
                            Activity
                          </h4>
                        </div>
                        <DataField label="Scan Count" value={record.scanCount} isChanged={record.changedFields?.includes('scanCount')} />
                        <DataField label="First Seen" value={record.firstSeen ? format(new Date(record.firstSeen), 'MMM d, yyyy h:mm a') : null} isChanged={record.changedFields?.includes('firstSeen')} />
                        <DataField label="Last Seen" value={record.lastSeen ? format(new Date(record.lastSeen), 'MMM d, yyyy h:mm a') : null} isChanged={record.changedFields?.includes('lastSeen')} />
                      </div>
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

function DataField({ 
  label, 
  value, 
  isChanged, 
  isJson = false, 
  isArray = false 
}: { 
  label: string; 
  value: any; 
  isChanged?: boolean; 
  isJson?: boolean; 
  isArray?: boolean;
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  
  let displayValue = formatValue(value);
  
  if (isJson && value && typeof value === 'object') {
    if (isExpanded) {
      displayValue = JSON.stringify(value, null, 2);
    }
  } else if (isArray && Array.isArray(value) && value.length > 0) {
    if (isExpanded) {
      displayValue = value.join(', ');
    }
  }
  
  const hasExpandable = (isJson || isArray) && value && (typeof value === 'object' || (Array.isArray(value) && value.length > 0));
  
  return (
    <div className={`rounded border p-3 ${isChanged ? 'bg-amber-500/10 border-amber-500/30' : 'bg-muted/30'}`}>
      <div className="flex items-center justify-between mb-1">
        <div className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
          {label}
          {isChanged && <Badge variant="default" className="text-xs bg-amber-500">Changed</Badge>}
        </div>
        {hasExpandable && (
          <Button
            variant="ghost"
            size="sm"
            className="h-5 px-2"
            onClick={() => setIsExpanded(!isExpanded)}
          >
            {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </Button>
        )}
      </div>
      <div className={`text-sm ${isExpanded ? 'font-mono whitespace-pre-wrap' : 'truncate'}`}>
        {displayValue}
      </div>
    </div>
  );
}
