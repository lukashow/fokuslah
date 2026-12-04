package com.stuckqueuevalley.fokuslah.domain.enforcement

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AllowedAppsTest {

    @Serializable
    private data class VectorFile(val cases: List<VectorCase>)

    @Serializable
    private data class VectorRule(
        val packageName: String,
        val blockDuringFocus: Boolean,
        val blockBeforeDailyGoal: Boolean,
    )

    @Serializable
    private data class VectorExpected(
        val active: Boolean,
        val blockedPackages: List<String>,
        val suppressNotifications: Boolean,
        val notificationSuppressionMode: String,
    )

    @Serializable
    private data class VectorCase(
        val name: String,
        val focusActive: Boolean,
        val dailyActive: Boolean,
        val androidFocusEnabled: Boolean,
        val androidDailyEnabled: Boolean,
        val suppressNotifications: Boolean,
        val notificationSuppressionMode: String,
        val systemCritical: List<String>,
        val rules: List<VectorRule>,
        val expected: VectorExpected,
    )

    private val json = Json { ignoreUnknownKeys = true }

    @Test
    fun passesAllSharedAndroidEnforcementVectors() {
        val stream = javaClass.classLoader?.getResourceAsStream("enforcement-vectors.json")
        assertNotNull("enforcement-vectors.json must be synced into test resources", stream)
        val parsed = json.decodeFromString<VectorFile>(stream!!.bufferedReader().use { it.readText() })
        assertTrue("Expected at least 6 shared vectors", parsed.cases.size >= 6)

        for (vector in parsed.cases) {
            val actual = AllowedApps.computeAndroidPolicy(
                focusActive = vector.focusActive,
                dailyActive = vector.dailyActive,
                androidFocusEnabled = vector.androidFocusEnabled,
                androidDailyEnabled = vector.androidDailyEnabled,
                suppressNotifications = vector.suppressNotifications,
                rules = vector.rules.map {
                    AndroidAppRuleEntry(it.packageName, it.blockDuringFocus, it.blockBeforeDailyGoal)
                },
                systemCritical = vector.systemCritical,
                notificationSuppressionMode = NotificationSuppressionMode.fromWire(
                    vector.notificationSuppressionMode,
                ),
            )
            assertEquals("active mismatch in ${vector.name}", vector.expected.active, actual.active)
            assertEquals(
                "blockedPackages mismatch in ${vector.name}",
                vector.expected.blockedPackages,
                actual.blockedPackages,
            )
            assertEquals(
                "suppressNotifications mismatch in ${vector.name}",
                vector.expected.suppressNotifications,
                actual.suppressNotifications,
            )
            assertEquals(
                "notificationSuppressionMode mismatch in ${vector.name}",
                NotificationSuppressionMode.fromWire(vector.expected.notificationSuppressionMode),
                actual.notificationSuppressionMode,
            )
        }
    }

    @Test
    fun blocksBlacklistedAppsWhileValidAndUnlocksWhenExpiredOrExempt() {
        val now = 1_700_000_000_000L
        val state = PersistedEnforcementState(
            version = 10L,
            computedAtEpochMs = now,
            validUntilEpochMs = now + 900_000L,
            focusLockActive = true,
            focusSessionId = "session-1",
            dailyLockActive = false,
            androidActive = true,
            blockedPackages = listOf("com.instagram.android", "com.google.android.dialer"),
            suppressNotifications = true,
            notificationSuppressionMode = NotificationSuppressionMode.BLOCKED_APPS,
        )
        val runtimeExempt = setOf("com.google.android.dialer", "com.stuckqueuevalley.fokuslah")

        // AC-ENF-09: blocklisted app blocked; unlisted app, dialer, and own app remain open.
        assertTrue(AllowedApps.shouldBlockPackage("com.instagram.android", state, runtimeExempt, now + 1000L))
        assertFalse(AllowedApps.shouldBlockPackage("com.notion.id", state, runtimeExempt, now + 1000L))
        assertFalse(AllowedApps.shouldBlockPackage("com.google.android.dialer", state, runtimeExempt, now + 1000L))
        assertFalse(AllowedApps.shouldBlockPackage("com.stuckqueuevalley.fokuslah", state, runtimeExempt, now + 1000L))

        // AC-AND-04: expired lease fails open (unlocks everything).
        assertFalse(
            AllowedApps.shouldBlockPackage("com.instagram.android", state, runtimeExempt, state.validUntilEpochMs),
        )
        assertFalse(AllowedApps.isFreshState(state.validUntilEpochMs, state.version, state.validUntilEpochMs))
        assertFalse(AllowedApps.isFreshState(state.validUntilEpochMs, 10L, now + 1000L, previousVersion = 10L))
        assertTrue(AllowedApps.isFreshState(state.validUntilEpochMs, 11L, now + 1000L, previousVersion = 10L))
    }

    @Test
    fun snoozesNotificationsAccordingToSuppressionModeAndExemptsDialerCallAlarm() {
        val now = 1_700_000_000_000L
        val blockedOnlyState = PersistedEnforcementState(
            version = 10L,
            computedAtEpochMs = now,
            validUntilEpochMs = now + 900_000L,
            focusLockActive = true,
            dailyLockActive = false,
            androidActive = true,
            blockedPackages = listOf("com.instagram.android"),
            suppressNotifications = true,
            notificationSuppressionMode = NotificationSuppressionMode.BLOCKED_APPS,
        )
        val runtimeExempt = setOf("com.google.android.dialer", "com.stuckqueuevalley.fokuslah")

        // BLOCKED_APPS mode: blocked app snoozed; unlisted app, dialer, CALL, and ALARM pass through.
        assertEquals(
            EnforcementConstants.NOTIFICATION_SNOOZE_SLICE_MS,
            AllowedApps.computeNotificationSnoozeMs("com.instagram.android", "social", blockedOnlyState, runtimeExempt, now),
        )
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.notion.id", "msg", blockedOnlyState, runtimeExempt, now))
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.google.android.dialer", "msg", blockedOnlyState, runtimeExempt, now))
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.instagram.android", "call", blockedOnlyState, runtimeExempt, now))
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.instagram.android", "alarm", blockedOnlyState, runtimeExempt, now))

        // ALL_NON_EXEMPT mode: unlisted apps are also snoozed, while dialer/CALL/ALARM remain exempt.
        val allNonExemptState = blockedOnlyState.copy(
            notificationSuppressionMode = NotificationSuppressionMode.ALL_NON_EXEMPT,
        )
        assertEquals(
            EnforcementConstants.NOTIFICATION_SNOOZE_SLICE_MS,
            AllowedApps.computeNotificationSnoozeMs("com.notion.id", "msg", allNonExemptState, runtimeExempt, now),
        )
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.google.android.dialer", "msg", allNonExemptState, runtimeExempt, now))
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.notion.id", "call", allNonExemptState, runtimeExempt, now))

        // Bounded by remaining lease when close to expiry, and null once expired (AC-AND-04).
        assertEquals(
            5_000L,
            AllowedApps.computeNotificationSnoozeMs(
                "com.instagram.android",
                null,
                blockedOnlyState,
                runtimeExempt,
                blockedOnlyState.validUntilEpochMs - 5_000L,
            ),
        )
        assertNull(
            AllowedApps.computeNotificationSnoozeMs(
                "com.instagram.android",
                null,
                blockedOnlyState,
                runtimeExempt,
                blockedOnlyState.validUntilEpochMs,
            ),
        )

        // BR-ENF-11: daily lock alone never snoozes notifications.
        val dailyOnly = blockedOnlyState.copy(focusLockActive = false, dailyLockActive = true)
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.instagram.android", null, dailyOnly, runtimeExempt, now))
    }

    @Test
    fun extractsAndNormalizesLockdownDeepLinkAndRawCodes() {
        assertEquals("ABCD1234", AllowedApps.extractLockdownCode("fokuslah://lockdown?code=abcd-1234"))
        assertEquals("01101234", AllowedApps.extractLockdownCode("oIl0-1234"))
        assertNull(AllowedApps.extractLockdownCode("fokuslah://lockdown?code=BAD"))
        assertNull(AllowedApps.extractLockdownCode("https://fokuslah.app/lockdown"))
    }
}
