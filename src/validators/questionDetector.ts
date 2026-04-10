import { z } from "zod";
import { llm } from "../config/llm";
import { zodToJsonSchema } from "zod-to-json-schema";
import "dotenv/config";

export const QuestionDetectionOutput = z.object({
  hasQuestion: z.boolean().describe("Whether the prompt contains a question"),
  questionType: z
    .enum([
      "information",
      "clarification",
      "confirmation",
      "comparison",
      "howto",
      "none",
    ])
    .describe("Type of question detected"),
  confidence: z
    .number()
    .min(0)
    .max(100)
    .describe("Confidence level of detection"),
});

export type QuestionDetectionResult = z.infer<typeof QuestionDetectionOutput>;

const QUESTION_DETECTOR_SYSTEM = `You are a question detection system. Your task is to analyze user prompts and determine if they contain a question that requires a direct answer.

A question is a request for information that expects a response, NOT a request to perform an action.

Examples of questions (should return hasQuestion: true):
- "What is the capital of France?"
- "How do I install Node.js?"
- "Can you explain how React hooks work?"
- "What are the benefits of TypeScript?"
- "Who founded this company?"

Examples of NON-questions (should return hasQuestion: false):
- "Create a file named test.txt"
- "Write a function to sort an array"
- "Build me a website"
- "Fix this bug"
- "Delete all logs"

Return a JSON object with your analysis.`;

const questionChain = llm.withStructuredOutput(
  zodToJsonSchema(QuestionDetectionOutput) as Record<string, unknown>,
  {
    name: "QuestionDetector",
  },
);

export async function detectQuestion(
  prompt: string,
): Promise<QuestionDetectionResult> {
  const structuredLlm = llm.withStructuredOutput(QuestionDetectionOutput);

  const result = await structuredLlm.invoke(
    `${QUESTION_DETECTOR_SYSTEM}\n\nAnalyze this prompt:\n"${prompt}"`,
  );

  return result;
}
