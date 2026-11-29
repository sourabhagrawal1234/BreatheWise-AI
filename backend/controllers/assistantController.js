import { Conversation } from '../models/Conversation.js';
import { Message } from '../models/Message.js';
import { FamilyPreference } from '../models/FamilyPreference.js';
import { SavedLocation } from '../models/SavedLocation.js';
import { AirQualityMeasurement } from '../models/AirQualityMeasurement.js';
import { UserProfile } from '../models/UserProfile.js';
import { asyncHandler, AppError } from '../utils/asyncHandler.js';
import { generateCopilotResponse } from '../services/ai/geminiService.js';
import { searchAirQuality } from '../services/airQuality/airQualityService.js';
import { getUserEntitlements } from '../services/subscription/entitlementService.js';

/**
 * Verifies the user's daily AI message quota. Throws 429 if the limit is reached.
 * @returns {{ entitlements, dailyLimit, todayCount }}
 */
async function checkDailyQuota(userId) {
  const entitlements = await getUserEntitlements(userId);
  const dailyLimit = entitlements.limits?.maxAiMessagesPerDay || 15;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const todayCount = await Message.countDocuments({
    userId,
    role: 'user',
    createdAt: { $gte: startOfDay },
  });
  if (todayCount >= dailyLimit) {
    throw new AppError(
      `Daily AI Copilot fair-use limit (${dailyLimit} messages/day on ${entitlements.planName}) reached.`,
      429,
      'AI_QUOTA_EXCEEDED'
    );
  }
  return { entitlements, dailyLimit, todayCount };
}

/**
 * Resolves the target city and latest air-quality measurement for the assistant context.
 * Priority: request params → conversation context → saved default location → profile city.
 * @returns {{ targetCity, targetStationId, latestMeasurement }}
 */
async function resolveLocationContext({ city, stationId, userId, conversation }) {
  const profile = await UserProfile.findOne({ userId }).lean();
  const defaultLoc = await SavedLocation.findOne({ userId, isDefault: true }).lean();
  const targetCity =
    city ||
    conversation?.locationContext?.city ||
    defaultLoc?.city ||
    profile?.preferredCity ||
    '';
  const targetStationId =
    stationId || conversation?.locationContext?.stationId || defaultLoc?.stationId || '';

  let latestMeasurement = null;
  if (targetStationId) {
    latestMeasurement = await AirQualityMeasurement.findOne({
      $or: [{ stationKey: targetStationId }, { sourceId: targetStationId }],
    })
      .sort({ measurementTime: -1 })
      .lean();
  }
  if (!latestMeasurement && targetCity) {
    const live = await searchAirQuality({ city: targetCity, refresh: false });
    latestMeasurement = live.items.find((i) => i.latestMeasurement)?.latestMeasurement || null;
  }
  return { targetCity, targetStationId, latestMeasurement, profile };
}

/**
 * Saves the user message, calls the Gemini copilot, persists the assistant reply,
 * and updates the conversation's lastMessageAt timestamp.
 * @returns {{ userMsgDoc, assistantMsgDoc }}
 */
async function persistAssistantExchange({
  conversation,
  userId,
  message,
  targetCity,
  latestMeasurement,
  familyPref,
  profile,
  history,
}) {
  const userMsgDoc = await Message.create({
    conversationId: conversation._id,
    userId,
    role: 'user',
    content: message,
  });

  const aiResult = await generateCopilotResponse({
    userMessage: message,
    locationLabel: targetCity || latestMeasurement?.city || '',
    measurement: latestMeasurement,
    familyPref,
    userProfile: profile,
    historyMessages: history,
  });

  const assistantMsgDoc = await Message.create({
    conversationId: conversation._id,
    userId,
    role: 'assistant',
    content: aiResult.summary,
    structuredOutput: aiResult,
    aiMeta: {
      model: aiResult.modelUsed || 'deterministic-fallback',
      fallbackUsed: Boolean(aiResult.fallbackUsed),
      dataFreshness: latestMeasurement?.freshness || 'Unavailable',
    },
  });

  conversation.lastMessageAt = new Date();
  await conversation.save();
  return { userMsgDoc, assistantMsgDoc };
}

export const chatWithAssistant = asyncHandler(async (req, res) => {
  const { conversationId, message, city, stationId } = req.body;
  const userId = req.user._id;

  const { entitlements, dailyLimit, todayCount } = await checkDailyQuota(userId);

  let conversation = null;
  if (conversationId) {
    conversation = await Conversation.findOne({ _id: conversationId, userId });
    if (!conversation) {
      throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
    }
  }

  const { targetCity, targetStationId, latestMeasurement, profile } =
    await resolveLocationContext({ city, stationId, userId, conversation });

  if (!conversation) {
    conversation = await Conversation.create({
      userId,
      title: message.slice(0, 80),
      locationContext: {
        city: targetCity,
        stationId: latestMeasurement?.stationKey || targetStationId || '',
        provider: latestMeasurement?.provider || '',
      },
    });
  }

  const history = await Message.find({ conversationId: conversation._id })
    .sort({ createdAt: 1 })
    .limit(10)
    .lean();
  const familyPref = await FamilyPreference.findOne({ userId }).lean();

  const { userMsgDoc, assistantMsgDoc } = await persistAssistantExchange({
    conversation,
    userId,
    message,
    targetCity,
    latestMeasurement,
    familyPref,
    profile,
    history,
  });

  res.json({
    success: true,
    data: {
      conversation,
      userMessage: userMsgDoc,
      assistantMessage: assistantMsgDoc,
      quota: { usedToday: todayCount + 1, dailyLimit, planName: entitlements.planName },
    },
  });
});

export const listConversations = asyncHandler(async (req, res) => {
  const conversations = await Conversation.find({ userId: req.user._id })
    .sort({ lastMessageAt: -1 })
    .limit(50)
    .lean();
  res.json({ success: true, data: { conversations } });
});

export const getConversationMessages = asyncHandler(async (req, res) => {
  const conversation = await Conversation.findOne({
    _id: req.params.id,
    userId: req.user._id,
  }).lean();
  if (!conversation) {
    throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
  }
  const messages = await Message.find({
    conversationId: conversation._id,
    userId: req.user._id,
  })
    .sort({ createdAt: 1 })
    .lean();

  res.json({ success: true, data: { conversation, messages } });
});

export const deleteConversation = asyncHandler(async (req, res) => {
  const deleted = await Conversation.findOneAndDelete({
    _id: req.params.id,
    userId: req.user._id,
  });
  if (!deleted) {
    throw new AppError('Conversation not found', 404, 'CONVERSATION_NOT_FOUND');
  }
  await Message.deleteMany({ conversationId: deleted._id, userId: req.user._id });
  res.json({ success: true, message: 'Conversation deleted successfully' });
});
