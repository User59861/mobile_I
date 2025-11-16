import { useState, useEffect } from "react";
import QRCode from "qrcode";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Smartphone } from "lucide-react";

interface MobileQRProps {
  path?: string;
}

export function MobileQR({ path }: MobileQRProps) {
  const [qrCodeUrl, setQrCodeUrl] = useState<string>("");

  useEffect(() => {
    const generateQR = async () => {
      try {
        const currentPath = path || window.location.pathname;
        const appUrl = `${window.location.origin}${currentPath}`;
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
  }, [path]);

  if (!qrCodeUrl) return null;

  return (
    <Card className="w-full" data-testid="card-mobile-qr">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-2">
          <Smartphone className="h-5 w-5 text-primary" />
          <CardTitle className="text-lg">Scan to Open on Mobile</CardTitle>
        </div>
        <CardDescription>
          Scan this QR code with your phone's camera to open this page directly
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
