import { useState, useEffect } from "react";
import QRCode from "qrcode";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Smartphone } from "lucide-react";

export function MobileQR() {
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");

  useEffect(() => {
    const generateQR = async () => {
      try {
        const appUrl = window.location.origin;
        const url = await QRCode.toDataURL(appUrl, {
          width: 200,
          margin: 2,
          color: {
            dark: '#000000',
            light: '#FFFFFF'
          }
        });
        setQrCodeUrl(url);
      } catch (error) {
        console.error("Error generating QR code:", error);
      }
    };

    generateQR();
  }, []);

  if (!qrCodeUrl) return null;

  return (
    <Card className="w-full" data-testid="card-mobile-qr">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Scan to Open on Mobile</CardTitle>
        </div>
        <CardDescription>
          Scan this QR code with your phone's camera to open the app
        </CardDescription>
      </CardHeader>
      <CardContent className="flex justify-center">
        <img 
          src={qrCodeUrl} 
          alt="QR code to open app on mobile" 
          className="rounded-lg border border-border"
          data-testid="img-qr-code"
        />
      </CardContent>
    </Card>
  );
}
