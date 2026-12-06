package com.stuckqueuevalley.fokuslah.ui.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.AuthFailureException
import com.stuckqueuevalley.fokuslah.data.api.AuthFailureReason
import com.stuckqueuevalley.fokuslah.data.api.AuthHandoffCoordinator
import com.stuckqueuevalley.fokuslah.data.api.AuthRepository
import com.stuckqueuevalley.fokuslah.data.api.BrowserAuthCallback
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStorage
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class LoginError {
    REQUIRED_FIELDS,
    INVALID_CREDENTIALS,
    HANDOFF_FAILED,
    NETWORK,
    UNKNOWN,
}

data class LoginState(
    val email: String = "",
    val password: String = "",
    val isLoading: Boolean = false,
    val error: LoginError? = null,
    val isSuccess: Boolean = false,
)

@HiltViewModel
class LoginViewModel @Inject constructor(
    private val authRepository: AuthRepository,
    private val handoffCoordinator: AuthHandoffCoordinator,
    private val endpointConfigStorage: EndpointConfigStorage,
) : ViewModel() {

    private val _state = MutableStateFlow(LoginState())
    val state: StateFlow<LoginState> = _state.asStateFlow()

    init {
        viewModelScope.launch {
            handoffCoordinator.pendingCallback.collect { callback ->
                if (callback != null) {
                    handoffCoordinator.clearCallback()
                    completeBrowserSignIn(callback)
                }
            }
        }
    }

    fun onEmailChange(email: String) {
        _state.update { it.copy(email = email, error = null) }
    }

    fun onPasswordChange(password: String) {
        _state.update { it.copy(password = password, error = null) }
    }

    fun prepareBrowserSignIn(languageTag: String): String {
        _state.update { it.copy(error = null) }
        return handoffCoordinator.startHandoff(
            webAppUrl = endpointConfigStorage.currentWebAppUrl,
            languageTag = languageTag,
        )
    }

    fun login() {
        val current = _state.value
        if (current.isLoading) return
        if (current.email.isBlank() || current.password.isBlank()) {
            _state.update { it.copy(error = LoginError.REQUIRED_FIELDS) }
            return
        }

        viewModelScope.launch {
            _state.update { it.copy(isLoading = true, error = null) }
            authRepository.login(current.email, current.password)
                .onSuccess { _state.update { it.copy(isLoading = false, isSuccess = true) } }
                .onFailure { e ->
                    val error = when ((e as? AuthFailureException)?.reason) {
                        AuthFailureReason.INVALID_CREDENTIALS -> LoginError.INVALID_CREDENTIALS
                        AuthFailureReason.NETWORK -> LoginError.NETWORK
                        else -> LoginError.UNKNOWN
                    }
                    _state.update { it.copy(isLoading = false, error = error) }
                }
        }
    }

    private suspend fun completeBrowserSignIn(callback: BrowserAuthCallback) {
        if (_state.value.isLoading || _state.value.isSuccess) return
        val verifier = handoffCoordinator.consumeVerifierForState(callback.state)
        if (verifier == null) {
            _state.update { it.copy(error = LoginError.HANDOFF_FAILED) }
            return
        }
        _state.update { it.copy(isLoading = true, error = null) }
        authRepository.exchangeBrowserHandoff(callback.code, verifier)
            .onSuccess { _state.update { it.copy(isLoading = false, isSuccess = true) } }
            .onFailure { e ->
                val error = when ((e as? AuthFailureException)?.reason) {
                    AuthFailureReason.HANDOFF_INVALID -> LoginError.HANDOFF_FAILED
                    AuthFailureReason.INVALID_CREDENTIALS -> LoginError.HANDOFF_FAILED
                    AuthFailureReason.NETWORK -> LoginError.NETWORK
                    else -> LoginError.UNKNOWN
                }
                _state.update { it.copy(isLoading = false, error = error) }
            }
    }
}
