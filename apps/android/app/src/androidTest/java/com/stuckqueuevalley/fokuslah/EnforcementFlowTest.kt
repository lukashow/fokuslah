package com.stuckqueuevalley.fokuslah

import android.content.ComponentName
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.stuckqueuevalley.fokuslah.data.local.AndroidRuntimeExemptPackagesProvider
import com.stuckqueuevalley.fokuslah.data.local.EnforcementStateStore
import com.stuckqueuevalley.fokuslah.domain.enforcement.AllowedApps
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedEnforcementState
import com.stuckqueuevalley.fokuslah.service.FokuslahAccessibilityService
import com.stuckqueuevalley.fokuslah.ui.block.BlockScreen
import com.stuckqueuevalley.fokuslah.ui.block.UnlockUiState
import com.stuckqueuevalley.fokuslah.ui.permissions.PermissionStatusChecker
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahTheme
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith

/**
 * Instrumented Android enforcement tests (AC-AND-01..04, AC-ENF-09):
 * verifies DataStore persistence across store restarts, runtime dialer exemption,
 * BlockScreen rendering, notification snooze exemption, and expired-lease fail-open.
 */
@RunWith(AndroidJUnit4::class)
class EnforcementFlowTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun persistedLeaseSurvivesRestartBlocksDisallowedAppExemptsDialerAndUnlocksOnExpiry() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val exemptProvider = AndroidRuntimeExemptPackagesProvider(context)
        val store = EnforcementStateStore(context)
        val now = System.currentTimeMillis()
        val lease = PersistedEnforcementState(
            version = now,
            computedAtEpochMs = now,
            validUntilEpochMs = now + 900_000L,
            focusLockActive = true,
            focusSessionId = "5145ac7d-bcc9-4d85-bfd5-f83fe1d08a86",
            dailyLockActive = false,
            androidActive = true,
            blockedPackages = listOf("com.instagram.android"),
            suppressNotifications = true,
        )

        runBlocking {
            store.clear()
            assertTrue(store.saveIfNewer(lease))
        }

        // Simulate service restart hydrating directly from DataStore (AC-AND-03).
        val hydrated = runBlocking { store.getCurrent() }
        assertNotNull(hydrated)
        assertEquals(lease.version, hydrated!!.version)

        val exempt = exemptProvider.getExemptPackages()
        // AC-AND-01 / AC-ENF-09: disallowed app blocked; dialer and own package always allowed.
        assertTrue(AllowedApps.shouldBlockPackage("com.instagram.android", hydrated, exempt, now + 1000L))
        assertFalse(AllowedApps.shouldBlockPackage("com.google.android.dialer", hydrated, exempt, now + 1000L))
        assertFalse(AllowedApps.shouldBlockPackage(context.packageName, hydrated, exempt, now + 1000L))

        // AC-AND-02: blocked app notification snoozed; dialer notification untouched.
        assertNotNull(
            AllowedApps.computeNotificationSnoozeMs(
                "com.instagram.android",
                "social",
                hydrated,
                exempt,
                now + 1000L,
            ),
        )
        assertNull(
            AllowedApps.computeNotificationSnoozeMs(
                "com.google.android.dialer",
                "call",
                hydrated,
                exempt,
                now + 1000L,
            ),
        )

        // AC-AND-04: expired state unlocks both apps and notifications.
        val afterExpiry = hydrated.validUntilEpochMs + 1L
        assertFalse(AllowedApps.shouldBlockPackage("com.instagram.android", hydrated, exempt, afterExpiry))
        assertNull(
            AllowedApps.computeNotificationSnoozeMs(
                "com.instagram.android",
                "social",
                hydrated,
                exempt,
                afterExpiry,
            ),
        )

        runBlocking { store.clear() }
    }

    @Test
    fun blockScreenDisplaysBlockedAppGoHomeAndRequestUnlock() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        composeRule.setContent {
            FokuslahTheme {
                BlockScreen(
                    blockedAppName = "Instagram",
                    focusEndsAtEpochMs = System.currentTimeMillis() + 15 * 60_000L,
                    dailyLockOnly = false,
                    unlockState = UnlockUiState(),
                    onGoHome = {},
                    onPhraseChange = {},
                    onTemporaryUnlock = {},
                    onEmergencyUnlock = {},
                    onUnlocked = {},
                    onDismissSheet = {},
                )
            }
        }

        composeRule.onNodeWithText(context.getString(R.string.block_screen_title, "Instagram"))
            .assertIsDisplayed()
        composeRule.onNodeWithText(context.getString(R.string.block_screen_go_home))
            .assertIsDisplayed()
        composeRule.onNodeWithText(context.getString(R.string.block_screen_request_unlock))
            .assertIsDisplayed()
    }

    @Test
    fun permissionStatusCheckerMatchesBothFullAndShortenedComponentNames() {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val expected = ComponentName(context, FokuslahAccessibilityService::class.java)
        val full = expected.flattenToString()
        val short = expected.flattenToShortString()

        assertTrue(PermissionStatusChecker.matchesComponent("com.other/.Svc:$full", expected))
        assertTrue(PermissionStatusChecker.matchesComponent("com.other/.Svc:$short", expected))
        assertFalse(PermissionStatusChecker.matchesComponent("com.other/.Svc", expected))
    }
}
