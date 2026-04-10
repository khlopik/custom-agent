import { ChatOpenRouter } from "@langchain/openrouter";
import { DEFAULT_MODEL } from "./env";
import "dotenv/config";

export const createLLM = () => {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not set in environment variables");
  }

  return new ChatOpenRouter(DEFAULT_MODEL, {
    temperature: 0,
    apiKey: apiKey,
  });
};

export const llm = createLLM();
