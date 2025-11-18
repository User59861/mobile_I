import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import Menu from "@/pages/menu";
import DynamsoftII from "@/pages/dynamsoft-ii";
import Dynamsoft30 from "@/pages/dynamsoft-30";
import DemoHelloWorld from "@/pages/demo-hello-world";
import ZXingPDF417 from "@/pages/zxing-pdf417";
import ScanIdII from "@/pages/scan-id-ii";
import ScanIdIIScan from "@/pages/scan-id-ii-scan";
import Admin from "@/pages/admin";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Menu} />
      <Route path="/dynamsoft-ii" component={DynamsoftII} />
      <Route path="/dynamsoft-30" component={Dynamsoft30} />
      <Route path="/demo-hello-world" component={DemoHelloWorld} />
      <Route path="/zxing-pdf417" component={ZXingPDF417} />
      <Route path="/scan-id-ii" component={ScanIdII} />
      <Route path="/scan-id-ii/scan" component={ScanIdIIScan} />
      <Route path="/admin" component={Admin} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light">
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;
