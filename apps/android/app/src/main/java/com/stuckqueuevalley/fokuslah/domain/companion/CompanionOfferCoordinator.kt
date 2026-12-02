package com.stuckqueuevalley.fokuslah.domain.companion

import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOffer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.OffsetDateTime
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

data class ActiveCompanionOffer(
    val offerId: UUID,
    val expiresAt: OffsetDateTime,
    val focusSessionId: UUID?,
)

interface OfferNotificationBridge {
    fun showOffer(offer: ActiveCompanionOffer, remainingMs: Long)
    fun cancelOffer(offerId: UUID? = null)
}

interface ForegroundStateProvider {
    val isForeground: Boolean
}

fun interface EpochClock {
    fun nowMillis(): Long
}

/**
 * Coordinates Companion Offer lifecycle across Socket.IO, FCM data messages, and expiry timers
 * (BR-PAIR-06, FR-AND-09, AC-AND-09).
 */
@Singleton
class CompanionOfferCoordinator(
    private val notifier: OfferNotificationBridge,
    private val foregroundState: ForegroundStateProvider,
    private val clock: EpochClock,
    private val scope: CoroutineScope,
) {
    @Inject
    constructor(
        notifier: OfferNotificationBridge,
        foregroundState: ForegroundStateProvider,
    ) : this(
        notifier = notifier,
        foregroundState = foregroundState,
        clock = EpochClock { System.currentTimeMillis() },
        scope = CoroutineScope(SupervisorJob()),
    )

    private val _activeOffer = MutableStateFlow<ActiveCompanionOffer?>(null)
    val activeOffer: StateFlow<ActiveCompanionOffer?> = _activeOffer.asStateFlow()

    private val _pendingAutoAcceptOfferId = MutableStateFlow<UUID?>(null)
    val pendingAutoAcceptOfferId: StateFlow<UUID?> = _pendingAutoAcceptOfferId.asStateFlow()

    private val lock = Any()
    private var expiryJob: Job? = null

    fun onOffer(payload: RealtimeCompanionOffer) {
        presentOffer(
            ActiveCompanionOffer(
                offerId = payload.offerId,
                expiresAt = payload.expiresAt,
                focusSessionId = payload.focusSessionId,
            ),
            fromIntent = false,
            autoAccept = false,
        )
    }

    fun onOfferClosed(payload: RealtimeCompanionOfferClosed) {
        onOfferClosed(payload.offerId)
    }

    fun onOfferClosed(offerId: UUID) {
        synchronized(lock) {
            if (_activeOffer.value?.offerId == offerId) {
                expiryJob?.cancel()
                expiryJob = null
                _activeOffer.value = null
            }
            if (_pendingAutoAcceptOfferId.value == offerId) {
                _pendingAutoAcceptOfferId.value = null
            }
        }
        notifier.cancelOffer(offerId)
    }

    fun onFcmData(data: Map<String, String>): Boolean {
        return when (data["type"]) {
            TYPE_COMPANION_OFFER -> {
                val offerId = data["offerId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
                    ?: return false
                val expiresAt = data["expiresAt"]?.let {
                    runCatching { OffsetDateTime.parse(it) }.getOrNull()
                } ?: return false
                val focusSessionId = data["focusSessionId"]
                    ?.takeIf { it.isNotBlank() }
                    ?.let { runCatching { UUID.fromString(it) }.getOrNull() }
                presentOffer(
                    ActiveCompanionOffer(offerId, expiresAt, focusSessionId),
                    fromIntent = false,
                    autoAccept = false,
                )
                true
            }
            TYPE_COMPANION_OFFER_CLOSED -> {
                val offerId = data["offerId"]?.let { runCatching { UUID.fromString(it) }.getOrNull() }
                    ?: return false
                onOfferClosed(offerId)
                true
            }
            else -> false
        }
    }

    fun onOfferFromIntent(
        offerId: UUID,
        expiresAt: OffsetDateTime,
        focusSessionId: UUID?,
        autoAccept: Boolean,
    ) {
        presentOffer(
            ActiveCompanionOffer(offerId, expiresAt, focusSessionId),
            fromIntent = true,
            autoAccept = autoAccept,
        )
    }

    fun consumePendingAutoAccept(offerId: UUID): Boolean {
        synchronized(lock) {
            if (_pendingAutoAcceptOfferId.value == offerId) {
                _pendingAutoAcceptOfferId.value = null
                return true
            }
            return false
        }
    }

    fun dismissLocal(offerId: UUID? = null) {
        synchronized(lock) {
            val current = _activeOffer.value
            if (offerId == null || current?.offerId == offerId) {
                expiryJob?.cancel()
                expiryJob = null
                _activeOffer.value = null
            }
            if (offerId == null || _pendingAutoAcceptOfferId.value == offerId) {
                _pendingAutoAcceptOfferId.value = null
            }
        }
        notifier.cancelOffer(offerId)
    }

    fun clearAll() {
        dismissLocal(null)
    }

    private fun presentOffer(
        offer: ActiveCompanionOffer,
        fromIntent: Boolean,
        autoAccept: Boolean,
    ) {
        val remainingMs = offer.expiresAt.toInstant().toEpochMilli() - clock.nowMillis()
        if (remainingMs <= 0L) {
            onOfferClosed(offer.offerId)
            return
        }

        val shouldNotify: Boolean
        synchronized(lock) {
            val sameOfferAlreadyActive = _activeOffer.value?.offerId == offer.offerId
            _activeOffer.value = offer
            if (autoAccept) {
                _pendingAutoAcceptOfferId.value = offer.offerId
            }
            expiryJob?.cancel()
            expiryJob = scope.launch {
                delay(remainingMs)
                onOfferClosed(offer.offerId)
            }
            shouldNotify = !fromIntent && !foregroundState.isForeground && !sameOfferAlreadyActive
        }

        if (fromIntent) {
            notifier.cancelOffer(offer.offerId)
        } else if (shouldNotify) {
            notifier.showOffer(offer, remainingMs)
        }
    }

    companion object {
        const val TYPE_COMPANION_OFFER = "companion:offer"
        const val TYPE_COMPANION_OFFER_CLOSED = "companion:offer-closed"
    }
}
