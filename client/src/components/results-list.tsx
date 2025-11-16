import { type BarcodeResult } from "@shared/schema";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Copy, Check, Trash2, QrCode } from "lucide-react";
import { formatBarcodeType } from "@/lib/barcode";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

interface ResultsListProps {
  results: BarcodeResult[];
  onClear: () => void;
}

export function ResultsList({ results, onClear }: ResultsListProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { toast } = useToast();

  const copyToClipboard = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      toast({
        title: "Copied!",
        description: "Barcode text copied to clipboard",
      });
      setTimeout(() => setCopiedId(null), 2000);
    } catch (error) {
      toast({
        title: "Copy Failed",
        description: "Could not copy to clipboard",
        variant: "destructive",
      });
    }
  };

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  if (results.length === 0) {
    return (
      <div className="text-center py-12 space-y-4">
        <div className="flex justify-center">
          <div className="h-20 w-20 rounded-full bg-muted flex items-center justify-center">
            <QrCode className="h-10 w-10 text-muted-foreground" />
          </div>
        </div>
        <div className="space-y-1">
          <p className="text-sm font-medium">No barcodes detected yet</p>
          <p className="text-xs text-muted-foreground">
            Start scanning with your camera or upload an image
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">
          Scan Results ({results.length})
        </h2>
        <Button
          onClick={onClear}
          variant="outline"
          size="sm"
          data-testid="button-clear-results"
        >
          <Trash2 className="h-4 w-4 mr-2" />
          Clear All
        </Button>
      </div>

      <div className="grid gap-3">
        {results.map((result) => (
          <Card key={result.id} className="hover-elevate" data-testid={`card-result-${result.id}`}>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0 space-y-2">
                  <Badge variant="secondary" className="text-xs">
                    {formatBarcodeType(result.format)}
                  </Badge>
                  
                  <div className="font-mono text-base break-all" data-testid={`text-barcode-${result.id}`}>
                    {result.text}
                  </div>
                  
                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span>{formatTimestamp(result.timestamp)}</span>
                    {result.confidence && (
                      <span>Confidence: {result.confidence}%</span>
                    )}
                  </div>
                </div>

                <Button
                  onClick={() => copyToClipboard(result.text, result.id)}
                  variant="ghost"
                  size="icon"
                  data-testid={`button-copy-${result.id}`}
                  aria-label="Copy barcode text to clipboard"
                >
                  {copiedId === result.id ? (
                    <Check className="h-4 w-4 text-green-600" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                  <span className="sr-only">Copy barcode text to clipboard</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
