import { useState } from "react";
import { Link } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ArrowLeft, Edit, Smartphone, Laptop, Monitor, Tablet, Search, Database } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import type { DeviceInfo } from "@shared/schema";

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

export default function Admin() {
  const [searchTerm, setSearchTerm] = useState("");
  const { toast } = useToast();

  const { data, isLoading } = useQuery<{ devices: DeviceInfo[]; count: number }>({
    queryKey: ['/api/devices'],
  });

  const devices = data?.devices || [];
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
              Device Management
            </h1>
            <p className="text-muted-foreground">Track and manage devices accessing your scanner</p>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription>Total Devices</CardDescription>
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
            <CardTitle>Tracked Devices ({filteredDevices.length})</CardTitle>
            <CardDescription>
              View and manage all devices that have accessed the scanner
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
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
                      <TableHead>Device Type</TableHead>
                      <TableHead>Platform</TableHead>
                      <TableHead>Access Count</TableHead>
                      <TableHead>First Seen</TableHead>
                      <TableHead>Last Seen</TableHead>
                      <TableHead>Instructions</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDevices.map((device) => (
                      <TableRow key={device.id} data-testid={`row-device-${device.id}`}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <div className={`p-1.5 rounded ${getDeviceTypeColor(device.deviceType)}`}>
                              {getDeviceIcon(device.deviceType)}
                            </div>
                            <span className="font-medium">{device.deviceType}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-muted-foreground">
                            {device.platform || "Unknown"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" data-testid={`badge-count-${device.id}`}>
                            {device.accessCount} {device.accessCount === 1 ? 'access' : 'accesses'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">
                            {new Date(device.firstSeen).toLocaleDateString()}
                          </span>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm">
                            {new Date(device.lastSeen).toLocaleDateString()}
                          </span>
                        </TableCell>
                        <TableCell>
                          {device.instructionText ? (
                            <div className="max-w-xs truncate text-sm" title={device.instructionText}>
                              {device.instructionText}
                            </div>
                          ) : (
                            <span className="text-sm text-muted-foreground italic">None</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <EditInstructionsDialog device={device} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
