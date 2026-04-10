import { createAgent } from "./agents/agent";
import { ValidatorFactory } from "./validators/validatorsFactory";
import {
  createCLIOptions,
  CLIDetailConfig,
  defaultDetailConfig,
} from "./cli/config";
import { LoggerFactory, Logger } from "./utils/logger";
import "dotenv/config";

interface CLISession {
  messages: Array<{ role: string; content: string }>;
  detailConfig: CLIDetailConfig;
  logger: Logger;
  validatorFactory: ValidatorFactory;
}

class CLIAgent {
  private agent: any;
  private session: CLISession;

  constructor(detailConfig: CLIDetailConfig = defaultDetailConfig) {
    const options = createCLIOptions({ detailConfig });
    this.session = {
      messages: [],
      detailConfig,
      logger: LoggerFactory.getInstance({
        detailedLogging: {
          showResults: detailConfig.validationResults,
          showInputOutput: detailConfig.inputOutput,
          showMetrics: detailConfig.processingMetrics,
          showFullDialogue: detailConfig.fullDialogue,
        },
      }),
      validatorFactory: new ValidatorFactory(options.validatorOptions),
    };
  }

  async initialize() {
    this.agent = await createAgent();
    this.session.logger.log({
      timestamp: new Date().toISOString(),
      level: "info",
      component: "CLIAgent",
      message: "Agent initialized",
      data: {
        sessionId: this.session.logger.getSessionId(),
        detailConfig: this.session.detailConfig,
      },
    });
  }

  async processInput(input: string): Promise<string> {
    const startTime = Date.now();

    if (this.session.detailConfig.inputOutput) {
      this.session.logger.log({
        timestamp: new Date().toISOString(),
        level: "info",
        component: "CLI/Input",
        message: `User: ${input}`,
      });
    }

    try {
      console.log("[INPUT] Checking for question in prompt...");
      const questionResult =
        await this.session.validatorFactory.loggedDetectQuestion(input);
      console.log(`[VALIDATOR] Question: ${JSON.stringify(questionResult)}`);

      console.log("[INPUT] Checking for action request in prompt...");
      const actionResult =
        await this.session.validatorFactory.loggedDetectAction(input);
      console.log(`[VALIDATOR] Action: ${JSON.stringify(actionResult)}`);

      this.session.messages.push({ role: "user", content: input });

      console.log("[AGENT] Generating response...");
      const result = await this.agent.invoke({
        messages: this.session.messages,
      });
      console.log("[AGENT] Response received");
      this.session.messages = result.messages as any;

      const response = this.session.messages[this.session.messages.length - 1]
        .content as string;
      console.log(`[AGENT] Response: ${response.substring(0, 80)}...`);

      console.log("[OUTPUT] Checking for assumptions in response...");
      const assumptionCheck =
        await this.session.validatorFactory.loggedCheckAssumptions(response);
      console.log(
        `[VALIDATOR] Assumptions: ${JSON.stringify(assumptionCheck)}`,
      );

      let finalResponse = response;
      if (assumptionCheck.hasAssumptions) {
        console.log("[OUTPUT] Assumptions found, regenerating...");
        const correctionResult = await this.agent.invoke({
          messages: [
            ...this.session.messages.slice(0, -1),
            {
              role: "user",
              content: `${input} (Please ask for missing information instead of making assumptions)`,
            },
          ],
        });
        finalResponse = correctionResult.messages[
          correctionResult.messages.length - 1
        ].content as string;
      } else {
        console.log("[OUTPUT] Validating response with all rules...");
        const validationResult =
          await this.session.validatorFactory.loggedValidateResponse(
            response,
            input,
          );
        console.log(
          `[VALIDATOR] Validation: ${JSON.stringify(validationResult)}`,
        );
        if (!validationResult.allPassed) {
          console.log("[OUTPUT] Validation failed, regenerating...");
          const retryResult = await this.agent.invoke({
            messages: [
              ...this.session.messages.slice(0, -1),
              {
                role: "user",
                content: `${input}\n\nPlease fix validation issues: ${validationResult.results
                  .filter((r) => !r.passed)
                  .map((r) => r.message)
                  .join(", ")}`,
              },
            ],
          });
          finalResponse = retryResult.messages[retryResult.messages.length - 1]
            .content as string;
        }
      }

      const processingTime = Date.now() - startTime;

      if (this.session.detailConfig.inputOutput) {
        console.log("[OUTPUT] Response validated and approved");
        this.session.logger.log({
          timestamp: new Date().toISOString(),
          level: "info",
          component: "CLI/Output",
          message: `Assistant: ${finalResponse}`,
        });
      }

      console.log("[DONE] Returning final response to user");
      return finalResponse;
    } catch (error) {
      console.error(
        "[ERROR]",
        error instanceof Error ? error.message : String(error),
      );
      const processingTime = Date.now() - startTime;

      this.session.logger.log({
        timestamp: new Date().toISOString(),
        level: "error",
        component: "CLIAgent",
        message: `Error processing input: ${error instanceof Error ? error.message : String(error)}`,
        data: { input, processingTimeMs: processingTime },
      });

      throw error;
    }
  }

  private buildPrompt(
    input: string,
    questionResult: any,
    actionResult: any,
  ): string {
    let context = "";

    if (questionResult.hasQuestion) {
      context += `[QUESTION DETECTED: ${questionResult.questionType}, confidence: ${questionResult.confidence}%]\n`;
    }

    if (!actionResult.hasActionRequest) {
      context += `[READONLY MODE: No action request detected]\n`;
    }

    return context + input;
  }

  getSessionId(): string {
    return this.session.logger.getSessionId();
  }

  async close() {
    await this.session.logger.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  let detailConfig = defaultDetailConfig;

  if (args.includes("--verbose")) {
    detailConfig = {
      validationResults: true,
      inputOutput: true,
      processingMetrics: true,
      fullDialogue: true,
    };
  } else if (args.includes("--minimal")) {
    detailConfig = {
      validationResults: false,
      inputOutput: false,
      processingMetrics: false,
      fullDialogue: false,
    };
  }

  const cliAgent = new CLIAgent(detailConfig);
  await cliAgent.initialize();

  console.log(`🤖 Custom Agent v1.0`);
  console.log(`Session ID: ${cliAgent.getSessionId()}`);
  console.log(
    `Logging: ${detailConfig.validationResults ? "ENABLED" : "DISABLED"}`,
  );
  console.log(
    `Detail level: ${args.includes("--verbose") ? "VERBOSE" : args.includes("--minimal") ? "MINIMAL" : "DEFAULT"}`,
  );
  console.log("Type 'exit' to quit.\n");

  const readline = await import("readline");
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const ask = () => {
    rl.question("> ", async (input) => {
      console.log(`[INPUT] User: ${input}`);
      if (input.toLowerCase() === "exit") {
        console.log("Closing session...");
        await cliAgent.close();
        rl.close();
        return;
      }

      try {
        const response = await cliAgent.processInput(input);
        console.log("\n🤖:", response);
        console.log("\n---");
      } catch (error) {
        console.error(
          "\n❌ Error:",
          error instanceof Error ? error.message : String(error),
        );
        console.error(
          "[ERROR] Stack:",
          error instanceof Error ? error.stack : "No stack",
        );
        console.log("\n---");
      }

      if (!rl.closed) {
        ask();
      }
    });
  };

  ask();
}

if (import.meta.url && new URL(import.meta.url).pathname === process.argv[1]) {
  main().catch(console.error);
}

export { CLIAgent };
