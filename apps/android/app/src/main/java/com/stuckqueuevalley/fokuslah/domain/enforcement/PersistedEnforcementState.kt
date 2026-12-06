package com.stuckqueuevalley.fokuslah.domain.enforcement

import kotlinx.serialization.Serializable

@Serializable
enum class NotificationSnoozeScope {
    BLOCKED_APPS,
    ALL_NON_EXEMPT,
    ;

    companion object {
        fun fromWire(value: String?): NotificationSnoozeScope = when (value) {
            "ALL_NON_EXEMPT" -> ALL_NON_EXEMPT
            else -> BLOCKED_APPS
        }
    }
}

/**
 * Local persisted projection of the server-computed enforcement lease (FR-AND-04, BR-ENF-09).
 * Stored in DataStore so AccessibilityService and NotificationListenerService keep enforcing
 * across process death until [validUntilEpochMs] expires.
 *
 * Mapped from the generated Kotlin SDK models — never used as a network DTO (AC-AND-07).
 */
@Serializable
data class PersistedEnforcementState(
    val version: Long,
    val computedAtEpochMs: Long,
    val validUntilEpochMs: Long,
    val focusLockActive: Boolean,
    val focusSessionId: String? = null,
    val focusEndsAtEpochMs: Long? = null,
    val dailyLockActive: Boolean,
    val dailyProgressMinutes: Double = 0.0,
    val dailyTargetMinutes: Int? = null,
    val unlockKind: String? = null,
    val unlockEndsAtEpochMs: Long? = null,
    val androidActive: Boolean,
    val blockedPackages: List<String> = emptyList(),
    val suppressNotifications: Boolean,
    val notificationSuppressionMode: NotificationSnoozeScope = NotificationSnoozeScope.BLOCKED_APPS,
)

/**
 * Local persisted snapshot of the user's Android phone-blocking policy settings.
 * Hydrated immediately from DataStore so policy toggles remain visible offline,
 * and tracks offline disable overrides until the device reconnects and syncs.
 *
 * Domain model only — never used as a network DTO (AC-AND-07).
 */
@Serializable
data class PersistedPhoneBlockingPolicy(
    val androidFocusEnabled: Boolean = false,
    val androidDailyEnabled: Boolean = false,
    val suppressNotifications: Boolean = true,
    val notificationSuppressionMode: NotificationSnoozeScope = NotificationSnoozeScope.BLOCKED_APPS,
    val syncedOnce: Boolean = false,
    val pendingFocusDisable: Boolean = false,
    val pendingDailyDisable: Boolean = false,
    val pendingSuppressDisable: Boolean = false,
) {
    val hasPendingOfflineDisable: Boolean
        get() = pendingFocusDisable || pendingDailyDisable || pendingSuppressDisable

    /**
     * Masks an enforcement lease with any locally-disabled flags that have not yet been
     * flushed to the server, so offline disabling takes effect immediately and stays off
     * until synced.
     */
    fun maskEnforcement(state: PersistedEnforcementState): PersistedEnforcementState {
        if (!hasPendingOfflineDisable) return state
        val focusActive = if (pendingFocusDisable) false else state.focusLockActive
        val dailyActive = if (pendingDailyDisable) false else state.dailyLockActive
        val suppress = if (pendingSuppressDisable) false else state.suppressNotifications
        val androidActive = state.androidActive && (focusActive || dailyActive)
        return state.copy(
            focusLockActive = focusActive,
            dailyLockActive = dailyActive,
            androidActive = androidActive,
            suppressNotifications = suppress,
        )
    }
}
