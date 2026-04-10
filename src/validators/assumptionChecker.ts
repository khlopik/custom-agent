import { z } from "zod";
import { llm } from "../config/llm";
import "dotenv/config";
import "dotenv/config";

export const AssumptionCheckOutput = z.object({
  hasAssumptions: z
    .boolean()
    .describe("Whether the response contains any assumptions"),
  assumptionCount: z.number().describe("Number of assumptions found"),
  assumptionDetails: z
    .array(
      z.object({
        text: z.string().describe("The assumption text"),
        reason: z.string().describe("Why this is considered an assumption"),
        suggestion: z
          .string()
          .describe("What information would be needed to resolve it"),
      }),
    )
    .describe("Details about each assumption found"),
  canProvideAnswer: z
    .boolean()
    .describe("Whether a clear answer can be provided without assumptions"),
});

export type AssumptionCheckResult = z.infer<typeof AssumptionCheckOutput>;

const ASSUMPTION_PATTERNS = [
  /\b(припускаю|можливо|ймовірно|здається|мабуть|ймовірно)\b/i,
  /\b(maybe|perhaps|probably|likely|assumably|presumably|assumed|assuming)\b/i,
  /\bякщо\b.*\bто\b/i,
  /\bif\b.*\bthen\b/i,
  /\b(може|можливо)\b/i,
];

const ASSUMPTION_CHECKER_SYSTEM = `You are an assumption detection system. Your task is to analyze agent responses and identify any assumptions or uncertain statements.

An assumption is when the agent makes a guess, infers information not provided by the user, or uses uncertain language instead of asking for clarification.

Examples of assumptions (should return hasAssumptions: true):
- "Я припускаю, що ви маєте на увазі..." - making assumptions about user intent
- "Можливо, вам потрібно..." - using uncertain language
- "If you meant X, then..." - conditional assumptions
- "Probably the best approach would be..." - speculative statements
- "I'll assume you want..." - assuming without confirmation

Clear answers (should return hasAssumptions: false):
- "Створено файл test.txt" - factual statement
- "Ваша версія Node.js 18.x" - specific information from context
- "Найкращий спосіб вирішити це..." - definitive recommendation with explanation

Return a JSON object with your analysis.`;

export async function checkAssumptions(
  response: string,
): Promise<AssumptionCheckResult> {
  const hasPatternMatch = ASSUMPTION_PATTERNS.some((pattern) =>
    pattern.test(response),
  );

  if (!hasPatternMatch) {
    return {
      hasAssumptions: false,
      assumptionCount: 0,
      assumptionDetails: [],
      canProvideAnswer: true,
    };
  }

  const structuredLlm = llm.withStructuredOutput(AssumptionCheckOutput);

  const result = await structuredLlm.invoke(
    `${ASSUMPTION_CHECKER_SYSTEM}\n\nAnalyze this response for assumptions:\n"${response}"`,
  );

  return result;
}
