package com.stuckqueuevalley.fokuslah.domain.enforcement

import com.stuckqueuevalley.fokuslah.ui.allowlist.AllowlistAppRow
import com.stuckqueuevalley.fokuslah.ui.allowlist.AllowlistUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AppCategoryClassifierTest {

    @Test
    fun classifiesCuratedPackagesAcrossAllFiveCategories() {
        assertEquals(
            AppPresetCategory.MESSAGING,
            AppCategoryClassifier.classify("com.whatsapp", SystemAppCategory.SOCIAL),
        )
        assertEquals(
            AppPresetCategory.SOCIAL_MEDIA,
            AppCategoryClassifier.classify("com.instagram.android", SystemAppCategory.OTHER),
        )
        assertEquals(
            AppPresetCategory.SOCIAL_MEDIA,
            AppCategoryClassifier.classify("com.xingin.xhs", SystemAppCategory.OTHER),
        )
        assertEquals(
            AppPresetCategory.VIDEO_ENTERTAINMENT,
            AppCategoryClassifier.classify("com.google.android.youtube", SystemAppCategory.OTHER),
        )
        assertEquals(
            AppPresetCategory.SHOPPING,
            AppCategoryClassifier.classify("com.shopee.my", SystemAppCategory.OTHER),
        )
        assertEquals(
            AppPresetCategory.GAMES,
            AppCategoryClassifier.classify("com.mobile.legends", SystemAppCategory.OTHER),
        )
    }

    @Test
    fun fallsBackToNativeAndroidCategoryForUnknownApps() {
        assertEquals(
            AppPresetCategory.GAMES,
            AppCategoryClassifier.classify("com.indie.unknown.game", SystemAppCategory.GAME),
        )
        assertEquals(
            AppPresetCategory.SOCIAL_MEDIA,
            AppCategoryClassifier.classify("com.new.social.app", SystemAppCategory.SOCIAL),
        )
        assertEquals(
            AppPresetCategory.VIDEO_ENTERTAINMENT,
            AppCategoryClassifier.classify("com.new.stream.video", SystemAppCategory.VIDEO),
        )
        assertEquals(
            AppPresetCategory.VIDEO_ENTERTAINMENT,
            AppCategoryClassifier.classify("com.new.music.player", SystemAppCategory.AUDIO),
        )
        assertNull(
            AppCategoryClassifier.classify("com.example.calculator", SystemAppCategory.OTHER),
        )
    }

    @Test
    fun presetCategoriesSummarizeCountsAndExcludeSystemCriticalApps() {
        val state = AllowlistUiState(
            isLoading = false,
            apps = listOf(
                AllowlistAppRow("com.game.a", "Game A", isSystemCritical = false, isBlocked = true, category = AppPresetCategory.GAMES),
                AllowlistAppRow("com.game.b", "Game B", isSystemCritical = false, isBlocked = true, category = AppPresetCategory.GAMES),
                AllowlistAppRow("com.social.a", "Social A", isSystemCritical = false, isBlocked = true, category = AppPresetCategory.SOCIAL_MEDIA),
                AllowlistAppRow("com.social.b", "Social B", isSystemCritical = false, isBlocked = false, category = AppPresetCategory.SOCIAL_MEDIA),
                AllowlistAppRow("com.system.msg", "System SMS", isSystemCritical = true, isBlocked = false, category = AppPresetCategory.MESSAGING),
            ),
        )

        val summaries = state.presetCategories
        assertEquals(2, summaries.size)

        val games = summaries.first { it.category == AppPresetCategory.GAMES }
        assertEquals(2, games.totalCount)
        assertEquals(2, games.blockedCount)
        assertTrue(games.isFullyEnabled)

        val social = summaries.first { it.category == AppPresetCategory.SOCIAL_MEDIA }
        assertEquals(2, social.totalCount)
        assertEquals(1, social.blockedCount)
        assertFalse(social.isFullyEnabled)
    }
}
