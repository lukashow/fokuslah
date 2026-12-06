package com.stuckqueuevalley.fokuslah.ui.theme

import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext

private val LightColorScheme = lightColorScheme(
    primary = FokuslahInk,
    onPrimary = Color.White,
    primaryContainer = FokuslahLavender,
    onPrimaryContainer = FokuslahInk,
    secondary = FokuslahLavenderStrong,
    onSecondary = Color.White,
    secondaryContainer = FokuslahSky,
    onSecondaryContainer = FokuslahInk,
    tertiary = FokuslahSageStrong,
    onTertiary = Color.White,
    tertiaryContainer = FokuslahSage,
    onTertiaryContainer = FokuslahInk,
    background = FokuslahMist,
    onBackground = FokuslahInk,
    surface = Color(0xFFFFFFFF),
    onSurface = FokuslahInk,
    surfaceVariant = Color(0xFFECEEF3),
    onSurfaceVariant = FokuslahInkMuted,
    outline = Color(0x26141414),
    outlineVariant = Color(0x14141414),
    error = Color(0xFFC62828),
    onError = Color.White,
    errorContainer = Color(0xFFFFE4E2),
    onErrorContainer = Color(0xFF7A1515),
)

private val DarkColorScheme = darkColorScheme(
    primary = Color(0xFFFFFFFF),
    onPrimary = FokuslahInk,
    primaryContainer = Color(0xFF323454),
    onPrimaryContainer = Color(0xFFE9EAFF),
    secondary = Color(0xFFA7ABFF),
    onSecondary = FokuslahInk,
    secondaryContainer = Color(0xFF203647),
    onSecondaryContainer = Color(0xFFD9EFFE),
    tertiary = Color(0xFF9BE19D),
    onTertiary = FokuslahInk,
    tertiaryContainer = Color(0xFF213A27),
    onTertiaryContainer = Color(0xFFD9F6D0),
    background = FokuslahAuraDarkMid,
    onBackground = Color(0xFFF3F4F8),
    surface = Color(0xFF1D1E24),
    onSurface = Color(0xFFF3F4F8),
    surfaceVariant = Color(0xFF262831),
    onSurfaceVariant = Color(0xFFB3B7C4),
    outline = Color(0x33FFFFFF),
    outlineVariant = Color(0x1AFFFFFF),
    error = Color(0xFFFF8A80),
    onError = Color(0xFF4A0A0A),
    errorContainer = Color(0xFF5C1919),
    onErrorContainer = Color(0xFFFFDAD6),
)

val MaterialTheme.fokuslahColors: FokuslahExtendedColors
    @Composable
    @ReadOnlyComposable
    get() = LocalFokuslahColors.current

@Composable
fun FokuslahTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    dynamicColor: Boolean = false,
    content: @Composable () -> Unit,
) {
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            val context = LocalContext.current
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }
        darkTheme -> DarkColorScheme
        else -> LightColorScheme
    }
    val extendedColors = if (darkTheme) DarkFokuslahExtendedColors else LightFokuslahExtendedColors

    CompositionLocalProvider(LocalFokuslahColors provides extendedColors) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = FokuslahTypography,
            shapes = FokuslahShapes,
            content = content,
        )
    }
}
