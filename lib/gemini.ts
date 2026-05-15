import { GoogleGenerativeAI } from '@google/generative-ai'

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '')

/**
 * Delay utility — returns a promise that resolves after `ms` milliseconds.
 */
function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/**
 * List of models to try, in order of preference.
 * Each model has its own separate quota pool on the free tier,
 * so if one model's quota is exhausted, the next one may still work.
 */
const MODEL_FALLBACK_CHAIN = [
  'gemini-2.0-flash',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
]

/**
 * Checks if an error message indicates a quota/rate-limit issue.
 */
function isRateLimitError(message: string): boolean {
  return (
    message.includes('429') ||
    message.includes('Too Many Requests') ||
    message.includes('quota') ||
    message.includes('RESOURCE_EXHAUSTED')
  )
}

/**
 * Checks if the error is a hard quota exhaustion (limit: 0) vs a temporary rate limit.
 * Hard exhaustion means the daily/minute quota is fully gone — retrying the same model won't help.
 */
function isHardQuotaExhaustion(message: string): boolean {
  return message.includes('limit: 0')
}

/**
 * Extracts retry delay from a 429 error message.
 * Looks for "Please retry in Xs" pattern and returns milliseconds.
 */
function parseRetryDelay(errorMessage: string, fallbackMs: number): number {
  const match = errorMessage.match(/retry in ([\d.]+)s/i)
  if (match) {
    const seconds = parseFloat(match[1])
    if (!isNaN(seconds) && seconds > 0) {
      return Math.ceil((seconds + 2) * 1000)
    }
  }
  return fallbackMs
}

/**
 * Attempts to call a single model. Returns the result or throws on error.
 */
async function tryModel(
  modelName: string,
  systemPrompt: string,
  userInput: string,
): Promise<{ data: Record<string, unknown> | null; output: string; error?: boolean; message?: string }> {
  // gemini-2.0-flash supports tools + JSON response mode together.
  // Other models may not — for those, we skip tools and responseMimeType
  // and rely on the prompt to produce JSON output.
  const isPrimaryModel = modelName === 'gemini-2.0-flash'

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const modelConfig: any = {
    model: modelName,
    generationConfig: {
      temperature: 0.3,
      maxOutputTokens: 4096,
    },
  }

  if (isPrimaryModel) {
    modelConfig.generationConfig.responseMimeType = 'application/json'
    modelConfig.tools = [{ googleSearch: {} } as never]
  }

  const model = genAI.getGenerativeModel(modelConfig)

  const promptText = isPrimaryModel
    ? `${systemPrompt}\n\nCompany to analyze: ${userInput}`
    : `${systemPrompt}\n\nIMPORTANT: You MUST respond with ONLY a valid JSON object. No markdown, no code fences, no explanation — just raw JSON.\n\nCompany to analyze: ${userInput}`

  const result = await model.generateContent({
    contents: [
      {
        role: 'user',
        parts: [{ text: promptText }],
      },
    ],
  })

  const response = result.response
  const text = response.text()

  // Try to parse JSON from the response
  const jsonMatch = text.match(/\{[\s\S]*\}/)
  if (jsonMatch) {
    const parsed = JSON.parse(jsonMatch[0])
    return {
      data: parsed,
      output: JSON.stringify(parsed, null, 2),
    }
  }

  return {
    data: null,
    output: text,
    error: true,
    message: 'Response was not valid JSON',
  }
}

/**
 * Calls a Gemini agent with:
 *  1. Model fallback — tries multiple models if quota is exhausted on one
 *  2. Retry with backoff — retries on temporary rate limits (same model)
 */
export async function callAgent(
  systemPrompt: string,
  userInput: string,
  agentName: string,
): Promise<{ data: Record<string, unknown> | null; output: string; error?: boolean; message?: string }> {
  const errors: string[] = []

  for (const modelName of MODEL_FALLBACK_CHAIN) {
    // For each model, allow up to 2 retries for temporary rate limits
    const maxRetries = 1
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        console.log(`[${agentName}] Trying model: ${modelName} (attempt ${attempt + 1})`)
        const result = await tryModel(modelName, systemPrompt, userInput)

        if (result.error) {
          // JSON parse issue — not a rate limit, just return the error
          return { ...result, message: `${agentName}: ${result.message}` }
        }

        console.log(`[${agentName}] Success with model: ${modelName}`)
        return result
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error'

        if (isRateLimitError(message)) {
          if (isHardQuotaExhaustion(message)) {
            // Quota fully exhausted for this model — skip to next model immediately
            console.log(`[${agentName}] Quota exhausted for ${modelName}, trying next model...`)
            errors.push(`${modelName}: quota exhausted`)
            break // break retry loop, try next model
          }

          // Temporary rate limit — retry after delay (only if we have retries left)
          if (attempt < maxRetries) {
            const retryDelay = parseRetryDelay(message, 3000)
            console.log(
              `[${agentName}] Temporary rate limit on ${modelName}, retrying in ${(retryDelay / 1000).toFixed(1)}s...`
            )
            await delay(retryDelay)
            continue
          }

          // Max retries hit on this model, try next model
          console.log(`[${agentName}] Rate limit persists on ${modelName}, trying next model...`)
          errors.push(`${modelName}: rate limited`)
          break
        }

        // Non-rate-limit error — return immediately
        return {
          data: null,
          output: '',
          error: true,
          message: `${agentName}: ${message}`,
        }
      }
    }
  }

  // All models failed
  return {
    data: null,
    output: '',
    error: true,
    message: `${agentName}: All models quota exhausted (${errors.join(', ')}). Please wait a few minutes for quota to reset, or enable billing on your Google AI API key.`,
  }
}

// Agent system prompts
export const AGENT_PROMPTS = {
  profiler: `You are a company intelligence analyst. Given a company name, use Google Search to find: industry vertical, headquarters, key business units, top 3-5 known suppliers or partners, employee count range, and recent major announcements (last 6 months). Return ONLY valid JSON with this exact structure: { "industry": "string", "hq": "string", "businessUnits": ["string"], "suppliers": ["string"], "employeeRange": "string", "recentAnnouncements": ["string"] }`,

  news: `You are a news intelligence analyst. Given a company name, search for news from the last 30 days. Identify: sentiment (positive/negative/neutral), top 3 significant events, any risk signals (strikes, lawsuits, leadership exits, regulatory issues, PR crises). Return ONLY valid JSON with this exact structure: { "sentiment": "positive|negative|neutral", "overallScore": -10 to 10, "events": [{"title": "string", "type": "string", "severity": "low|medium|high", "date": "string"}], "riskSignals": ["string"] }`,

  financial: `You are a financial intelligence analyst. Given a company name, search for publicly available financial signals: recent funding rounds or losses, credit news, revenue trends, layoffs, cost cutting measures, or expansion investments. Return ONLY valid JSON with this exact structure: { "healthStatus": "stable|growing|declining|uncertain", "signals": [{"type": "string", "description": "string", "impact": "positive|negative"}], "summary": "string" }`,

  synthesizer: `You are an enterprise risk analyst. You will receive structured intelligence from 3 specialized agents about a company. Synthesize into a final risk assessment. Calculate riskScore (0-100, where 100 = maximum risk). Identify top 3 threats and top 2 opportunities. Write a 2-sentence executive summary. Give one clear recommendation. Return ONLY valid JSON with this exact structure: { "riskScore": number, "riskLevel": "LOW|MEDIUM|HIGH|CRITICAL", "summary": "string", "threats": [{"title": "string", "description": "string", "severity": "LOW|MEDIUM|HIGH"}], "opportunities": [{"title": "string", "description": "string"}], "recommendation": "string" }`,
}
