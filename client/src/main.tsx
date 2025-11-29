import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

// Global error handler to catch unhandled JavaScript errors
window.onerror = function(message, source, lineno, colno, error) {
  console.error('[GLOBAL-ERROR]', { message, source, lineno, colno, stack: error?.stack });
  
  // Send error to backend for logging
  fetch('/api/log-debug', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag: 'GLOBAL-JS-ERROR',
      data: {
        message: String(message),
        source,
        lineno,
        colno,
        stack: error?.stack,
        timestamp: new Date().toISOString()
      }
    })
  }).catch(() => {});
  
  return false; // Allow default error handling to continue
};

// Catch unhandled promise rejections
window.addEventListener('unhandledrejection', function(event) {
  console.error('[UNHANDLED-PROMISE]', event.reason);
  
  // Send error to backend for logging
  fetch('/api/log-debug', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tag: 'UNHANDLED-PROMISE-REJECTION',
      data: {
        reason: String(event.reason),
        stack: event.reason?.stack,
        timestamp: new Date().toISOString()
      }
    })
  }).catch(() => {});
});

createRoot(document.getElementById("root")!).render(<App />);
