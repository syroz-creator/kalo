import { ThinkingLevel, type GoogleGenAI } from '@google/genai';
import { getMealDescription, normalizeMealAnalysis } from '../utils/mealAnalysis';
import { withRequestDeadline } from './requestDeadline';
import { UserFacingError } from '../utils/userFacingError';
import { responseJsonSchema, photoPrompt, descriptionPrompt } from '../utils/mealPrompt';

export const mealAttemptTimeoutMs = 12000;

export function createMealAnalyzer(ai: GoogleGenAI, configuredModel?: string) {
  let model = configuredModel?.trim() || 'gemini-3.5-flash-lite';
  const resolveFallback = async (signal?: AbortSignal) => {
    const available = new Set<string>();
    await withRequestDeadline(async lookupSignal => {
      for await (const entry of await ai.models.list({ config: { pageSize: 100, abortSignal: lookupSignal } })) {
        lookupSignal.throwIfAborted();
        if (entry.supportedActions?.includes('generateContent') && entry.name) available.add(entry.name.replace(/^models\//, ''));
      }
    }, 5000, signal);
    const selected = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.8-flash']
      .find(name => name !== model && available.has(name));
    return selected;
  };

  return async (image: { mimeType: string; data: string } | undefined, userNotes?: string, signal?: AbortSignal, outputLanguage: 'en' | 'ar' | 'he' = 'en') => {
    signal?.throwIfAborted();
    const description = image ? userNotes : getMealDescription(userNotes ?? '');
    const generate = (name: string) => withRequestDeadline(requestSignal => ai.models.generateContent({
      model: name,
      contents: [{ role: 'user', parts: [
        ...(image ? [{ inlineData: image }] : []),
        { text: image ? photoPrompt : descriptionPrompt },
        ...(description ? [{ text: `User's description of the meal: ${description}` }] : []),
      ] }],
      config: {
        systemInstruction: `Write food names, readable portions, notes, and reference tips in ${outputLanguage === 'ar' ? 'natural conversational Palestinian Arabic (not formal Modern Standard Arabic)' : outputLanguage === 'he' ? 'Hebrew' : 'English'}. Keep brand names unchanged, JSON field names and portionUnit enum values in English, and nutrition values numeric.`,
        responseMimeType: 'application/json', responseJsonSchema, temperature: 0.2, maxOutputTokens: 8192,
        thinkingConfig: ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.6-flash'].includes(name)
          ? { thinkingLevel: ThinkingLevel.MINIMAL }
          : name === 'gemini-3.8-flash' ? { thinkingLevel: ThinkingLevel.LOW }
          : ['gemini-2.5-flash', 'gemini-2.5-flash-lite'].includes(name) ? { thinkingBudget: 0 } : undefined,
        abortSignal: requestSignal,
      },
    }), mealAttemptTimeoutMs, signal);

    let response;
    try { response = await generate(model); }
    catch (error) {
      signal?.throwIfAborted();
      const status = typeof error === 'object' && error !== null && 'status' in error ? error.status : undefined;
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      if ((!timedOut && ![404, 408, 500, 502, 503, 504].includes(Number(status))) || configuredModel?.trim()) throw error;
      const fallbackModel = await resolveFallback(signal);
      signal?.throwIfAborted();
      if (!fallbackModel) throw error;
      response = await generate(fallbackModel);
      signal?.throwIfAborted();
      model = fallbackModel;
    }

    signal?.throwIfAborted();
    const text = response.text?.trim();
    if (!text) throw new UserFacingError('No meal estimate came back. Please try again.');
    let parsed: unknown;
    try { parsed = JSON.parse(text); }
    catch { throw new UserFacingError('We could not read the meal estimate. Please try again.'); }
    return normalizeMealAnalysis(parsed);
  };
}
