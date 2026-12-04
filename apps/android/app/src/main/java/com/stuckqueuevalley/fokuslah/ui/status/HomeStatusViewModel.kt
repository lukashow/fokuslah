package com.stuckqueuevalley.fokuslah.ui.status

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSuppressionMode
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedEnforcementState
import com.stuckqueuevalley.fokuslah.sdk.model.UpdateEnforcementSettingsDto
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

data class AndroidPolicyUiState(
    val loaded: Boolean = false,
    val saving: Boolean = false,
    val androidFocusEnabled: Boolean = false,
    val androidDailyEnabled: Boolean = false,
    val suppressNotifications: Boolean = true,
    val notificationSuppressionMode: NotificationSuppressionMode = NotificationSuppressionMode.BLOCKED_APPS,
    val dailyGoalRequired: Boolean = false,
    val updateError: Boolean = false,
)

data class HomeStatusUiState(
    val enforcement: PersistedEnforcementState? = null,
    val policy: AndroidPolicyUiState = AndroidPolicyUiState(),
    val isSyncing: Boolean = false,
    val featureDisabled: Boolean = false,
    val syncError: Boolean = false,
)

@HiltViewModel
class HomeStatusViewModel @Inject constructor(
    private val enforcementRepository: EnforcementRepository,
) : ViewModel() {

    private val syncing = MutableStateFlow(false)
    private val disabled = MutableStateFlow(false)
    private val failed = MutableStateFlow(false)
    private val policy = MutableStateFlow(AndroidPolicyUiState())

    val state: StateFlow<HomeStatusUiState> = combine(
        enforcementRepository.state,
        policy,
        syncing,
        disabled,
        failed,
    ) { enforcement, policyState, isSyncing, isDisabled, hasFailed ->
        HomeStatusUiState(
            enforcement = enforcement,
            policy = policyState,
            isSyncing = isSyncing,
            featureDisabled = isDisabled,
            syncError = hasFailed,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = HomeStatusUiState(enforcement = enforcementRepository.state.value),
    )

    init {
        loadSettings()
    }

    fun refresh() {
        if (syncing.value) return
        syncing.value = true
        failed.value = false
        viewModelScope.launch {
            enforcementRepository.syncState()
                .onSuccess {
                    disabled.value = false
                    failed.value = false
                }
                .onFailure { err ->
                    if (err is EnforcementApiException && err.errorCode == "FEATURE_DISABLED") {
                        disabled.value = true
                    } else {
                        failed.value = true
                    }
                }
            loadSettingsInternal()
            syncing.value = false
        }
    }

    fun toggleFocusLock(enabled: Boolean) {
        updatePolicy(UpdateEnforcementSettingsDto(androidFocusEnabled = enabled))
    }

    fun toggleDailyLock(enabled: Boolean) {
        updatePolicy(UpdateEnforcementSettingsDto(androidDailyEnabled = enabled))
    }

    fun toggleSuppressNotifications(enabled: Boolean) {
        updatePolicy(UpdateEnforcementSettingsDto(suppressNotifications = enabled))
    }

    fun selectNotificationSuppressionMode(mode: NotificationSuppressionMode) {
        val wire = when (mode) {
            NotificationSuppressionMode.BLOCKED_APPS ->
                UpdateEnforcementSettingsDto.NotificationSuppressionMode.BLOCKED_APPS
            NotificationSuppressionMode.ALL_NON_EXEMPT ->
                UpdateEnforcementSettingsDto.NotificationSuppressionMode.ALL_NON_EXEMPT
        }
        updatePolicy(UpdateEnforcementSettingsDto(notificationSuppressionMode = wire))
    }

    private fun loadSettings() {
        viewModelScope.launch { loadSettingsInternal() }
    }

    private suspend fun loadSettingsInternal() {
        enforcementRepository.getSettings()
            .onSuccess { dto ->
                val focus = dto.androidFocusEnabled
                val daily = dto.androidDailyEnabled
                val suppress = dto.suppressNotifications
                if (focus == null && daily == null && suppress == null) {
                    disabled.value = true
                    policy.value = AndroidPolicyUiState(loaded = false)
                } else {
                    disabled.value = false
                    policy.value = AndroidPolicyUiState(
                        loaded = true,
                        androidFocusEnabled = focus ?: false,
                        androidDailyEnabled = daily ?: false,
                        suppressNotifications = suppress ?: true,
                        notificationSuppressionMode = NotificationSuppressionMode.fromWire(
                            dto.notificationSuppressionMode?.value,
                        ),
                    )
                }
            }
            .onFailure { err ->
                if (err is EnforcementApiException && err.errorCode == "FEATURE_DISABLED") {
                    disabled.value = true
                }
            }
    }

    private fun updatePolicy(input: UpdateEnforcementSettingsDto) {
        if (policy.value.saving) return
        policy.value = policy.value.copy(saving = true, dailyGoalRequired = false, updateError = false)
        viewModelScope.launch {
            enforcementRepository.updateSettings(input)
                .onSuccess { dto ->
                    policy.value = AndroidPolicyUiState(
                        loaded = true,
                        saving = false,
                        androidFocusEnabled = dto.androidFocusEnabled ?: policy.value.androidFocusEnabled,
                        androidDailyEnabled = dto.androidDailyEnabled ?: policy.value.androidDailyEnabled,
                        suppressNotifications = dto.suppressNotifications ?: policy.value.suppressNotifications,
                        notificationSuppressionMode = dto.notificationSuppressionMode?.value
                            ?.let { NotificationSuppressionMode.fromWire(it) }
                            ?: policy.value.notificationSuppressionMode,
                    )
                    enforcementRepository.syncState()
                }
                .onFailure { err ->
                    val code = (err as? EnforcementApiException)?.errorCode
                    policy.value = policy.value.copy(
                        saving = false,
                        dailyGoalRequired = code == "ENFORCEMENT_DAILY_GOAL_REQUIRED",
                        updateError = code != "ENFORCEMENT_DAILY_GOAL_REQUIRED",
                    )
                }
        }
    }
}
