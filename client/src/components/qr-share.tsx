import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { QrCode } from "lucide-react";

export function QRShare() {
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");
  const [appUrl, setAppUrl] = useState<string>("");

  useEffect(() => {
    const url = window.location.href;
    setAppUrl(url);

    QRCode.toDataURL(url, {
      width: 300,
      margin: 2,
      color: {
        dark: "#000000",
        light: "#FFFFFF",
      },
    })
      .then((dataUrl) => {
        setQrCodeUrl(dataUrl);
      })
      .catch((error) => {
        console.error("Error generating QR code:", error);
      });
  }, []);

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          data-testid="button-qr-share"
          className="shrink-0"
        >
          <QrCode className="h-5 w-5" />
          <span className="sr-only">Show QR code to access on mobile</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Access on Mobile Device</DialogTitle>
          <DialogDescription>
            Scan this QR code with your mobile device to open the barcode scanner app
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col items-center gap-4 py-4">
          {qrCodeUrl ? (
            <img
              src={qrCodeUrl}
              alt="QR Code to access app"
              className="w-full max-w-xs rounded-lg border"
              data-testid="img-qr-code"
            />
          ) : (
            <div className="w-full max-w-xs aspect-square bg-muted rounded-lg flex items-center justify-center">
              <p className="text-sm text-muted-foreground">Generating QR code...</p>
            </div>
          )}
          <div className="w-full bg-muted p-3 rounded-md">
            <p className="text-xs text-muted-foreground text-center break-all">
              {appUrl}
            </p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
