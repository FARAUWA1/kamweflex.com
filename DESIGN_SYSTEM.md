# Kamweflex Design System — Spotify Obsidian & Adaptive Light

This document is the canonical visual design specification shared between the **Kamweflex React/Tailwind Web Platform** (`src/`) and the **Pure Native Kotlin / Jetpack Compose Android Application** (`android/`).

Any designer, AI assistant (including ChatGPT), or engineer iterating on Kamweflex UI **must** preserve these exact color tokens, typographic roles, elevation hierarchy, and component layouts so Web and Android remain in 1:1 visual parity.

> **Immutable Asset Lock**: The native Android launcher icon (`android/app/ic_launcher-master.webp`, `ic_launcher_foreground.png`, `mipmap-*/ic_launcher*.png`, and `#000000` `ic_launcher_background`) is permanently locked in `android/app/launcher-icon-lock.json`. Never redesign, regenerate, or alter it.

---

## 1. Core Brand & Surface Tokens

### 1.1 Spotify Obsidian Dark Mode (Default Theme)

| Semantic Token | Hex | Web (`--kfx-*` / Tailwind) | Android (`KamweflexTheme.kt` / `LocalKamweflexColors`) | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Chrome / Nav / Dock** | `#000000` | `bg-black` | `palette.chrome` | Desktop left rail, mobile bottom navigation bar, docked bottom mini-player, full-bleed stage backdrop |
| **Obsidian Canvas** | `#121212` | `--kfx-bg: #121212` (`bg-[#121212]`) | `palette.background` | Primary scrollable viewport background |
| **Surface Card** | `#181818` | `--kfx-surface: #181818` (`kf-surface`, `bg-[#181818]`) | `palette.surface` | Track cards, album/playlist tiles, modals, sheets, Artist Studio cards |
| **Elevated Control / Input** | `#242424` | `--kfx-muted: #242424` (`bg-[#242424]`) | `palette.surfaceElevated` (`#282828`) | Secondary chips, dark form inputs, inactive pills |
| **Elevated Action Button** | `#282828` | `bg-[#282828]` / `border-[#282828]` | `palette.surfaceElevated` | Elevated buttons (`My Profile`, `Withdraw Funds`), hairlines, card dividers |
| **Spotify Green (Primary)** | `#1DB954` | `--kfx-primary: #1db954` | `palette.primaryAccent` | Primary Play CTA, verified badges, Paystack Deposit CTA, active nav/player accents |
| **Spotify Green Bright (Hover)** | `#1ED760` | `--kfx-secondary: #1ed760` | `Color(0xFF1ED760)` | Gradient end on `.kfx-neon-btn` and hover states |
| **KM Coin Gold (Highlight)** | `#FFD000` | `--kfx-highlight: #ffd000` | `palette.secondaryAccent` | Strictly reserved for KM Coins, Premium badges, Mega Gifts, and Upload Track CTAs |
| **Warm Amber Gradient End** | `#FFA42B` | `--kfx-warm: #ffa42b` | `Color(0xFFFFA42B)` | Gradient end on `.kfx-warm-btn` (Upload / Highlight CTAs) |
| **Primary Text** | `#FFFFFF` | `text-white` | `palette.textPrimary` | Headings, song titles, button labels on dark surfaces |
| **Secondary Metadata** | `#B3B3B3` | `--kfx-text-muted: #b3b3b3` | `palette.textMuted` | Artist names, durations, secondary descriptions |
| **Subtle Placeholder** | `#7A7A7A` | `placeholder:text-[#7A7A7A]` | `Color(0xFF7A7A7A)` | Input placeholders & muted micro-labels |
| **On Bright Accent Text** | `#050505` | `text-[#050505]` | `Color.Black` | High-contrast dark ink rendered ON `#1DB954` or `#FFD000` buttons |
| **Error / Live Alert** | `#E91429` | `text-rose-500` / `bg-rose-600` | `palette.danger` | Destructive actions, errors, live broadcast pill |

### 1.2 Adaptive Light Mode

| Semantic Token | Hex | Web | Android | Usage |
| :--- | :--- | :--- | :--- | :--- |
| **Canvas** | `#F5F6F5` | `--kfx-bg: #f5f6f5` | `palette.background` | Primary light viewport |
| **Surface Card** | `#FFFFFF` | `--kfx-surface: #ffffff` | `palette.surface` | Cards, panels, sheets |
| **Elevated Control** | `#EAEAEA` | `--kfx-muted: #eaeaea` | `palette.surfaceElevated` | Elevated buttons (`My Profile`, `Withdraw Funds`), tabs |
| **Border / Hairline** | `#E4E4E7` | `--kfx-border: #e4e4e7` | `palette.border` (`#E2E5E2`) | Clean 1px dividers |
| **Accessible Spotify Green** | `#15803D` | `text-[#15803D]` | `palette.primaryAccent` | Text/icons requiring WCAG AA contrast on white/light surfaces |
| **Primary Text** | `#111827` | `text-zinc-900` | `palette.textPrimary` | Headings & primary copy |
| **Secondary Text** | `#4B5563` | `--kfx-text-muted: #4b5563` | `palette.textMuted` | Subtitles & metadata |

### 1.3 Legacy Theme Migration Rule
- `DEFAULT_THEME_SETTINGS` in `src/types.ts` uses `presetName: 'Spotify Obsidian — Default'`, `primaryAccent: '#1DB954'`, `secondaryAccent: '#1ED760'`, `highlightAccent: '#FFD000'`, `warmAccent: '#FFA42B'`, `darkBgColor: '#121212'`, `darkCardSurface: '#181818'`, `lightBgColor: '#F5F6F5'`, `lightCardSurface: '#FFFFFF'`, `borderColor: '#282828'`.
- `PlatformContext.tsx` preserves `isLegacyAmberDefaultTheme()` to transparently upgrade old cached neon/forest themes to `'Spotify Obsidian — Default'` when loaded from Firestore or `localStorage`. **Do not remove that helper.**

---

## 2. Typography & Numeric Precision

- **Display Headings**: `Outfit` (700–900 bold/black, tight tracking `-0.02em`). On Android: Material `FontWeight.ExtraBold` / `FontWeight.Black`.
- **Body & UI Controls**: `Plus Jakarta Sans` (500–700). Clean high-legibility sans-serif.
- **Metrics, Prices, Timestamps & ISRC/UPC**: `JetBrains Mono` with `font-variant-numeric: tabular-nums` (`.font-mono-num`) so wallet balances, Naira payouts, playback timers (`02:41`), and stream counters never jitter.

---

## 3. Shape, Elevation & Interaction Grammar

- **Cards & Studio Modules**: `rounded-2xl` (16dp) to `rounded-3xl` (24dp), hairline border `1px solid #282828` (dark) or `#E4E4E7` (light), minimal drop shadows.
- **Primary Play & Browse Pills**: Circular play FAB (`rounded-full`, `#1DB954`, `#050505` triangle icon, subtle scale `1.04` hover), horizontal filter chips (`All`, `Music`, `Videos`, `Live TV`, genres) in `rounded-full`.
- **Anti-Clutter Rule**: No fake equalizer bars, telemetry badges, or status lights in consumer views. Keep track rows scannable: `56px` square cover art (`rounded-lg`), 1-line bold title, 1-line `#B3B3B3` artist/genre subtitle, duration, and save/overflow actions.

---

## 4. Layout & Signature Screen Specifications

### 4.1 Global Shell (Spotify Three-Zone Desktop + Mobile App Bar)
1. **Desktop Left Rail (`w-64`, `#000000`)**: Kamweflex logo (`kamweflex_logo_transparent_under200kb_3ba1cb22.webp`), primary navigation (`Home`, `Search`, `Your Library`, `Social`, `Live TV`), quick links (`Albums`, `Playlists`, `Videos`, `Spotify`, `Wallet`, `Artist Studio`, `Admin`).
2. **Main Scrollable Canvas (`#121212` / `#F5F6F5`)**:
   - Sticky translucent top bar (`backdrop-blur-md`) with instant search input, theme toggle, notifications bell, KM Coin wallet chip (`#FFD000`), and account avatar.
   - Top Announcement Banner (optional admin-controlled slim bar).
3. **Optional Right Context Panel (`RightInfoSidebar.tsx`)**: Now-Playing track art, artist bio card, next-in-queue list, and quick synced karaoke snippet.
4. **Docked Bottom Mini-Player (`#000000` / `#181818`, border-top `#282828`)**:
   - Left: Cover art + title + artist + save (`KamweflexSaveIcon`).
   - Center: Shuffle, Previous, circular `#FFFFFF` or `#1DB954` Play/Pause button, Next, Repeat + thin `#1DB954` progress scrubber.
   - Right: Synced Lyrics button, Queue drawer, Volume slider, Fullscreen Expand toggle.
5. **Mobile Bottom Nav (`#000000`, `MobileBottomNav.tsx` & Android `NavigationBar`)**:
   - `Home`, `Search`, `Library`, `Social`, `Studio` (`Artist Studio` / `Live TV`).

### 4.2 Fullscreen Music Player (`AdvancedMusicPlayer.tsx` & `KamweflexPlayerCompose.kt`)
- **Artwork Dominant Stage**: Blurred ambient album-color backdrop (`#121212` base), centered crisp square album art (`rounded-2xl`, `shadow-2xl`).
- **Interactive Synced Karaoke Lyrics**: Auto-scrolling stanza view powered by `KaraokeLyricsViewer.tsx`, active line `#FFFFFF` bold (`#1DB954` word highlight), inactive lines `#B3B3B3`.
- **Android Hardware Parity**: Backed directly by Media3 `ExoPlayer` + `MediaSessionService` with lock-screen artwork, notification transport controls, and hardware volume/Bluetooth headset support.

### 4.3 Artist Studio (`ArtistDashboard.tsx` & `ArtistStudioScreen.kt`) — Exact 2×2 Parity
Both Web and Native Android **must** render the exact same 2×2 primary action grid at the top of the Artist Studio header:
- **Row 1, Left — `My Profile`**: Elevated dark surface `#282828` (light: `#EAEAEA`), white text `#FFFFFF` (light: `#111827`), `#1DB954` icon (light: `#15803D`), hairline `#3E3E3E` border.
- **Row 1, Right — `Deposit (Paystack)`**: Primary Spotify Green `#1DB954`, dark ink `#050505`, bold.
- **Row 2, Left — `Withdraw Funds`**: Elevated dark surface `#282828` (light: `#EAEAEA`), white text `#FFFFFF` (light: `#111827`), `#1DB954` icon (light: `#15803D`), hairline `#3E3E3E` border.
- **Row 2, Right — `Upload Track`**: Warm Gold `.kfx-warm-btn` (`#FFD000` -> `#FFA42B`), dark ink `#050505`, bold.
- **Below 2×2 Grid**: Full-width `Go Live Portrait Broadcast` button + **Native Android App (APK) Download Card** (explicitly stating *Pure Kotlin + Jetpack Compose + Media3 ExoPlayer · Zero WebView*).
- **Section Tabs**: Includes `Overview`, `My Tracks`, `Global Distribution (16+)` (`ArtistSectionTab.DISTRIBUTION`), `Karaoke Lyrics Studio`, `Upload Music / Video`, `Repair Media`, `Wallet & Transactions`, `Messages with Admin`, `Artist Profile`.

### 4.4 Global 16-DSP Distribution UI (`ArtistSectionTab.DISTRIBUTION`)
- Displays release metadata (`ISRC: NG-KFX-YY-NNNNN`, `UPC-A: 89045...`), **DDEX ERN 4.3 XML** download button, JSON Catalog / MRSS links, one-click **"Submit to All 16 DSPs"** trigger, **"Sync Live Storefront Links"** scanner, and a responsive grid of all 16 music platforms with status badges (`live`, `delivered`, `submitted`, `pending_verification`), clickable verified storefront URLs, and manual storefront link submission fields.
