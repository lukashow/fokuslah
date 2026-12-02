package com.stuckqueuevalley.fokuslah.data.realtime

import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibration
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCheckReset
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionHandProfile
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionSignal
import io.socket.client.IO
import io.socket.client.Socket
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject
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
    val handProfiles: SharedFlow<RealtimeCompanionHandProfile>
    val checkResets: SharedFlow<RealtimeCompanionCheckReset>
    val connectedEvents: SharedFlow<Unit>
    fun connect(companionToken: String, initialSessionId: UUID? = null)
    fun emitSignal(signal: RealtimeCompanionSignal)
    fun emitCalibration(calibration: RealtimeCompanionCalibration)
    fun disconnect()
}

/**
 * Dedicated camera-companion Socket.IO connection using the short-lived companion token
 * (FR-AND-09, FR-AND-11, FR-AND-12, BR-PAIR-03). Kept completely separate from the device's
 * own authenticated socket. Only numeric state signals and calibration summaries ever cross
 * this socket (AC-AND-11).
 */
@Singleton
class CompanionSocketClient @Inject constructor() : CompanionSocket {

    private val _state =
        MutableStateFlow<CompanionConnectionState>(CompanionConnectionState.Disconnected)
    override val state: StateFlow<CompanionConnectionState> = _state.asStateFlow()

    private val _handProfiles =
        MutableSharedFlow<RealtimeCompanionHandProfile>(extraBufferCapacity = 8)
    override val handProfiles: SharedFlow<RealtimeCompanionHandProfile> =
        _handProfiles.asSharedFlow()

    private val _checkResets =
        MutableSharedFlow<RealtimeCompanionCheckReset>(extraBufferCapacity = 8)
    override val checkResets: SharedFlow<RealtimeCompanionCheckReset> =
        _checkResets.asSharedFlow()

    private val _connectedEvents = MutableSharedFlow<Unit>(extraBufferCapacity = 4)
    override val connectedEvents: SharedFlow<Unit> = _connectedEvents.asSharedFlow()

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
                        _connectedEvents.tryEmit(Unit)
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
            created.on(EVENT_COMPANION_HAND_PROFILE) { args ->
                val payload = RealtimeCodec.decodeHandProfile(args.firstOrNull()) ?: return@on
                synchronized(lock) {
                    if (socket === created) {
                        _handProfiles.tryEmit(payload)
                    }
                }
            }
            created.on(EVENT_COMPANION_CHECK_RESET) { args ->
                val payload = RealtimeCodec.decodeCheckReset(args.firstOrNull()) ?: return@on
                synchronized(lock) {
                    if (socket === created) {
                        _checkResets.tryEmit(payload)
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

    override fun emitSignal(signal: RealtimeCompanionSignal) {
        val current = synchronized(lock) { socket } ?: return
        if (!current.connected()) return
        val payload = runCatching { JSONObject(RealtimeCodec.encodeSignalJson(signal)) }.getOrNull()
            ?: return
        current.emit(EVENT_COMPANION_SIGNAL, payload)
    }

    override fun emitCalibration(calibration: RealtimeCompanionCalibration) {
        val current = synchronized(lock) { socket } ?: return
        if (!current.connected()) return
        val payload =
            runCatching { JSONObject(RealtimeCodec.encodeCalibrationJson(calibration)) }.getOrNull()
                ?: return
        current.emit(EVENT_COMPANION_CALIBRATION, payload)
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
        const val EVENT_COMPANION_SIGNAL = "companion:signal"
        const val EVENT_COMPANION_CALIBRATION = "companion:calibration"
        const val EVENT_COMPANION_HAND_PROFILE = "companion:hand-profile"
        const val EVENT_COMPANION_CHECK_RESET = "companion:check-reset"
    }
}
