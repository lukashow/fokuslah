package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.data.api.TokenAuthenticator
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStorage
import com.stuckqueuevalley.fokuslah.data.local.InMemoryEndpointConfigStorage
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.di.IoDispatcher
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOffer
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionOfferClosed
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeEnforcementAck
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeEnforcementState
import io.socket.client.IO
import io.socket.client.Socket
import org.json.JSONObject
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.launch
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Authenticated Android device Socket.IO client (FR-AND-02, BR-PAIR-06).
 * Joins `client:{userId}:ANDROID` on the server to receive Companion Offers and closures.
 */
@Singleton
class DeviceSocketClient @Inject constructor(
    private val tokenStorage: TokenStorage,
    private val tokenAuthenticator: TokenAuthenticator,
    @IoDispatcher private val io: CoroutineDispatcher,
    private val endpointConfigStorage: EndpointConfigStorage,
) {
    constructor(
        tokenStorage: TokenStorage,
        tokenAuthenticator: TokenAuthenticator,
        io: CoroutineDispatcher,
    ) : this(tokenStorage, tokenAuthenticator, io, InMemoryEndpointConfigStorage())
    private val _offers = MutableSharedFlow<RealtimeCompanionOffer>(extraBufferCapacity = 8)
    val offers: SharedFlow<RealtimeCompanionOffer> = _offers.asSharedFlow()

    private val _offerClosures =
        MutableSharedFlow<RealtimeCompanionOfferClosed>(extraBufferCapacity = 8)
    val offerClosures: SharedFlow<RealtimeCompanionOfferClosed> = _offerClosures.asSharedFlow()

    private val _enforcementStates =
        MutableSharedFlow<RealtimeEnforcementState>(extraBufferCapacity = 8)
    val enforcementStates: SharedFlow<RealtimeEnforcementState> = _enforcementStates.asSharedFlow()

    private val scope = CoroutineScope(SupervisorJob() + io)
    private val lock = Any()
    private var socket: Socket? = null
    private var activeToken: String? = null
    private var activeUrl: String? = null

    suspend fun connect(forceReconnect: Boolean = false) {
        val token = tokenStorage.getAccessToken() ?: return
        val realtimeUrl = endpointConfigStorage.currentRealtimeUrl
        synchronized(lock) {
            if (!forceReconnect && socket != null && activeToken == token && activeUrl == realtimeUrl) {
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

            val created = IO.socket(realtimeUrl, opts)
            created.on(EVENT_COMPANION_OFFER) { args ->
                val payload = RealtimeCodec.decodeOffer(args.firstOrNull()) ?: return@on
                _offers.tryEmit(payload)
            }
            created.on(EVENT_COMPANION_OFFER_CLOSED) { args ->
                val payload = RealtimeCodec.decodeOfferClosed(args.firstOrNull()) ?: return@on
                _offerClosures.tryEmit(payload)
            }
            created.on(EVENT_ENFORCEMENT_STATE) { args ->
                val payload = RealtimeCodec.decodeEnforcementState(args.firstOrNull()) ?: return@on
                _enforcementStates.tryEmit(payload)
            }
            created.on(Socket.EVENT_CONNECT_ERROR) { args ->
                if (!RealtimeCodec.isUnauthenticatedError(args.firstOrNull())) return@on
                val failedToken = synchronized(lock) {
                    if (socket !== created) return@on
                    val current = activeToken
                    disconnectLocked()
                    current
                }
                scope.launch {
                    val fresh = tokenAuthenticator.refreshAccessToken(failedToken)
                    if (fresh != null) {
                        connect()
                    }
                }
            }
            created.on(Socket.EVENT_DISCONNECT) { args ->
                if (args.firstOrNull() == "io server disconnect") {
                    synchronized(lock) {
                        if (socket === created) {
                            disconnectLocked()
                        }
                    }
                }
            }
            socket = created
            activeToken = token
            activeUrl = realtimeUrl
            created.connect()
        }
    }

    fun emitEnforcementAck(ack: RealtimeEnforcementAck): Boolean {
        val active = synchronized(lock) { socket?.takeIf { it.connected() } } ?: return false
        return runCatching {
            val payload = JSONObject(RealtimeCodec.encodeEnforcementAckJson(ack))
            active.emit(EVENT_ENFORCEMENT_ACK, payload)
            true
        }.getOrDefault(false)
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
        activeUrl = null
    }

    companion object {
        const val EVENT_COMPANION_OFFER = "companion:offer"
        const val EVENT_COMPANION_OFFER_CLOSED = "companion:offer-closed"
        const val EVENT_ENFORCEMENT_STATE = "enforcement:state"
        const val EVENT_ENFORCEMENT_ACK = "enforcement:ack"
    }
}
