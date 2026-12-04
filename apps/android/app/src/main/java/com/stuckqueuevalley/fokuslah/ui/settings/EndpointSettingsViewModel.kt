package com.stuckqueuevalley.fokuslah.ui.settings

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.AuthRepository
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfig
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStorage
import com.stuckqueuevalley.fokuslah.data.local.EndpointSaveResult
import com.stuckqueuevalley.fokuslah.data.local.EndpointValidationError
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.data.realtime.DeviceSocketClient
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class EndpointSaveStatus {
    SAVED,
    SAVED_LOGGED_OUT,
    RESET,
}

data class EndpointSettingsState(
    val apiUrlInput: String,
    val webAppUrlInput: String,
    val activeConfig: EndpointConfig,
    val defaultApiUrl: String,
    val defaultWebAppUrl: String,
    val allowCleartextHttp: Boolean,
    val apiError: EndpointValidationError? = null,
    val webError: EndpointValidationError? = null,
    val isSaving: Boolean = false,
    val saveStatus: EndpointSaveStatus? = null,
)

@HiltViewModel
class EndpointSettingsViewModel @Inject constructor(
    private val endpointConfigStorage: EndpointConfigStorage,
    private val authRepository: AuthRepository,
    private val tokenStorage: TokenStorage,
    private val deviceSocketClient: DeviceSocketClient,
    private val companionSocket: CompanionSocket,
) : ViewModel() {

    private val _state = MutableStateFlow(initialState())
    val state: StateFlow<EndpointSettingsState> = _state.asStateFlow()

    val currentWebAppUrl: String
        get() = endpointConfigStorage.currentWebAppUrl

    fun syncFromStorage() {
        val cfg = endpointConfigStorage.config.value
        _state.update {
            it.copy(
                apiUrlInput = cfg.apiUrl,
                webAppUrlInput = cfg.webAppUrl,
                activeConfig = cfg,
                apiError = null,
                webError = null,
                saveStatus = null,
            )
        }
    }

    fun onApiUrlChange(value: String) {
        _state.update { it.copy(apiUrlInput = value, apiError = null, saveStatus = null) }
    }

    fun onWebAppUrlChange(value: String) {
        _state.update { it.copy(webAppUrlInput = value, webError = null, saveStatus = null) }
    }

    fun save(onDone: (loggedOut: Boolean) -> Unit = {}) {
        val current = _state.value
        if (current.isSaving) return

        val validation = endpointConfigStorage.validate(current.apiUrlInput, current.webAppUrlInput)
        if (validation is EndpointSaveResult.Invalid) {
            _state.update {
                it.copy(
                    apiError = validation.apiError,
                    webError = validation.webError,
                    saveStatus = null,
                )
            }
            return
        }

        val apiUrlChanged = (validation as EndpointSaveResult.Saved).apiUrlChanged
        viewModelScope.launch {
            _state.update { it.copy(isSaving = true, apiError = null, webError = null, saveStatus = null) }
            try {
                val loggedOut = if (apiUrlChanged) {
                    disconnectAndLogoutIfSignedIn()
                } else {
                    false
                }
                endpointConfigStorage.save(current.apiUrlInput, current.webAppUrlInput)
                val updated = endpointConfigStorage.config.value
                _state.update {
                    it.copy(
                        apiUrlInput = updated.apiUrl,
                        webAppUrlInput = updated.webAppUrl,
                        activeConfig = updated,
                        isSaving = false,
                        saveStatus = if (loggedOut) {
                            EndpointSaveStatus.SAVED_LOGGED_OUT
                        } else {
                            EndpointSaveStatus.SAVED
                        },
                    )
                }
                onDone(loggedOut)
            } finally {
                _state.update { it.copy(isSaving = false) }
            }
        }
    }

    fun resetToDefaults(onDone: (loggedOut: Boolean) -> Unit = {}) {
        if (_state.value.isSaving) return
        val apiWillChange = endpointConfigStorage.currentApiUrl != endpointConfigStorage.defaultApiUrl
        viewModelScope.launch {
            _state.update { it.copy(isSaving = true, apiError = null, webError = null, saveStatus = null) }
            try {
                val loggedOut = if (apiWillChange) {
                    disconnectAndLogoutIfSignedIn()
                } else {
                    false
                }
                endpointConfigStorage.resetToDefaults()
                val updated = endpointConfigStorage.config.value
                _state.update {
                    it.copy(
                        apiUrlInput = updated.apiUrl,
                        webAppUrlInput = updated.webAppUrl,
                        activeConfig = updated,
                        isSaving = false,
                        saveStatus = if (loggedOut) {
                            EndpointSaveStatus.SAVED_LOGGED_OUT
                        } else {
                            EndpointSaveStatus.RESET
                        },
                    )
                }
                onDone(loggedOut)
            } finally {
                _state.update { it.copy(isSaving = false) }
            }
        }
    }

    private suspend fun disconnectAndLogoutIfSignedIn(): Boolean {
        deviceSocketClient.disconnect()
        companionSocket.disconnect()
        val hasSession = tokenStorage.getAccessToken() != null || tokenStorage.getRefreshToken() != null
        if (hasSession) {
            authRepository.logout()
            return true
        }
        return false
    }

    private fun initialState(): EndpointSettingsState {
        val cfg = endpointConfigStorage.config.value
        return EndpointSettingsState(
            apiUrlInput = cfg.apiUrl,
            webAppUrlInput = cfg.webAppUrl,
            activeConfig = cfg,
            defaultApiUrl = endpointConfigStorage.defaultApiUrl,
            defaultWebAppUrl = endpointConfigStorage.defaultWebAppUrl,
            allowCleartextHttp = endpointConfigStorage.allowCleartextHttp,
        )
    }
}
