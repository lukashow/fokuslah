package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSuppressionMode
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
    val suppressNotifications: Boolean = true,
    val mode: NotificationSuppressionMode = NotificationSuppressionMode.BLOCKED_APPS,
    val saving: Boolean = false,
    val updateError: Boolean = false,
)

@HiltViewModel
class NotificationSuppressionSettingsViewModel @Inject constructor(
    private val enforcementRepository: EnforcementRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(NotificationSuppressionUiState())
    val state: StateFlow<NotificationSuppressionUiState> = _state.asStateFlow()

    init {
        load()
    }

    fun load() {
        viewModelScope.launch {
            enforcementRepository.getSettings()
                .onSuccess { dto ->
                    if (
                        dto.androidFocusEnabled == null &&
                        dto.androidDailyEnabled == null &&
                        dto.suppressNotifications == null
                    ) {
                        _state.value = NotificationSuppressionUiState(
                            loaded = false,
                            featureDisabled = true,
                        )
                    } else {
                        _state.value = NotificationSuppressionUiState(
                            loaded = true,
                            featureDisabled = false,
                            suppressNotifications = dto.suppressNotifications ?: true,
                            mode = NotificationSuppressionMode.fromWire(
                                dto.notificationSuppressionMode?.value,
                            ),
                        )
                    }
                }
                .onFailure { err ->
                    if (err is EnforcementApiException && err.errorCode == "FEATURE_DISABLED") {
                        _state.value = NotificationSuppressionUiState(
                            loaded = false,
                            featureDisabled = true,
                        )
                    }
                }
        }
    }

    fun selectMode(mode: NotificationSuppressionMode) {
        if (_state.value.saving || _state.value.mode == mode) return
        val wireMode = when (mode) {
            NotificationSuppressionMode.BLOCKED_APPS ->
                UpdateEnforcementSettingsDto.NotificationSuppressionMode.BLOCKED_APPS
            NotificationSuppressionMode.ALL_NON_EXEMPT ->
                UpdateEnforcementSettingsDto.NotificationSuppressionMode.ALL_NON_EXEMPT
        }
        _state.update { it.copy(saving = true, updateError = false) }
        viewModelScope.launch {
            enforcementRepository.updateSettings(
                UpdateEnforcementSettingsDto(notificationSuppressionMode = wireMode),
            ).onSuccess { dto ->
                _state.update {
                    it.copy(
                        loaded = true,
                        saving = false,
                        suppressNotifications = dto.suppressNotifications ?: it.suppressNotifications,
                        mode = NotificationSuppressionMode.fromWire(
                            dto.notificationSuppressionMode?.value ?: mode.name,
                        ),
                    )
                }
                enforcementRepository.syncState()
            }.onFailure {
                _state.update { it.copy(saving = false, updateError = true) }
            }
        }
    }
}
