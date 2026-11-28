import { Subscription } from '../../models/Subscription.js';
import { Plan } from '../../models/Plan.js';

const DEFAULT_FREE_LIMITS = {
  maxSavedLocations: 1,
  maxAiMessagesPerDay: 15,
  detailedPdfReports: false,
  extendedHistoryDays: 7,
  householdProfilesLimit: 1,
  customAlerts: false,
};

export async function getUserEntitlements(userId) {
  const freePlan = await Plan.findOne({ slug: 'free' }).lean();
  const baseFree = {
    tier: 'FREE',
    planName: freePlan?.name || 'Free Plan',
    planSlug: 'free',
    status: 'active',
    subscriptionId: null,
    currentPeriodEnd: null,
    autoRenew: false,
    limits: freePlan?.limits || DEFAULT_FREE_LIMITS,
  };

  if (!userId) return baseFree;

  const now = new Date();
  const activeSub = await Subscription.findOne({
    userId,
    status: { $in: ['active', 'cancelled'] },
    currentPeriodEnd: { $gt: now },
  })
    .sort({ currentPeriodEnd: -1 })
    .populate('planId')
    .lean();

  if (!activeSub || !activeSub.planId) {
    return baseFree;
  }

  return {
    tier: activeSub.planId.tier || 'PLUS',
    planName: activeSub.planId.name,
    planSlug: activeSub.planId.slug,
    status: activeSub.status,
    subscriptionId: activeSub._id,
    billingInterval: activeSub.billingInterval,
    currentPeriodStart: activeSub.currentPeriodStart,
    currentPeriodEnd: activeSub.currentPeriodEnd,
    autoRenew: activeSub.autoRenew,
    cancelledAt: activeSub.cancelledAt,
    limits: {
      ...DEFAULT_FREE_LIMITS,
      ...(activeSub.planId.limits || {}),
    },
  };
}
