package com.stuckqueuevalley.fokuslah.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

// Core brand palette ported from apps/web/styles/globals.css
val FokuslahInk = Color(0xFF141414)
val FokuslahInkMuted = Color(0xFF52545E)
val FokuslahLavender = Color(0xFFD3D5FD)
val FokuslahLavenderStrong = Color(0xFF5458D6)
val FokuslahSky = Color(0xFFC6E4F8)
val FokuslahWater = Color(0xFF8FD0F2)
val FokuslahWaterDark = Color(0xFF5DA7DD)
val FokuslahSage = Color(0xFFD1F2C4)
val FokuslahSageStrong = Color(0xFF2B6B36)
val FokuslahPeach = Color(0xFFFDE2D2)
val FokuslahMist = Color(0xFFF8F8F9)
val FokuslahAlertRed = Color(0xFFEF4444)
val FokuslahAlertRedBorder = Color(0xFFDC2626)
val FokuslahAlertRedActionText = Color(0xFFB91C1C)

val FokuslahAuraLightStart = Color(0xFFEBE3DF)
val FokuslahAuraLightMid = Color(0xFFF3F0F4)
val FokuslahAuraLightEnd = Color(0xFFDCE5EB)

val FokuslahAuraDarkStart = Color(0xFF16161A)
val FokuslahAuraDarkMid = Color(0xFF121316)
val FokuslahAuraDarkEnd = Color(0xFF171923)

@Immutable
data class FokuslahExtendedColors(
    val auraStart: Color,
    val auraMid: Color,
    val auraEnd: Color,
    val cardSurface: Color,
    val cardBorder: Color,
    val navSurface: Color,
    val lavenderTile: Color,
    val onLavenderTile: Color,
    val skyTile: Color,
    val onSkyTile: Color,
    val waterTile: Color,
    val onWaterTile: Color,
    val sageTile: Color,
    val onSageTile: Color,
    val peachTile: Color,
    val onPeachTile: Color,
    val mistTile: Color,
    val onMistTile: Color,
    val ringTrack: Color,
    val accentIndigo: Color,
)

val LightFokuslahExtendedColors = FokuslahExtendedColors(
    auraStart = FokuslahAuraLightStart,
    auraMid = FokuslahAuraLightMid,
    auraEnd = FokuslahAuraLightEnd,
    cardSurface = Color(0xEBFFFFFF),
    cardBorder = Color(0xCCFFFFFF),
    navSurface = Color(0xF5FFFFFF),
    lavenderTile = FokuslahLavender,
    onLavenderTile = FokuslahInk,
    skyTile = FokuslahSky,
    onSkyTile = FokuslahInk,
    waterTile = FokuslahWater,
    onWaterTile = FokuslahInk,
    sageTile = FokuslahSage,
    onSageTile = FokuslahInk,
    peachTile = FokuslahPeach,
    onPeachTile = FokuslahInk,
    mistTile = FokuslahMist,
    onMistTile = FokuslahInkMuted,
    ringTrack = Color(0xFFE6E6EC),
    accentIndigo = FokuslahLavenderStrong,
)

val DarkFokuslahExtendedColors = FokuslahExtendedColors(
    auraStart = FokuslahAuraDarkStart,
    auraMid = FokuslahAuraDarkMid,
    auraEnd = FokuslahAuraDarkEnd,
    cardSurface = Color(0xEB1D1E24),
    cardBorder = Color(0x1FFFFFFF),
    navSurface = Color(0xF51A1B21),
    lavenderTile = Color(0xFF2D2E4A),
    onLavenderTile = Color(0xFFE7E8FF),
    skyTile = Color(0xFF1E3242),
    onSkyTile = Color(0xFFDDF0FD),
    waterTile = Color(0xFF1B3A4E),
    onWaterTile = Color(0xFFD7F0FF),
    sageTile = Color(0xFF1F3826),
    onSageTile = Color(0xFFDDF6D4),
    peachTile = Color(0xFF422C22),
    onPeachTile = Color(0xFFFFEAE0),
    mistTile = Color(0xFF24262E),
    onMistTile = Color(0xFFC5C7D0),
    ringTrack = Color(0xFF2B2D36),
    accentIndigo = Color(0xFFA7ABFF),
)

val LocalFokuslahColors = staticCompositionLocalOf { LightFokuslahExtendedColors }
