package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.EnforcementStateStorage
import com.stuckqueuevalley.fokuslah.data.local.InterceptDao
import com.stuckqueuevalley.fokuslah.data.local.InterceptEntity
import com.stuckqueuevalley.fokuslah.data.realtime.DeviceSocketClient
import com.stuckqueuevalley.fokuslah.di.IoDispatcher
import com.stuckqueuevalley.fokuslah.domain.enforcement.AllowedApps
import com.stuckqueuevalley.fokuslah.domain.enforcement.EnforcementConstants
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSnoozeScope
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedEnforcementState
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedPhoneBlockingPolicy
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import com.stuckqueuevalley.fokuslah.sdk.api.EnforcementApi
import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import com.stuckqueuevalley.fokuslah.sdk.model.AndroidAppRuleListDtoOutputInner
import com.stuckqueuevalley.fokuslah.sdk.model.BrowserEnforcementStateDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.ClaimPairingCodeDto
import com.stuckqueuevalley.fokuslah.sdk.model.EmergencyUnlockDto
import com.stuckqueuevalley.fokuslah.sdk.model.EnforcementAckDto
import com.stuckqueuevalley.fokuslah.sdk.model.EnforcementInterceptsDto
import com.stuckqueuevalley.fokuslah.sdk.model.EnforcementInterceptsDtoEventsInner
import com.stuckqueuevalley.fokuslah.sdk.model.EnforcementSettingsDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.ErrorResponse
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeEnforcementAck
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeEnforcementState
import com.stuckqueuevalley.fokuslah.sdk.model.ReplaceAndroidAppRulesDto
import com.stuckqueuevalley.fokuslah.sdk.model.ReplaceAndroidAppRulesDtoRulesInner
import com.stuckqueuevalley.fokuslah.sdk.model.TemporaryUnlockDto
import com.stuckqueuevalley.fokuslah.sdk.model.UpdateEnforcementSettingsDto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.withContext
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import javax.inject.Inject
import javax.inject.Singleton

class EnforcementApiException(
    val httpCode: Int,
    val errorCode: String?,
) : Exception(errorCode ?: "HTTP $httpCode")

sealed interface PolicyUpdateOutcome {
    data class Synced(val policy: PersistedPhoneBlockingPolicy) : PolicyUpdateOutcome
    data class AppliedOffline(val policy: PersistedPhoneBlockingPolicy) : PolicyUpdateOutcome
    data class ApiError(val code: String?, val httpCode: Int) : PolicyUpdateOutcome
    data object OfflineError : PolicyUpdateOutcome
}

/**
 * Generated-SDK repository for Android enforcement state sync, acks, rules, unlocks,
 * lockdown pairing claims, and Room-backed intercept batching (FR-AND-01, FR-AND-04, FR-ENF-03..10).
 */
@Singleton
class EnforcementRepository @Inject constructor(
    private val enforcementApi: EnforcementApi,
    private val devicesApi: DevicesApi,
    private val stateStore: EnforcementStateStorage,
    private val interceptDao: InterceptDao,
    private val deviceIdStore: DeviceIdStorage,
    private val deviceSocketClient: DeviceSocketClient,
    @IoDispatcher private val io: CoroutineDispatcher,
) {
    val state: StateFlow<PersistedEnforcementState?> = stateStore.state
    val policy: StateFlow<PersistedPhoneBlockingPolicy> = stateStore.policy

    private val lastInterceptByPackage = ConcurrentHashMap<String, Long>()

    suspend fun syncState(): Result<PersistedEnforcementState> = withContext(io) {
        try {
            flushPendingOfflineDisablesIfAny()
            val response = enforcementApi.enforcementState()
            if (!response.isSuccessful) {
                return@withContext Result.failure(toException(response.code(), response.errorBody()?.string()))
            }
            val dto = response.body()
                ?: return@withContext Result.failure(EnforcementApiException(response.code(), "EMPTY_BODY"))
            val rawMapped = dto.toPersisted()
            seedUnsyncedPolicyFromState(rawMapped)
            val mapped = stateStore.policy.value.maskEnforcement(rawMapped)
            val prevVersion = stateStore.state.value?.version
            val saved = stateStore.saveIfNewer(mapped)
            if (saved || prevVersion == null || mapped.version >= prevVersion) {
                acknowledge(mapped.version, applied = true)
            }
            Result.success(mapped)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun applyPushedState(pushed: RealtimeEnforcementState): PersistedEnforcementState =
        withContext(io) {
            val rawMapped = pushed.toPersisted()
            seedUnsyncedPolicyFromState(rawMapped)
            val mapped = stateStore.policy.value.maskEnforcement(rawMapped)
            val prevVersion = stateStore.state.value?.version
            val saved = stateStore.saveIfNewer(mapped)
            if (saved || prevVersion == null || mapped.version >= prevVersion) {
                acknowledge(mapped.version, applied = true)
            }
            mapped
        }

    suspend fun acknowledge(version: Long, applied: Boolean, error: String? = null) = withContext(io) {
        val rawDeviceId = deviceIdStore.get() ?: return@withContext
        val deviceUuid = runCatching { UUID.fromString(rawDeviceId) }.getOrNull() ?: return@withContext
        val sentViaSocket = deviceSocketClient.emitEnforcementAck(
            RealtimeEnforcementAck(
                applied = applied,
                deviceId = deviceUuid,
                version = version,
                error = error,
            ),
        )
        if (!sentViaSocket) {
            runCatching {
                enforcementApi.enforcementAck(
                    EnforcementAckDto(
                        applied = applied,
                        deviceId = deviceUuid,
                        version = version,
                        error = error,
                    ),
                )
            }
        }
    }

    suspend fun getSettings(): Result<EnforcementSettingsDtoOutput> = withContext(io) {
        try {
            val response = enforcementApi.enforcementSettings()
            if (!response.isSuccessful) {
                return@withContext Result.failure(toException(response.code(), response.errorBody()?.string()))
            }
            val body = response.body()
                ?: return@withContext Result.failure(EnforcementApiException(response.code(), "EMPTY_BODY"))
            Result.success(body)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun updateSettings(input: UpdateEnforcementSettingsDto): Result<EnforcementSettingsDtoOutput> =
        withContext(io) {
            try {
                val response = enforcementApi.enforcementUpdateSettings(input)
                if (!response.isSuccessful) {
                    return@withContext Result.failure(
                        toException(response.code(), response.errorBody()?.string()),
                    )
                }
                val body = response.body()
                    ?: return@withContext Result.failure(EnforcementApiException(response.code(), "EMPTY_BODY"))
                Result.success(body)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e)
            }
        }

    /**
     * Flushes any queued offline disable overrides first, then fetches server settings and persists
     * them locally. Returns `Result.success(null)` if Android policy fields are omitted by the
     * server (feature flag disabled). On network failure, cached local policy remains untouched.
     */
    suspend fun refreshPolicy(): Result<PersistedPhoneBlockingPolicy?> = withContext(io) {
        val flushed = flushPendingOfflineDisablesIfAny()
        val result = getSettings()
        result.map { dto ->
            val hasAndroid = dto.androidFocusEnabled != null ||
                dto.androidDailyEnabled != null ||
                dto.suppressNotifications != null ||
                dto.notificationSuppressionMode != null
            if (!hasAndroid) {
                null
            } else {
                val current = stateStore.getPolicy()
                val next = PersistedPhoneBlockingPolicy(
                    androidFocusEnabled = if (!flushed && current.pendingFocusDisable) false else (dto.androidFocusEnabled ?: current.androidFocusEnabled),
                    androidDailyEnabled = if (!flushed && current.pendingDailyDisable) false else (dto.androidDailyEnabled ?: current.androidDailyEnabled),
                    suppressNotifications = if (!flushed && current.pendingSuppressDisable) false else (dto.suppressNotifications ?: current.suppressNotifications),
                    notificationSuppressionMode = dto.notificationSuppressionMode?.value
                        ?.let(NotificationSnoozeScope::fromWire)
                        ?: current.notificationSuppressionMode,
                    syncedOnce = true,
                    pendingFocusDisable = if (flushed) false else current.pendingFocusDisable,
                    pendingDailyDisable = if (flushed) false else current.pendingDailyDisable,
                    pendingSuppressDisable = if (flushed) false else current.pendingSuppressDisable,
                )
                stateStore.savePolicy(next)
                next
            }
        }
    }

    /**
     * Updates Android phone-blocking policy on the server; if the device is offline and the user
     * is turning a blocking/snooze toggle OFF, applies the disable immediately on this device and
     * queues it to sync once reconnected.
     */
    suspend fun updatePolicyWithOfflineFallback(input: UpdateEnforcementSettingsDto): PolicyUpdateOutcome =
        withContext(io) {
            val current = stateStore.getPolicy()
            val mergedInput = UpdateEnforcementSettingsDto(
                androidFocusEnabled = input.androidFocusEnabled
                    ?: if (current.pendingFocusDisable) false else null,
                androidDailyEnabled = input.androidDailyEnabled
                    ?: if (current.pendingDailyDisable) false else null,
                suppressNotifications = input.suppressNotifications
                    ?: if (current.pendingSuppressDisable) false else null,
                notificationSuppressionMode = input.notificationSuppressionMode,
            )
            val result = updateSettings(mergedInput)
            result.fold(
                onSuccess = { dto ->
                    val next = PersistedPhoneBlockingPolicy(
                        androidFocusEnabled = dto.androidFocusEnabled
                            ?: mergedInput.androidFocusEnabled
                            ?: current.androidFocusEnabled,
                        androidDailyEnabled = dto.androidDailyEnabled
                            ?: mergedInput.androidDailyEnabled
                            ?: current.androidDailyEnabled,
                        suppressNotifications = dto.suppressNotifications
                            ?: mergedInput.suppressNotifications
                            ?: current.suppressNotifications,
                        notificationSuppressionMode = dto.notificationSuppressionMode?.value
                            ?.let(NotificationSnoozeScope::fromWire)
                            ?: mergedInput.notificationSuppressionMode?.value?.let(NotificationSnoozeScope::fromWire)
                            ?: current.notificationSuppressionMode,
                        syncedOnce = true,
                        pendingFocusDisable = false,
                        pendingDailyDisable = false,
                        pendingSuppressDisable = false,
                    )
                    stateStore.savePolicy(next)
                    syncState()
                    PolicyUpdateOutcome.Synced(next)
                },
                onFailure = { err ->
                    if (err is EnforcementApiException) {
                        PolicyUpdateOutcome.ApiError(err.errorCode, err.httpCode)
                    } else {
                        val isOfflineDisable = input.androidFocusEnabled == false ||
                            input.androidDailyEnabled == false ||
                            input.suppressNotifications == false
                        if (isOfflineDisable) {
                            val next = current.copy(
                                androidFocusEnabled = if (input.androidFocusEnabled == false) false else current.androidFocusEnabled,
                                androidDailyEnabled = if (input.androidDailyEnabled == false) false else current.androidDailyEnabled,
                                suppressNotifications = if (input.suppressNotifications == false) false else current.suppressNotifications,
                                pendingFocusDisable = current.pendingFocusDisable || input.androidFocusEnabled == false,
                                pendingDailyDisable = current.pendingDailyDisable || input.androidDailyEnabled == false,
                                pendingSuppressDisable = current.pendingSuppressDisable || input.suppressNotifications == false,
                            )
                            stateStore.savePolicy(next)
                            stateStore.updateStateInPlace { next.maskEnforcement(it) }
                            PolicyUpdateOutcome.AppliedOffline(next)
                        } else {
                            PolicyUpdateOutcome.OfflineError
                        }
                    }
                },
            )
        }

    private suspend fun flushPendingOfflineDisablesIfAny(): Boolean {
        val current = stateStore.getPolicy()
        if (!current.hasPendingOfflineDisable) return true
        val patch = UpdateEnforcementSettingsDto(
            androidFocusEnabled = if (current.pendingFocusDisable) false else null,
            androidDailyEnabled = if (current.pendingDailyDisable) false else null,
            suppressNotifications = if (current.pendingSuppressDisable) false else null,
        )
        val res = updateSettings(patch)
        return res.fold(
            onSuccess = { dto ->
                val cleared = PersistedPhoneBlockingPolicy(
                    androidFocusEnabled = dto.androidFocusEnabled
                        ?: if (current.pendingFocusDisable) false else current.androidFocusEnabled,
                    androidDailyEnabled = dto.androidDailyEnabled
                        ?: if (current.pendingDailyDisable) false else current.androidDailyEnabled,
                    suppressNotifications = dto.suppressNotifications
                        ?: if (current.pendingSuppressDisable) false else current.suppressNotifications,
                    notificationSuppressionMode = dto.notificationSuppressionMode?.value
                        ?.let(NotificationSnoozeScope::fromWire)
                        ?: current.notificationSuppressionMode,
                    syncedOnce = true,
                    pendingFocusDisable = false,
                    pendingDailyDisable = false,
                    pendingSuppressDisable = false,
                )
                stateStore.savePolicy(cleared)
                true
            },
            onFailure = { false },
        )
    }

    private suspend fun seedUnsyncedPolicyFromState(state: PersistedEnforcementState) {
        val current = stateStore.getPolicy()
        if (current.syncedOnce) return
        val seeded = current.copy(
            androidFocusEnabled = if (current.pendingFocusDisable) false else (current.androidFocusEnabled || state.focusLockActive),
            androidDailyEnabled = if (current.pendingDailyDisable) false else (current.androidDailyEnabled || state.dailyLockActive),
            suppressNotifications = if (current.pendingSuppressDisable) false else state.suppressNotifications,
            notificationSuppressionMode = state.notificationSuppressionMode,
        )
        if (seeded != current) {
            stateStore.savePolicy(seeded)
        }
    }

    suspend fun listAndroidRules(): Result<List<AndroidAppRuleListDtoOutputInner>> = withContext(io) {
        try {
            val response = enforcementApi.androidAppRulesList()
            if (!response.isSuccessful) {
                return@withContext Result.failure(toException(response.code(), response.errorBody()?.string()))
            }
            Result.success(response.body().orEmpty())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun replaceAndroidRules(
        rules: List<ReplaceAndroidAppRulesDtoRulesInner>,
    ): Result<List<AndroidAppRuleListDtoOutputInner>> = withContext(io) {
        try {
            val response = enforcementApi.androidAppRulesReplace(ReplaceAndroidAppRulesDto(rules = rules))
            if (!response.isSuccessful) {
                return@withContext Result.failure(toException(response.code(), response.errorBody()?.string()))
            }
            Result.success(response.body().orEmpty())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun requestTemporaryUnlock(minutes: Int): Result<PersistedEnforcementState> = withContext(io) {
        try {
            val response = enforcementApi.enforcementTemporaryUnlock(TemporaryUnlockDto(minutes = minutes))
            if (!response.isSuccessful) {
                return@withContext Result.failure(toException(response.code(), response.errorBody()?.string()))
            }
            val mapped = response.body()?.toPersisted()
                ?: return@withContext Result.failure(EnforcementApiException(response.code(), "EMPTY_BODY"))
            stateStore.saveIfNewer(mapped)
            acknowledge(mapped.version, applied = true)
            Result.success(mapped)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun requestEmergencyUnlock(phrase: String): Result<PersistedEnforcementState> = withContext(io) {
        try {
            val response = enforcementApi.enforcementEmergencyUnlock(EmergencyUnlockDto(phrase = phrase))
            if (!response.isSuccessful) {
                return@withContext Result.failure(toException(response.code(), response.errorBody()?.string()))
            }
            val mapped = response.body()?.toPersisted()
                ?: return@withContext Result.failure(EnforcementApiException(response.code(), "EMPTY_BODY"))
            stateStore.saveIfNewer(mapped)
            acknowledge(mapped.version, applied = true)
            Result.success(mapped)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /** BR-PAIR-05: claim ANDROID_LOCKDOWN code and immediately force-sync + ack enforcement state. */
    suspend fun claimLockdownCode(rawInput: String): Result<PersistedEnforcementState> = withContext(io) {
        val code = AllowedApps.extractLockdownCode(rawInput)
            ?: return@withContext Result.failure(EnforcementApiException(410, "PAIRING_CODE_INVALID"))
        try {
            val claimResponse = devicesApi.pairingCodesClaim(ClaimPairingCodeDto(code = code))
            if (!claimResponse.isSuccessful) {
                return@withContext Result.failure(
                    toException(claimResponse.code(), claimResponse.errorBody()?.string()),
                )
            }
            syncState()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    /** Queues a blocked-app intercept locally in Room with 60 s per-package deduplication (BR-ENF-12). */
    suspend fun enqueueIntercept(packageName: String, nowEpochMs: Long = System.currentTimeMillis()): Boolean =
        withContext(io) {
            val dedupeMs = EnforcementConstants.INTERCEPT_DEDUPE_SECONDS * 1000L
            val prev = lastInterceptByPackage[packageName]
            if (prev != null && nowEpochMs - prev < dedupeMs) {
                return@withContext false
            }
            lastInterceptByPackage[packageName] = nowEpochMs
            interceptDao.insert(
                InterceptEntity(
                    id = UUID.randomUUID().toString(),
                    packageName = packageName,
                    occurredAtEpochMs = nowEpochMs,
                ),
            )
            true
        }

    /** Flushes all queued intercepts in Room to `POST /enforcement/intercepts` in 50-item batches (FR-ENF-08). */
    suspend fun flushIntercepts(): Result<Int> = withContext(io) {
        try {
            var totalAccepted = 0
            repeat(MAX_FLUSH_BATCHES) {
                val batch = interceptDao.oldestBatch(limit = 50)
                if (batch.isEmpty()) return@withContext Result.success(totalAccepted)
                val events = batch.mapNotNull { row ->
                    val uuid = runCatching { UUID.fromString(row.id) }.getOrNull() ?: return@mapNotNull null
                    EnforcementInterceptsDtoEventsInner(
                        id = uuid,
                        occurredAt = OffsetDateTime.ofInstant(
                            Instant.ofEpochMilli(row.occurredAtEpochMs),
                            ZoneOffset.UTC,
                        ),
                        platform = EnforcementInterceptsDtoEventsInner.Platform.ANDROID,
                        target = row.packageName,
                    )
                }
                if (events.isEmpty()) {
                    interceptDao.deleteByIds(batch.map { it.id })
                    return@repeat
                }
                val response = enforcementApi.enforcementRecordIntercepts(
                    EnforcementInterceptsDto(events = events),
                )
                if (!response.isSuccessful) {
                    return@withContext Result.failure(
                        toException(response.code(), response.errorBody()?.string()),
                    )
                }
                interceptDao.deleteByIds(batch.map { it.id })
                totalAccepted += response.body()?.accepted?.toInt() ?: events.size
            }
            Result.success(totalAccepted)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun clearLocalData() = withContext(io) {
        lastInterceptByPackage.clear()
        stateStore.clear()
        interceptDao.clearAll()
    }

    private fun toException(httpCode: Int, errorBody: String?): EnforcementApiException {
        val code = errorBody?.let {
            runCatching {
                Serializer.kotlinxSerializationJson.decodeFromString<ErrorResponse>(it).error.code.value
            }.getOrNull()
        }
        return EnforcementApiException(httpCode, code)
    }

    companion object {
        private const val MAX_FLUSH_BATCHES = 20
    }
}

fun BrowserEnforcementStateDtoOutput.toPersisted(): PersistedEnforcementState =
    PersistedEnforcementState(
        version = version,
        computedAtEpochMs = computedAt.toInstant().toEpochMilli(),
        validUntilEpochMs = validUntil.toInstant().toEpochMilli(),
        focusLockActive = focusLock.active,
        focusSessionId = focusLock.sessionId?.toString(),
        focusEndsAtEpochMs = focusLock.endsAtEstimate?.toInstant()?.toEpochMilli(),
        dailyLockActive = dailyLock.active,
        dailyProgressMinutes = dailyLock.progressMinutes.toDouble(),
        dailyTargetMinutes = dailyLock.targetMinutes,
        unlockKind = unlock?.kind?.value,
        unlockEndsAtEpochMs = unlock?.endsAt?.toInstant()?.toEpochMilli(),
        androidActive = android.active,
        blockedPackages = android.blockedPackages,
        suppressNotifications = android.suppressNotifications,
        notificationSuppressionMode = NotificationSnoozeScope.fromWire(
            android.notificationSuppressionMode.value,
        ),
    )

fun RealtimeEnforcementState.toPersisted(): PersistedEnforcementState =
    PersistedEnforcementState(
        version = version,
        computedAtEpochMs = computedAt.toInstant().toEpochMilli(),
        validUntilEpochMs = validUntil.toInstant().toEpochMilli(),
        focusLockActive = focusLock.active,
        focusSessionId = focusLock.sessionId?.toString(),
        focusEndsAtEpochMs = focusLock.endsAtEstimate?.toInstant()?.toEpochMilli(),
        dailyLockActive = dailyLock.active,
        dailyProgressMinutes = dailyLock.progressMinutes.toDouble(),
        dailyTargetMinutes = dailyLock.targetMinutes,
        unlockKind = unlock?.kind?.value,
        unlockEndsAtEpochMs = unlock?.endsAt?.toInstant()?.toEpochMilli(),
        androidActive = android.active,
        blockedPackages = android.blockedPackages,
        suppressNotifications = android.suppressNotifications,
        notificationSuppressionMode = NotificationSnoozeScope.fromWire(
            android.notificationSuppressionMode.value,
        ),
    )
