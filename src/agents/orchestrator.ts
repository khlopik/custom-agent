import {
  detectQuestion,
  QuestionDetectionResult,
} from "../validators/questionDetector";
import {
  detectAction,
  ActionDetectionResult,
} from "../validators/actionDetector";
import { checkAssumptions } from "../validators/assumptionChecker";
import {
  validationAgent,
  OverallValidationResult,
} from "../validators/validationAgent";
import { llm } from "../config/llm";

export type AgentMode = "direct_answer" | "normal" | "readonly";

export interface AgentResult {
  mode: AgentMode;
  response: string;
  questionDetected?: QuestionDetectionResult;
  actionDetected?: ActionDetectionResult;
  assumptionCheck?: {
    hasAssumptions: boolean;
    assumptionCount: number;
  };
  validation?: OverallValidationResult;
  requestInfo?: string;
}

const DIRECT_ANSWER_SYSTEM = `You are a helpful assistant. Provide clear, direct answers to questions. Do not make assumptions - if you need more information, ask for it.`;

const NORMAL_MODE_SYSTEM = `You are a helpful assistant that can perform various tasks. 
When asked to do something, actually do it - don't just describe what you would do.
Do not make assumptions - if you need more information, ask for it.
Provide clear, definitive responses.`;

const READONLY_MODE_SYSTEM = `You are a helpful assistant in read-only mode.
You can only search for information, answer questions, and provide explanations.
DO NOT create, write, modify, fix, build, configure, implement, or delete anything.
If asked to perform an action, politely decline and explain that you're in read-only mode.`;

const READONLY_QUESTION_PROMPT = `The user is in read-only mode and asked a question. Provide a clear, informative answer based on your knowledge.`;

export async function processPrompt(prompt: string): Promise<AgentResult> {
  const questionResult = await detectQuestion(prompt);

  if (questionResult.hasQuestion && questionResult.confidence >= 70) {
    const response = await llm.invoke(
      `${DIRECT_ANSWER_SYSTEM}\n\nUser question: ${prompt}`,
    );

    return {
      mode: "direct_answer",
      response:
        typeof response === "string"
          ? response
          : (response as { content: string }).content || "",
      questionDetected: questionResult,
    };
  }

  const actionResult = await detectAction(prompt);

  if (!actionResult.hasActionRequest || actionResult.confidence < 70) {
    const response = await llm.invoke(
      `${READONLY_MODE_SYSTEM}\n\nUser request: ${prompt}`,
    );

    const assumptionCheck = await checkAssumptions(response);

    if (assumptionCheck.hasAssumptions) {
      const responseWithFixedAssumptions = await llm.invoke(
        `The previous response contained assumptions. Please ask the user for the missing information instead of assuming:\n\n${response}`,
      );

      return {
        mode: "readonly",
        response:
          typeof responseWithFixedAssumptions === "string"
            ? responseWithFixedAssumptions
            : (responseWithFixedAssumptions as { content: string }).content ||
              "",
        questionDetected: questionResult,
        actionDetected: actionResult,
        assumptionCheck: {
          hasAssumptions: true,
          assumptionCount: assumptionCheck.assumptionCount,
        },
        requestInfo: assumptionCheck.assumptionDetails
          .map((a) => a.suggestion)
          .join("; "),
      };
    }

    return {
      mode: "readonly",
      response:
        typeof response === "string"
          ? response
          : (response as { content: string }).content || "",
      questionDetected: questionResult,
      actionDetected: actionResult,
      assumptionCheck: {
        hasAssumptions: false,
        assumptionCount: 0,
      },
    };
  }

  const response = await llm.invoke(
    `${NORMAL_MODE_SYSTEM}\n\nUser request: ${prompt}`,
  );

  const responseText =
    typeof response === "string"
      ? response
      : (response as { content: string }).content || "";

  const assumptionCheck = await checkAssumptions(responseText);

  if (assumptionCheck.hasAssumptions) {
    const responseWithFixedAssumptions = await llm.invoke(
      `The previous response contained assumptions. Please ask the user for the missing information instead of assuming:\n\n${responseText}`,
    );

    return {
      mode: "normal",
      response:
        typeof responseWithFixedAssumptions === "string"
          ? responseWithFixedAssumptions
          : (responseWithFixedAssumptions as { content: string }).content || "",
      questionDetected: questionResult,
      actionDetected: actionResult,
      assumptionCheck: {
        hasAssumptions: true,
        assumptionCount: assumptionCheck.assumptionCount,
      },
      requestInfo: assumptionCheck.assumptionDetails
        .map((a) => a.suggestion)
        .join("; "),
    };
  }

  const validationResult = await validationAgent.validate(responseText);

  return {
    mode: "normal",
    response: validationResult.allPassed
      ? responseText
      : await revalidateWithContext(responseText, prompt),
    questionDetected: questionResult,
    actionDetected: actionResult,
    assumptionCheck: {
      hasAssumptions: false,
      assumptionCount: 0,
    },
    validation: validationResult,
  };
}

async function revalidateWithContext(
  response: string,
  originalPrompt: string,
): Promise<string> {
  const validationResult = await validationAgent.validate(response);

  if (!validationResult.allPassed) {
    const failedRules = validationResult.results
      .filter((r) => !r.passed)
      .map((r) => r.message)
      .join("; ");

    const correctedResponse = await llm.invoke(
      `Original user request: ${originalPrompt}
      
Current response that failed validation:
${response}

Validation failures:
${failedRules}

Please provide a corrected response that addresses these issues.`,
    );

    return typeof correctedResponse === "string"
      ? correctedResponse
      : (correctedResponse as { content: string }).content || "";
  }

  return response;
}

export { detectQuestion, detectAction, checkAssumptions };
