import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/theme-provider";
import Menu from "@/pages/menu";
import Dynamsoft from "@/pages/dynamsoft";
import DynamsoftII from "@/pages/dynamsoft-ii";
import ZebraCrossing from "@/pages/zebra-crossing";
import ZXingBrowser from "@/pages/zxing-browser";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Menu} />
      <Route path="/dynamsoft" component={Dynamsoft} />
      <Route path="/dynamsoft-ii" component={DynamsoftII} />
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
