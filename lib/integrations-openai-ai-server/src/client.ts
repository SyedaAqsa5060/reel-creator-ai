import OpenAI from "openai";

// Use user's own OPENAI_API_KEY if provided (bypasses Replit free-tier proxy)
// Falls back to Replit AI integration proxy
const hasOwnKey = !!process.env.OPENAI_API_KEY;
const hasReplitProxy =
  !!process.env.AI_INTEGRATIONS_OPENAI_BASE_URL &&
  !!process.env.AI_INTEGRATIONS_OPENAI_API_KEY;

if (!hasOwnKey && !hasReplitProxy) {
  throw new Error(
    "No OpenAI credentials found. Set OPENAI_API_KEY environment variable with your own key, or provision the Replit OpenAI AI integration.",
  );
}

export const openai = hasOwnKey
  ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY })
  : new OpenAI({
      apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
      baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
    });
