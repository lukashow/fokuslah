package com.stuckqueuevalley.fokuslah.domain.enforcement

import kotlinx.serialization.Serializable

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
    val allowedPackages: List<String>,
    val suppressNotifications: Boolean,
)
