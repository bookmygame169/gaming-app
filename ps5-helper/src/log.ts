import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

let logFile: string | null = null;

/** Also write every line to this file (the helper usually runs unattended). */
export function logToFile(path: string): void {
  mkdirSync(dirname(path), { recursive: true });
  logFile = path;
}

function write(level: string, message: string): void {
  const line = `${new Date().toISOString()} ${level} ${message}`;
  if (level === "WARN" || level === "ERROR") console.error(line);
  else console.log(line);
  if (logFile) {
    try {
      appendFileSync(logFile, line + "\n");
    } catch {
      // A full disk must not stop the console from being locked.
    }
  }
}

export const log = {
  info: (message: string) => write("INFO", message),
  warn: (message: string) => write("WARN", message),
  error: (message: string) => write("ERROR", message),
};
