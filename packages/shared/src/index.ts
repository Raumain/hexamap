// Surface publique du domaine partagé : seuls les symboles consommés par les applications,
// les paquets et les scripts sont exposés. Les autres modules restent accessibles par
// leur sous-chemin explicite (`@hexamap/shared/<module>`).

export { PASSWORD_MIN_LENGTH } from './account';
export type {
  AchievementFamily,
  AchievementMetrics,
} from './achievements';
export {
  ACHIEVEMENT_FAMILIES,
  ACHIEVEMENT_FAMILY_LABELS,
  ACHIEVEMENT_METRICS,
  ACHIEVEMENT_PAYOUT_TOTAL,
  ACHIEVEMENTS,
  achievementProgress,
  achievementsByFamily,
  countAcceptedFriends,
  newlyEarned,
} from './achievements';
export type {
  AnalyticsData,
  AnalyticsEvent,
} from './analytics';
export {
  ANALYTICS_EVENTS,
  ANALYTICS_HOSTS,
  analyticsPayload,
  isAnalyticsEvent,
  isAnalyticsHost,
  isAtlasShareAnalyticsKind,
} from './analytics';

export {
  CRAFT_BONUS_RATIO,
  CRAFT_THRESHOLD,
  CRAFT_TRANSITIONS,
  craftedScore,
  craftGroupKey,
  isCraftableCategory,
  isCraftableRarity,
  nextCraftRarity,
} from './atelier';
export type {
  AtlasCommune,
  AtlasDepartementDetail,
  AtlasSummary,
  AtlasSummaryDepartement,
  AtlasSummaryRegion,
} from './atlas';
export { ATLAS_VIEWBOX } from './atlas';
export type {
  AtlasShare,
  AtlasShareKind,
  AtlasShareRegion,
  ShareCounts,
} from './atlas-share';
export {
  ATLAS_SHARE_KINDS,
  coverageRatio,
  formatShareCount,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_MIME,
  SHARE_IMAGE_WIDTH,
  SHARE_KIND_LABELS,
  shareDescription,
  shareFileName,
  shareInvitation,
} from './atlas-share';

export {
  AUCTION_DEFAULT_ANTISNIPE_SECONDS,
  AUCTION_DEFAULT_MAX_ACTIVE,
  AUCTION_DEFAULT_MAX_DURATION_HOURS,
  AUCTION_DEFAULT_MIN_DURATION_HOURS,
  auctionStatusLabel,
  nextMinimumBid,
  shouldExtendAuction,
  validateAuctionDuration,
} from './auction';
export type {
  PalmaresBadgeKey,
  PalmaresPeriodKind,
} from './badges';
export {
  badgePeriodLabel,
  PALMARES_BADGE_KEYS,
  PALMARES_BADGE_LABELS,
  PALMARES_PERIOD_KINDS,
} from './badges';
export type { CardShareFacts } from './card-share';
export {
  CARD_SHARE_HEIGHT,
  CARD_SHARE_MIME,
  CARD_SHARE_WIDTH,
  cardShareDescription,
  cardShareFileName,
  cardShareInvitation,
} from './card-share';
export type {
  ChargeBalance,
  ChargeRules,
} from './charges';
export {
  chargesAt,
  regenerateCharges,
} from './charges';
export type {
  ChroniqueFait,
  ChroniqueRefType,
} from './chronique';
export {
  CHRONIQUE_LICENCE,
  chroniqueCredit,
  cleanChroniqueExtract,
  extractChroniqueFaits,
  parseChroniqueFaits,
  truncateChroniqueResume,
  wikidataCredit,
} from './chronique';
export type {
  CircleLeaderboardEntry,
  CircleLeaderboardView,
  CircleMemberState,
  CircleMyView,
  CircleRarityCounts,
  CircleRewardView,
  CircleState,
  CircleTierId,
} from './circles';
export {
  CIRCLE_CODE_ALPHABET,
  CIRCLE_CODE_LENGTH,
  CIRCLE_EMBLEM_MAX_LENGTH,
  CIRCLE_EMBLEM_MIN_LENGTH,
  CIRCLE_MAX_MEMBERS,
  CIRCLE_NAME_MAX_LENGTH,
  CIRCLE_NAME_MIN_LENGTH,
  CIRCLE_WEEKLY_REWARD_ECUS,
  CIRCLE_WEEKLY_TARGET,
  CIRCLE_WEEKLY_TIERS,
  CIRCLES_ENABLED,
  circleTierReached,
  circleTiersReachedCount,
  generateCircleCode,
  isCircleTierId,
  validateCircleEmblem,
  validateCircleName,
  weekStartParis,
} from './circles';

export { isClientRoute } from './client-routes';

export type {
  CollectionCardLike,
  CollectionFilters,
  CollectionSearchWire,
} from './collection-search';
export {
  COLLECTION_CATEGORIES,
  collectionCardMatches,
  EMPTY_COLLECTION_FILTERS,
  filterCollectionCards,
  normalizeSearchText,
  parseCollectionSearch,
  parseCollectionWire,
  serializeCollectionSearch,
} from './collection-search';

export { resolveCommuneCode } from './commune-code';
export type {
  CompletionRewardClaimed,
  CompletionRewardEligible,
  CompletionRewardKind,
  CompletionRewardsClaimResult,
  CompletionRewardsView,
  CompletionRewardTier,
} from './completion-rewards';
export {
  COMPLETION_REWARD_KINDS,
  COMPLETION_REWARD_TIERS,
  completionHighestReachedTier,
  completionLedgerReason,
  completionNextTier,
  completionRewardCode,
  completionRewardCodeParts,
  completionRewardNotificationRef,
  completionTierReached,
  completionTierTarget,
} from './completion-rewards';
export type { DictionaryCategory } from './dictionary';
export {
  buildRarityRows,
  DICTIONARY_CATEGORIES,
} from './dictionary';
export type { DisplayCategory } from './display-category';
export {
  isMonument,
  MONUMENT_CATEGORY,
} from './display-category';
export type { ExemplaireEntry } from './exemplaires';
export { groupExemplaires } from './exemplaires';
export type {
  FeedbackScreenshotMime,
  FeedbackType,
} from './feedback';
export {
  FEEDBACK_MESSAGE_MAX,
  FEEDBACK_MESSAGE_MIN,
  FEEDBACK_RATE_LIMIT_PER_HOUR,
  FEEDBACK_SCREENSHOT_MAX_BYTES,
  FEEDBACK_SCREENSHOT_MIMES,
  FEEDBACK_TYPES,
  sanitizeFeedbackPage,
} from './feedback';
export {
  COMMUNE_INSEE_CODE,
  COMMUNE_PAGE_RARITIES,
  communePagePath,
  FRANCE_COMMUNE_COUNT_LABEL,
  isCommunePage,
} from './geo';

export type {
  GeoChallengeQuestion,
  GeoCommunePoolEntry,
  GeoQuestionAnswer,
  GeoQuestionPublic,
} from './geo-challenges';
export {
  checkAnswers,
  createQuestionSet,
  dailyReward,
  hashGeoSeed,
  toGeoQuestionPublic,
  validateAnswers,
} from './geo-challenges';
export type {
  MeltCandidate,
  MeltRarityState,
  MeltResult,
  MeltState,
} from './melt';
export {
  eligibleCounts,
  isMeltRarity,
  MELT_DAILY_CAP_DEFAULT,
  MELT_RARITIES,
  MELT_SIZE,
  meltGroupKey,
  selectMeltCards,
} from './melt';
export type {
  MonumentAvailability,
  PatrimoineFragmentSource,
} from './monuments';
export {
  fragmentsAfterDraw,
  isMonumentAvailable,
  MONUMENTS_DRAW_FRAGMENTS_DEFAULT,
  PATRIMOINE_FRAGMENT_SOURCES,
} from './monuments';
export type {
  NotificationFamily,
  NotificationKind,
} from './notifications';
export {
  isNotificationFamily,
  isNotificationKind,
  NOTIFICATION_FAMILIES,
  NOTIFICATION_FAMILY,
  NOTIFICATION_KINDS,
  NOTIFICATION_RETENTION_MS,
  notificationDedupeKey,
} from './notifications';
export type {
  PackDefinition,
  PackKey,
} from './packs';
export {
  ecusPerEuro,
  PACK_KEYS,
  PACKS,
  packByKey,
} from './packs';
export type { IsoWeek } from './palmares';
export {
  addWeeks,
  compositionEligible,
  currentWeekLabel,
  isoWeekLabel,
  isoWeekOf,
  isoWeekRange,
  PALMARES_LIMIT_DEFAULT,
  PALMARES_LIMIT_MAX,
  weekLabelAt,
} from './palmares';
export type { PalmaresArchiveKind } from './palmares-archive';
export {
  isPalmaresDayLabel,
  isPalmaresWeekLabel,
  PALMARES_ARCHIVE_LIMIT,
  PALMARES_ARCHIVES_PATH,
  palmaresArchiveDescription,
  palmaresArchiveKind,
  palmaresArchivePath,
  palmaresArchiveTitle,
  palmaresDayTitle,
  palmaresWeekTitle,
} from './palmares-archive';
export type {
  PalmaresTheme,
  PalmaresThemeConstraint,
  PalmaresThemeCounts,
  PalmaresThemeSlot,
} from './palmares-theme';
export {
  buildPalmaresTheme,
  countPalmaresThemeInitials,
  isPalmaresThemeSlot,
  PALMARES_THEME_SLOTS,
  PALMARES_THEME_THRESHOLDS,
  palmaresThemeConstraintMatches,
  palmaresThemeInitialOfName,
  palmaresThemeSlotOf,
  parsePalmaresTheme,
  qualifiesForPalmaresTheme,
} from './palmares-theme';
export type {
  CheckoutInput,
  CheckoutSession,
  PaymentEvent,
  PaymentProvider,
  PurchaseCompletedEvent,
  PurchaseRefundedEvent,
} from './payments';
export {
  ShopDisabledError,
  ShopProviderError,
  WebhookSignatureError,
} from './payments';

export {
  POSTAL_CODE_PATTERN,
  principalPostalCode,
} from './postal';

export {
  normalizePseudo,
  PSEUDO_MAX_LENGTH,
  PSEUDO_MIN_LENGTH,
  pseudoErrorMessage,
  validatePseudo,
} from './pseudo';
export type {
  PushNotificationMessage,
  PushSupport,
} from './push';
export {
  classifyPushEndpoint,
  isIpLiteral,
  isPrivateAddress,
  isQuietHour,
  PUSH_DEFAULT_QUIET_END,
  PUSH_DEFAULT_QUIET_START,
  PUSH_ENDPOINT_MESSAGES,
  PUSH_HTTP_METHODS,
  PUSH_NOTIFICATION,
  pushDecision,
  pushNotificationMessage,
  pushSupport,
  utcDay,
} from './push';
export type { DailyQuestKey } from './quests';
export {
  DAILY_QUEST_KEYS,
  DAILY_QUESTS,
  dailyQuestAgeAvailable,
  dailyQuestAvailable,
  dailyQuestDefinition,
  dailyQuestTarget,
  isDailyQuestKey,
  parisDayDifference,
  parisDayKey,
  STREAK_MILESTONE_DAY,
  streakAfter,
} from './quests';
export type {
  Category,
  Rarity,
} from './rarity';

export {
  CARD_RARITIES,
  CATEGORY,
  CATEGORY_WEIGHTS,
  communeRarity,
  EDITION_SCORE,
  RARITY,
  RARITY_ACCENT_HEX,
  RARITY_LABELS,
  RARITY_WEIGHTS,
  rarityShares,
  rueRarity,
  TREASURE_RARITIES,
  TWIN_RARITIES,
} from './rarity';
export {
  COMMUNE_RARITY_BOUNDS,
  COMMUNE_SCORE_EXAMPLES,
  RUE_RARITY_BOUNDS,
  RUE_SCORE_EXAMPLES,
} from './rarity-examples';

export {
  FRENCH_REGION_CODES,
  isFrenchRegionCode,
} from './reference-codes';
export {
  canRewardReferral,
  isReferralCode,
  normalizeReferralCode,
  REFERRAL_CODE_ALPHABET,
  REFERRAL_CODE_LENGTH,
  referralCodeFromBytes,
  referralLink,
  referralMonthKey,
  referralMonthStart,
} from './referral';

export type {
  ReferralMilestone,
  ReferralMilestoneState,
  ReferralMilestonesView,
} from './referral-milestones';
export {
  isReferralMilestone,
  REFERRAL_MILESTONE_DEFINITIONS,
  REFERRAL_MILESTONES,
  referralMilestoneLedgerReason,
  referralMilestoneNotificationRef,
} from './referral-milestones';
export type {
  RenovationBackfillAmbiguousReason,
  RenovationBackfillCard,
  RenovationBackfillReference,
  RenovationBackfillVerdict,
} from './renovation-backfill';
export { evaluateRenovationBackfill } from './renovation-backfill';
export type { ScoreBaseMatch } from './renovation-bases';
export { scoreBaseMatch } from './renovation-bases';

export {
  LEGACY_SCRATCH_SOUND_KEY,
  parseStoredBoolean,
  REVEAL_ANIMATION_BASE_CLASS,
  REVEAL_ANIMATION_CLASS,
  REVEAL_AUDIO_TONE,
  REVEAL_DURATION_MS,
  REVEAL_SOUND_STORAGE_KEY,
  resolveSoundPreference,
  revealAnimationClass,
  revealAudioTone,
  SOUND_PREFERENCE_KEY,
  shouldPlayRevealSound,
} from './reveal';

export type { TableauScores } from './scoring';
export {
  alignmentMultiplier,
  communeScore,
  departementPopulationBonus,
  editionScore,
  renovationBonus,
  rueScore,
  tableauScore,
} from './scoring';
export type {
  GeoStats,
  SeoBodyModel,
} from './seo-body';
export {
  communeSeoBody,
  departementSeoBody,
  GEO_STATS_TITLE,
  geoStatsSentence,
  palmaresArchiveSeoBody,
  palmaresArchivesIndexSeoBody,
  playerShowcaseSeoBody,
  rarityDistributionItems,
  regionSeoBody,
  regionsIndexSeoBody,
  renderSeoBody,
  shareCardSeoBody,
  staticSeoBody,
} from './seo-body';
export type { SeoPageMeta } from './seo-meta';
export {
  BRAND_DESCRIPTION,
  BRAND_TITLE,
  cardOgImagePath,
  communePageMeta,
  communeUnavailableMeta,
  DEFAULT_OG_IMAGE_PATH,
  departementOgImagePath,
  palmaresArchiveUnavailableMeta,
  playerShowcaseMeta,
  playerUnavailableMeta,
  regionOgImagePath,
  SEO_PAGES,
  SHARE_CARD_PAGE_PATH,
  SHARE_CARD_PATH_PREFIX,
  SITE_NAME,
  seoPageForPath,
  shareCardMeta,
  shareCardUnavailableMeta,
  sitemapPaths,
} from './seo-meta';
export type {
  CommuneOdonymeRef,
  TableauAlignment,
  TableauGeography,
  TableauSlot,
} from './tableau';
export {
  evaluateTableau,
  evaluateTableauAlignment,
  hasConstrainingSelection,
  isTableauCategory,
  rankCardsByCompatibility,
  requiresTableauWarning,
  rueExistsInCommune,
  slotMatchesCategory,
  TABLEAU_CANDIDATE_LINKS,
  TABLEAU_LINK_KEYS,
  TABLEAU_LINK_LABELS,
  TABLEAU_LINK_SLOTS,
  TABLEAU_SLOT_LABELS,
  TABLEAU_SLOTS,
} from './tableau';
export type { SignatureCard } from './tableau-signature';
export { tableauSignature } from './tableau-signature';

export { DAY_MS } from './time';
export type { TradeStatus } from './trade';
export {
  assertTradeStatus,
  canTransitionTrade,
  isOpenTrade,
  isTradeStatus,
  TRADE_OFFER_TTL_MS,
  TRADE_STATUSES,
  tradeExpiresAt,
} from './trade';

export {
  SCRATCH_COVERAGE_STRIDE,
  SCRATCH_MIN_ALPHA,
  SCRATCH_REVEAL_THRESHOLD,
  scratchAudioTone,
  scratchBrushRadius,
  scratchDebrisCount,
  scratchStampAlpha,
  scratchStampSpacing,
} from './ui';
export type {
  WelcomeClaimResult,
  WelcomeState,
} from './welcome';
export {
  WELCOME_DEFAULT_BONUS_CHARGES,
  WELCOME_DEFAULT_ECUS,
  WELCOME_DISABLED_STATE,
  welcomeLedgerReason,
} from './welcome';
export type {
  WishlistCategory,
  WishlistEntry,
  WishlistMatch,
  WishlistView,
} from './wishlist';
export {
  isWishlistCategory,
  WISHLIST_DEFAULT_MAX,
} from './wishlist';
