package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.data.api.PolicyUpdateOutcome
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSnoozeScope
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedPhoneBlockingPolicy
import com.stuckqueuevalley.fokuslah.sdk.model.UpdateEnforcementSettingsDto
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class PhoneBlockingSettingsUiState(
    val featureDisabled: Boolean = false,
    val saving: Boolean = false,
    val androidFocusEnabled: Boolean = false,
    val androidDailyEnabled: Boolean = false,
    val suppressNotifications: Boolean = true,
    val notificationSuppressionMode: NotificationSnoozeScope = NotificationSnoozeScope.BLOCKED_APPS,
    val hasPendingOfflineDisable: Boolean = false,
    val dailyGoalRequired: Boolean = false,
    val offlineDisabledNotice: Boolean = false,
    val offlineRequiresConnection: Boolean = false,
    val updateError: Boolean = false,
)

private data class PolicySettingsFlags(
    val featureDisabled: Boolean = false,
    val saving: Boolean = false,
    val dailyGoalRequired: Boolean = false,
    val offlineDisabledNotice: Boolean = false,
    val offlineRequiresConnection: Boolean = false,
    val updateError: Boolean = false,
)

@HiltViewModel
class PhoneBlockingSettingsViewModel @Inject constructor(
    private val enforcementRepository: EnforcementRepository,
) : ViewModel() {

    private val flags = MutableStateFlow(PolicySettingsFlags())

    val state: StateFlow<PhoneBlockingSettingsUiState> = combine(
        enforcementRepository.policy,
        flags,
    ) { persisted, uiFlags ->
        toUiState(persisted, uiFlags)
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = toUiState(enforcementRepository.policy.value, PolicySettingsFlags()),
    )

    init {
        if (BuildConfig.ENABLE_APP_BLOCKING) {
            refresh()
        }
    }

    fun refresh() {
        if (!BuildConfig.ENABLE_APP_BLOCKING) return
        viewModelScope.launch {
            enforcementRepository.refreshPolicy()
                .onSuccess { synced ->
                    if (synced == null) {
                        flags.update { it.copy(featureDisabled = true) }
                    } else {
                        flags.update {
                            it.copy(
                                featureDisabled = false,
                                offlineDisabledNotice = synced.hasPendingOfflineDisable,
                            )
                        }
                    }
                }
                .onFailure { err ->
                    if (err is EnforcementApiException && err.errorCode == "FEATURE_DISABLED") {
                        flags.update { it.copy(featureDisabled = true) }
                    }
                }
        }
    }

    fun toggleFocusLock(enabled: Boolean) {
        if (!BuildConfig.ENABLE_APP_BLOCKING) return
        updatePolicy(UpdateEnforcementSettingsDto(androidFocusEnabled = enabled))
    }

    fun toggleDailyLock(enabled: Boolean) {
        if (!BuildConfig.ENABLE_APP_BLOCKING) return
        updatePolicy(UpdateEnforcementSettingsDto(androidDailyEnabled = enabled))
    }

    fun toggleSuppressNotifications(enabled: Boolean) {
        if (!BuildConfig.ENABLE_APP_BLOCKING) return
        updatePolicy(UpdateEnforcementSettingsDto(suppressNotifications = enabled))
    }

    fun selectNotificationSuppressionMode(mode: NotificationSnoozeScope) {
        if (!BuildConfig.ENABLE_APP_BLOCKING) return
        val wire = when (mode) {
            NotificationSnoozeScope.BLOCKED_APPS ->
                UpdateEnforcementSettingsDto.NotificationSuppressionMode.BLOCKED_APPS
            NotificationSnoozeScope.ALL_NON_EXEMPT ->
                UpdateEnforcementSettingsDto.NotificationSuppressionMode.ALL_NON_EXEMPT
        }
        updatePolicy(UpdateEnforcementSettingsDto(notificationSuppressionMode = wire))
    }

    private fun updatePolicy(input: UpdateEnforcementSettingsDto) {
        if (flags.value.saving) return
        flags.update {
            it.copy(
                saving = true,
                dailyGoalRequired = false,
                offlineDisabledNotice = false,
                offlineRequiresConnection = false,
                updateError = false,
            )
        }
        viewModelScope.launch {
            when (val outcome = enforcementRepository.updatePolicyWithOfflineFallback(input)) {
                is PolicyUpdateOutcome.Synced -> {
                    flags.update {
                        it.copy(
                            saving = false,
                            featureDisabled = false,
                            offlineDisabledNotice = outcome.policy.hasPendingOfflineDisable,
                        )
                    }
                }
                is PolicyUpdateOutcome.AppliedOffline -> {
                    flags.update {
                        it.copy(
                            saving = false,
                            offlineDisabledNotice = true,
                        )
                    }
                }
                is PolicyUpdateOutcome.ApiError -> {
                    flags.update {
                        it.copy(
                            saving = false,
                            featureDisabled = outcome.code == "FEATURE_DISABLED",
                            dailyGoalRequired = outcome.code == "ENFORCEMENT_DAILY_GOAL_REQUIRED",
                            updateError = outcome.code != "ENFORCEMENT_DAILY_GOAL_REQUIRED" &&
                                outcome.code != "FEATURE_DISABLED",
                        )
                    }
                }
                PolicyUpdateOutcome.OfflineError -> {
                    flags.update {
                        it.copy(
                            saving = false,
                            offlineRequiresConnection = true,
                        )
                    }
                }
            }
        }
    }

    private fun toUiState(
        persisted: PersistedPhoneBlockingPolicy,
        uiFlags: PolicySettingsFlags,
    ): PhoneBlockingSettingsUiState = PhoneBlockingSettingsUiState(
        featureDisabled = uiFlags.featureDisabled,
        saving = uiFlags.saving,
        androidFocusEnabled = persisted.androidFocusEnabled,
        androidDailyEnabled = persisted.androidDailyEnabled,
        suppressNotifications = persisted.suppressNotifications,
        notificationSuppressionMode = persisted.notificationSuppressionMode,
        hasPendingOfflineDisable = persisted.hasPendingOfflineDisable,
        dailyGoalRequired = uiFlags.dailyGoalRequired,
        offlineDisabledNotice = uiFlags.offlineDisabledNotice || persisted.hasPendingOfflineDisable,
        offlineRequiresConnection = uiFlags.offlineRequiresConnection,
        updateError = uiFlags.updateError,
    )
}
