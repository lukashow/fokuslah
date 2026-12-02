package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOffer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Authenticated Android device Socket.IO client (FR-AND-02, BR-PAIR-06).
 * Joins `client:{userId}:ANDROID` on the server to receive Companion Offers and closures.
 */
@Singleton
class DeviceSocketClient @Inject constructor(
    private val tokenStorage: TokenStorage,
) {
    private val _offers = MutableSharedFlow<RealtimeCompanionOffer>(extraBufferCapacity = 8)
    val offers: SharedFlow<RealtimeCompanionOffer> = _offers.asSharedFlow()

    private val _offerClosures =
        MutableSharedFlow<RealtimeCompanionOfferClosed>(extraBufferCapacity = 8)
    val offerClosures: SharedFlow<RealtimeCompanionOfferClosed> = _offerClosures.asSharedFlow()

    private val lock = Any()
    private var socket: Socket? = null
    private var activeToken: String? = null

    suspend fun connect() {
        val token = tokenStorage.getAccessToken() ?: return
        synchronized(lock) {
            if (socket != null && activeToken == token) {
                if (socket?.connected() != true) {
                    socket?.connect()
                }
                return
            }
            disconnectLocked()

            val opts = IO.Options().apply {
                path = "/socket.io"
                transports = arrayOf("websocket")
                reconnection = true
                forceNew = true
                auth = mapOf(
                    "token" to token,
                    "clientType" to "ANDROID",
                )
            }

            val created = IO.socket(BuildConfig.REALTIME_URL, opts)
            created.on(EVENT_COMPANION_OFFER) { args ->
                val payload = RealtimeCodec.decodeOffer(args.firstOrNull()) ?: return@on
                _offers.tryEmit(payload)
            }
            created.on(EVENT_COMPANION_OFFER_CLOSED) { args ->
                val payload = RealtimeCodec.decodeOfferClosed(args.firstOrNull()) ?: return@on
                _offerClosures.tryEmit(payload)
            }
            created.on(Socket.EVENT_DISCONNECT) { args ->
                if (args.firstOrNull() == "io server disconnect") {
                    synchronized(lock) { disconnectLocked() }
                }
            }
            socket = created
            activeToken = token
            created.connect()
        }
    }

    fun disconnect() {
        synchronized(lock) {
            disconnectLocked()
        }
    }

    private fun disconnectLocked() {
        socket?.off()
        socket?.disconnect()
        socket = null
        activeToken = null
    }

    companion object {
        const val EVENT_COMPANION_OFFER = "companion:offer"
        const val EVENT_COMPANION_OFFER_CLOSED = "companion:offer-closed"
    }
}
