import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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

function formatValue(value: any, fieldName?: string, forceFullJson?: boolean): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'object') {
    // For large blob fields, show a summary instead of full JSON (unless expanded)
    if (fieldName && LARGE_BLOB_FIELDS.includes(fieldName) && !forceFullJson) {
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

export default function DeviceHistory({ deviceId }: DeviceHistoryProps) {
  const [expandedFields, setExpandedFields] = useState<Set<string>>(new Set());
  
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

  // Flatten history into individual field changes for table view
  const flattenedChanges: Array<{
    id: string;
    timestamp: Date;
    operation: 'insert' | 'update' | 'delete';
    changeReason: string | null;
    fieldName: string;
    oldValue: any;
    newValue: any;
    isLargeBlob: boolean;
  }> = [];

  history.forEach((record) => {
    if (record.changes) {
      Object.entries(record.changes).forEach(([fieldName, { old: oldValue, new: newValue }]) => {
        flattenedChanges.push({
          id: `${record.id}-${fieldName}`,
          timestamp: new Date(record.recordedAt),
          operation: record.operation,
          changeReason: record.changeReason,
          fieldName,
          oldValue,
          newValue,
          isLargeBlob: LARGE_BLOB_FIELDS.includes(fieldName)
        });
      });
    } else if (record.operation === 'insert') {
      // Show insert operations even without changes
      flattenedChanges.push({
        id: `${record.id}-initial`,
        timestamp: new Date(record.recordedAt),
        operation: record.operation,
        changeReason: record.changeReason,
        fieldName: '—',
        oldValue: null,
        newValue: null,
        isLargeBlob: false
      });
    }
  });

  const toggleExpand = (id: string) => {
    setExpandedFields(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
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

  const totalChanges = flattenedChanges.filter(c => c.fieldName !== '—').length;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-lg">Change History</h3>
          <p className="text-sm text-muted-foreground">
            Complete audit trail showing {totalChanges} field {totalChanges === 1 ? 'change' : 'changes'} across {history.length} {history.length === 1 ? 'record' : 'records'}
          </p>
        </div>
        <Badge variant="outline">
          <GitBranch className="w-3 h-3 mr-1" />
          {totalChanges} changes
        </Badge>
      </div>

      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[100px]">Device ID</TableHead>
                  <TableHead className="w-[180px]">Timestamp</TableHead>
                  <TableHead className="w-[100px]">Operation</TableHead>
                  <TableHead className="w-[200px]">Field</TableHead>
                  <TableHead className="w-[30%]">Old Value</TableHead>
                  <TableHead className="w-[30%]">New Value</TableHead>
                  <TableHead className="w-[60px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {flattenedChanges.map((change) => {
                  const isExpanded = expandedFields.has(change.id);
                  const isComplex = typeof change.newValue === 'object' || typeof change.oldValue === 'object';
                  
                  return (
                    <TableRow key={change.id} data-testid={`change-row-${change.id}`}>
                      <TableCell className="text-xs">
                        <code className="text-xs font-mono font-semibold text-primary">
                          {deviceId}
                        </code>
                      </TableCell>
                      <TableCell className="text-xs">
                        <div className="flex items-center gap-2">
                          <Clock className="w-3 h-3 text-muted-foreground" />
                          {format(change.timestamp, 'MMM d, h:mm:ss a')}
                        </div>
                        {change.changeReason && (
                          <div className="text-xs text-muted-foreground italic mt-1">
                            {change.changeReason}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge 
                          variant="outline" 
                          className={`${operationColors[change.operation]} font-mono text-xs`}
                        >
                          {operationIcons[change.operation]} {change.operation.toUpperCase()}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <code className="text-xs font-semibold">{change.fieldName}</code>
                          {change.isLargeBlob && <Badge variant="secondary" className="text-xs">Large</Badge>}
                        </div>
                      </TableCell>
                      <TableCell>
                        {change.fieldName === '—' ? (
                          <span className="text-xs text-muted-foreground italic">Initial record</span>
                        ) : (
                          <div className="bg-destructive/10 border border-destructive/30 rounded p-2 max-h-32 overflow-y-auto">
                            <code className="text-xs text-destructive break-all whitespace-pre-wrap">
                              {(() => {
                                if (!isComplex) {
                                  return formatValue(change.oldValue, change.fieldName);
                                }
                                // For complex values, show full JSON when expanded
                                const fullValue = formatValue(change.oldValue, change.fieldName, isExpanded);
                                if (isExpanded) {
                                  return fullValue;
                                }
                                // Truncate collapsed values
                                return fullValue.length > 80 ? fullValue.substring(0, 80) + '...' : fullValue;
                              })()}
                            </code>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {change.fieldName === '—' ? (
                          <span className="text-xs text-muted-foreground italic">—</span>
                        ) : (
                          <div className="bg-green-500/10 border border-green-500/30 rounded p-2 max-h-32 overflow-y-auto">
                            <code className="text-xs text-green-700 dark:text-green-400 break-all whitespace-pre-wrap">
                              {(() => {
                                if (!isComplex) {
                                  return formatValue(change.newValue, change.fieldName);
                                }
                                // For complex values, show full JSON when expanded
                                const fullValue = formatValue(change.newValue, change.fieldName, isExpanded);
                                if (isExpanded) {
                                  return fullValue;
                                }
                                // Truncate collapsed values
                                return fullValue.length > 80 ? fullValue.substring(0, 80) + '...' : fullValue;
                              })()}
                            </code>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        {isComplex && change.fieldName !== '—' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => toggleExpand(change.id)}
                            data-testid={`button-toggle-${change.id}`}
                          >
                            {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
