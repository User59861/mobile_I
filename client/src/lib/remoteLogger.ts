/**
 * Remote logger that sends logs from mobile browsers to the server
 */

type LogLevel = "debug" | "info" | "warn" | "error";

class RemoteLogger {
  private queue: Array<{ level: LogLevel; message: string; data?: any }> = [];
  private sending = false;

  async send(level: LogLevel, message: string, data?: any) {
    this.queue.push({ level, message, data });
    
    // Also log to console for local debugging
    console.log(`[${level.toUpperCase()}]`, message, data || "");
    
    if (!this.sending) {
      await this.flush();
    }
  }

  private async flush() {
    if (this.queue.length === 0 || this.sending) return;
    
    this.sending = true;
    
    while (this.queue.length > 0) {
      const log = this.queue.shift();
      if (!log) break;
      
      try {
        await fetch("/api/logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(log),
        });
      } catch (error) {
        console.error("Failed to send remote log:", error);
      }
    }
    
    this.sending = false;
  }

  debug(message: string, data?: any) {
    return this.send("debug", message, data);
  }

  info(message: string, data?: any) {
    return this.send("info", message, data);
  }

  warn(message: string, data?: any) {
    return this.send("warn", message, data);
  }

  error(message: string, data?: any) {
    return this.send("error", message, data);
  }
}

export const remoteLogger = new RemoteLogger();
