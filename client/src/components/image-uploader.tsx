import { useRef, useState } from "react";
import { createBarcodeRouter, convertToAppResult } from "@/lib/barcode";
import { type BarcodeResult } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Upload, X, Loader2, FileImage } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ImageUploaderProps {
  onScan: (results: BarcodeResult[]) => void;
}

export function ImageUploader({ onScan }: ImageUploaderProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleFileSelect = async (file: File) => {
    if (!file.type.startsWith("image/")) {
      toast({
        title: "Invalid File",
        description: "Please select an image file (JPG, PNG, etc.)",
        variant: "destructive",
      });
      return;
    }

    setSelectedFile(file);
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    
    // Auto-scan the image
    await scanImage(file);
  };

  const scanImage = async (file: File) => {
    let router = null;
    try {
      setIsProcessing(true);
      
      router = await createBarcodeRouter();
      
      // Create an image element to load the file
      const img = new Image();
      const imageUrl = URL.createObjectURL(file);
      
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = imageUrl;
      });
      
      const captureResult = await router.capture(img, "ReadSingleBarcode");
      const barcodes = captureResult.items;
      
      URL.revokeObjectURL(imageUrl);
      
      if (barcodes && barcodes.length > 0) {
        const appResults = barcodes.map((r, i) => convertToAppResult(r, i));
        onScan(appResults);
        toast({
          title: "Success!",
          description: `Found ${barcodes.length} barcode${barcodes.length > 1 ? "s" : ""}`,
        });
      } else {
        toast({
          title: "No Barcodes Found",
          description: "No barcodes detected in this image. Try a different image.",
          variant: "destructive",
        });
      }
    } catch (error) {
      console.error("Image scanning error:", error);
      toast({
        title: "Scan Error",
        description: "Failed to scan image. Please try again.",
        variant: "destructive",
      });
    } finally {
      // Clean up resources
      if (router) {
        router.dispose();
      }
      setIsProcessing(false);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const clearImage = () => {
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return (
    <div className="space-y-4">
      <div
        className={`relative aspect-[4/3] sm:aspect-video rounded-lg border-2 border-dashed transition-all ${
          isDragging
            ? "border-primary bg-primary/5"
            : "border-border hover-elevate"
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleInputChange}
          className="hidden"
          data-testid="input-file-upload"
        />

        {!previewUrl && (
          <button
            onClick={() => fileInputRef.current?.click()}
            className="absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 cursor-pointer hover-elevate"
            data-testid="button-upload-trigger"
          >
            <Upload className="h-16 w-16 text-muted-foreground" />
            <div className="text-center space-y-1">
              <p className="text-sm font-medium">Click to upload or drag image here</p>
              <p className="text-xs text-muted-foreground">Supports: JPG, PNG, PDF, WebP</p>
            </div>
          </button>
        )}

        {previewUrl && (
          <>
            <img
              src={previewUrl}
              alt="Upload preview"
              className="w-full h-full object-contain rounded-lg"
            />
            {isProcessing && (
              <div className="absolute inset-0 flex items-center justify-center bg-background/80 rounded-lg">
                <div className="flex flex-col items-center gap-3">
                  <Loader2 className="h-12 w-12 animate-spin text-primary" />
                  <p className="text-sm font-medium">Scanning image...</p>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3">
        {!previewUrl && (
          <Button
            onClick={() => fileInputRef.current?.click()}
            size="lg"
            className="min-w-32"
            data-testid="button-select-file"
          >
            <FileImage className="h-5 w-5 mr-2" />
            Select Image
          </Button>
        )}

        {previewUrl && !isProcessing && (
          <>
            <Button
              onClick={() => fileInputRef.current?.click()}
              variant="outline"
              size="lg"
              data-testid="button-choose-different"
            >
              <Upload className="h-5 w-5 mr-2" />
              Choose Different
            </Button>
            
            <Button
              onClick={clearImage}
              variant="outline"
              size="lg"
              data-testid="button-clear-image"
              aria-label="Clear uploaded image"
            >
              <X className="h-5 w-5 mr-2" />
              Clear
              <span className="sr-only">Clear uploaded image</span>
            </Button>
            
            {selectedFile && (
              <Button
                onClick={() => scanImage(selectedFile)}
                size="lg"
                data-testid="button-rescan"
              >
                Rescan Image
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
