package com.stuckqueuevalley.fokuslah.ui.status

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.EnforcementApiException
import com.stuckqueuevalley.fokuslah.data.api.EnforcementRepository
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedEnforcementState
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import javax.inject.Inject

data class HomeStatusUiState(
    val enforcement: PersistedEnforcementState? = null,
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

    val state: StateFlow<HomeStatusUiState> = combine(
        enforcementRepository.state,
        syncing,
        disabled,
        failed,
    ) { enforcement, isSyncing, isDisabled, hasFailed ->
        HomeStatusUiState(
            enforcement = enforcement,
            isSyncing = isSyncing,
            featureDisabled = isDisabled,
            syncError = hasFailed,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = HomeStatusUiState(enforcement = enforcementRepository.state.value),
    )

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
            syncing.value = false
        }
    }
}
