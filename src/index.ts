import { createAgent } from "./agents/agent";
import { ValidatorFactory } from "./validators/validatorsFactory";
import { LoggerFactory } from "./utils/logger";
import "dotenv/config";

async function runAgent(
  prompt: string,
  enableLogging: boolean = false,
): Promise<string> {
  const logger = LoggerFactory.getInstance({
    enabled: enableLogging,
    logToConsole: enableLogging,
    logToFile: enableLogging,
    detailedLogging: {
      showResults: true,
      showInputOutput: true,
      showMetrics: true,
      showFullDialogue: true,
    },
  });

  const validatorFactory = new ValidatorFactory({
    enableLogging,
    detailedLogging: {
      showResults: true,
      showMetrics: true,
    },
  });

  const agent = await createAgent();

  if (enableLogging) {
    logger.log({
      timestamp: new Date().toISOString(),
      level: "info",
      component: "Agent",
      message: `Processing prompt: "${prompt.substring(0, 50)}${prompt.length > 50 ? "..." : ""}"`,
    });
  }

  const questionResult = await validatorFactory.loggedDetectQuestion(prompt);

  if (questionResult.hasQuestion && questionResult.confidence >= 70) {
    const result = await agent.invoke({
      messages: [{ role: "user", content: prompt }],
    });

    const response = result.messages[result.messages.length - 1]
      .content as string;

    if (enableLogging) {
      logger.log({
        timestamp: new Date().toISOString(),
        level: "info",
        component: "Agent/Response",
        message: `Direct answer provided`,
      });
    }

    return response;
  }

  const actionResult = await validatorFactory.loggedDetectAction(prompt);

  if (!actionResult.hasActionRequest || actionResult.confidence < 70) {
    const result = await agent.invoke({
      messages: [{ role: "user", content: `[READONLY MODE] ${prompt}` }],
    });

    const response = result.messages[result.messages.length - 1]
      .content as string;

    const assumptionCheck =
      await validatorFactory.loggedCheckAssumptions(response);

    if (assumptionCheck.hasAssumptions) {
      const infoRequest = `I need more information to answer accurately:\n\n${assumptionCheck.assumptionDetails.map((a) => `- ${a.suggestion}`).join("\n")}`;

      if (enableLogging) {
        logger.log({
          timestamp: new Date().toISOString(),
          level: "warn",
          component: "Agent/Validation",
          message: `Assumptions detected, requesting clarification`,
          data: { assumptionCount: assumptionCheck.assumptionCount },
        });
      }

      return infoRequest;
    }

    if (enableLogging) {
      logger.log({
        timestamp: new Date().toISOString(),
        level: "info",
        component: "Agent/Response",
        message: `Read-only response provided`,
      });
    }

    return response;
  }

  const result = await agent.invoke({
    messages: [{ role: "user", content: prompt }],
  });

  const response = result.messages[result.messages.length - 1]
    .content as string;

  const assumptionCheck =
    await validatorFactory.loggedCheckAssumptions(response);

  if (assumptionCheck.hasAssumptions) {
    const fixedResult = await agent.invoke({
      messages: [
        { role: "user", content: prompt },
        { role: "assistant", content: response },
        {
          role: "user",
          content:
            "Please ask me for the missing information instead of assuming.",
        },
      ],
    });

    const fixedResponse = fixedResult.messages[fixedResult.messages.length - 1]
      .content as string;

    if (enableLogging) {
      logger.log({
        timestamp: new Date().toISOString(),
        level: "info",
        component: "Agent/Response",
        message: `Assumptions corrected`,
      });
    }

    return fixedResponse;
  }

  const validationResult =
    await validatorFactory.loggedValidateResponse(response);

  if (!validationResult.allPassed) {
    const failedRules = validationResult.results
      .filter((r) => !r.passed)
      .map((r) => r.message)
      .join("; ");

    const retryResult = await agent.invoke({
      messages: [
        {
          role: "user",
          content: `${prompt}\n\nIMPORTANT: Fix these issues: ${failedRules}`,
        },
      ],
    });

    const retryResponse = retryResult.messages[retryResult.messages.length - 1]
      .content as string;

    if (enableLogging) {
      logger.log({
        timestamp: new Date().toISOString(),
        level: "info",
        component: "Agent/Response",
        message: `Validation errors corrected`,
        data: {
          failedRulesCount: validationResult.results.filter((r) => !r.passed)
            .length,
        },
      });
    }

    return retryResponse;
  }

  if (enableLogging) {
    logger.log({
      timestamp: new Date().toISOString(),
      level: "info",
      component: "Agent/Response",
      message: `Validated response provided`,
      data: { validationPassed: true },
    });
  }

  return response;
}

if (import.meta.url && new URL(import.meta.url).pathname === process.argv[1]) {
  const prompt = process.argv.slice(2).join(" ");

  if (!prompt) {
    console.log("Usage: npm start <prompt> [--log]");
    console.log("Options:");
    console.log("  --log    Enable detailed logging");
    process.exit(1);
  }

  const enableLogging = process.argv.includes('--log');

  runAgent(prompt, enableLogging)
    .then((response) => {
      console.log("\n📝 Response:", response);
      if (enableLogging) {
        console.log("\n✅ Detailed logging enabled - check logs/ directory for full details");
      }
    })
    .catch((error) => {
      console.error("Error:", error);
      process.exit(1);
    });
}

  const enableLogging = process.argv.includes("--log");

  runAgent(prompt, enableLogging)
    .then((response) => {
      console.log("\n📝 Response:", response);
      if (enableLogging) {
        console.log(
          "\n✅ Detailed logging enabled - check logs/ directory for full details",
        );
      }
    })
    .catch((error) => {
      console.error("Error:", error);
      process.exit(1);
    });
}

export { runAgent };
