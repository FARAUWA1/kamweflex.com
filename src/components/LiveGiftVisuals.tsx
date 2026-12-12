import React from 'react';
import { GiftAnimationStyle, GiftCatalogItem } from '../types';

/**
 * 50 Original Kamweflex Virtual Gifts
 * 100% custom SVG artwork + CSS animations — zero third-party branding or trademarks.
 */
export const KAMWEFLEX_DEFAULT_GIFTS: GiftCatalogItem[] = [
  {
    id: 'gift_heart',
    name: 'Heart',
    iconEmoji: '❤️',
    svgKey: 'heart',
    category: 'Popular',
    priceCoins: 10,
    animationStyle: 'floating_hearts',
    enabled: true,
    description: 'Send pure fan love to the live performer',
    sortOrder: 1,
  },
  {
    id: 'gift_rose',
    name: 'Rose',
    iconEmoji: '🌹',
    svgKey: 'rose',
    category: 'Popular',
    priceCoins: 20,
    animationStyle: 'floating_hearts',
    enabled: true,
    description: 'Fresh stage rose for a soulful vibe',
    sortOrder: 2,
  },
  {
    id: 'gift_star',
    name: 'Star',
    iconEmoji: '⭐',
    svgKey: 'star',
    category: 'Popular',
    priceCoins: 35,
    animationStyle: 'sparkle',
    enabled: true,
    description: 'Spotlight the artist with golden stardust',
    sortOrder: 3,
  },
  {
    id: 'gift_music_note',
    name: 'Music Note',
    iconEmoji: '🎵',
    svgKey: 'music_note',
    category: 'Music',
    priceCoins: 50,
    animationStyle: 'sparkle',
    enabled: true,
    description: 'Hype the melody and rhythm live on stage',
    sortOrder: 4,
  },
  {
    id: 'gift_microphone',
    name: 'Microphone',
    iconEmoji: '🎤',
    svgKey: 'microphone',
    category: 'Music',
    priceCoins: 75,
    animationStyle: 'confetti',
    enabled: true,
    description: 'Gold studio condenser mic salute',
    sortOrder: 5,
  },
  {
    id: 'gift_crown',
    name: 'Crown',
    iconEmoji: '👑',
    svgKey: 'crown',
    category: 'Royal',
    priceCoins: 150,
    animationStyle: 'confetti',
    enabled: true,
    description: 'Crown the performer as royalty on stage',
    sortOrder: 6,
  },
  {
    id: 'gift_diamond',
    name: 'Diamond',
    iconEmoji: '💎',
    svgKey: 'diamond',
    category: 'Luxury',
    priceCoins: 250,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Crystal clarity diamond spotlight burst',
    sortOrder: 7,
  },
  {
    id: 'gift_golden_trophy',
    name: 'Golden Trophy',
    iconEmoji: '🏆',
    svgKey: 'golden_trophy',
    category: 'Royal',
    priceCoins: 400,
    animationStyle: 'confetti',
    enabled: true,
    description: 'Award the #1 champion cup on Kamweflex Live',
    sortOrder: 8,
  },
  {
    id: 'gift_luxury_car',
    name: 'Luxury Car',
    iconEmoji: '🏎️',
    svgKey: 'luxury_car',
    category: 'Luxury',
    priceCoins: 750,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Midnight emerald & gold grand tourer arrival',
    sortOrder: 9,
  },
  {
    id: 'gift_rocket',
    name: 'Rocket',
    iconEmoji: '🚀',
    svgKey: 'rocket',
    category: 'Luxury',
    priceCoins: 1200,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Launch the live stream to orbit with fireworks',
    sortOrder: 10,
  },
  {
    id: 'gift_superstar',
    name: 'Superstar',
    iconEmoji: '🌟',
    svgKey: 'superstar',
    category: 'Royal',
    priceCoins: 2000,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Mega headliner supernova celebration',
    sortOrder: 11,
  },
  {
    id: 'gift_royal_throne',
    name: 'Royal Throne',
    iconEmoji: '🪑',
    svgKey: 'royal_throne',
    category: 'Royal',
    priceCoins: 3500,
    animationStyle: 'fireworks',
    enabled: true,
    description: 'Supreme Kamweflex Sovereign Gold Throne',
    sortOrder: 12,
  },
  {
    id: 'gift_tulip',
    name: 'Tulip',
    iconEmoji: '🌷',
    category: 'Popular',
    priceCoins: 15,
    animationStyle: 'floating_hearts',
    svgKey: 'rose',
    enabled: true,
    description: 'A bright tulip for the live performer',
    sortOrder: 13,
  },
  {
    id: 'gift_sunflower',
    name: 'Sunflower',
    iconEmoji: '🌻',
    category: 'Popular',
    priceCoins: 25,
    animationStyle: 'sparkle',
    svgKey: 'rose',
    enabled: true,
    description: 'Send sunshine to the live room',
    sortOrder: 14,
  },
  {
    id: 'gift_kiss',
    name: 'Kiss',
    iconEmoji: '💋',
    category: 'Popular',
    priceCoins: 30,
    animationStyle: 'floating_hearts',
    svgKey: 'heart',
    enabled: true,
    description: 'A little love for the stage',
    sortOrder: 15,
  },
  {
    id: 'gift_clap',
    name: 'Clap',
    iconEmoji: '👏',
    category: 'Popular',
    priceCoins: 15,
    animationStyle: 'confetti',
    svgKey: 'star',
    enabled: true,
    description: 'Celebrate the performance',
    sortOrder: 16,
  },
  {
    id: 'gift_fire',
    name: 'Fire',
    iconEmoji: '🔥',
    category: 'Popular',
    priceCoins: 40,
    animationStyle: 'fireworks',
    svgKey: 'star',
    enabled: true,
    description: 'Set the live room alight',
    sortOrder: 17,
  },
  {
    id: 'gift_party_popper',
    name: 'Party Popper',
    iconEmoji: '🎉',
    category: 'Popular',
    priceCoins: 45,
    animationStyle: 'confetti',
    svgKey: 'star',
    enabled: true,
    description: 'Start a live celebration',
    sortOrder: 18,
  },
  {
    id: 'gift_balloon',
    name: 'Balloon',
    iconEmoji: '🎈',
    category: 'Popular',
    priceCoins: 25,
    animationStyle: 'floating_hearts',
    svgKey: 'heart',
    enabled: true,
    description: 'Send a colourful balloon',
    sortOrder: 19,
  },
  {
    id: 'gift_butterfly',
    name: 'Butterfly',
    iconEmoji: '🦋',
    category: 'Popular',
    priceCoins: 55,
    animationStyle: 'sparkle',
    svgKey: 'rose',
    enabled: true,
    description: 'A graceful butterfly for the artist',
    sortOrder: 20,
  },
  {
    id: 'gift_rainbow',
    name: 'Rainbow',
    iconEmoji: '🌈',
    category: 'Popular',
    priceCoins: 60,
    animationStyle: 'fireworks',
    svgKey: 'diamond',
    enabled: true,
    description: 'Brighten the room with colour',
    sortOrder: 21,
  },
  {
    id: 'gift_drum',
    name: 'Drum',
    iconEmoji: '🥁',
    category: 'Music',
    priceCoins: 65,
    animationStyle: 'confetti',
    svgKey: 'music_note',
    enabled: true,
    description: 'Bring more rhythm to the stage',
    sortOrder: 22,
  },
  {
    id: 'gift_guitar',
    name: 'Guitar',
    iconEmoji: '🎸',
    category: 'Music',
    priceCoins: 90,
    animationStyle: 'sparkle',
    svgKey: 'music_note',
    enabled: true,
    description: 'A guitar salute for the performer',
    sortOrder: 23,
  },
  {
    id: 'gift_headphones',
    name: 'Headphones',
    iconEmoji: '🎧',
    category: 'Music',
    priceCoins: 80,
    animationStyle: 'floating_hearts',
    svgKey: 'music_note',
    enabled: true,
    description: 'For the music lover',
    sortOrder: 24,
  },
  {
    id: 'gift_piano',
    name: 'Piano',
    iconEmoji: '🎹',
    category: 'Music',
    priceCoins: 100,
    animationStyle: 'confetti',
    svgKey: 'music_note',
    enabled: true,
    description: 'A piano salute to the melody',
    sortOrder: 25,
  },
  {
    id: 'gift_saxophone',
    name: 'Saxophone',
    iconEmoji: '🎷',
    category: 'Music',
    priceCoins: 110,
    animationStyle: 'sparkle',
    svgKey: 'music_note',
    enabled: true,
    description: 'Smooth saxophone energy',
    sortOrder: 26,
  },
  {
    id: 'gift_violin',
    name: 'Violin',
    iconEmoji: '🎻',
    category: 'Music',
    priceCoins: 115,
    animationStyle: 'sparkle',
    svgKey: 'music_note',
    enabled: true,
    description: 'A classical salute',
    sortOrder: 27,
  },
  {
    id: 'gift_trumpet',
    name: 'Trumpet',
    iconEmoji: '🎺',
    category: 'Music',
    priceCoins: 95,
    animationStyle: 'confetti',
    svgKey: 'music_note',
    enabled: true,
    description: 'Make some noise for the artist',
    sortOrder: 28,
  },
  {
    id: 'gift_speaker',
    name: 'Speaker',
    iconEmoji: '🔊',
    category: 'Music',
    priceCoins: 70,
    animationStyle: 'fireworks',
    svgKey: 'music_note',
    enabled: true,
    description: 'Turn up the live-room energy',
    sortOrder: 29,
  },
  {
    id: 'gift_cassette',
    name: 'Cassette',
    iconEmoji: '📼',
    category: 'Music',
    priceCoins: 85,
    animationStyle: 'sparkle',
    svgKey: 'music_note',
    enabled: true,
    description: 'A retro music-room gift',
    sortOrder: 30,
  },
  {
    id: 'gift_vinyl',
    name: 'Vinyl',
    iconEmoji: '💿',
    category: 'Music',
    priceCoins: 120,
    animationStyle: 'fireworks',
    svgKey: 'music_note',
    enabled: true,
    description: 'A classic vinyl salute',
    sortOrder: 31,
  },
  {
    id: 'gift_silver_crown',
    name: 'Silver Crown',
    iconEmoji: '🤴',
    category: 'Royal',
    priceCoins: 180,
    animationStyle: 'confetti',
    svgKey: 'crown',
    enabled: true,
    description: 'A silver crown for the stage',
    sortOrder: 32,
  },
  {
    id: 'gift_queen_crown',
    name: 'Queen Crown',
    iconEmoji: '👸',
    category: 'Royal',
    priceCoins: 190,
    animationStyle: 'confetti',
    svgKey: 'crown',
    enabled: true,
    description: 'A royal salute to the queen',
    sortOrder: 33,
  },
  {
    id: 'gift_castle',
    name: 'Castle',
    iconEmoji: '🏰',
    category: 'Royal',
    priceCoins: 300,
    animationStyle: 'fireworks',
    svgKey: 'royal_throne',
    enabled: true,
    description: 'A grand royal castle',
    sortOrder: 34,
  },
  {
    id: 'gift_royal_orb',
    name: 'Royal Orb',
    iconEmoji: '🔮',
    category: 'Royal',
    priceCoins: 260,
    animationStyle: 'sparkle',
    svgKey: 'diamond',
    enabled: true,
    description: 'A shining royal orb',
    sortOrder: 35,
  },
  {
    id: 'gift_sceptre',
    name: 'Sceptre',
    iconEmoji: '🪄',
    category: 'Royal',
    priceCoins: 240,
    animationStyle: 'sparkle',
    svgKey: 'crown',
    enabled: true,
    description: 'A royal sceptre for the headliner',
    sortOrder: 36,
  },
  {
    id: 'gift_royal_lion',
    name: 'Royal Lion',
    iconEmoji: '🦁',
    category: 'Royal',
    priceCoins: 280,
    animationStyle: 'fireworks',
    svgKey: 'golden_trophy',
    enabled: true,
    description: 'A lion-hearted royal salute',
    sortOrder: 37,
  },
  {
    id: 'gift_royal_phoenix',
    name: 'Royal Phoenix',
    iconEmoji: '🦚',
    category: 'Royal',
    priceCoins: 320,
    animationStyle: 'fireworks',
    svgKey: 'superstar',
    enabled: true,
    description: 'A phoenix rising above the stage',
    sortOrder: 38,
  },
  {
    id: 'gift_medal',
    name: 'Medal',
    iconEmoji: '🏅',
    category: 'Royal',
    priceCoins: 200,
    animationStyle: 'sparkle',
    svgKey: 'golden_trophy',
    enabled: true,
    description: 'Award the artist a medal',
    sortOrder: 39,
  },
  {
    id: 'gift_gold_bar',
    name: 'Gold Bar',
    iconEmoji: '🥇',
    category: 'Luxury',
    priceCoins: 400,
    animationStyle: 'fireworks',
    svgKey: 'diamond',
    enabled: true,
    description: 'A golden reward for the performance',
    sortOrder: 40,
  },
  {
    id: 'gift_yacht',
    name: 'Yacht',
    iconEmoji: '🛥️',
    category: 'Luxury',
    priceCoins: 650,
    animationStyle: 'fireworks',
    svgKey: 'luxury_car',
    enabled: true,
    description: 'A luxury yacht arrival',
    sortOrder: 41,
  },
  {
    id: 'gift_private_jet',
    name: 'Private Jet',
    iconEmoji: '✈️',
    category: 'Luxury',
    priceCoins: 800,
    animationStyle: 'fireworks',
    svgKey: 'rocket',
    enabled: true,
    description: 'Send the performance sky-high',
    sortOrder: 42,
  },
  {
    id: 'gift_money_bag',
    name: 'Money Bag',
    iconEmoji: '💰',
    category: 'Luxury',
    priceCoins: 380,
    animationStyle: 'confetti',
    svgKey: 'diamond',
    enabled: true,
    description: 'A luxury show of appreciation',
    sortOrder: 43,
  },
  {
    id: 'gift_gem',
    name: 'Gem',
    iconEmoji: '💠',
    category: 'Luxury',
    priceCoins: 420,
    animationStyle: 'sparkle',
    svgKey: 'diamond',
    enabled: true,
    description: 'A brilliant gemstone gift',
    sortOrder: 44,
  },
  {
    id: 'gift_watch',
    name: 'Watch',
    iconEmoji: '⌚',
    category: 'Luxury',
    priceCoins: 360,
    animationStyle: 'sparkle',
    svgKey: 'diamond',
    enabled: true,
    description: 'A timeless luxury gift',
    sortOrder: 45,
  },
  {
    id: 'gift_champagne',
    name: 'Champagne',
    iconEmoji: '🍾',
    category: 'Luxury',
    priceCoins: 390,
    animationStyle: 'confetti',
    svgKey: 'golden_trophy',
    enabled: true,
    description: 'Celebrate the live moment',
    sortOrder: 46,
  },
  {
    id: 'gift_planet',
    name: 'Planet',
    iconEmoji: '🪐',
    category: 'Luxury',
    priceCoins: 700,
    animationStyle: 'fireworks',
    svgKey: 'rocket',
    enabled: true,
    description: 'Send the room into orbit',
    sortOrder: 47,
  },
  {
    id: 'gift_unicorn',
    name: 'Unicorn',
    iconEmoji: '🦄',
    category: 'Popular',
    priceCoins: 130,
    animationStyle: 'sparkle',
    svgKey: 'superstar',
    enabled: true,
    description: 'A magical live-room gift',
    sortOrder: 48,
  },
  {
    id: 'gift_panda',
    name: 'Panda',
    iconEmoji: '🐼',
    category: 'Popular',
    priceCoins: 75,
    animationStyle: 'floating_hearts',
    svgKey: 'heart',
    enabled: true,
    description: 'A friendly panda for the performer',
    sortOrder: 49,
  },
  {
    id: 'gift_eagle',
    name: 'Eagle',
    iconEmoji: '🦅',
    category: 'Popular',
    priceCoins: 140,
    animationStyle: 'sparkle',
    svgKey: 'superstar',
    enabled: true,
    description: 'A bold eagle salute',
    sortOrder: 50,
  },
];

const KNOWN_SVG_KEYS = new Set([
  'heart',
  'rose',
  'star',
  'music_note',
  'microphone',
  'crown',
  'diamond',
  'golden_trophy',
  'luxury_car',
  'rocket',
  'superstar',
  'royal_throne',
]);

export function resolveGiftVisualKey(
  giftOrKey?: Partial<GiftCatalogItem> | string | null,
  fallbackName?: string
): string {
  if (typeof giftOrKey === 'string') {
    const trimmed = giftOrKey.trim().toLowerCase();
    if (KNOWN_SVG_KEYS.has(trimmed)) return trimmed;
  } else if (giftOrKey && typeof giftOrKey === 'object') {
    if (giftOrKey.svgKey && KNOWN_SVG_KEYS.has(giftOrKey.svgKey.toLowerCase())) {
      return giftOrKey.svgKey.toLowerCase();
    }
  }
  const idLower =
    typeof giftOrKey === 'string'
      ? giftOrKey.toLowerCase()
      : (giftOrKey?.id || '').toLowerCase();
  const nameLower =
    typeof giftOrKey === 'string'
      ? (fallbackName || '').toLowerCase()
      : (giftOrKey?.name || fallbackName || '').toLowerCase();
  const combined = `${idLower} ${nameLower}`.trim();
  if (!combined) return 'heart';
  if (combined.includes('throne')) return 'royal_throne';
  if (combined.includes('superstar')) return 'superstar';
  if (combined.includes('rocket')) return 'rocket';
  if (combined.includes('car')) return 'luxury_car';
  if (combined.includes('trophy')) return 'golden_trophy';
  if (combined.includes('diamond')) return 'diamond';
  if (combined.includes('crown')) return 'crown';
  if (combined.includes('mic')) return 'microphone';
  if (combined.includes('note') || combined.includes('music') || combined.includes('drum') || combined.includes('disc')) return 'music_note';
  if (combined.includes('star')) return 'star';
  if (combined.includes('rose')) return 'rose';
  if (combined.includes('heart')) return 'heart';
  return 'star';
}

interface GiftSvgProps {
  gift?: Partial<GiftCatalogItem> | null;
  svgKey?: string;
  visualKey?: string;
  className?: string;
}

export const KamweflexGiftSvg: React.FC<GiftSvgProps> = ({
  gift,
  svgKey,
  visualKey,
  className = 'w-10 h-10',
}) => {
  const key = visualKey || svgKey || resolveGiftVisualKey(gift);

  switch (key) {
    case 'heart':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="kfx_g_heart" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#E11D48" />
            </linearGradient>
          </defs>
          <path
            d="M32 54S10 40.5 10 23.5C10 15.8 16.1 10 23.5 10c4.4 0 8.5 2.2 8.5 5.4C32 12.2 36.1 10 40.5 10 47.9 10 54 15.8 54 23.5 54 40.5 32 54 32 54Z"
            fill="url(#kfx_g_heart)"
            stroke="#FECDD3"
            strokeWidth="2"
          />
          <path d="M18 22c0-4 3-7 6-7" stroke="#FFF1F2" strokeWidth="2.5" strokeLinecap="round" fill="none" />
        </svg>
      );

    case 'rose':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M32 34v22" stroke="#10B981" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M32 45c-7 0-11-4-11-9 5 0 9 3 11 9Z" fill="#059669" />
          <path d="M32 42c7 0 11-4 11-9-5 0-9 3-11 9Z" fill="#34D399" />
          <circle cx="32" cy="22" r="13" fill="#E11D48" />
          <path d="M23 22c2-7 16-7 18 0-3 6-15 6-18 0Z" fill="#FB7185" />
          <path d="M27 19c2-4 8-4 10 0-2 3-8 3-10 0Z" fill="#FFE4E6" />
        </svg>
      );

    case 'star':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="kfx_g_star" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path
            d="M32 7l7.6 15.4 17 2.5-12.3 12 2.9 16.9L32 45.8l-15.2 8 2.9-16.9-12.3-12 17-2.5L32 7Z"
            fill="url(#kfx_g_star)"
            stroke="#FEF08A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="32" cy="31" r="5" fill="#FFFBEB" opacity="0.7" />
        </svg>
      );

    case 'music_note':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="kfx_g_note" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          <path
            d="M24 44V16l24-5v26"
            stroke="url(#kfx_g_note)"
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
          <path d="M24 23l24-5" stroke="#67E8F9" strokeWidth="3" strokeLinecap="round" />
          <ellipse cx="18" cy="45" rx="7.5" ry="5.5" fill="#F59E0B" />
          <ellipse cx="42" cy="39" rx="7.5" ry="5.5" fill="#06B6D4" />
        </svg>
      );

    case 'microphone':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="kfx_g_mic" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FDE68A" />
              <stop offset="100%" stopColor="#D97706" />
            </linearGradient>
          </defs>
          <rect x="23" y="10" width="18" height="26" rx="9" fill="url(#kfx_g_mic)" stroke="#FEF3C7" strokeWidth="1.8" />
          <path d="M25 18h14M25 23h14M25 28h14" stroke="#78350F" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M17 28c0 8.3 6.7 15 15 15s15-6.7 15-15" stroke="#06B6D4" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <path d="M32 43v10M22 53h20" stroke="#E4E4E7" strokeWidth="3.5" strokeLinecap="round" />
        </svg>
      );

    case 'crown':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="kfx_g_crown" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FDE047" />
              <stop offset="100%" stopColor="#EA580C" />
            </linearGradient>
          </defs>
          <path
            d="M10 46L14 20l12 10 6-16 6 16 12-10 4 26H10Z"
            fill="url(#kfx_g_crown)"
            stroke="#FEF08A"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect x="12" y="47" width="40" height="6" rx="3" fill="#B45309" />
          <circle cx="32" cy="36" r="3.5" fill="#06B6D4" />
          <circle cx="21" cy="38" r="2.5" fill="#F43F5E" />
          <circle cx="43" cy="38" r="2.5" fill="#F43F5E" />
        </svg>
      );

    case 'diamond':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <defs>
            <linearGradient id="kfx_g_dia" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#A5F3FC" />
              <stop offset="50%" stopColor="#06B6D4" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <polygon points="18,14 46,14 56,26 32,54 8,26" fill="url(#kfx_g_dia)" stroke="#ECFEFF" strokeWidth="2" strokeLinejoin="round" />
          <polyline points="8,26 56,26" stroke="#E0F2FE" strokeWidth="1.5" fill="none" />
          <polyline points="18,14 24,26 32,54 40,26 46,14" stroke="#E0F2FE" strokeWidth="1.5" fill="none" />
        </svg>
      );

    case 'golden_trophy':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M18 14h28v13c0 8.3-6.3 15-14 15s-14-6.7-14-15V14Z" fill="#F59E0B" stroke="#FDE68A" strokeWidth="2" />
          <path d="M18 18h-7c0 7 3 11 7 12M46 18h7c0 7-3 11-7 12" stroke="#FBBF24" strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M27 42v8M37 42v8M20 52h24" stroke="#D97706" strokeWidth="4" strokeLinecap="round" />
          <path d="M32 20l2 4 4.5.6-3.2 3.1.8 4.4-4.1-2.1-4.1 2.1.8-4.4-3.2-3.1 4.5-.6 2-4Z" fill="#FEF3C7" />
        </svg>
      );

    case 'luxury_car':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path
            d="M10 38l5-10 10-7h17l8 7 6 3v11H8v-4h2Z"
            fill="#10B981"
            stroke="#A7F3D0"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M21 29l6-5h12l5 5H21Z" fill="#064E3B" />
          <circle cx="19" cy="43" r="6" fill="#18181B" stroke="#F59E0B" strokeWidth="2.5" />
          <circle cx="46" cy="43" r="6" fill="#18181B" stroke="#F59E0B" strokeWidth="2.5" />
          <rect x="50" y="34" width="5" height="3" rx="1.5" fill="#FDE047" />
        </svg>
      );

    case 'rocket':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M32 8c9 8 12 20 10 31H22c-2-11 1-23 10-31Z" fill="#F4F4F5" stroke="#06B6D4" strokeWidth="2" />
          <path d="M22 30l-8 9 8 2M42 30l8 9-8 2" fill="#F59E0B" />
          <circle cx="32" cy="24" r="4.5" fill="#06B6D4" stroke="#CFFAFE" strokeWidth="1.5" />
          <path d="M27 42l5 13 5-13Z" fill="#FB7185" />
          <path d="M29.5 42l2.5 8 2.5-8Z" fill="#FDE047" />
        </svg>
      );

    case 'superstar':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="32" r="24" fill="#F59E0B" opacity="0.18" />
          <path
            d="M32 6l6.5 16.5L56 26l-13 11 3.5 17L32 45.5 17.5 54 21 37 8 26l17.5-3.5L32 6Z"
            fill="#F59E0B"
            stroke="#FEF08A"
            strokeWidth="2"
          />
          <path
            d="M32 15l3.5 9 9.5 1.5-7 6 2 9.5L32 36l-8 5 2-9.5-7-6 9.5-1.5L32 15Z"
            fill="#22D3EE"
          />
        </svg>
      );

    case 'royal_throne':
    default:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path
            d="M20 12h24v22H20V12Z"
            fill="#991B1B"
            stroke="#F59E0B"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M25 8l7-4 7 4-2 4H27l-2-4Z" fill="#FDE047" />
          <rect x="14" y="32" width="36" height="8" rx="3" fill="#D97706" stroke="#FEF08A" strokeWidth="1.5" />
          <path d="M16 24v18M48 24v18M20 40v14M44 40v14" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" />
          <circle cx="32" cy="22" r="4" fill="#FDE047" />
        </svg>
      );
  }
};

export interface LiveGiftBurstPayload {
  id: string;
  senderName: string;
  recipientName: string;
  giftName: string;
  iconEmoji: string;
  coins: number;
  animationStyle: GiftAnimationStyle;
  giftId?: string;
  streakCount?: number;
}

const MEGA_BURST_PARTICLES: Array<{
  dx: string;
  dy: string;
  delay: string;
  color: string;
  size: string;
  rot: string;
}> = [
  { dx: '-120px', dy: '-140px', delay: '40ms', color: '#FFD000', size: 'w-3 h-3', rot: '45deg' },
  { dx: '125px', dy: '-135px', delay: '70ms', color: '#1DB954', size: 'w-3.5 h-3.5', rot: '-35deg' },
  { dx: '-145px', dy: '-28px', delay: '90ms', color: '#1DB954', size: 'w-2.5 h-2.5', rot: '70deg' },
  { dx: '148px', dy: '-20px', delay: '110ms', color: '#FFA42B', size: 'w-3 h-3', rot: '-65deg' },
  { dx: '-95px', dy: '115px', delay: '130ms', color: '#FFD000', size: 'w-3 h-3', rot: '115deg' },
  { dx: '105px', dy: '110px', delay: '100ms', color: '#22D3EE', size: 'w-2.5 h-2.5', rot: '-110deg' },
  { dx: '-55px', dy: '-165px', delay: '60ms', color: '#FB7185', size: 'w-2.5 h-2.5', rot: '25deg' },
  { dx: '58px', dy: '-162px', delay: '85ms', color: '#FFD000', size: 'w-3 h-3', rot: '-20deg' },
  { dx: '-130px', dy: '62px', delay: '140ms', color: '#22D3EE', size: 'w-2.5 h-2.5', rot: '88deg' },
  { dx: '132px', dy: '58px', delay: '120ms', color: '#1DB954', size: 'w-3 h-3', rot: '-85deg' },
  { dx: '0px', dy: '-178px', delay: '50ms', color: '#FFD000', size: 'w-3.5 h-3.5', rot: '180deg' },
  { dx: '0px', dy: '132px', delay: '150ms', color: '#FFA42B', size: 'w-2.5 h-2.5', rot: '15deg' },
];

export const LiveGiftCelebrationOverlay: React.FC<{
  celebration: LiveGiftBurstPayload | null;
}> = ({ celebration }) => {
  if (!celebration) return null;
  const svgKey = resolveGiftVisualKey({
    id: celebration.giftId,
    name: celebration.giftName,
  });
  // High-tier screen celebration whenever someone gifts strictly MORE than 300 KM Coins
  const isHighTier = celebration.coins > 300;

  return (
    <div
      key={celebration.id}
      aria-live="polite"
      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center px-4 overflow-hidden"
    >
      <style>{`
        @keyframes kfxGiftFloatUp {
          0% { transform: translate3d(0, 28px, 0) scale(0.75); opacity: 0; }
          16% { transform: translate3d(0, 0, 0) scale(1.06); opacity: 1; }
          82% { transform: translate3d(0, -8px, 0) scale(1); opacity: 1; }
          100% { transform: translate3d(0, -34px, 0) scale(0.92); opacity: 0; }
        }
        @keyframes kfxMegaCelebrationLife {
          0% { transform: translate3d(0, 36px, 0) scale(0.62); opacity: 0; }
          14% { transform: translate3d(0, -6px, 0) scale(1.08); opacity: 1; }
          24% { transform: translate3d(0, 0, 0) scale(1); opacity: 1; }
          84% { transform: translate3d(0, -4px, 0) scale(1.01); opacity: 1; }
          100% { transform: translate3d(0, -40px, 0) scale(0.88); opacity: 0; }
        }
        @keyframes kfxMegaShockwave {
          0% { transform: scale(0.28); opacity: 0.92; }
          75% { transform: scale(1.65); opacity: 0.28; }
          100% { transform: scale(2.05); opacity: 0; }
        }
        @keyframes kfxConfettiBurst {
          0% { transform: translate3d(0, 0, 0) scale(0.35) rotate(0deg); opacity: 0; }
          18% { opacity: 1; }
          75% { opacity: 0.95; }
          100% { transform: translate3d(var(--kfx-dx), var(--kfx-dy), 0) scale(1.1) rotate(var(--kfx-rot)); opacity: 0; }
        }
        @keyframes kfxGiftPulseGlow {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.11); }
        }
        @keyframes kfxMegaScreenFlash {
          0% { opacity: 0; }
          16% { opacity: 0.45; }
          55% { opacity: 0.16; }
          100% { opacity: 0; }
        }
        @media (prefers-reduced-motion: reduce) {
          .kfx-gift-burst-anim,
          .kfx-mega-shockwave,
          .kfx-mega-confetti,
          .kfx-mega-backdrop { animation: none !important; }
        }
      `}</style>

      {isHighTier && (
        <>
          {/* Soft Screen-Wide Spotify Green & Gold Ambient Flash (auto-fades out) */}
          <div
            className="kfx-mega-backdrop absolute inset-0"
            style={{
              background:
                'radial-gradient(circle at 50% 48%, rgba(255, 208, 0, 0.34) 0%, rgba(29, 185, 84, 0.22) 38%, rgba(18, 18, 18, 0) 76%)',
              animation: 'kfxMegaScreenFlash 4.5s ease-out forwards',
            }}
          />

          {/* Expanding Shockwave Rings */}
          <div
            className="kfx-mega-shockwave absolute w-48 h-48 sm:w-64 sm:h-64 rounded-full border-2 border-[#FFD000]/80"
            style={{ animation: 'kfxMegaShockwave 1.55s cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
          />
          <div
            className="kfx-mega-shockwave absolute w-48 h-48 sm:w-64 sm:h-64 rounded-full border-2 border-[#1DB954]/75"
            style={{ animation: 'kfxMegaShockwave 1.85s cubic-bezier(0.16, 1, 0.3, 1) 180ms forwards' }}
          />

          {/* Radial Confetti & Starlight Particles */}
          <div className="absolute inset-0 flex items-center justify-center">
            {MEGA_BURST_PARTICLES.map((p, idx) => (
              <span
                key={idx}
                className={`kfx-mega-confetti absolute rounded-sm ${p.size}`}
                style={
                  {
                    backgroundColor: p.color,
                    boxShadow: `0 0 12px ${p.color}`,
                    '--kfx-dx': p.dx,
                    '--kfx-dy': p.dy,
                    '--kfx-rot': p.rot,
                    animation: `kfxConfettiBurst 2.1s cubic-bezier(0.16, 1, 0.3, 1) ${p.delay} forwards`,
                  } as React.CSSProperties
                }
              />
            ))}
          </div>
        </>
      )}

      <div
        className={`kfx-gift-burst-anim relative flex flex-col items-center text-center gap-2.5 px-6 py-5 rounded-3xl border backdrop-blur-md shadow-2xl max-w-[90%] ${
          isHighTier
            ? 'bg-gradient-to-br from-[#FFD000]/35 via-[#181818]/95 to-[#1DB954]/30 border-[#FFD000] shadow-[0_0_45px_rgba(255,208,0,0.4)]'
            : 'bg-[#181818]/95 border-[#1DB954]/65 shadow-black/60'
        }`}
        style={{
          animation: isHighTier
            ? 'kfxMegaCelebrationLife 4.6s cubic-bezier(0.16, 1, 0.3, 1) forwards'
            : 'kfxGiftFloatUp 3.4s cubic-bezier(0.22, 1, 0.36, 1) forwards',
        }}
      >
        {celebration.streakCount && celebration.streakCount > 1 && (
          <div className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-[#FFD000] to-[#FFA42B] text-[#050505] text-[10px] font-black uppercase tracking-wider shadow-lg">
            x{celebration.streakCount} Gift Combo
          </div>
        )}

        <div
          className={`kfx-gift-burst-anim rounded-2xl bg-black/55 border flex items-center justify-center shadow-lg ${
            isHighTier
              ? 'w-20 h-20 sm:w-24 sm:h-24 border-[#FFD000] shadow-[#FFD000]/35'
              : 'w-16 h-16 sm:w-20 sm:h-20 border-[#FFD000]/50'
          }`}
          style={{ animation: 'kfxGiftPulseGlow 0.95s ease-in-out infinite' }}
        >
          <KamweflexGiftSvg
            svgKey={svgKey}
            className={isHighTier ? 'w-14 h-14 sm:w-16 sm:h-16' : 'w-12 h-12 sm:w-14 sm:h-14'}
          />
        </div>

        <div className="space-y-1">
          <div className="text-[10px] font-black uppercase tracking-widest text-[#FFD000]">
            {isHighTier
              ? `Mega Live Gift · ${celebration.coins.toLocaleString()} KM Coins`
              : `Kamweflex Live Gift · ${celebration.animationStyle.replace('_', ' ')}`}
          </div>
          <div className="text-sm sm:text-lg font-black text-white leading-tight">
            {celebration.senderName} sent {celebration.giftName}
          </div>
          <div className="text-xs sm:text-sm font-extrabold font-mono-num text-[#1DB954]">
            🪙 {celebration.coins.toLocaleString()} KM Coins to {celebration.recipientName}
          </div>
        </div>
      </div>
    </div>
  );
};
