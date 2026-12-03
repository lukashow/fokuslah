package com.stuckqueuevalley.fokuslah.domain.enforcement

data class AndroidAppRuleEntry(
    val packageName: String,
    val allowDuringFocus: Boolean,
    val allowBeforeDailyGoal: Boolean,
)

data class AndroidPolicyResult(
    val active: Boolean,
    val allowedPackages: List<String>,
    val suppressNotifications: Boolean,
)

/**
 * Pure Kotlin port of Android enforcement decision logic (BR-ENF-05, BR-ENF-06, BR-ENF-09,
 * BR-ENF-11, FR-AND-05, FR-AND-14). Zero Android framework imports so all rules run on the JVM
 * against the shared JSON vectors in `packages/shared/src/domain/__fixtures__/enforcement-vectors.json`.
 */
object AllowedApps {
    private val validCodeRegex =
        Regex("^[${EnforcementConstants.CROCKFORD_BASE32_ALPHABET}]{${EnforcementConstants.PAIRING_CODE_LENGTH}}$")

    private val exemptNotificationCategories = setOf("call", "alarm")

    /** Exact port of `androidPolicy()` in `packages/shared/src/domain/enforcement.ts`. */
    fun computeAndroidPolicy(
        focusActive: Boolean,
        dailyActive: Boolean,
        androidFocusEnabled: Boolean,
        androidDailyEnabled: Boolean,
        suppressNotifications: Boolean,
        rules: List<AndroidAppRuleEntry>,
        systemCritical: List<String>,
    ): AndroidPolicyResult {
        val f = androidFocusEnabled && focusActive
        val d = androidDailyEnabled && dailyActive
        if (!f && !d) {
            return AndroidPolicyResult(
                active = false,
                allowedPackages = emptyList(),
                suppressNotifications = false,
            )
        }
        val apps = rules
            .filter { rule -> (!f || rule.allowDuringFocus) && (!d || rule.allowBeforeDailyGoal) }
            .map { it.packageName }
        val allowed = (systemCritical + apps).toSet().sorted()
        return AndroidPolicyResult(
            active = true,
            allowedPackages = allowed,
            suppressNotifications = f && suppressNotifications,
        )
    }

    /** BR-ENF-09: offline lease expiry is exclusive; reject stale or equal versions. */
    fun isFreshState(
        validUntilEpochMs: Long,
        version: Long,
        nowEpochMs: Long,
        previousVersion: Long? = null,
    ): Boolean {
        if (validUntilEpochMs <= nowEpochMs) return false
        return previousVersion == null || version > previousVersion
    }

    /**
     * FR-ENF-06 / BR-ENF-05/06/09 / AC-AND-03/04 / AC-ENF-09:
     * Returns true iff [packageName] must be blocked right now.
     * Expired or missing state always fails open (unlocked).
     */
    fun shouldBlockPackage(
        packageName: String,
        state: PersistedEnforcementState?,
        runtimeExemptPackages: Set<String>,
        nowEpochMs: Long,
    ): Boolean {
        if (packageName.isBlank()) return false
        if (state == null || !state.androidActive) return false
        if (nowEpochMs >= state.validUntilEpochMs) return false
        if (packageName in runtimeExemptPackages) return false
        if (packageName in state.allowedPackages) return false
        return true
    }

    /**
     * BR-ENF-11 / FR-ENF-07 / FR-AND-14 / AC-AND-02:
     * Returns the OS snooze duration in milliseconds if the notification should be snoozed,
     * or null if it must pass through untouched.
     * - Applies ONLY under an active, unexpired focus lock with suppressNotifications=true.
     * - Daily lock alone never snoozes notifications.
     * - Always exempts runtime system-critical packages (dialer, SMS, own app, etc.),
     *   allowed packages, and categories CALL / ALARM.
     */
    fun computeNotificationSnoozeMs(
        packageName: String,
        category: String?,
        state: PersistedEnforcementState?,
        runtimeExemptPackages: Set<String>,
        nowEpochMs: Long,
    ): Long? {
        if (packageName.isBlank()) return null
        if (state == null || !state.androidActive || !state.focusLockActive || !state.suppressNotifications) {
            return null
        }
        val remainingMs = state.validUntilEpochMs - nowEpochMs
        if (remainingMs <= 0L) return null
        if (category?.lowercase() in exemptNotificationCategories) return null
        if (packageName in runtimeExemptPackages) return null
        if (packageName in state.allowedPackages) return null
        return minOf(EnforcementConstants.NOTIFICATION_SNOOZE_SLICE_MS, remainingMs)
    }

    /** Normalizes raw Crockford Base32 code input (BR-PAIR-01). */
    fun normalizePairingCode(raw: String): String? {
        val cleaned = raw
            .trim()
            .replace(Regex("[\\s-]+"), "")
            .uppercase()
            .replace('O', '0')
            .replace('I', '1')
            .replace('L', '1')
        return if (validCodeRegex.matches(cleaned)) cleaned else null
    }

    /**
     * Extracts a normalized lockdown pairing code from either a `fokuslah://lockdown?code=...`
     * URI or a bare 8-character Crockford Base32 code.
     */
    fun extractLockdownCode(input: String): String? {
        val trimmed = input.trim()
        if (trimmed.startsWith("fokuslah://", ignoreCase = true)) {
            val queryIndex = trimmed.indexOf('?')
            if (queryIndex < 0) return null
            val query = trimmed.substring(queryIndex + 1)
            for (part in query.split('&')) {
                val eq = part.indexOf('=')
                if (eq <= 0) continue
                val key = part.substring(0, eq)
                if (key.equals("code", ignoreCase = true)) {
                    return normalizePairingCode(part.substring(eq + 1))
                }
            }
            return null
        }
        return normalizePairingCode(trimmed)
    }
}
