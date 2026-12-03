package com.stuckqueuevalley.fokuslah.ui.lockdown

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class LockdownScanError {
    INVALID_CODE,
    ACCOUNT_MISMATCH,
    RATE_LIMITED,
    FEATURE_DISABLED,
    NETWORK,
}

data class LockdownScanUiState(
    val codeInput: String = "",
    val isSubmitting: Boolean = false,
    val claimed: Boolean = false,
    val error: LockdownScanError? = null,
)

@HiltViewModel
class LockdownScanViewModel @Inject constructor(
    private val enforcementRepository: EnforcementRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(LockdownScanUiState())
    val state: StateFlow<LockdownScanUiState> = _state.asStateFlow()

    fun onCodeInputChange(value: String) {
        _state.update { it.copy(codeInput = value, error = null) }
    }

    fun submitCode(rawInput: String = _state.value.codeInput) {
        if (_state.value.isSubmitting || _state.value.claimed) return
        _state.update { it.copy(isSubmitting = true, error = null) }
        viewModelScope.launch {
            enforcementRepository.claimLockdownCode(rawInput)
                .onSuccess {
                    _state.update { it.copy(isSubmitting = false, claimed = true) }
                }
                .onFailure { err ->
                    _state.update { it.copy(isSubmitting = false, error = mapError(err)) }
                }
        }
    }

    private fun mapError(error: Throwable): LockdownScanError {
        if (error is EnforcementApiException) {
            return when (error.errorCode) {
                "PAIRING_CODE_INVALID" -> LockdownScanError.INVALID_CODE
                "PAIRING_ACCOUNT_MISMATCH" -> LockdownScanError.ACCOUNT_MISMATCH
                "RATE_LIMITED" -> LockdownScanError.RATE_LIMITED
                "FEATURE_DISABLED" -> LockdownScanError.FEATURE_DISABLED
                else -> LockdownScanError.NETWORK
            }
        }
        return LockdownScanError.NETWORK
    }
}
