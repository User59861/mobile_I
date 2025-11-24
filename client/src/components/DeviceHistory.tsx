import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Clock, AlertCircle, GitBranch, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";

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

// Fields that contain large blobs of data
const LARGE_BLOB_FIELDS = ['rawWebRtcResponse', 'permissionFreeSnapshot', 'individualFingerprint', 'cameraCapabilities'];

function formatValue(value: any, fieldName?: string): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') {
    // For large blob fields, show a summary instead of full JSON
    if (fieldName && LARGE_BLOB_FIELDS.includes(fieldName)) {
      if (Array.isArray(value)) {
        return `Array with ${value.length} items`;
      }
      const keys = Object.keys(value);
      return `Object with ${keys.length} properties: [${keys.slice(0, 5).join(', ')}${keys.length > 5 ? '...' : ''}]`;
    }
    return JSON.stringify(value, null, 2);
  }
  return String(value);
}

function shouldExpandByDefault(fieldName: string): boolean {
  // Don't expand large blob fields by default
  return !LARGE_BLOB_FIELDS.includes(fieldName);
}

function ChangeHighlight({ oldValue, newValue, fieldName }: { oldValue: any; newValue: any; fieldName: string }) {
  const [expanded, setExpanded] = useState(shouldExpandByDefault(fieldName));
  
  const isComplex = typeof newValue === 'object' || typeof oldValue === 'object';
  const isLargeBlob = LARGE_BLOB_FIELDS.includes(fieldName);
  
  return (
    <div className="border rounded-lg p-3 bg-muted/30">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <code className="text-sm font-semibold text-primary">{fieldName}</code>
          <Badge variant="outline" className="text-xs">Changed</Badge>
          {isLargeBlob && <Badge variant="secondary" className="text-xs">Large Data</Badge>}
        </div>
        {isComplex && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setExpanded(!expanded)}
            data-testid={`button-toggle-${fieldName}`}
          >
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            {expanded ? 'Collapse' : 'Expand'}
          </Button>
        )}
      </div>
      
      <div className="grid grid-cols-2 gap-3">
        <div>
          <div className="text-xs text-muted-foreground mb-1 font-semibold">Old Value</div>
          <div className={`p-2 rounded border ${isComplex && !expanded ? 'truncate' : ''} bg-destructive/10 border-destructive/30 max-h-64 overflow-y-auto`}>
            <code className="text-xs text-destructive break-all whitespace-pre-wrap">
              {expanded || !isComplex ? formatValue(oldValue, fieldName) : formatValue(oldValue, fieldName).substring(0, 100) + '...'}
            </code>
          </div>
        </div>
        <div>
          <div className="text-xs text-muted-foreground mb-1 font-semibold">New Value</div>
          <div className={`p-2 rounded border ${isComplex && !expanded ? 'truncate' : ''} bg-green-500/10 border-green-500/30 max-h-64 overflow-y-auto`}>
            <code className="text-xs text-green-700 dark:text-green-400 break-all whitespace-pre-wrap">
              {expanded || !isComplex ? formatValue(newValue, fieldName) : formatValue(newValue, fieldName).substring(0, 100) + '...'}
            </code>
          </div>
        </div>
      </div>
    </div>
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

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-lg">Change History</h3>
          <p className="text-sm text-muted-foreground">
            Complete audit trail of all modifications to this device ({history.length} records)
          </p>
        </div>
        <Badge variant="outline">
          <GitBranch className="w-3 h-3 mr-1" />
          {history.length} changes
        </Badge>
      </div>

      <div className="space-y-3">
        {history.map((record, index) => {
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

          const changeCount = record.changes ? Object.keys(record.changes).length : 0;
          const hasChanges = changeCount > 0;

          return (
            <Card key={record.id} className="overflow-hidden" data-testid={`history-record-${record.id}`}>
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <Badge 
                      variant="outline" 
                      className={`${operationColors[record.operation]} font-mono font-semibold`}
                      data-testid={`badge-operation-${record.operation}`}
                    >
                      {operationIcons[record.operation]} {record.operation.toUpperCase()}
                    </Badge>
                    {hasChanges && (
                      <Badge variant="secondary" data-testid={`badge-changes-count`}>
                        {changeCount} {changeCount === 1 ? 'field' : 'fields'} changed
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Clock className="w-3 h-3" />
                      <span data-testid={`text-recorded-at`}>
                        {format(new Date(record.recordedAt), 'MMM d, yyyy h:mm:ss a')}
                      </span>
                    </div>
                    {record.changeReason && (
                      <div className="text-xs text-muted-foreground italic" data-testid={`text-change-reason`}>
                        "{record.changeReason}"
                      </div>
                    )}
                  </div>
                </div>
              </CardHeader>
              
              {hasChanges && (
                <CardContent className="space-y-3 pt-0">
                  <div className="text-sm font-semibold text-muted-foreground mb-2">
                    Changes from previous state:
                  </div>
                  {Object.entries(record.changes).map(([field, { old: oldValue, new: newValue }]) => (
                    <ChangeHighlight
                      key={field}
                      fieldName={field}
                      oldValue={oldValue}
                      newValue={newValue}
                    />
                  ))}
                </CardContent>
              )}
              
              {!hasChanges && record.operation === 'insert' && (
                <CardContent className="pt-0">
                  <div className="text-sm text-muted-foreground italic">
                    Initial device record created
                  </div>
                </CardContent>
              )}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
