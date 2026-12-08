package com.kamweflex.app.ui

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import com.kamweflex.app.ThemeSettings

@Immutable
data class KamweflexPalette(
    val isDark: Boolean,
    val chrome: Color,
    val background: Color,
    val surface: Color,
    val surfaceElevated: Color,
    val border: Color,
    val primaryAccent: Color,
    val secondaryAccent: Color,
    val textPrimary: Color,
    val textMuted: Color,
    val danger: Color
)

val LocalKamweflexColors = staticCompositionLocalOf {
    KamweflexPalette(
        isDark = true,
        chrome = Color(0xFF000000),
        background = Color(0xFF121212),
        surface = Color(0xFF181818),
        surfaceElevated = Color(0xFF282828),
        border = Color(0xFF282828),
        primaryAccent = Color(0xFF1DB954),
        secondaryAccent = Color(0xFFFFD000),
        textPrimary = Color(0xFFFFFFFF),
        textMuted = Color(0xFFB3B3B3),
        danger = Color(0xFFE91429)
    )
}

fun parseHexColorOr(raw: String?, fallback: Color): Color {
    val clean = raw?.trim().orEmpty()
    if (!clean.startsWith("#")) return fallback
    return runCatching {
        val parsed = android.graphics.Color.parseColor(clean)
        Color(parsed)
    }.getOrDefault(fallback)
}

@Composable
fun KamweflexTheme(
    settings: ThemeSettings,
    darkOverride: Boolean?,
    content: @Composable () -> Unit
) {
    val isDark = darkOverride ?: (settings.defaultThemeMode != "light")
    val spotifyGreen = parseHexColorOr(settings.primaryAccent, Color(0xFF1DB954))
    val gold = parseHexColorOr(settings.secondaryAccent, Color(0xFFFFD000))

    val palette = if (isDark) {
        KamweflexPalette(
            isDark = true,
            chrome = Color(0xFF000000),
            background = parseHexColorOr(settings.darkBgColor, Color(0xFF121212)),
            surface = parseHexColorOr(settings.darkCardColor, Color(0xFF181818)),
            surfaceElevated = Color(0xFF282828),
            border = Color(0xFF282828),
            primaryAccent = spotifyGreen,
            secondaryAccent = gold,
            textPrimary = Color(0xFFFFFFFF),
            textMuted = Color(0xFFB3B3B3),
            danger = Color(0xFFE91429)
        )
    } else {
        KamweflexPalette(
            isDark = false,
            chrome = Color(0xFFFFFFFF),
            background = parseHexColorOr(settings.lightBgColor, Color(0xFFF5F6F5)),
            surface = Color(0xFFFFFFFF),
            surfaceElevated = Color(0xFFEAEAEA),
            border = Color(0xFFE2E5E2),
            primaryAccent = Color(0xFF15803D),
            secondaryAccent = Color(0xFFD97706),
            textPrimary = Color(0xFF111827),
            textMuted = Color(0xFF4B5563),
            danger = Color(0xFFDC2626)
        )
    }

    val m3Scheme = if (isDark) {
        darkColorScheme(
            primary = palette.primaryAccent,
            onPrimary = Color.Black,
            secondary = palette.secondaryAccent,
            onSecondary = Color.Black,
            background = palette.background,
            onBackground = palette.textPrimary,
            surface = palette.surface,
            onSurface = palette.textPrimary,
            surfaceVariant = palette.surfaceElevated,
            outline = palette.border,
            error = palette.danger
        )
    } else {
        lightColorScheme(
            primary = palette.primaryAccent,
            onPrimary = Color.White,
            secondary = palette.secondaryAccent,
            onSecondary = Color.Black,
            background = palette.background,
            onBackground = palette.textPrimary,
            surface = palette.surface,
            onSurface = palette.textPrimary,
            surfaceVariant = palette.surfaceElevated,
            outline = palette.border,
            error = palette.danger
        )
    }

    CompositionLocalProvider(LocalKamweflexColors provides palette) {
        MaterialTheme(colorScheme = m3Scheme, content = content)
    }
}
