import type { ActivityCategory, LangCode, PackingCategory } from '../types/models';
import {
  computeBudgetBreakdown,
  estimateBudgetTarget,
  generateOfflineItinerary,
  type GeneratedActivity,
  type GeneratedPlan,
  type TravelStyle,
} from './offlineGenerator';
import {
  estimateOriginTravelOffline,
  type OriginTravelEstimate,
  type TravelTransportMode,
} from './originTravelEstimator';

export type PlanSource = 'gemini' | 'groq' | 'offline';

export interface SmartPlanResult {
  plan: GeneratedPlan;
  source: PlanSource;
}

interface ApiGeneratePlanResponse {
  plan?: {
    tripName: string;
    originTravel?: {
      origin: string;
      mode: TravelTransportMode;
      tollCost: number;
      fuelCost: number;
      ticketCost: number;
      totalCost: number;
      distanceKm?: number;
      summary: string;
    };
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

function attachOfflineOriginTravel(
  basePlan: GeneratedPlan,
  origin: string,
  travelers: number,
  transportMode: TravelTransportMode,
  lang: LangCode
): GeneratedPlan {
  if (origin.length < 2) return basePlan;
  const est = estimateOriginTravelOffline(origin, basePlan.destination, travelers, transportMode, lang);
  if (!est) return basePlan;
  return {
    ...basePlan,
    originTravel: est,
    budgetBreakdown: computeBudgetBreakdown(
      basePlan.activities,
      basePlan.daysCount,
      basePlan.travelers,
      basePlan.style,
      est.totalCost
    ),
    budgetTarget: estimateBudgetTarget(
      basePlan.activities,
      basePlan.daysCount,
      basePlan.style,
      basePlan.travelers,
      est.totalCost
    ),
  };
}

/**
 * Generates an itinerary using TripFlow's 3-tier failover:
 *   Tier 1: Gemini 3.5 Flash Lite (with Google Search Grounding when available)
 *   Tier 2: Groq (openai/gpt-oss-20b / qwen3.8-27b)
 *   Tier 3: Local offlineGenerator (always succeeds, even without signal)
 */
export async function generateSmartItinerary(params: {
  destination: string;
  origin?: string;
  transportMode?: TravelTransportMode;
  days: number;
  travelers: number;
  style: TravelStyle;
  lang: LangCode;
  variationSeed?: number;
}): Promise<SmartPlanResult> {
  const {
    destination,
    origin = '',
    transportMode = 'car',
    days,
    travelers,
    style,
    lang,
    variationSeed = 0,
  } = params;
  const cleanDest = destination.trim() || 'Bali';
  const cleanOrigin = origin.trim();
  const safeDays = Math.min(14, Math.max(1, Math.round(days) || 3));
  const safeTravelers = Math.min(20, Math.max(1, Math.round(travelers) || 2));

  // Instant offline fallback
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const base = generateOfflineItinerary(cleanDest, safeDays, safeTravelers, style, variationSeed);
    return {
      plan: attachOfflineOriginTravel(base, cleanOrigin, safeTravelers, transportMode, lang),
      source: 'offline',
    };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 20000);

  try {
    const res = await fetch('/api/generate-plan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        destination: cleanDest,
        origin: cleanOrigin || undefined,
        transportMode,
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
        const provider: PlanSource = data.provider === 'groq' ? 'groq' : 'gemini';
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

        let originTravel: OriginTravelEstimate | undefined;
        if (cleanOrigin.length >= 2) {
          if (data.plan.originTravel) {
            originTravel = {
              ...data.plan.originTravel,
              source: provider,
            };
          } else {
            originTravel =
              estimateOriginTravelOffline(
                cleanOrigin,
                cleanDest,
                safeTravelers,
                transportMode,
                lang
              ) ?? undefined;
          }
        }

        const originTravelCost = originTravel?.totalCost ?? 0;

        const plan: GeneratedPlan = {
          tripName: data.plan.tripName || offlineBase.tripName,
          destination: cleanDest,
          daysCount: safeDays,
          travelers: safeTravelers,
          style,
          activities,
          packingItems,
          originTravel,
          budgetBreakdown: computeBudgetBreakdown(
            activities,
            safeDays,
            safeTravelers,
            style,
            originTravelCost
          ),
          budgetTarget: estimateBudgetTarget(
            activities,
            safeDays,
            style,
            safeTravelers,
            originTravelCost
          ),
        };

        return {
          plan,
          source: provider,
        };
      }
    }
  } catch {
    // silently fall back to offline generator
  } finally {
    window.clearTimeout(timer);
  }

  const fallbackBase = generateOfflineItinerary(
    cleanDest,
    safeDays,
    safeTravelers,
    style,
    variationSeed
  );
  return {
    plan: attachOfflineOriginTravel(fallbackBase, cleanOrigin, safeTravelers, transportMode, lang),
    source: 'offline',
  };
}
