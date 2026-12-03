package com.stuckqueuevalley.fokuslah.domain.companion

import com.stuckqueuevalley.fokuslah.data.realtime.CompanionClockAnchor
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionConnectionState
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.CalibrationPhase
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibrationQuality
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCheckResult
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandConstants
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.SyntheticHandFixtures
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibration
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibrationHandSamples
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCalibrationHandSamplesArticulation
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionCheckReset
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionHandProfile
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeCompanionSignal
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.math.BigDecimal
import java.util.UUID

private class RecordingCompanionSocket(
    initialSessionId: UUID? = null,
    initialAnchor: CompanionClockAnchor? = null,
) : CompanionSocket {
    private val _state = MutableStateFlow<CompanionConnectionState>(
        CompanionConnectionState.Connected(initialSessionId),
    )
    override val state: StateFlow<CompanionConnectionState> = _state

    private val _clockAnchor = MutableStateFlow(initialAnchor)
    override val clockAnchor: StateFlow<CompanionClockAnchor?> = _clockAnchor

    val handProfileFlow = MutableSharedFlow<RealtimeCompanionHandProfile>(extraBufferCapacity = 4)
    val checkResetFlow = MutableSharedFlow<RealtimeCompanionCheckReset>(extraBufferCapacity = 4)
    val connectedFlow = MutableSharedFlow<Unit>(extraBufferCapacity = 4)
    val boundFlow = MutableSharedFlow<UUID>(extraBufferCapacity = 4)
    val newBindingFlow = MutableSharedFlow<Unit>(extraBufferCapacity = 4)

    override val handProfiles: SharedFlow<RealtimeCompanionHandProfile> = handProfileFlow
    override val checkResets: SharedFlow<RealtimeCompanionCheckReset> = checkResetFlow
    override val connectedEvents: SharedFlow<Unit> = connectedFlow
    override val boundEvents: SharedFlow<UUID> = boundFlow
    override val newBindingEvents: SharedFlow<Unit> = newBindingFlow

    val emittedSignals = mutableListOf<RealtimeCompanionSignal>()
    val emittedCalibrations = mutableListOf<RealtimeCompanionCalibration>()

    override fun connect(companionToken: String, initialSessionId: UUID?) {
        _state.value = CompanionConnectionState.Connected(initialSessionId)
        newBindingFlow.tryEmit(Unit)
    }

    override fun emitSignal(signal: RealtimeCompanionSignal) {
        emittedSignals += signal
    }

    override fun emitCalibration(calibration: RealtimeCompanionCalibration) {
        emittedCalibrations += calibration
    }

    override fun disconnect() {
        _state.value = CompanionConnectionState.Disconnected
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class CompanionMonitoringControllerTest {

    @Test
    fun loadsValidHandProfileRejectsOutdatedAndEmitsSignalsOnStateChangeAndHeartbeat() =
        runTest(UnconfinedTestDispatcher()) {
            val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
            val companionId = UUID.fromString("11111111-1111-4111-8111-111111111111")
            val profileId = UUID.fromString("33333333-3333-4333-8333-333333333333")
            val socket = RecordingCompanionSocket(initialSessionId = sessionId)
            var nowEpochMs = 1_796_284_800_000L

            val controller = CompanionMonitoringController(
                companionSocket = socket,
                deviceLabelProvider = { "android:Pixel 8" },
                epochClock = EpochClock { nowEpochMs },
                scope = backgroundScope,
            )

            // Outdated algorithmVersion profile is rejected (FR-ATT-15).
            val outdated = sampleProfile(companionId, profileId, algorithmVersion = 999)
            assertFalse(controller.onHandProfileReceived(outdated))
            assertEquals(null, controller.state.value.calibrationQuality)

            // Valid profile loads and enables IDLE classification.
            val valid = sampleProfile(
                companionId,
                profileId,
                algorithmVersion = HandConstants.MONITORING_ENGINE_VERSION,
            )
            socket.handProfileFlow.tryEmit(valid)
            assertEquals(HandCalibrationQuality.GOOD, controller.state.value.calibrationQuality)

            val hand = SyntheticHandFixtures.neutralHand()
            controller.onCameraFrame(listOf(hand), timestampMs = 1_000L)
            assertEquals(1, socket.emittedSignals.size)
            assertEquals(RealtimeCompanionSignal.HandState.IDLE, socket.emittedSignals[0].handState)
            assertEquals(nowEpochMs, socket.emittedSignals[0].at)
            assertEquals(sessionId, socket.emittedSignals[0].sessionId)

            // Within heartbeat interval, steady IDLE emits nothing.
            nowEpochMs += 2_000L
            controller.onCameraFrame(listOf(hand), timestampMs = 3_000L)
            assertEquals(1, socket.emittedSignals.size)

            // After 5 s heartbeat, emits heartbeat.
            nowEpochMs += 3_000L
            controller.onCameraFrame(listOf(hand), timestampMs = 6_000L)
            assertEquals(2, socket.emittedSignals.size)

            // Check reset restarts check window to PENDING.
            socket.checkResetFlow.tryEmit(RealtimeCompanionCheckReset(companionId, sessionId))
            assertEquals(HandCheckResult.PENDING, controller.state.value.handCheck)
        }

    @Test
    fun successfulCalibrationEmitsCalibrationPayloadWithAndroidDeviceLabel() =
        runTest(UnconfinedTestDispatcher()) {
            val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
            val socket = RecordingCompanionSocket(initialSessionId = sessionId)
            val controller = CompanionMonitoringController(
                companionSocket = socket,
                deviceLabelProvider = { "android:Pixel 8" },
                epochClock = EpochClock { 1_796_284_800_000L },
                scope = backgroundScope,
            )

            controller.startCalibration()
            assertEquals(CalibrationPhase.STILL, controller.state.value.calibrationProgress.phase)

            // Feed 6.2 s of motionless hands at 20 fps (still phase).
            var ts = 0L
            val dtMs = 50L
            for (i in 0 until 125) {
                ts += dtMs
                controller.onCameraFrame(listOf(SyntheticHandFixtures.neutralHand()), ts)
            }
            assertEquals(CalibrationPhase.WORKING, controller.state.value.calibrationProgress.phase)

            // Feed 6.2 s of waving hands at 20 fps (working phase).
            for (i in 0 until 125) {
                ts += dtMs
                val tSec = i * 0.05
                controller.onCameraFrame(listOf(SyntheticHandFixtures.wavingHand(tSec)), ts)
            }

            assertEquals(CalibrationPhase.COMPLETED, controller.state.value.calibrationProgress.phase)
            assertEquals(1, socket.emittedCalibrations.size)
            val emitted = socket.emittedCalibrations[0]
            assertEquals("android:Pixel 8", emitted.deviceLabel)
            assertEquals(HandConstants.MONITORING_ENGINE_VERSION.toLong(), emitted.algorithmVersion)
            assertEquals(RealtimeCompanionCalibrationHandSamples.Quality.GOOD, emitted.handSamples.quality)
            assertTrue(emitted.handSamples.fps.toDouble() > 0.0)
            assertEquals(HandCalibrationQuality.GOOD, controller.state.value.calibrationQuality)
        }

    @Test
    fun monotonicClockAnchorPreservesExactDurationsAndBindingEventsResetState() =
        runTest(UnconfinedTestDispatcher()) {
            val sessionId = UUID.fromString("22222222-2222-4222-8222-222222222222")
            val companionId = UUID.fromString("11111111-1111-4111-8111-111111111111")
            val profileId = UUID.fromString("33333333-3333-4333-8333-333333333333")
            // Server clock is 30 seconds ahead of local wall clock; anchored at monotonic 1_000L.
            val serverAnchorMs = 1_796_284_830_000L
            val socket = RecordingCompanionSocket(
                initialSessionId = sessionId,
                initialAnchor = CompanionClockAnchor(serverEpochMs = serverAnchorMs, monotonicMs = 1_000L),
            )
            // Wall clock jumps backwards by 60 s, which must NOT affect anchored monotonic `at`.
            var skewedWallClock = 1_796_284_800_000L

            val controller = CompanionMonitoringController(
                companionSocket = socket,
                deviceLabelProvider = { "android:Pixel 8" },
                epochClock = EpochClock { skewedWallClock },
                scope = backgroundScope,
            )
            socket.handProfileFlow.tryEmit(
                sampleProfile(companionId, profileId, HandConstants.MONITORING_ENGINE_VERSION),
            )

            val hand = SyntheticHandFixtures.neutralHand()
            controller.onCameraFrame(listOf(hand), timestampMs = 1_000L)
            skewedWallClock -= 60_000L // backward wall-clock jump
            controller.onCameraFrame(listOf(hand), timestampMs = 6_000L)

            assertEquals(2, socket.emittedSignals.size)
            assertEquals(serverAnchorMs, socket.emittedSignals[0].at)
            assertEquals(serverAnchorMs + 5_000L, socket.emittedSignals[1].at)

            // Complete 15 s check window to reach PASS, then verify companion:bound restarts it to PENDING.
            var ts = 6_000L
            for (i in 0 until 150) {
                ts += 100L
                controller.onCameraFrame(listOf(hand), timestampMs = ts)
            }
            assertEquals(HandCheckResult.PASS, controller.state.value.handCheck)

            socket.boundFlow.tryEmit(sessionId)
            assertEquals(HandCheckResult.PENDING, controller.state.value.handCheck)
            assertEquals(HandCalibrationQuality.GOOD, controller.state.value.calibrationQuality)

            // Brand-new binding clears prior calibration (BR-MON-15).
            socket.newBindingFlow.tryEmit(Unit)
            assertEquals(null, controller.state.value.calibrationQuality)
            assertEquals(HandCheckResult.PENDING, controller.state.value.handCheck)
        }

    private fun sampleProfile(
        companionId: UUID,
        profileId: UUID,
        algorithmVersion: Int,
    ): RealtimeCompanionHandProfile = RealtimeCompanionHandProfile(
        algorithmVersion = algorithmVersion.toLong(),
        companionId = companionId,
        deviceLabel = "android:Pixel 8",
        handSamples = RealtimeCompanionCalibrationHandSamples(
            translation = RealtimeCompanionCalibrationHandSamplesArticulation(
                noise = BigDecimal("0.20"),
                noiseHigh = BigDecimal("0.30"),
                work = BigDecimal("1.60"),
            ),
            articulation = RealtimeCompanionCalibrationHandSamplesArticulation(
                noise = BigDecimal("0.25"),
                noiseHigh = BigDecimal("0.40"),
                work = BigDecimal("2.00"),
            ),
            quality = RealtimeCompanionCalibrationHandSamples.Quality.GOOD,
            fps = BigDecimal("30.0"),
        ),
        profileId = profileId,
    )
}
