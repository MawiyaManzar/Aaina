
import { GoogleGenAI } from "@google/genai";
import { ChatMessage, RiskTier, UserBio } from "../types";
import { SYSTEM_INSTRUCTIONS } from "../constants";

// Validate API key before initializing.
// NOTE: Any API key used in frontend code is inherently visible to users;
// this check only avoids noisy logs and helps with local debugging.
const apiKey = process.env.API_KEY;
if (!apiKey) {
  console.error(
    "ERROR: API_KEY is not set. Please create a .env file with API_KEY=your-key-here (for local dev only)."
  );
}

// Initialize Gemini API client using the environment variable directly as per SDK guidelines.
let ai: GoogleGenAI | null = null;
try {
  if (apiKey) {
    // Remove any surrounding quotes that might have been included
    const cleanApiKey = apiKey.replace(/^["']|["']$/g, "");
    ai = new GoogleGenAI({ apiKey: cleanApiKey });
  }
} catch (initError) {
  console.error("Failed to initialize GoogleGenAI:", initError);
}

// Helper function to detect user's language preference from message history
const detectUserLanguage = (history: ChatMessage[]): 'english' | 'hinglish' => {
  // Check the last few user messages to determine language
  const userMessages = history.filter(m => m.role === 'user').slice(-3);
  if (userMessages.length === 0) return 'hinglish'; // Default to Hinglish
  
  const lastMessage = userMessages[userMessages.length - 1]?.content || '';
  const containsHindi = /[\u0900-\u097F]/.test(lastMessage);
  const hinglishKeywords = ['kaise', 'ho', 'aap', 'tum', 'main', 'hai', 'hain', 'nahi', 'koi', 'sab', 'theek', 'bilkul', 'aur', 'lekin', 'ya', 'phir', 'chahiye', 'chahte', 'karte', 'kar', 'sakte', 'rahe', 'rahi', 'yahan', 'aaram', 'se', 'baat', 'sun', 'samajh', 'sakti'];
  const lowerMessage = lastMessage.toLowerCase();
  const hasHinglishKeywords = hinglishKeywords.some(keyword => lowerMessage.includes(keyword));
  
  return (containsHindi || hasHinglishKeywords) ? 'hinglish' : 'english';
};

export const getAainaResponse = async (
  history: ChatMessage[], 
  tier: RiskTier, 
  mood: string, 
  source: string,
  bio: UserBio
) => {
  // Detect user's language preference
  const userLanguage = detectUserLanguage(history);
  // Check if API key is available
  if (!apiKey || !ai) {
    throw new Error("API_KEY is not configured. Please set API_KEY in your .env file.");
  }

  try {
    // Use ai.models.generateContent directly to perform the request.
    // When maxOutputTokens is set, thinkingBudget must also be defined to avoid empty responses.
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: history.map(m => ({
        role: m.role,
        parts: [{ text: m.content }]
      })),
      config: {
        systemInstruction: SYSTEM_INSTRUCTIONS(tier, mood, source, bio, userLanguage),
        temperature: 0.7,
        topP: 0.95,
        maxOutputTokens: 800, // Increased to prevent truncated responses
        thinkingConfig: { thinkingBudget: 200 },
      },
    });

    // Access the .text property of GenerateContentResponse directly (not a function call).
    return response.text || "I'm here for you. Take a deep breath.";
  } catch (error: any) {
    // Log the actual error for debugging
    console.error("Gemini API Error Details:", {
      message: error?.message,
      status: error?.status,
      statusText: error?.statusText,
      code: error?.code,
      fullError: error
    });
    
    // Provide more specific error messages
    const errorMessage = error?.message || String(error) || "Unknown error";
    const errorStr = errorMessage.toLowerCase();
    
    if (errorStr.includes("api_key") || errorStr.includes("api key") || errorStr.includes("authentication") || errorStr.includes("invalid api key")) {
      throw new Error("API key is invalid or missing. Please check your .env file and restart the dev server.");
    }
    if (errorStr.includes("quota") || errorStr.includes("rate limit") || errorStr.includes("429")) {
      throw new Error("API quota exceeded. Please try again later.");
    }
    if (errorStr.includes("network") || errorStr.includes("fetch") || errorStr.includes("failed to fetch")) {
      throw new Error("Network error. Please check your internet connection.");
    }
    if (errorStr.includes("model") || errorStr.includes("404")) {
      throw new Error("Model not found. Please check the model name.");
    }
    
    // Re-throw with original error message for debugging
    throw new Error(`API Error: ${errorMessage}`);
  }
};

// Separate function for jokes - doesn't use chat interface rules
export const getJoke = async (userLanguage: 'english' | 'hinglish' = 'english') => {
  // Check if API key is available
  if (!apiKey || !ai) {
    throw new Error("API_KEY is not configured. Please set API_KEY in your .env file.");
  }

  try {
    const jokePrompt = userLanguage === 'hinglish' 
      ? "Ek short, funny joke do Indian context mein - jaise parents bachon ko sunate hain. Bas setup aur punchline - 1-2 sentences mein. Wholesome, clever, aur Indian culture se related hona chahiye. Koi explanation ya extra baat nahi, sirf joke."
      : "Tell me a short, funny joke with Indian context - like the jokes Indian parents tell their kids. Just the setup and punchline in 1-2 sentences. Make it wholesome, clever, and related to Indian culture. No explanations or extra commentary, just the joke itself.";

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: 'user', parts: [{ text: jokePrompt }] }],
      config: {
        systemInstruction: `You are a friendly joke teller specializing in Indian parent-child jokes. Your job is to tell short, funny, wholesome jokes with Indian cultural context.
- Keep jokes concise: just setup and punchline in 1-2 sentences maximum
- Focus on Indian context: Indian food, festivals, family dynamics, school, daily life, etc.
- Style: Like jokes Indian parents tell their children - warm, relatable, family-friendly
- Examples: jokes about roti, chai, exams, relatives, Indian festivals, etc.
- No greetings, no explanations, no follow-up questions
- Just the joke itself
- Make it clever and genuinely funny
- Keep it appropriate, wholesome, and culturally relevant`,
        temperature: 0.9, // Higher temperature for more creativity
        topP: 0.95,
        maxOutputTokens: 150, // Much shorter for jokes
        thinkingConfig: { thinkingBudget: 100 },
      },
    });

    return response.text || (userLanguage === 'hinglish' 
      ? "Ek joke suno: Kya hua jab roti ne phone uthaya? Usne 'Hello, roti bol rahi hoon' kaha!" 
      : "Why did the roti go to school? Because it wanted to get some 'atta' (attention)!");
  } catch (error: any) {
    console.error("Joke API Error:", error);
    // Return a fallback joke with Indian context
    return userLanguage === 'hinglish' 
      ? "Ek joke suno: Kya hua jab roti ne phone uthaya? Usne 'Hello, roti bol rahi hoon' kaha!"
      : "Why did the roti go to school? Because it wanted to get some 'atta' (attention)!";
  }
};
