package com.stuckqueuevalley.fokuslah.domain.enforcement

/**
 * Enforcement constants synced with `packages/shared/src/constants/limits.ts`
 * (checked in `LimitsGeneratedTest`).
 */
object EnforcementConstants {
    const val ANDROID_APP_RULE_MAX: Int = 300
    const val TEMP_UNLOCK_MAX_MINUTES: Int = 15
    const val EMERGENCY_UNLOCK_MINUTES: Int = 5
    const val EMERGENCY_UNLOCK_DAILY_MAX: Int = 3
    const val ENFORCEMENT_FOCUS_VALIDITY_MINUTES: Int = 15
    const val ENFORCEMENT_REFRESH_MINUTES: Int = 5
    const val ENFORCEMENT_ACK_TIMEOUT_SECONDS: Int = 10
    const val INTERCEPT_DEDUPE_SECONDS: Int = 60
    const val PAIRING_CODE_LENGTH: Int = 8
    const val PAIRING_CODE_TTL_SECONDS: Int = 120

    /**
     * Bounded OS snooze slice (BR-ENF-11 / FR-AND-14). Short enough that when focus lock ends,
     * unlocks, or expires, we stop renewing and Android automatically redelivers originals
     * within a predictable disclosed lag.
     */
    const val NOTIFICATION_SNOOZE_SLICE_MS: Long = 60_000L

    const val CROCKFORD_BASE32_ALPHABET: String = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"
}
