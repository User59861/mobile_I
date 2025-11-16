import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import Menu from "@/pages/menu";
import DynamsoftII from "@/pages/dynamsoft-ii";
import ZXingPDF417 from "@/pages/zxing-pdf417";
import ZebraCrossing from "@/pages/zebra-crossing";
import ZXingBrowser from "@/pages/zxing-browser";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Menu} />
      <Route path="/dynamsoft-ii" component={DynamsoftII} />
      <Route path="/zxing-pdf417" component={ZXingPDF417} />
      <Route path="/zebra-crossing" component={ZebraCrossing} />
      <Route path="/zxing-browser" component={ZXingBrowser} />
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
