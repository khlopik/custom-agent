import { z } from "zod";
import { llm } from "../config/llm";
import "dotenv/config";

export const ActionDetectionOutput = z.object({
  hasActionRequest: z
    .boolean()
    .describe("Whether the prompt contains a request to do something"),
  actionType: z
    .enum([
      "create",
      "write",
      "modify",
      "fix",
      "build",
      "configure",
      "implement",
      "delete",
      "execute",
      "deploy",
      "refactor",
      "update",
      "none",
    ])
    .describe("Type of action requested"),
  actionSubject: z.string().describe("What specifically needs to be done"),
  confidence: z
    .number()
    .min(0)
    .max(100)
    .describe("Confidence level of detection"),
});

export type ActionDetectionResult = z.infer<typeof ActionDetectionOutput>;

const ACTION_DETECTOR_SYSTEM = `You are an action detection system. Your task is to analyze user prompts and determine if they contain a request to perform an action.

An action request is when the user wants you to DO something - create, write, modify, fix, build, configure, implement, delete, execute, deploy, etc.

Examples of action requests (should return hasActionRequest: true):
- "Create a file named test.txt" - CREATE action
- "Write a function to sort an array" - WRITE action
- "Fix this bug" - FIX action
- "Build me a website" - BUILD action
- "Delete all logs" - DELETE action
- "Configure the server" - CONFIGURE action
- "Deploy this to production" - DEPLOY action

Examples of NON-action requests (should return hasActionRequest: false):
- "What is the capital of France?" - just asking a question
- "How does this work?" - asking for explanation
- "Can you tell me about X?" - asking for information
- "Is there a way to..." - asking for options/information
- "What are the best practices?" - asking for information

Return a JSON object with your analysis.`;

export async function detectAction(
  prompt: string,
): Promise<ActionDetectionResult> {
  const structuredLlm = llm.withStructuredOutput(ActionDetectionOutput);

  const result = await structuredLlm.invoke(
    `${ACTION_DETECTOR_SYSTEM}\n\nAnalyze this prompt:\n"${prompt}"`,
  );

  return result;
}
