import { detectQuestion, QuestionDetectionResult } from "./questionDetector";
import { detectAction, ActionDetectionResult } from "./actionDetector";
import { checkAssumptions, AssumptionCheckResult } from "./assumptionChecker";
import { validationAgent, OverallValidationResult } from "./validationAgent";
import { LoggerFactory, Logger } from "../utils/logger";

export interface ValidatorOptions {
  enableLogging?: boolean;
  detailedLogging?: {
    showResults?: boolean;
    showMetrics?: boolean;
  };
}

export class ValidatorFactory {
  private logger: Logger;
  private options: ValidatorOptions;

  constructor(options: ValidatorOptions = {}) {
    this.options = {
      enableLogging: true,
      detailedLogging: {
        showResults: true,
        showMetrics: true,
      },
      ...options,
    };

    this.logger = LoggerFactory.getInstance({
      detailedLogging: this.options.detailedLogging,
    });
  }

  async loggedDetectQuestion(prompt: string): Promise<QuestionDetectionResult> {
    const startTime = Date.now();
    const result = await detectQuestion(prompt);
    const processingTime = Date.now() - startTime;

    if (this.options.enableLogging) {
      this.logger.logValidator(
        "QuestionDetector",
        prompt,
        result,
        processingTime,
      );
      this.logger.log({
        timestamp: new Date().toISOString(),
        level: "validation",
        component: "QuestionDetector",
        message: `Detected question: ${result.hasQuestion ? "YES" : "NO"} (${result.questionType}, confidence: ${result.confidence}%)`,
        data: this.options.detailedLogging?.showResults ? result : undefined,
      });
    }

    return result;
  }

  async loggedDetectAction(prompt: string): Promise<ActionDetectionResult> {
    const startTime = Date.now();
    const result = await detectAction(prompt);
    const processingTime = Date.now() - startTime;

    if (this.options.enableLogging) {
      this.logger.logValidator(
        "ActionDetector",
        prompt,
        result,
        processingTime,
      );
      this.logger.log({
        timestamp: new Date().toISOString(),
        level: "validation",
        component: "ActionDetector",
        message: `Detected action request: ${result.hasActionRequest ? "YES" : "NO"} (${result.actionType}, confidence: ${result.confidence}%)`,
        data: this.options.detailedLogging?.showResults ? result : undefined,
      });
    }

    return result;
  }

  async loggedCheckAssumptions(
    response: string,
  ): Promise<AssumptionCheckResult> {
    const startTime = Date.now();
    const result = await checkAssumptions(response);
    const processingTime = Date.now() - startTime;

    if (this.options.enableLogging) {
      this.logger.logValidator(
        "AssumptionChecker",
        response.substring(0, 100) + "...",
        result,
        processingTime,
      );
      this.logger.log({
        timestamp: new Date().toISOString(),
        level: "validation",
        component: "AssumptionChecker",
        message: `Found assumptions: ${result.hasAssumptions ? "YES" : "NO"} (count: ${result.assumptionCount})`,
        data: this.options.detailedLogging?.showResults ? result : undefined,
      });
    }

    return result;
  }

  async loggedValidateResponse(
    response: string,
    prompt?: string,
  ): Promise<OverallValidationResult> {
    const startTime = Date.now();
    const result = await validationAgent.validate(response, prompt);
    const processingTime = Date.now() - startTime;

    if (this.options.enableLogging) {
      this.logger.logValidator(
        "ValidationAgent",
        response.substring(0, 100) + "...",
        result,
        processingTime,
      );
      this.logger.log({
        timestamp: new Date().toISOString(),
        level: "validation",
        component: "ValidationAgent",
        message: `Validation result: ${result.allPassed ? "PASSED" : "FAILED"} (passed: ${result.results.filter((r) => r.passed).length}/${result.results.length})`,
        data: this.options.detailedLogging?.showResults ? result : undefined,
      });
    }

    return result;
  }

  createQuestionDetector() {
    return (prompt: string) => this.loggedDetectQuestion(prompt);
  }

  createActionDetector() {
    return (prompt: string) => this.loggedDetectAction(prompt);
  }

  createAssumptionChecker() {
    return (response: string) => this.loggedCheckAssumptions(response);
  }

  createResponseValidator() {
    return (response: string) => this.loggedValidateResponse(response);
  }

  getOriginalQuestionDetector() {
    return detectQuestion;
  }

  getOriginalActionDetector() {
    return detectAction;
  }

  getOriginalAssumptionChecker() {
    return checkAssumptions;
  }

  getOriginalValidationAgent() {
    return validationAgent;
  }
}
