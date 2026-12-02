package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.BuildConfig
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

sealed interface CompanionConnectionState {
    data object Disconnected : CompanionConnectionState
    data object Connecting : CompanionConnectionState
    data class Connected(val boundSessionId: UUID? = null) : CompanionConnectionState
    data class Failed(val reason: String? = null) : CompanionConnectionState
}

interface CompanionSocket {
    val state: StateFlow<CompanionConnectionState>
    fun connect(companionToken: String, initialSessionId: UUID? = null)
    fun disconnect()
}

/**
 * Dedicated camera-companion Socket.IO connection using the short-lived companion token (FR-AND-09, BR-PAIR-03).
 * Kept completely separate from the device's own authenticated socket.
 */
@Singleton
class CompanionSocketClient @Inject constructor() : CompanionSocket {

    private val _state = MutableStateFlow<CompanionConnectionState>(CompanionConnectionState.Disconnected)
    override val state: StateFlow<CompanionConnectionState> = _state.asStateFlow()

    private val lock = Any()
    private var socket: Socket? = null
    private var boundSessionId: UUID? = null

    override fun connect(companionToken: String, initialSessionId: UUID?) {
        synchronized(lock) {
            disconnectLocked()
            boundSessionId = initialSessionId
            _state.value = CompanionConnectionState.Connecting

            val opts = IO.Options().apply {
                path = "/socket.io"
                transports = arrayOf("websocket")
                reconnection = true
                forceNew = true
                auth = mapOf(
                    "token" to companionToken,
                    "clientType" to "CAMERA_COMPANION",
                )
            }

            val created = IO.socket(BuildConfig.REALTIME_URL, opts)
            created.on(Socket.EVENT_CONNECT) {
                synchronized(lock) {
                    if (socket === created) {
                        _state.value = CompanionConnectionState.Connected(boundSessionId)
                    }
                }
            }
            created.on(EVENT_COMPANION_BOUND) { args ->
                val payload = RealtimeCodec.decodeBound(args.firstOrNull()) ?: return@on
                synchronized(lock) {
                    if (socket === created) {
                        boundSessionId = payload.sessionId
                        _state.value = CompanionConnectionState.Connected(boundSessionId)
                    }
                }
            }
            created.on(Socket.EVENT_CONNECT_ERROR) { args ->
                synchronized(lock) {
                    if (socket === created) {
                        val rawError = args.firstOrNull()
                        val message = RealtimeCodec.extractErrorMessage(rawError)
                        if (RealtimeCodec.isTerminalCompanionAuthError(rawError)) {
                            disconnectLocked()
                        }
                        _state.value = CompanionConnectionState.Failed(message)
                    }
                }
            }
            created.on(Socket.EVENT_DISCONNECT) { args ->
                synchronized(lock) {
                    if (socket === created) {
                        if (args.firstOrNull() == "io server disconnect") {
                            disconnectLocked()
                            _state.value = CompanionConnectionState.Disconnected
                        } else {
                            _state.value = CompanionConnectionState.Connecting
                        }
                    }
                }
            }
            socket = created
            created.connect()
        }
    }

    override fun disconnect() {
        synchronized(lock) {
            disconnectLocked()
            _state.value = CompanionConnectionState.Disconnected
        }
    }

    private fun disconnectLocked() {
        socket?.off()
        socket?.disconnect()
        socket = null
        boundSessionId = null
    }

    companion object {
        const val EVENT_COMPANION_BOUND = "companion:bound"
    }
}
