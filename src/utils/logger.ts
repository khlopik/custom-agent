import fs from "fs/promises";
import path from "path";
import "dotenv/config";

export interface LogEntry {
  timestamp: string;
  level: "info" | "debug" | "warn" | "error" | "validation";
  component: string;
  message: string;
  data?: any;
}

export interface LoggerConfig {
  enabled: boolean;
  logToConsole: boolean;
  logToFile: boolean;
  logDir: string;
  logFileName?: string;
  detailedLogging: {
    showResults: boolean;
    showInputOutput: boolean;
    showMetrics: boolean;
    showFullDialogue: boolean;
  };
}

export interface ValidatorLogEntry {
  timestamp: string;
  validator: string;
  prompt: string;
  result: any;
  metrics?: {
    processingTimeMs: number;
    tokenCount?: number;
  };
}

class Logger {
  private config: LoggerConfig;
  private fileStream?: fs.FileHandle;
  private sessionId: string;

  constructor(config: Partial<LoggerConfig> = {}) {
    this.sessionId = this.generateSessionId();

    this.config = {
      enabled: config.enabled ?? true,
      logToConsole: config.logToConsole ?? true,
      logToFile: config.logToFile ?? true,
      logDir: config.logDir ?? "./logs",
      detailedLogging: {
        showResults: config.detailedLogging?.showResults ?? true,
        showInputOutput: config.detailedLogging?.showInputOutput ?? true,
        showMetrics: config.detailedLogging?.showMetrics ?? true,
        showFullDialogue: config.detailedLogging?.showFullDialogue ?? true,
      },
      logFileName: config.logFileName,
    };
  }

  private generateSessionId(): string {
    const now = new Date();
    return `${now.getFullYear()}-${(now.getMonth() + 1).toString().padStart(2, "0")}-${now.getDate().toString().padStart(2, "0")}_${now.getHours().toString().padStart(2, "0")}-${now.getMinutes().toString().padStart(2, "0")}-${now.getSeconds().toString().padStart(2, "0")}`;
  }

  private formatLogEntry(entry: LogEntry): string {
    return `[${entry.timestamp}] [${entry.level.toUpperCase()}] [${entry.component}] ${entry.message} ${entry.data ? JSON.stringify(entry.data, null, 2) : ""}`;
  }

  async initialize(): Promise<void> {
    if (this.config.enabled && this.config.logToFile) {
      try {
        await fs.mkdir(this.config.logDir, { recursive: true });

        const fileName =
          this.config.logFileName || `agent_${this.sessionId}.log`;
        const filePath = path.join(this.config.logDir, fileName);

        this.fileStream = await fs.open(filePath, "a");
        this.log({
          timestamp: new Date().toISOString(),
          level: "info",
          component: "Logger",
          message: `Session ${this.sessionId} started`,
          data: { logFile: filePath },
        });
      } catch (error) {
        console.error("Failed to initialize logger:", error);
      }
    }
  }

  log(entry: LogEntry): void {
    if (!this.config.enabled) return;

    const formatted = this.formatLogEntry(entry);

    if (this.config.logToConsole) {
      const levelColors: Record<string, string> = {
        info: "\x1b[32m", // green
        debug: "\x1b[36m", // cyan
        warn: "\x1b[33m", // yellow
        error: "\x1b[31m", // red
        validation: "\x1b[35m", // magenta
      };
      const reset = "\x1b[0m";

      const color = levelColors[entry.level] || reset;
      console.log(`${color}${formatted}${reset}`);
    }

    if (this.config.logToFile && this.fileStream) {
      this.fileStream.write(formatted + "\n").catch(console.error);
    }
  }

  logValidator(
    validatorName: string,
    prompt: string,
    result: any,
    processingTimeMs: number,
  ): void {
    if (!this.config.enabled || !this.config.detailedLogging.showResults)
      return;

    const entry: ValidatorLogEntry = {
      timestamp: new Date().toISOString(),
      validator: validatorName,
      prompt,
      result,
      metrics: { processingTimeMs },
    };

    this.log({
      timestamp: entry.timestamp,
      level: "validation",
      component: `Validator/${validatorName}`,
      message: `Result: ${JSON.stringify(result, null, 2)}`,
      data: this.config.detailedLogging.showMetrics
        ? { metrics: entry.metrics, prompt }
        : undefined,
    });
  }

  async close(): Promise<void> {
    if (this.fileStream) {
      await this.fileStream.close();
    }
  }

  getSessionId(): string {
    return this.sessionId;
  }

  getConfig(): LoggerConfig {
    return { ...this.config };
  }
}

class LoggerFactory {
  private static instance: Logger;
  private static defaultConfig: Partial<LoggerConfig> = {
    enabled: process.env.LOG_ENABLED === "true",
    logToConsole: process.env.LOG_TO_CONSOLE !== "false",
    logToFile: process.env.LOG_TO_FILE !== "false",
    logDir: process.env.LOG_DIR || "./logs",
    detailedLogging: {
      showResults: true,
      showInputOutput: true,
      showMetrics: true,
      showFullDialogue: true,
    },
  };

  static createLogger(config: Partial<LoggerConfig> = {}): Logger {
    const mergedConfig = { ...this.defaultConfig, ...config };
    const logger = new Logger(mergedConfig);
    logger.initialize().catch(console.error);
    return logger;
  }

  static getInstance(config?: Partial<LoggerConfig>): Logger {
    if (!this.instance) {
      this.instance = this.createLogger(config);
    }
    return this.instance;
  }
}

export { Logger, LoggerFactory };
