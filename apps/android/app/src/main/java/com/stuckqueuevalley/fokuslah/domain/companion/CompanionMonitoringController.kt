package com.stuckqueuevalley.fokuslah.domain.companion

import android.os.Build
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionConnectionState
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.CalibrationPhase
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandActivityEngine
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandActivityState
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibration
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibrationProgress
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibrationQuality
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibrator
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandChannelCalibration
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCheckResult
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandConstants
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandLandmarks
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.PhoneDetection
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibration
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibrationHandSamples
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibrationHandSamplesArticulation
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionHandProfile
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionSignal
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.math.BigDecimal
import java.math.RoundingMode
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

enum class CameraCompanionError {
    CAMERA_UNAVAILABLE,
    DETECTOR_INIT_FAILED,
}

data class CompanionMonitoringState(
    val handState: HandActivityState = HandActivityState.NO_HANDS,
    val handCheck: HandCheckResult = HandCheckResult.PENDING,
    val phoneDetected: Boolean? = null,
    val fps: Double = 0.0,
    val handsDetected: Int = 0,
    val calibrationQuality: HandCalibrationQuality? = null,
    val calibrationProgress: HandCalibrationProgress = HandCalibrationProgress(
        phase = CalibrationPhase.IDLE,
        remainingPhaseSeconds = 0.0,
        handsVisible = false,
        stillSampleCount = 0,
        workingSampleCount = 0,
    ),
    val previewEnabled: Boolean = false,
    val cameraError: CameraCompanionError? = null,
    val isServiceRunning: Boolean = false,
)

/**
 * Coordinates the pure Kotlin [HandActivityEngine], [HandCalibrator], and [CompanionSocket]
 * protocol exchange (`companion:signal`, `companion:calibration`, `companion:hand-profile`,
 * `companion:check-reset`) (FR-AND-10, FR-AND-11, FR-ATT-09, FR-ATT-15, BR-MON-22, BR-MON-23).
 */
@Singleton
class CompanionMonitoringController(
    private val companionSocket: CompanionSocket,
    private val deviceLabelProvider: () -> String,
    private val epochClock: EpochClock,
    private val scope: CoroutineScope,
    private val engine: HandActivityEngine = HandActivityEngine(),
    private val calibrator: HandCalibrator = HandCalibrator(),
) {
    @Inject
    constructor(
        companionSocket: CompanionSocket,
    ) : this(
        companionSocket = companionSocket,
        deviceLabelProvider = { "android:${Build.MODEL.ifBlank { "unknown" }}" },
        epochClock = EpochClock { System.currentTimeMillis() },
        scope = CoroutineScope(SupervisorJob() + Dispatchers.Default),
    )

    private val lock = Any()
    private var lastFrameTimestampMs: Long? = null

    private val _state = MutableStateFlow(CompanionMonitoringState())
    val state: StateFlow<CompanionMonitoringState> = _state.asStateFlow()

    init {
        scope.launch {
            companionSocket.handProfiles.collect { profile ->
                onHandProfileReceived(profile)
            }
        }
        scope.launch {
            companionSocket.checkResets.collect { reset ->
                onCheckResetReceived(reset.sessionId)
            }
        }
        scope.launch {
            companionSocket.connectedEvents.collect {
                onSocketReconnected()
            }
        }
        scope.launch {
            companionSocket.boundEvents.collect {
                onSessionBound()
            }
        }
        scope.launch {
            companionSocket.newBindingEvents.collect {
                onNewBindingStarted()
            }
        }
    }

    fun onHandProfileReceived(profile: RealtimeCompanionHandProfile): Boolean {
        val quality = when (profile.handSamples.quality) {
            RealtimeCompanionCalibrationHandSamples.Quality.GOOD -> HandCalibrationQuality.GOOD
            RealtimeCompanionCalibrationHandSamples.Quality.WEAK -> HandCalibrationQuality.WEAK
            RealtimeCompanionCalibrationHandSamples.Quality.unknown_default_open_api ->
                HandCalibrationQuality.BAD
        }
        val calibration = HandCalibration(
            translation = HandChannelCalibration(
                noise = profile.handSamples.translation.noise.toDouble(),
                noiseHigh = profile.handSamples.translation.noiseHigh.toDouble(),
                work = profile.handSamples.translation.work.toDouble(),
            ),
            articulation = HandChannelCalibration(
                noise = profile.handSamples.articulation.noise.toDouble(),
                noiseHigh = profile.handSamples.articulation.noiseHigh.toDouble(),
                work = profile.handSamples.articulation.work.toDouble(),
            ),
            quality = quality,
            fps = profile.handSamples.fps.toDouble(),
            algorithmVersion = profile.algorithmVersion.toInt(),
        )
        val loaded = synchronized(lock) { engine.loadCalibration(calibration) }
        if (loaded) {
            _state.update {
                it.copy(
                    calibrationQuality = calibration.quality,
                    handCheck = HandCheckResult.PENDING,
                )
            }
        }
        return loaded
    }

    fun onCheckResetReceived(sessionId: UUID) {
        val boundId = (companionSocket.state.value as? CompanionConnectionState.Connected)?.boundSessionId
        if (boundId != null && boundId != sessionId) return
        synchronized(lock) {
            engine.resetSessionCheck()
        }
        _state.update { it.copy(handCheck = HandCheckResult.PENDING) }
    }

    fun onSocketReconnected() {
        synchronized(lock) {
            engine.resetEmissionHistory()
            engine.resetSessionCheck()
        }
        _state.update { it.copy(handCheck = HandCheckResult.PENDING) }
    }

    /** BR-MON-23(a): restart the hand session check window when the companion binds to a session. */
    fun onSessionBound() {
        synchronized(lock) {
            engine.resetEmissionHistory()
            engine.resetSessionCheck()
        }
        _state.update { it.copy(handCheck = HandCheckResult.PENDING) }
    }

    /** BR-MON-15: calibration is scoped per binding; a brand-new offer starts uncalibrated. */
    fun onNewBindingStarted() {
        synchronized(lock) {
            engine.clearCalibration()
            engine.resetEmissionHistory()
            calibrator.cancel()
        }
        _state.update {
            it.copy(
                calibrationQuality = null,
                handCheck = HandCheckResult.PENDING,
                calibrationProgress = HandCalibrationProgress(
                    phase = CalibrationPhase.IDLE,
                    remainingPhaseSeconds = 0.0,
                    handsVisible = false,
                    stillSampleCount = 0,
                    workingSampleCount = 0,
                ),
            )
        }
    }

    fun onPhoneDetections(
        detections: List<PhoneDetection>,
        hands: List<HandLandmarks>,
        timestampMs: Long,
    ) {
        synchronized(lock) {
            engine.onPhoneDetections(detections, hands, timestampMs)
        }
    }

    fun onCameraFrame(rawHands: List<HandLandmarks>, timestampMs: Long) {
        var calibrationToEmit: RealtimeCompanionCalibration? = null
        var signalToEmit: RealtimeCompanionSignal? = null
        var nextCalProgress: HandCalibrationProgress
        var nextCalQuality: HandCalibrationQuality?

        val frameResult = synchronized(lock) {
            val prevTs = lastFrameTimestampMs
            val dtSeconds = if (prevTs != null && timestampMs > prevTs) {
                (timestampMs - prevTs) / 1000.0
            } else {
                0.0
            }
            lastFrameTimestampMs = timestampMs

            val result = engine.processFrame(rawHands, timestampMs)
            val prevPhase = calibrator.phase
            nextCalProgress = calibrator.onFrame(
                travelSpeed = result.travelSpeed,
                fingerSpeed = result.fingerSpeed,
                handsPresent = rawHands.isNotEmpty(),
                dtSeconds = dtSeconds,
                fps = result.fps,
            )

            if (prevPhase != CalibrationPhase.COMPLETED &&
                nextCalProgress.phase == CalibrationPhase.COMPLETED
            ) {
                val calResult = nextCalProgress.result
                if (calResult != null && !calResult.isBad && engine.loadCalibration(calResult.calibration)) {
                    calibrationToEmit = toRealtimeCalibration(calResult.calibration)
                }
            }

            nextCalQuality = engine.calibration?.quality

            val boundSessionId =
                (companionSocket.state.value as? CompanionConnectionState.Connected)?.boundSessionId
            if (boundSessionId != null && engine.shouldEmitSignal(result, timestampMs)) {
                val anchor = companionSocket.clockAnchor.value
                val serverAtMs = anchor?.serverEpochFor(timestampMs) ?: epochClock.nowMillis()
                signalToEmit = RealtimeCompanionSignal(
                    at = serverAtMs,
                    fps = toRoundedDecimal(result.fps.coerceIn(0.0, 120.0), scale = 2),
                    handCheck = result.handCheck.toSdk(),
                    handState = result.state.toSdk(),
                    phoneDetected = result.phoneDetected,
                    sessionId = boundSessionId,
                )
            }
            result
        }

        calibrationToEmit?.let { companionSocket.emitCalibration(it) }
        signalToEmit?.let { companionSocket.emitSignal(it) }

        _state.update {
            it.copy(
                handState = frameResult.state,
                handCheck = frameResult.handCheck,
                phoneDetected = frameResult.phoneDetected,
                fps = frameResult.fps,
                handsDetected = frameResult.handsDetected,
                calibrationQuality = nextCalQuality,
                calibrationProgress = nextCalProgress,
            )
        }
    }

    fun startCalibration() {
        val progress = synchronized(lock) { calibrator.start() }
        _state.update { it.copy(calibrationProgress = progress) }
    }

    fun cancelCalibration() {
        synchronized(lock) { calibrator.cancel() }
        _state.update {
            it.copy(
                calibrationProgress = HandCalibrationProgress(
                    phase = CalibrationPhase.IDLE,
                    remainingPhaseSeconds = 0.0,
                    handsVisible = false,
                    stillSampleCount = 0,
                    workingSampleCount = 0,
                ),
            )
        }
    }

    fun setPreviewEnabled(enabled: Boolean) {
        _state.update { it.copy(previewEnabled = enabled) }
    }

    fun setCameraError(error: CameraCompanionError?) {
        _state.update { it.copy(cameraError = error) }
    }

    fun setServiceRunning(running: Boolean) {
        _state.update { it.copy(isServiceRunning = running) }
    }

    fun reset() {
        synchronized(lock) {
            engine.resetAll()
            calibrator.cancel()
            lastFrameTimestampMs = null
        }
        _state.value = CompanionMonitoringState()
    }

    private fun toRealtimeCalibration(cal: HandCalibration): RealtimeCompanionCalibration {
        val sdkQuality = when (cal.quality) {
            HandCalibrationQuality.GOOD -> RealtimeCompanionCalibrationHandSamples.Quality.GOOD
            HandCalibrationQuality.WEAK -> RealtimeCompanionCalibrationHandSamples.Quality.WEAK
            HandCalibrationQuality.BAD -> error("BAD calibration must never be emitted")
        }
        return RealtimeCompanionCalibration(
            algorithmVersion = cal.algorithmVersion.toLong(),
            deviceLabel = deviceLabelProvider().take(100),
            handSamples = RealtimeCompanionCalibrationHandSamples(
                translation = RealtimeCompanionCalibrationHandSamplesArticulation(
                    noise = toRoundedDecimal(cal.translation.noise, scale = 4),
                    noiseHigh = toRoundedDecimal(cal.translation.noiseHigh, scale = 4),
                    work = toRoundedDecimal(cal.translation.work, scale = 4),
                ),
                articulation = RealtimeCompanionCalibrationHandSamplesArticulation(
                    noise = toRoundedDecimal(cal.articulation.noise, scale = 4),
                    noiseHigh = toRoundedDecimal(cal.articulation.noiseHigh, scale = 4),
                    work = toRoundedDecimal(cal.articulation.work, scale = 4),
                ),
                quality = sdkQuality,
                fps = toRoundedDecimal(cal.fps.coerceAtLeast(0.1), scale = 2),
            ),
        )
    }

    private fun HandActivityState.toSdk(): RealtimeCompanionSignal.HandState = when (this) {
        HandActivityState.WORKING -> RealtimeCompanionSignal.HandState.WORKING
        HandActivityState.IDLE -> RealtimeCompanionSignal.HandState.IDLE
        HandActivityState.NO_HANDS -> RealtimeCompanionSignal.HandState.NO_HANDS
        HandActivityState.PHONE -> RealtimeCompanionSignal.HandState.PHONE
        HandActivityState.UNCALIBRATED -> RealtimeCompanionSignal.HandState.UNCALIBRATED
    }

    private fun HandCheckResult.toSdk(): RealtimeCompanionSignal.HandCheck = when (this) {
        HandCheckResult.PENDING -> RealtimeCompanionSignal.HandCheck.PENDING
        HandCheckResult.PASS -> RealtimeCompanionSignal.HandCheck.PASS
        HandCheckResult.NO_HANDS -> RealtimeCompanionSignal.HandCheck.NO_HANDS
        HandCheckResult.NOISY -> RealtimeCompanionSignal.HandCheck.NOISY
    }

    private fun toRoundedDecimal(value: Double, scale: Int): BigDecimal {
        val safe = if (value.isFinite() && value >= 0.0) value else 0.0
        return BigDecimal.valueOf(safe).setScale(scale, RoundingMode.HALF_UP)
    }
}
