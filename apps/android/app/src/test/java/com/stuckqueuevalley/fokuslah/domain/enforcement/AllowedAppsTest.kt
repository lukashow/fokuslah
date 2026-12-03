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
        val allowDuringFocus: Boolean,
        val allowBeforeDailyGoal: Boolean,
    )

    @Serializable
    private data class VectorExpected(
        val active: Boolean,
        val allowedPackages: List<String>,
        val suppressNotifications: Boolean,
    )

    @Serializable
    private data class VectorCase(
        val name: String,
        val focusActive: Boolean,
        val dailyActive: Boolean,
        val androidFocusEnabled: Boolean,
        val androidDailyEnabled: Boolean,
        val suppressNotifications: Boolean,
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
                    AndroidAppRuleEntry(it.packageName, it.allowDuringFocus, it.allowBeforeDailyGoal)
                },
                systemCritical = vector.systemCritical,
            )
            assertEquals("active mismatch in ${vector.name}", vector.expected.active, actual.active)
            assertEquals(
                "allowedPackages mismatch in ${vector.name}",
                vector.expected.allowedPackages,
                actual.allowedPackages,
            )
            assertEquals(
                "suppressNotifications mismatch in ${vector.name}",
                vector.expected.suppressNotifications,
                actual.suppressNotifications,
            )
        }
    }

    @Test
    fun blocksDisallowedAppsWhileValidAndUnlocksWhenExpiredOrExempt() {
        val now = 1_700_000_000_000L
        val state = PersistedEnforcementState(
            version = 10L,
            computedAtEpochMs = now,
            validUntilEpochMs = now + 900_000L,
            focusLockActive = true,
            focusSessionId = "session-1",
            dailyLockActive = false,
            androidActive = true,
            allowedPackages = listOf("com.notion.id", "com.android.settings"),
            suppressNotifications = true,
        )
        val runtimeExempt = setOf("com.google.android.dialer", "com.stuckqueuevalley.fokuslah")

        // AC-ENF-09: disallowed app blocked; dialer and allowed app open.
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
    fun snoozesBlockedAppNotificationsOnlyDuringUnexpiredFocusLockAndExemptsDialerCallAlarm() {
        val now = 1_700_000_000_000L
        val focusState = PersistedEnforcementState(
            version = 10L,
            computedAtEpochMs = now,
            validUntilEpochMs = now + 900_000L,
            focusLockActive = true,
            dailyLockActive = false,
            androidActive = true,
            allowedPackages = listOf("com.notion.id"),
            suppressNotifications = true,
        )
        val runtimeExempt = setOf("com.google.android.dialer", "com.stuckqueuevalley.fokuslah")

        // AC-AND-02: blocked app snoozed; dialer, allowed app, CALL, and ALARM exempt.
        assertEquals(
            EnforcementConstants.NOTIFICATION_SNOOZE_SLICE_MS,
            AllowedApps.computeNotificationSnoozeMs("com.instagram.android", "social", focusState, runtimeExempt, now),
        )
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.google.android.dialer", "msg", focusState, runtimeExempt, now))
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.notion.id", "msg", focusState, runtimeExempt, now))
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.instagram.android", "call", focusState, runtimeExempt, now))
        assertNull(AllowedApps.computeNotificationSnoozeMs("com.instagram.android", "alarm", focusState, runtimeExempt, now))

        // Bounded by remaining lease when close to expiry, and null once expired (AC-AND-04).
        assertEquals(
            5_000L,
            AllowedApps.computeNotificationSnoozeMs(
                "com.instagram.android",
                null,
                focusState,
                runtimeExempt,
                focusState.validUntilEpochMs - 5_000L,
            ),
        )
        assertNull(
            AllowedApps.computeNotificationSnoozeMs(
                "com.instagram.android",
                null,
                focusState,
                runtimeExempt,
                focusState.validUntilEpochMs,
            ),
        )

        // BR-ENF-11: daily lock alone never snoozes notifications.
        val dailyOnly = focusState.copy(focusLockActive = false, dailyLockActive = true)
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
