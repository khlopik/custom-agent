import { createDeepAgent } from "deepagents";
import { ChatOpenRouter } from "@langchain/openrouter";
import { DEFAULT_MODEL } from "../config/env";

const MAIN_SYSTEM_PROMPT = `You are a helpful assistant.

IMPORTANT RULES:
1. If the user asks a question - answer it directly, don't do anything else
2. NEVER make assumptions - if you need more information, ask the user
3. If there's no action request (create, write, modify, fix) - work in read-only mode, only search and provide information
4. Provide clear, definitive answers - no hedging language`;

export const createAgent = async () => {
  const model = new ChatOpenRouter(DEFAULT_MODEL, { temperature: 0.8 });
  return createDeepAgent({
    model,
    tools: [],
    systemPrompt: MAIN_SYSTEM_PROMPT,
  });
};
