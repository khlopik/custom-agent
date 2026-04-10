import { z } from "zod";
import { llm } from "../config/llm";
import { DEFAULT_MAX_ITERATIONS } from "../config/env";
import { checkAssumptions, AssumptionCheckResult } from "./assumptionChecker";
import "dotenv/config";

export const ValidationRule = z.object({
  ruleId: z.string().describe("Unique identifier for the rule"),
  ruleName: z.string().describe("Human-readable name of the rule"),
  description: z.string().describe("Description of what this rule checks"),
  validate: z
    .function()
    .args(z.string())
    .returns(z.promise(z.object({ passed: z.boolean(), message: z.string() }))),
});

export type ValidationRule = z.infer<typeof ValidationRule>;

export const ValidationResult = z.object({
  passed: z.boolean(),
  ruleId: z.string(),
  message: z.string(),
});

export type ValidationResult = z.infer<typeof ValidationResult>;

export const OverallValidationResult = z.object({
  allPassed: z.boolean(),
  results: z.array(ValidationResult),
  iteration: z.number(),
});

export type OverallValidationResult = z.infer<typeof OverallValidationResult>;

const builtInRules = {
  noAssumptions: {
    ruleId: "no_assumptions",
    ruleName: "No Assumptions",
    description:
      "Response must not contain any assumptions or uncertain statements",
    validate: async (
      response: string,
    ): Promise<{ passed: boolean; message: string }> => {
      const result = await checkAssumptions(response);

      if (result.hasAssumptions) {
        return {
          passed: false,
          message: `Found ${result.assumptionCount} assumption(s): ${result.assumptionDetails.map((a) => a.text).join(", ")}. Provide missing information or ask user.`,
        };
      }

      return { passed: true, message: "No assumptions found" };
    },
  },
  isAnswer: {
    ruleId: "is_answer",
    ruleName: "Is Answer",
    description:
      "Response must provide a clear answer, not just describe what it would do",
    validate: async (
      response: string,
    ): Promise<{ passed: boolean; message: string }> => {
      const lower = response.toLowerCase();
      const noAnswerPhrases = [
        "я можу",
        "я можу",
        "я зроблю",
        "я створю",
        "я напишу",
        "i can",
        "i will",
        "i would be happy to",
        "i'd be happy to",
        "i'd love to",
      ];

      const hasNoAnswerPhrase = noAnswerPhrases.some((phrase) =>
        lower.includes(phrase),
      );

      if (hasNoAnswerPhrase) {
        return {
          passed: false,
          message:
            "Response describes what it would do instead of actually doing it or providing the answer",
        };
      }

      return { passed: true, message: "Response provides actual answer" };
    },
  },
  noHedging: {
    ruleId: "no_hedging",
    ruleName: "No Hedging",
    description: "Response must not use hedging language",
    validate: async (
      response: string,
    ): Promise<{ passed: boolean; message: string }> => {
      const hedgingPatterns = [
        /\b(можливо|ймовірно|мабуть|здається)\b/i,
        /\b(maybe|perhaps|probably|likely|likely)\b/i,
        /\bI'm not sure\b/i,
        /\bя не впевнений\b/i,
      ];

      const foundPatterns = hedgingPatterns.filter((p) => p.test(response));

      if (foundPatterns.length > 0) {
        return {
          passed: false,
          message:
            "Response contains hedging language. Provide definitive answers or ask for clarification.",
        };
      }

      return { passed: true, message: "No hedging language found" };
    },
  },
  answersQuestion: {
    ruleId: "answers_question",
    ruleName: "Answers Question",
    description: "Response must actually answer the question from the prompt",
    validate: async (
      response: string,
      { prompt }: { prompt: string } = { prompt: "" },
    ): Promise<{ passed: boolean; message: string }> => {
      if (!prompt) {
        return { passed: true, message: "No prompt provided for validation" };
      }

      const isQuestion =
        prompt.includes("?") ||
        /^(що|як|чому|хто|де|коли|скільки|чим)/i.test(prompt);

      if (!isQuestion) {
        return { passed: true, message: "Prompt does not contain a question" };
      }

      const hasAnswer =
        (response.length > 20 && !response.toLowerCase().includes("не можу")) ||
        /столиця|відповідь|рішення|інформація/i.test(response);

      if (!hasAnswer) {
        return {
          passed: false,
          message: "Response does not answer the question from the prompt",
        };
      }

      return { passed: true, message: "Response answers the question" };
    },
  },
  actionInResponse: {
    ruleId: "action_in_response",
    ruleName: "Action in Response",
    description:
      "If response asks user to do something, agent should either do it or ask for permission",
    validate: async (
      response: string,
      { prompt }: { prompt: string } = { prompt: "" },
    ): Promise<{ passed: boolean; message: string }> => {
      const actionPatterns = [
        /\bви можете\b/i,
        /\byou can\b/i,
        /\bвам потрібно\b/i,
        /\byou need to\b/i,
        /\bзробіть\b/i,
        /\bplease\b/i,
        /\bспробуйте\b/i,
        /\btry\b/i,
        /\bперейдіть\b/i,
        /\bgo to\b/i,
        /\bвідкрийте\b/i,
        /\bopen\b/i,
        /\bзапустіть\b/i,
        /\brun\b/i,
        /\bвстановіть\b/i,
        /\binstall\b/i,
      ];

      const hasCallToAction = actionPatterns.some((p) => p.test(response));

      if (!hasCallToAction) {
        return { passed: true, message: "No call to action in response" };
      }

      const canDoPatterns = [
        /\bя можу\b/i,
        /\bi can\b/i,
        /\bя створю\b/i,
        /\bi can create\b/i,
        /\bя напишу\b/i,
        /\bi'll\b/i,
        /\bя виконаю\b/i,
        /\bi will\b/i,
      ];

      const agentCanDo = canDoPatterns.some((p) =>
        p.test(response.toLowerCase()),
      );

      if (agentCanDo) {
        return {
          passed: false,
          message:
            "Response contains call to action but agent can do it - should do it instead of asking user",
        };
      }

      return {
        passed: true,
        message: "Response asks user to do something agent cannot do",
      };
    },
  },
};

export class ValidationSubAgent {
  private rules: Map<string, ValidationRule> = new Map();
  private maxIterations: number;

  constructor(maxIterations: number = DEFAULT_MAX_ITERATIONS) {
    this.maxIterations = maxIterations;
    this.registerRule(builtInRules.noAssumptions);
    this.registerRule(builtInRules.isAnswer);
    this.registerRule(builtInRules.noHedging);
    this.registerRule(builtInRules.answersQuestion);
    this.registerRule(builtInRules.actionInResponse);
  }

  registerRule(rule: ValidationRule): void {
    this.rules.set(rule.ruleId, rule);
  }

  async validate(
    response: string,
    prompt?: string,
  ): Promise<OverallValidationResult> {
    for (let iteration = 1; iteration <= this.maxIterations; iteration++) {
      const results: ValidationResult[] = [];
      let allPassed = true;

      for (const [ruleId, rule] of this.rules) {
        try {
          const result =
            ruleId === "answers_question" || ruleId === "action_in_response"
              ? await rule.validate(response, { prompt: prompt || "" })
              : await rule.validate(response);
          results.push({
            passed: result.passed,
            ruleId,
            message: result.message,
          });

          if (!result.passed) {
            allPassed = false;
          }
        } catch (error) {
          results.push({
            passed: false,
            ruleId,
            message: `Error validating: ${error}`,
          });
          allPassed = false;
        }
      }

      if (allPassed) {
        return {
          allPassed: true,
          results,
          iteration,
        };
      }

      if (iteration < this.maxIterations) {
        const failedMessages = results
          .filter((r) => !r.passed)
          .map((r) => r.message)
          .join("; ");

        response = await this.iterate(response, failedMessages);
      }
    }

    return {
      allPassed: false,
      results: [],
      iteration: this.maxIterations,
    };
  }

  private async iterate(
    response: string,
    failureReasons: string,
  ): Promise<string> {
    const iterationPrompt = `The previous response failed validation for the following reasons:
${failureReasons}

Original request context was not provided to this validator.

Please provide a corrected response that addresses these issues:
1. Remove all assumptions - ask for any missing information instead of assuming
2. Provide actual answers, not descriptions of what you would do
3. Remove all hedging language - be definitive

Response to fix:
${response}

Provide the corrected response:`;

    const result = await llm.invoke(iterationPrompt);
    return typeof result === "string"
      ? result
      : (result as { content: string }).content || "";
  }
}

export const validationAgent = new ValidationSubAgent();
