package com.stuckqueuevalley.fokuslah.ui.companion

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferAcceptClient
import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferException
import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferFailureReason
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionConnectionState
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.domain.companion.ActiveCompanionOffer
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionOfferCoordinator
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import javax.inject.Inject

enum class CompanionOfferError {
    OFFER_CLOSED,
    OFFER_NOT_FOUND,
    FORBIDDEN,
    NETWORK,
    UNKNOWN,
}

data class CompanionOfferUiState(
    val activeOffer: ActiveCompanionOffer? = null,
    val isAccepting: Boolean = false,
    val error: CompanionOfferError? = null,
    val connectionState: CompanionConnectionState = CompanionConnectionState.Disconnected,
    val openCompanionScreen: Boolean = false,
)

private data class LocalOfferState(
    val isAccepting: Boolean = false,
    val error: CompanionOfferError? = null,
    val openCompanionScreen: Boolean = false,
)

@HiltViewModel
class CompanionOfferViewModel @Inject constructor(
    private val coordinator: CompanionOfferCoordinator,
    private val acceptClient: CompanionOfferAcceptClient,
    private val companionSocket: CompanionSocket,
) : ViewModel() {

    private val local = MutableStateFlow(LocalOfferState())

    val state: StateFlow<CompanionOfferUiState> = combine(
        coordinator.activeOffer,
        companionSocket.state,
        local,
    ) { offer, connectionState, localState ->
        CompanionOfferUiState(
            activeOffer = offer,
            isAccepting = localState.isAccepting,
            error = if (offer == null) null else localState.error,
            connectionState = connectionState,
            openCompanionScreen = localState.openCompanionScreen,
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5_000),
        initialValue = CompanionOfferUiState(),
    )

    init {
        viewModelScope.launch {
            coordinator.pendingAutoAcceptOfferId.collect { offerId ->
                if (offerId != null && coordinator.consumePendingAutoAccept(offerId)) {
                    acceptOffer()
                }
            }
        }
    }

    fun acceptOffer() {
        val offer = coordinator.activeOffer.value ?: return
        if (local.value.isAccepting) return

        viewModelScope.launch {
            local.update { it.copy(isAccepting = true, error = null) }
            acceptClient.accept(offer.offerId)
                .onSuccess { claim ->
                    coordinator.dismissLocal(offer.offerId)
                    companionSocket.connect(
                        companionToken = claim.accessToken,
                        initialSessionId = claim.sessionId,
                    )
                    local.update {
                        it.copy(isAccepting = false, error = null, openCompanionScreen = true)
                    }
                }
                .onFailure { throwable ->
                    val reason = (throwable as? CompanionOfferException)?.reason
                    val error = when (reason) {
                        CompanionOfferFailureReason.OFFER_CLOSED -> CompanionOfferError.OFFER_CLOSED
                        CompanionOfferFailureReason.OFFER_NOT_FOUND ->
                            CompanionOfferError.OFFER_NOT_FOUND
                        CompanionOfferFailureReason.FORBIDDEN -> CompanionOfferError.FORBIDDEN
                        CompanionOfferFailureReason.NETWORK -> CompanionOfferError.NETWORK
                        else -> CompanionOfferError.UNKNOWN
                    }
                    local.update { it.copy(isAccepting = false, error = error) }
                }
        }
    }

    fun dismissOffer() {
        local.update { it.copy(error = null) }
        coordinator.dismissLocal()
    }

    fun consumeNavigationToCompanion() {
        local.update { it.copy(openCompanionScreen = false) }
    }

    fun stopCompanion() {
        companionSocket.disconnect()
    }
}
