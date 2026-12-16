import type { Generated } from 'kysely';

export type Rarity = 'COMMUNE' | 'INHABITUELLE' | 'RARE' | 'EPIQUE' | 'LEGENDAIRE' | 'MYTHIQUE';

export type CardCategory = 'REGION' | 'DEPARTEMENT' | 'COMMUNE' | 'RUE' | 'MONUMENT';
export type TicketStatus = 'ACTIVE' | 'EXHAUSTED' | 'EXPIRED';
export type MarketStatus = 'OPEN' | 'SOLD' | 'CANCELLED';
export type CardSource = 'TICKET' | 'MARKET' | 'REWARD' | 'CRAFT' | 'BASE';

/**
 * L'origine du score d'une carte possédée — orthogonal à `CardSource`.
 * `UNKNOWN` n'existe que pour les lignes historiques dont l'origine est
 * indémontrable ; aucune route ne l'écrit à l'insertion.
 */
export type CardKind = 'BASE' | 'RENOVATED' | 'CRAFT' | 'UNKNOWN';

/** Les trois niveaux porteurs d'une chronique de lieu (`0028_chroniques`). */
export type ChroniqueRefType = 'REGION' | 'DEPARTEMENT' | 'COMMUNE';

export interface UserTable {
  id: string;
  name: string;
  email: string;
  emailVerified: boolean;
  image: string | null;
  createdAt: Date;
  updatedAt: Date;
  pseudo: string | null;
  currency: number | null;
  /** Écrit à la création de session ; sert au secret `REVENANT` (`0027_secrets`). */
  last_seen_at: Date | null;
  /** Plugin Better Auth `anonymous` (`0037`) : compte invité sans inscription. */
  isAnonymous: Generated<boolean>;
}

export interface SessionTable {
  id: string;
  expiresAt: Date;
  token: string;
  createdAt: Date;
  updatedAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  userId: string;
}

export interface AccountTable {
  id: string;
  accountId: string;
  providerId: string;
  userId: string;
  accessToken: string | null;
  refreshToken: string | null;
  idToken: string | null;
  accessTokenExpiresAt: Date | null;
  refreshTokenExpiresAt: Date | null;
  scope: string | null;
  password: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface VerificationTable {
  id: string;
  identifier: string;
  value: string;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface GameConfigTable {
  key: string;
  value: unknown;
  updated_at: Generated<Date>;
}

export interface UserCardTable {
  id: Generated<string>;
  user_id: string;
  category: CardCategory;
  ref_code: string;
  rarity: Rarity;
  score: number;
  acquired_at: Generated<Date>;
  source: Generated<CardSource>;
  locked: Generated<boolean>;
  kind: Generated<CardKind>;
}

export interface TicketTable {
  id: Generated<string>;
  user_id: string;
  status: Generated<TicketStatus>;
  grid: unknown;
  treasure_index: number;
  scrapes_remaining: Generated<number>;
  renovation_pending: Generated<boolean>;
  created_at: Generated<Date>;
  expires_at: Date | null;
}

export interface TicketRevealTable {
  ticket_id: string;
  cell_index: number;
  card_user_id: string | null;
  /** L'instantané figé de la carte au grattage (`0030`) : le jour le lit, jamais `user_cards`. */
  card_score: number | null;
  card_ref_code: string | null;
  card_rarity: string | null;
  card_category: string | null;
  distance: number;
  revealed_at: Generated<Date>;
}

export interface TableauTable {
  id: Generated<string>;
  user_id: string;
  name: Generated<string>;
  region_card_id: string | null;
  departement_card_id: string | null;
  commune_card_id: string | null;
  rue_card_id: string | null;
  score: Generated<number>;
  created_at: Generated<Date>;
}

export interface MarketListingTable {
  id: Generated<string>;
  seller_id: string;
  user_card_id: string;
  price: number;
  status: Generated<MarketStatus>;
  created_at: Generated<Date>;
  sold_at: Date | null;
  buyer_id: string | null;
}

export interface CurrencyLedgerTable {
  id: Generated<string>;
  user_id: string;
  delta: number;
  reason: string;
  created_at: Generated<Date>;
}

export interface RefRegionTable {
  code: string;
  nom: string;
  geom: unknown | null;
  blason_url: string | null;
  contour_url: string | null;
  blason_credit: string | null;
  path_d: string | null;
  view_box: Generated<string>;
}

export interface RefDepartementTable {
  code: string;
  nom: string;
  code_region: string;
  population: number;
  geom: unknown | null;
  blason_url: string | null;
  contour_url: string | null;
  blason_credit: string | null;
  path_d: string | null;
  view_box: Generated<string>;
}

export interface RefCommuneTable {
  code_insee: string;
  nom: string;
  code_departement: string;
  code_region: string;
  population: number;
  latitude: number | null;
  longitude: number | null;
  rarete: Rarity;
  score_base: number;
  draw_bucket: Generated<number>;
  geom: unknown | null;
  blason_url: string | null;
  contour_url: string | null;
  blason_credit: string | null;
  path_d: string | null;
  view_box: Generated<string>;
  code_postal: Generated<string | null>;
}

export interface RefOdonymeTable {
  id: Generated<string>;
  nom_normalise: string;
  nom_affichage: string;
  nb_communes: number;
  rarete: Rarity;
  score_base: number;
  draw_bucket: Generated<number>;
}

export interface CommuneOdonymeTable {
  code_insee: string;
  odonyme_id: string;
}

export interface RateLimitTable {
  id: string;
  key: string;
  count: number;
  lastRequest: string;
}

export interface UserScratchChargeTable {
  user_id: string;
  charges: number;
  last_regen_at: Generated<Date>;
  /** Second seau : hors plafond, hors régénération, consommé avant `charges` (base §4.7). */
  bonus_charges: Generated<number>;
}

export interface UserAchievementTable {
  user_id: string;
  achievement_key: string;
  unlocked_at: Generated<Date>;
}

export type FriendshipStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED';

export interface FriendshipTable {
  requester_id: string;
  addressee_id: string;
  status: Generated<FriendshipStatus>;
  created_at: Generated<Date>;
  responded_at: Date | null;
}

export interface BlockTable {
  blocker_id: string;
  blocked_id: string;
  created_at: Generated<Date>;
}

export interface UserProfileTable {
  user_id: string;
  bio: string | null;
  profile_public: Generated<boolean>;
  /** Une clé de secret débloqué, jamais du texte libre (`0027_secrets`). */
  title: string | null;
  /** Commune de cœur validée contre `ref_communes` par le service (`0044`). */
  commune_coeur_code: string | null;
  /** Clé d'un cadre débloqué (`CUIVRE`, `ARGENT`, `OR`) ou `null` (`0045`). */
  frame: string | null;
  updated_at: Generated<Date>;
}

/** Contrat `0045` — un album privé d'un joueur (§4.29). */
export interface UserAlbumTable {
  id: Generated<string>;
  user_id: string;
  name: string;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

/** Contrat `0045` — une référence rangée dans un album (§4.29). */
export interface UserAlbumEntryTable {
  album_id: string;
  category: CardCategory;
  ref_code: string;
  added_at: Generated<Date>;
}

/** Contrat `0045` — une carte possédée épinglée sur la vitrine (§4.29). */
export interface UserPinnedCardTable {
  user_id: string;
  position: number;
  user_card_id: string;
}

/** Contrat `0044` — une étape du Passeport par joueur et par commune. */
export interface TravelEntryTable {
  user_id: string;
  code_insee: string;
  visited_on: string;
  note: string | null;
  created_at: Generated<Date>;
  updated_at: Generated<Date>;
}

export interface UserSecretTable {
  user_id: string;
  secret_key: string;
  unlocked_at: Generated<Date>;
}

export type NotificationKind =
  | 'FRIEND_REQUEST'
  | 'FRIEND_ACCEPTED'
  | 'ACHIEVEMENT'
  | 'MARKET_SOLD'
  | 'MARKET_BOUGHT'
  | 'TRADE_OFFER'
  | 'TRADE_ACCEPTED'
  | 'TRADE_DECLINED'
  | 'TRADE_EXPIRED'
  | 'REFERRAL_REWARDED'
  | 'DAILY_REWARD'
  | 'WISHLIST_MATCH'
  | 'COMPLETION_REWARD'
  | 'REFERRAL_MILESTONE'
  | 'AUCTION_WON'
  | 'AUCTION_SOLD'
  | 'DUEL_RECEIVED';

export interface NotificationTable {
  id: Generated<string>;
  user_id: string;
  kind: NotificationKind;
  dedupe_key: string;
  payload: unknown;
  created_at: Generated<Date>;
  read_at: Date | null;
}

export type TradeStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED';

export interface TradeOfferTable {
  id: Generated<string>;
  proposer_id: string;
  receiver_id: string;
  offered_card_id: string;
  requested_card_id: string;
  status: Generated<TradeStatus>;
  created_at: Generated<Date>;
  responded_at: Date | null;
  expires_at: Date;
}

/** La Sonnette — un abonnement par navigateur, clé métier `endpoint` (base §4.12). */
export interface PushSubscriptionTable {
  id: Generated<string>;
  user_id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  /** Jour UTC `YYYY-MM-DD` du dernier envoi ; `null` tant qu'aucun envoi n'a eu lieu. */
  last_sent_on: string | null;
  /** Instant de régénération annoncé, pour ne pas réannoncer la même charge. */
  last_notified_charge_at: Date | null;
  last_sent_at: Date | null;
  created_at: Generated<Date>;
}

/** Heures calmes, clé `user_id` : survit au désabonnement (base §4.12). */
export interface PushPreferencesTable {
  user_id: string;
  quiet_start: Generated<number>;
  quiet_end: Generated<number>;
  updated_at: Generated<Date>;
}

export type PalmaresPeriodKind = 'WEEK' | 'DAY' | 'THEME';
export type BadgeKey = 'OR' | 'ARGENT' | 'BRONZE';

/** Registre des compositions, par joueur : la couronne est personnelle et survit au tableau. */
export interface TableauCompositionTable {
  user_id: string;
  signature: string;
  composition: unknown;
  first_submitted_at: Generated<Date>;
  last_submitted_at: Generated<Date>;
  last_crowned_period: string | null;
}

/** Idempotence du règlement, palmarès des périodes closes, source des badges. */
export interface PalmaresSettlementTable {
  period_kind: PalmaresPeriodKind;
  period_label: string;
  settled_at: Generated<Date>;
  winners: unknown;
}

/** Un badge par joueur et par période ; il survit à la suppression de son objet. */
export interface UserBadgeTable {
  user_id: string;
  period_kind: PalmaresPeriodKind;
  period_label: string;
  badge_key: BadgeKey;
  source_tableau_id: string | null;
  source_card_id: string | null;
  earned_at: Generated<Date>;
}

/** Contrat `0026` — un code de partage unique par joueur, créé paresseusement. */
export interface UserReferralCodeTable {
  user_id: string;
  code: string;
  created_at: Generated<Date>;
}

/** Contrat `0026` — un filleul n'a qu'un parrain ; `rewarded_at` porte l'idempotence. */
export interface ReferralTable {
  referred_id: string;
  referrer_id: string;
  code: string;
  created_at: Generated<Date>;
  qualified_at: Date | null;
  rewarded_at: Date | null;
}

/**
 * Contrat `0028` — la chronique d'une région, d'un département ou d'une commune.
 * Clé polymorphe, sans clé étrangère (même précédent que `user_cards`).
 */
export interface RefChroniqueTable {
  ref_type: ChroniqueRefType;
  ref_code: string;
  resume: string;
  faits: Generated<unknown>;
  source_titre: string | null;
  source_url: string;
  licence: Generated<string>;
  wikidata_id: string | null;
  fetched_at: Generated<Date>;
}

/** Contrat `0031` — le thème hebdomadaire du Palmarès, stocké par semaine ISO. */
export interface PalmaresThemeTable {
  period_label: string;
  constraints: unknown;
  created_at: Generated<Date>;
}

/** Contrat `0032` — progression des quêtes quotidiennes par joueur et par jour. */
export interface UserDailyQuestTable {
  user_id: string;
  day: string;
  quest_key: string;
  progress: Generated<number>;
  claimed_at: Date | null;
}

/** Contrat `0032` — bonus unique de la journée : toutes les quêtes ou palier de série. */
export interface UserDailyBonusTable {
  user_id: string;
  day: string;
  bonus_kind: 'ALL_QUESTS' | 'STREAK_7';
  claimed_at: Generated<Date>;
}

/** Contrat `0032` — série courante et record d'un joueur. */
export interface UserDailyStreakTable {
  user_id: string;
  current_streak: Generated<number>;
  best_streak: Generated<number>;
  last_active_day: string | null;
  updated_at: Generated<Date>;
}

/** Contrat `0033` — le carnet de bienvenue, réclamé une seule fois par compte. */
export interface UserWelcomeGrantTable {
  user_id: string;
  granted_at: Generated<Date>;
}

/** Contrat `0034` — les références souhaitées par un joueur (plafond `WISHLIST_MAX`). */
export interface WantedCardTable {
  user_id: string;
  category: string;
  ref_code: string;
  created_at: Generated<Date>;
}

/** Contrat `0035` — les récompenses de complétion réclamées, une fois par nature et code. */
export interface CompletionRewardTable {
  user_id: string;
  kind: 'DEPARTEMENT' | 'REGION';
  code: string;
  reward_ecus: number;
  claimed_at: Generated<Date>;
}

/** Contrat `0036` — les paliers de parrainage atteints, uniques par filleul. */
export interface ReferralMilestoneTable {
  referred_id: string;
  milestone: 'FIRST_TABLEAU' | 'STREAK_7';
  awarded_at: Generated<Date>;
}

/** Contrat `0037` — état et quota d'un compte invité de la découverte. */
export interface GuestDiscoveryStateTable {
  user_id: string;
  tickets_created: Generated<number>;
  created_at: Generated<Date>;
  last_seen_at: Generated<Date>;
}

/** Contrat `0037` — trace unique d'une récupération de cartes invitées. */
export interface GuestDiscoveryClaimTable {
  guest_user_id: string;
  target_user_id: string;
  cards_transferred: number;
  created_at: Generated<Date>;
}

export type GeoDuelStatus = 'PENDING' | 'COMPLETED' | 'DECLINED' | 'EXPIRED';

/** Contrat `0038` — tentative quotidienne unique par joueur et par jour. */
export interface GeoChallengeAttemptTable {
  user_id: string;
  challenge_date: string;
  score: number;
  reward_ecus: Generated<number>;
  completed_at: Generated<Date>;
}

/** Contrat `0038` — duel asynchrone : même seed et mêmes questions pour les deux joueurs. */
export interface GeoDuelTable {
  id: Generated<string>;
  challenger_id: string;
  opponent_id: string;
  seed: string;
  status: GeoDuelStatus;
  challenger_score: number;
  opponent_score: number | null;
  created_at: Generated<Date>;
  expires_at: Date;
  responded_at: Date | null;
  completed_at: Date | null;
  challenger_answers: unknown;
  opponent_answers: unknown;
}

export type CircleMemberRole = 'OWNER' | 'MEMBER';

/** Contrat `0039` — un cercle de cartographes identifié par un code court unique. */
export interface CircleTable {
  id: Generated<string>;
  name: string;
  emblem: string;
  invite_code: string;
  owner_id: string;
  created_at: Generated<Date>;
}

/** Contrat `0039` — appartenance unique d'un joueur à un cercle. */
export interface CircleMemberTable {
  circle_id: string;
  user_id: string;
  role: CircleMemberRole;
  joined_at: Generated<Date>;
}

export type CircleWeeklyClaimTier = 'ECLAIREUR' | 'EXPLORATEUR' | 'MAITRE';

/** Contrat `0039` — réclamation hebdomadaire unique par membre, semaine et palier. */
export interface CircleWeeklyClaimTable {
  circle_id: string;
  week_start: string;
  user_id: string;
  tier: CircleWeeklyClaimTier;
  claimed_at: Generated<Date>;
}

export type AuctionStatus = 'OPEN' | 'SOLD' | 'CANCELLED' | 'EXPIRED';

/** Contrat `0040` — une enchère encadrée sur une carte du vendeur. */
export interface MarketAuctionTable {
  id: Generated<string>;
  seller_id: string;
  user_card_id: string;
  start_price: number;
  min_increment: number;
  current_price: number | null;
  current_bidder_id: string | null;
  current_bid_id: string | null;
  status: AuctionStatus;
  ends_at: Date;
  created_at: Generated<Date>;
  winner_id: string | null;
  final_price: number | null;
  settled_at: Date | null;
}

/** Contrat `0040` — une mise sur une enchère. */
export interface MarketBidTable {
  id: Generated<string>;
  auction_id: string;
  bidder_id: string;
  amount: number;
  created_at: Generated<Date>;
}

/** Contrat `0041` — une fonte de doublons consommée par un joueur. */
export interface DuplicateMeltEventTable {
  id: Generated<string>;
  user_id: string;
  rarity: string;
  cards_consumed: number;
  charges_granted: number;
  created_at: Generated<Date>;
}

/** Contrat `0042` — le référentiel des 24 monuments du Patrimoine (§4.27). */
export interface RefMonumentTable {
  code: string;
  nom: string;
  code_departement: string;
  code_region: string;
  description: string;
  rarete: Rarity;
  score_base: number;
  edition: string | null;
  image_url: string | null;
  image_credit: string | null;
  available_from: Date | null;
  available_to: Date | null;
  created_at: Generated<Date>;
}

/** Contrat `0042` — les fragments de patrimoine accumulés par un joueur. */
export interface UserPatrimoineTable {
  user_id: string;
  fragments: Generated<number>;
  updated_at: Generated<Date>;
}

export type PatrimoineFragmentSource = 'QUESTS' | 'CHALLENGE';

/** Contrat `0042` — un fragment unique par joueur, jour et source. */
export interface UserPatrimoineGrantTable {
  user_id: string;
  day: string;
  source: PatrimoineFragmentSource;
  created_at: Generated<Date>;
}

export interface Database {
  user: UserTable;
  session: SessionTable;
  account: AccountTable;
  verification: VerificationTable;
  rateLimit: RateLimitTable;
  game_config: GameConfigTable;
  user_cards: UserCardTable;
  tickets: TicketTable;
  ticket_reveals: TicketRevealTable;
  tableaux: TableauTable;
  market_listings: MarketListingTable;
  currency_ledger: CurrencyLedgerTable;
  ref_regions: RefRegionTable;
  ref_departements: RefDepartementTable;
  ref_communes: RefCommuneTable;
  ref_odonymes: RefOdonymeTable;
  commune_odonymes: CommuneOdonymeTable;
  user_scratch_charges: UserScratchChargeTable;
  user_achievements: UserAchievementTable;
  friendships: FriendshipTable;
  blocks: BlockTable;
  user_profiles: UserProfileTable;
  notifications: NotificationTable;
  trade_offers: TradeOfferTable;
  push_subscriptions: PushSubscriptionTable;
  push_preferences: PushPreferencesTable;
  tableau_compositions: TableauCompositionTable;
  palmares_settlements: PalmaresSettlementTable;
  user_badges: UserBadgeTable;
  user_referral_codes: UserReferralCodeTable;
  referrals: ReferralTable;
  user_secrets: UserSecretTable;
  ref_chroniques: RefChroniqueTable;
  palmares_themes: PalmaresThemeTable;
  user_daily_quests: UserDailyQuestTable;
  user_daily_bonuses: UserDailyBonusTable;
  user_daily_streaks: UserDailyStreakTable;
  user_welcome_grants: UserWelcomeGrantTable;
  wanted_cards: WantedCardTable;
  completion_rewards: CompletionRewardTable;
  referral_milestones: ReferralMilestoneTable;
  guest_discovery_state: GuestDiscoveryStateTable;
  guest_discovery_claims: GuestDiscoveryClaimTable;
  geo_challenge_attempts: GeoChallengeAttemptTable;
  geo_duels: GeoDuelTable;
  circles: CircleTable;
  circle_members: CircleMemberTable;
  circle_weekly_claims: CircleWeeklyClaimTable;
  market_auctions: MarketAuctionTable;
  market_bids: MarketBidTable;
  duplicate_melt_events: DuplicateMeltEventTable;
  ref_monuments: RefMonumentTable;
  user_patrimoine: UserPatrimoineTable;
  user_patrimoine_grants: UserPatrimoineGrantTable;
  travel_entries: TravelEntryTable;
  user_albums: UserAlbumTable;
  user_album_entries: UserAlbumEntryTable;
  user_pinned_cards: UserPinnedCardTable;
}
