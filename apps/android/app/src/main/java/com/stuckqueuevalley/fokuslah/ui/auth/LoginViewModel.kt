package com.stuckqueuevalley.fokuslah.ui.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.AuthFailureException
import com.stuckqueuevalley.fokuslah.data.api.AuthFailureReason
import com.stuckqueuevalley.fokuslah.data.api.AuthRepository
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
) : ViewModel() {

    private val _state = MutableStateFlow(LoginState())
    val state: StateFlow<LoginState> = _state.asStateFlow()

    fun onEmailChange(email: String) {
        _state.update { it.copy(email = email, error = null) }
    }

    fun onPasswordChange(password: String) {
        _state.update { it.copy(password = password, error = null) }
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
}
