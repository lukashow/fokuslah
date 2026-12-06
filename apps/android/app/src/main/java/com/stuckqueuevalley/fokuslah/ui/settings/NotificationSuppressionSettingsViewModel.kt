package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSnoozeScope
import com.stuckqueuevalley.fokuslah.sdk.model.UpdateEnforcementSettingsDto
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

data class NotificationSuppressionUiState(
    val loaded: Boolean = false,
    val featureDisabled: Boolean = false,
    val saving: Boolean = false,
    val mode: NotificationSnoozeScope = NotificationSnoozeScope.BLOCKED_APPS,
    val error: Boolean = false,
)

@HiltViewModel
class NotificationSuppressionSettingsViewModel @Inject constructor(
    private val enforcementRepository: EnforcementRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(NotificationSuppressionUiState())
    val state: StateFlow<NotificationSuppressionUiState> = _state.asStateFlow()

    init {
        if (BuildConfig.ENABLE_APP_BLOCKING) {
            refresh()
        }
    }

    fun refresh() {
        if (!BuildConfig.ENABLE_APP_BLOCKING) return
        viewModelScope.launch {
            enforcementRepository.getSettings()
                .onSuccess { dto ->
                    val hasAndroid = dto.androidFocusEnabled != null ||
                        dto.androidDailyEnabled != null ||
                        dto.suppressNotifications != null ||
                        dto.notificationSuppressionMode != null
                    if (!hasAndroid) {
                        _state.value = NotificationSuppressionUiState(featureDisabled = true)
                    } else {
                        _state.value = NotificationSuppressionUiState(
                            loaded = true,
                            featureDisabled = false,
                            saving = false,
                            mode = NotificationSnoozeScope.fromWire(dto.notificationSuppressionMode?.value),
                            error = false,
                        )
                    }
                }
                .onFailure { err ->
                    if (err is EnforcementApiException && err.errorCode == "FEATURE_DISABLED") {
                        _state.value = NotificationSuppressionUiState(featureDisabled = true)
                    }
                }
        }
    }

    fun selectMode(mode: NotificationSnoozeScope) {
        if (!BuildConfig.ENABLE_APP_BLOCKING || _state.value.saving) return
        val wire = when (mode) {
            NotificationSnoozeScope.BLOCKED_APPS ->
                UpdateEnforcementSettingsDto.NotificationSuppressionMode.BLOCKED_APPS
            NotificationSnoozeScope.ALL_NON_EXEMPT ->
                UpdateEnforcementSettingsDto.NotificationSuppressionMode.ALL_NON_EXEMPT
        }
        _state.update { it.copy(saving = true, error = false) }
        viewModelScope.launch {
            enforcementRepository.updateSettings(
                UpdateEnforcementSettingsDto(notificationSuppressionMode = wire),
            )
                .onSuccess { dto ->
                    _state.update {
                        it.copy(
                            loaded = true,
                            saving = false,
                            mode = NotificationSnoozeScope.fromWire(
                                dto.notificationSuppressionMode?.value ?: wire.value,
                            ),
                            error = false,
                        )
                    }
                    enforcementRepository.syncState()
                }
                .onFailure {
                    _state.update { it.copy(saving = false, error = true) }
                }
        }
    }
}
