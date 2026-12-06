package com.stuckqueuevalley.fokuslah.ui.block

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

enum class UnlockError {
    NOT_ALLOWED,
    PHRASE_MISMATCH,
    DAILY_LIMIT,
    FEATURE_DISABLED,
    NETWORK,
}

enum class UnlockErrorSource {
    TEMPORARY,
    EMERGENCY,
}

data class UnlockUiState(
    val phrase: String = "",
    val isSubmitting: Boolean = false,
    val error: UnlockError? = null,
    val errorSource: UnlockErrorSource? = null,
    val unlocked: Boolean = false,
)

@HiltViewModel
class UnlockViewModel @Inject constructor(
    private val enforcementRepository: EnforcementRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(UnlockUiState())
    val state: StateFlow<UnlockUiState> = _state.asStateFlow()

    fun onPhraseChange(value: String) {
        _state.update { it.copy(phrase = value, error = null, errorSource = null) }
    }

    fun requestTemporaryUnlock(minutes: Int) {
        if (_state.value.isSubmitting) return
        _state.update { it.copy(isSubmitting = true, error = null, errorSource = null) }
        viewModelScope.launch {
            enforcementRepository.requestTemporaryUnlock(minutes)
                .onSuccess {
                    _state.update { it.copy(isSubmitting = false, unlocked = true) }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            isSubmitting = false,
                            error = mapError(err),
                            errorSource = UnlockErrorSource.TEMPORARY,
                        )
                    }
                }
        }
    }

    fun requestEmergencyUnlock() {
        val phrase = _state.value.phrase.trim()
        if (phrase.isEmpty() || _state.value.isSubmitting) return
        _state.update { it.copy(isSubmitting = true, error = null, errorSource = null) }
        viewModelScope.launch {
            enforcementRepository.requestEmergencyUnlock(phrase)
                .onSuccess {
                    _state.update { it.copy(isSubmitting = false, unlocked = true) }
                }
                .onFailure { err ->
                    _state.update {
                        it.copy(
                            isSubmitting = false,
                            error = mapError(err),
                            errorSource = UnlockErrorSource.EMERGENCY,
                        )
                    }
                }
        }
    }

    fun reset() {
        _state.value = UnlockUiState()
    }

    private fun mapError(error: Throwable): UnlockError {
        if (error is EnforcementApiException) {
            return when (error.errorCode) {
                "ENFORCEMENT_UNLOCK_NOT_ALLOWED" -> UnlockError.NOT_ALLOWED
                "ENFORCEMENT_PHRASE_MISMATCH" -> UnlockError.PHRASE_MISMATCH
                "ENFORCEMENT_UNLOCK_LIMIT" -> UnlockError.DAILY_LIMIT
                "FEATURE_DISABLED" -> UnlockError.FEATURE_DISABLED
                else -> UnlockError.NETWORK
            }
        }
        return UnlockError.NETWORK
    }
}
