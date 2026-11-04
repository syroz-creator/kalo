import { apiUrl } from './serverConnection';
import { UserFacingError } from '../utils/userFacingError';
import type { MealAnalysisResult } from '../types';

const consentKey = 'kalo-openai-meal-consent-v1';

export function hasSharedMealConsent() {
  try { return localStorage.getItem(consentKey) === 'yes'; }
  catch { return false; }
}

export function saveSharedMealConsent(allowed: boolean) {
  try {
    if (allowed) localStorage.setItem(consentKey, 'yes');
    else localStorage.removeItem(consentKey);
  } catch { throw new UserFacingError('Your preference could not be saved. Check device storage and try again.'); }
}

export async function analyzeSharedMeal(input: { image: { mimeType: string; data: string }; portionDetails?: string } | { description: string }, language: 'en' | 'ar' | 'he', signal: AbortSignal): Promise<MealAnalysisResult> {
  if (!hasSharedMealConsent()) throw new UserFacingError('Allow meal processing before requesting an estimate.');
  let response: Response;
  try {
    response = await fetch(apiUrl('/api/meals/analyze'), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
      body: JSON.stringify({ ...input, language, consent: true, adult: true }),
    });
  } catch (error) {
    signal.throwIfAborted();
    throw new UserFacingError('Cannot connect to Kalo. Check your internet connection and try again.');
  }
  signal.throwIfAborted();
  let body: any;
  try { body = await response.json(); }
  catch { throw new UserFacingError('Meal estimates are unavailable right now. Please try again later or log manually.'); }
  if (!response.ok || body?.success !== true) {
    if (body?.code === 'credits') throw new UserFacingError('Shared scans are out of credit. Please log manually for now.');
    if (response.status === 429) {
      if (body?.code === 'total') throw new UserFacingError('The shared testing allowance has been used up. Please log manually for now.');
      if (body?.code === 'daily') throw new UserFacingError('This network has reached its daily scan limit. Try again tomorrow or log manually.');
      throw new UserFacingError('Meal estimates are busy right now. Wait a moment and try again.');
    }
    if (response.status === 422) throw new UserFacingError('No food was identified. Try a clear photo or describe the foods and portions in your meal.');
    if (response.status === 400 || response.status === 413) throw new UserFacingError('We could not read this meal. Try another photo or a shorter description.');
    if (response.status === 504) throw new UserFacingError('Your meal estimate took too long. Please try again, or log your meal manually.');
    throw new UserFacingError('Meal estimates are unavailable right now. Please try again later or log manually.');
  }
  if (!body.result || typeof body.result.dishName !== 'string' || !Array.isArray(body.result.items)
    || !['totalCalories', 'totalProtein', 'totalCarbs', 'totalFat'].every(field => typeof body.result[field] === 'number' && Number.isFinite(body.result[field]) && body.result[field] >= 0)
    || (!body.result.items.length && !(body.result.waterMl > 0))) {
    throw new UserFacingError('We could not read the meal estimate. Please try again.');
  }
  return body.result;
}
