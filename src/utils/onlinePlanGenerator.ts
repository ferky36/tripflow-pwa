import type { ActivityCategory, LangCode, PackingCategory } from '../types/models';
import {
  computeBudgetBreakdown,
  estimateBudgetTarget,
  generateOfflineItinerary,
  type GeneratedActivity,
  type GeneratedPlan,
  type TravelStyle,
} from './offlineGenerator';

export type PlanSource = 'gemini' | 'groq' | 'offline';

export interface SmartPlanResult {
  plan: GeneratedPlan;
  source: PlanSource;
}

interface ApiGeneratePlanResponse {
  plan?: {
    tripName: string;
    activities: Array<{
      dayNumber: number;
      sortOrder: number;
      time: string;
      title: string;
      category: ActivityCategory;
      location: string;
      lat?: number;
      lng?: number;
      estimatedCost: number;
      notes: string;
    }>;
    packingItems: Array<{ text: string; category: PackingCategory }>;
  } | null;
  provider?: 'gemini' | 'groq' | 'none';
}

/**
 * Generates an itinerary using TripFlow's 3-tier failover:
 *   Tier 1: Gemini 3.5 Flash Lite (with Google Search Grounding when available)
 *   Tier 2: Groq (openai/gpt-oss-20b / qwen3.8-27b)
 *   Tier 3: Local offlineGenerator (always succeeds, even without signal)
 */
export async function generateSmartItinerary(params: {
  destination: string;
  days: number;
  travelers: number;
  style: TravelStyle;
  lang: LangCode;
  variationSeed?: number;
}): Promise<SmartPlanResult> {
  const { destination, days, travelers, style, lang, variationSeed = 0 } = params;
  const cleanDest = destination.trim() || 'Bali';
  const safeDays = Math.min(14, Math.max(1, Math.round(days) || 3));
  const safeTravelers = Math.min(20, Math.max(1, Math.round(travelers) || 2));

  // Instant offline fallback
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      plan: generateOfflineItinerary(cleanDest, safeDays, safeTravelers, style, variationSeed),
      source: 'offline',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 18000);

  try {
    const res = await fetch('/api/generate-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        destination: cleanDest,
        days: safeDays,
        travelers: safeTravelers,
        style,
        lang,
        variationSeed,
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as ApiGeneratePlanResponse;
      if (data.plan && Array.isArray(data.plan.activities) && data.plan.activities.length > 0) {
        const activities: GeneratedActivity[] = data.plan.activities.map((a, idx) => ({
          dayNumber: a.dayNumber,
          sortOrder: typeof a.sortOrder === 'number' ? a.sortOrder : idx,
          time: a.time,
          title: a.title,
          category: a.category,
          location: a.location,
          lat: a.lat,
          lng: a.lng,
          estimatedCost: a.estimatedCost,
          notes: a.notes,
        }));

        const offlineBase = generateOfflineItinerary(
          cleanDest,
          safeDays,
          safeTravelers,
          style,
          variationSeed
        );

        const packingItems =
          data.plan.packingItems && data.plan.packingItems.length > 0
            ? data.plan.packingItems
            : offlineBase.packingItems;

        const plan: GeneratedPlan = {
          tripName: data.plan.tripName || offlineBase.tripName,
          destination: cleanDest,
          daysCount: safeDays,
          travelers: safeTravelers,
          style,
          activities,
          packingItems,
          budgetBreakdown: computeBudgetBreakdown(activities, safeDays, safeTravelers, style),
          budgetTarget: estimateBudgetTarget(activities, safeDays, style, safeTravelers),
        };

        return {
          plan,
          source: data.provider === 'groq' ? 'groq' : 'gemini',
        };
      }
    }
  } catch {
    // silently fall back to offline generator
  } finally {
    window.clearTimeout(timer);
  }

  return {
    plan: generateOfflineItinerary(cleanDest, safeDays, safeTravelers, style, variationSeed),
    source: 'offline',
  };
}
