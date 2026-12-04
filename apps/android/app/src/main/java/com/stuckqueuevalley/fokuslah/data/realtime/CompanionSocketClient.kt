package com.stuckqueuevalley.fokuslah.data.realtime

import android.os.SystemClock
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStorage
import com.stuckqueuevalley.fokuslah.data.local.InMemoryEndpointConfigStorage
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibration
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCheckReset
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionHandProfile
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionSignal
import io.socket.client.IO
import io.socket.client.Manager
import io.socket.client.Socket
import io.socket.engineio.client.Transport
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Per-connection server clock anchor (FR-ATT-09, BR-GEN-01):
 * server-adjusted epoch ms measured once at Socket.IO handshake paired with monotonic
 * [SystemClock.elapsedRealtime], so inter-signal durations on the same connection are exact.
 */
data class CompanionClockAnchor(
    val serverEpochMs: Long,
    val monotonicMs: Long,
) {
    fun serverEpochFor(currentMonotonicMs: Long): Long =
        serverEpochMs + (currentMonotonicMs - monotonicMs)
}

sealed interface CompanionConnectionState {
    data object Disconnected : CompanionConnectionState
    data object Connecting : CompanionConnectionState
    data class Connected(val boundSessionId: UUID? = null) : CompanionConnectionState
    data class Failed(val reason: String? = null) : CompanionConnectionState
}

interface CompanionSocket {
    val state: StateFlow<CompanionConnectionState>
    val clockAnchor: StateFlow<CompanionClockAnchor?>
    val handProfiles: SharedFlow<RealtimeCompanionHandProfile>
    val checkResets: SharedFlow<RealtimeCompanionCheckReset>
    val connectedEvents: SharedFlow<Unit>
    val boundEvents: SharedFlow<UUID>
    val newBindingEvents: SharedFlow<Unit>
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
class CompanionSocketClient @Inject constructor(
    private val endpointConfigStorage: EndpointConfigStorage,
) : CompanionSocket {

    constructor() : this(InMemoryEndpointConfigStorage())

    private val _state =
        MutableStateFlow<CompanionConnectionState>(CompanionConnectionState.Disconnected)
    override val state: StateFlow<CompanionConnectionState> = _state.asStateFlow()

    private val _clockAnchor = MutableStateFlow<CompanionClockAnchor?>(null)
    override val clockAnchor: StateFlow<CompanionClockAnchor?> = _clockAnchor.asStateFlow()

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

    private val _boundEvents = MutableSharedFlow<UUID>(extraBufferCapacity = 4)
    override val boundEvents: SharedFlow<UUID> = _boundEvents.asSharedFlow()

    private val _newBindingEvents = MutableSharedFlow<Unit>(extraBufferCapacity = 4)
    override val newBindingEvents: SharedFlow<Unit> = _newBindingEvents.asSharedFlow()

    private val lock = Any()
    private var socket: Socket? = null
    private var boundSessionId: UUID? = null
    private var handshakeOffsetMs: Long = 0L

    override fun connect(companionToken: String, initialSessionId: UUID?) {
        synchronized(lock) {
            disconnectLocked()
            boundSessionId = initialSessionId
            handshakeOffsetMs = 0L
            _clockAnchor.value = null
            _state.value = CompanionConnectionState.Connecting
            _newBindingEvents.tryEmit(Unit)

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

            val created = IO.socket(endpointConfigStorage.currentRealtimeUrl, opts)
            created.io().on(Manager.EVENT_TRANSPORT) { transportArgs ->
                val transport = transportArgs.firstOrNull() as? Transport ?: return@on
                transport.on(Transport.EVENT_RESPONSE_HEADERS) { headerArgs ->
                    val headers = headerArgs.firstOrNull() as? Map<*, *> ?: return@on
                    val serverMs = parseServerDateHeaderMillis(headers) ?: return@on
                    val localWallMs = System.currentTimeMillis()
                    synchronized(lock) {
                        if (socket === created) {
                            handshakeOffsetMs = serverMs - localWallMs
                        }
                    }
                }
            }
            created.on(Socket.EVENT_CONNECT) {
                synchronized(lock) {
                    if (socket === created) {
                        val nowWall = System.currentTimeMillis()
                        val nowMono = SystemClock.elapsedRealtime()
                        _clockAnchor.value = CompanionClockAnchor(
                            serverEpochMs = nowWall + handshakeOffsetMs,
                            monotonicMs = nowMono,
                        )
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
                        _boundEvents.tryEmit(payload.sessionId)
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
                        val nextState = classifyConnectError(args.firstOrNull())
                        if (nextState is CompanionConnectionState.Failed) {
                            disconnectLocked()
                        }
                        _state.value = nextState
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
        socket?.io()?.off()
        socket?.off()
        socket?.disconnect()
        socket = null
        boundSessionId = null
        handshakeOffsetMs = 0L
        _clockAnchor.value = null
    }

    companion object {
        const val EVENT_COMPANION_BOUND = "companion:bound"
        const val EVENT_COMPANION_SIGNAL = "companion:signal"
        const val EVENT_COMPANION_CALIBRATION = "companion:calibration"
        const val EVENT_COMPANION_HAND_PROFILE = "companion:hand-profile"
        const val EVENT_COMPANION_CHECK_RESET = "companion:check-reset"

        /**
         * Terminal auth errors (`FORBIDDEN`/`UNAUTHENTICATED`) transition to [CompanionConnectionState.Failed];
         * transient transport errors stay [CompanionConnectionState.Connecting] so Socket.IO reconnects.
         */
        internal fun classifyConnectError(rawError: Any?): CompanionConnectionState {
            return if (RealtimeCodec.isTerminalCompanionAuthError(rawError)) {
                CompanionConnectionState.Failed(RealtimeCodec.extractErrorMessage(rawError))
            } else {
                CompanionConnectionState.Connecting
            }
        }

        internal fun parseServerDateHeaderMillis(headers: Map<*, *>): Long? {
            val dateEntry = headers.entries.firstOrNull { (k, _) ->
                k?.toString().equals("date", ignoreCase = true)
            }?.value ?: return null
            val rawDate = when (dateEntry) {
                is List<*> -> dateEntry.firstOrNull()?.toString()
                else -> dateEntry.toString()
            } ?: return null
            return runCatching {
                ZonedDateTime.parse(rawDate.trim(), DateTimeFormatter.RFC_1123_DATE_TIME)
                    .toInstant()
                    .toEpochMilli()
            }.getOrNull()
        }
    }
}
