package com.stuckqueuevalley.fokuslah.ui.companion

import android.Manifest
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.platform.app.InstrumentationRegistry
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionConnectionState
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionMonitoringState
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.CalibrationFailureCause
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.CalibrationPhase
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandActivityState
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibration
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibrationProgress
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibrationQuality
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibrationResult
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandChannelCalibration
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCheckResult
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import java.util.UUID

/**
 * Instrumented Compose UI test covering the CameraCompanionScreen status card, preview toggle,
 * two-phase hand calibration wizard states (STILL -> WORKING -> BAD retry / GOOD success), and Stop.
 */
class CameraCompanionCalibrationUiTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Before
    fun grantCameraPermission() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val pkg = instrumentation.targetContext.packageName
        instrumentation.uiAutomation.grantRuntimePermission(pkg, Manifest.permission.CAMERA)
    }

    @Test
    fun calibrationWizardTransitionsPreviewToggleAndStopWork() {
        var monitoringState by mutableStateOf(
            CompanionMonitoringState(
                handState = HandActivityState.UNCALIBRATED,
                handCheck = HandCheckResult.PENDING,
                fps = 24.5,
            ),
        )
        var startServiceCalls = 0
        var startCalCalls = 0
        var stopCalls = 0
        var previewToggled = false

        composeRule.setContent {
            FokuslahTheme {
                CameraCompanionScreen(
                    connectionState = CompanionConnectionState.Connected(UUID.randomUUID()),
                    monitoringState = monitoringState,
                    onStartService = { startServiceCalls++ },
                    onStartCalibration = {
                        startCalCalls++
                        monitoringState = monitoringState.copy(
                            calibrationProgress = HandCalibrationProgress(
                                phase = CalibrationPhase.STILL,
                                remainingPhaseSeconds = 6.0,
                                handsVisible = true,
                                stillSampleCount = 0,
                                workingSampleCount = 0,
                            ),
                        )
                    },
                    onCancelCalibration = {
                        monitoringState = monitoringState.copy(
                            calibrationProgress = HandCalibrationProgress(
                                phase = CalibrationPhase.IDLE,
                                remainingPhaseSeconds = 0.0,
                                handsVisible = false,
                                stillSampleCount = 0,
                                workingSampleCount = 0,
                            ),
                        )
                    },
                    onTogglePreview = { previewToggled = true },
                    onAttachPreview = {},
                    onDetachPreview = {},
                    onStop = { stopCalls++ },
                )
            }
        }

        composeRule.waitForIdle()
        assertEquals(1, startServiceCalls)
        composeRule.onNodeWithTag(TAG_HAND_STATUS_CARD).assertIsDisplayed()
        composeRule.onNodeWithTag(TAG_CALIBRATE_START).performScrollTo().performClick()
        assertEquals(1, startCalCalls)
        composeRule.onNodeWithTag(TAG_CALIBRATE_STEP).assertIsDisplayed()

        // Simulate BAD calibration naming cause -> Retry button shown.
        val dummyChannel = HandChannelCalibration(noise = 1.0, noiseHigh = 1.2, work = 0.5)
        monitoringState = monitoringState.copy(
            calibrationProgress = HandCalibrationProgress(
                phase = CalibrationPhase.COMPLETED,
                remainingPhaseSeconds = 0.0,
                handsVisible = true,
                stillSampleCount = 40,
                workingSampleCount = 40,
                result = HandCalibrationResult(
                    calibration = HandCalibration(
                        translation = dummyChannel,
                        articulation = dummyChannel,
                        quality = HandCalibrationQuality.BAD,
                        fps = 25.0,
                    ),
                    failureCause = CalibrationFailureCause.HAND_MOVED_DURING_STILL,
                    lowFpsWarning = false,
                    stillSampleCount = 40,
                    workingSampleCount = 40,
                ),
            ),
        )
        composeRule.onNodeWithTag(TAG_CALIBRATE_ERROR).performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithTag(TAG_CALIBRATE_RETRY).performScrollTo().assertIsDisplayed()

        // Simulate GOOD calibration -> success message shown.
        val goodChannel = HandChannelCalibration(noise = 0.2, noiseHigh = 0.3, work = 1.6)
        monitoringState = monitoringState.copy(
            handState = HandActivityState.WORKING,
            handCheck = HandCheckResult.PASS,
            calibrationQuality = HandCalibrationQuality.GOOD,
            calibrationProgress = HandCalibrationProgress(
                phase = CalibrationPhase.COMPLETED,
                remainingPhaseSeconds = 0.0,
                handsVisible = true,
                stillSampleCount = 45,
                workingSampleCount = 45,
                result = HandCalibrationResult(
                    calibration = HandCalibration(
                        translation = goodChannel,
                        articulation = goodChannel,
                        quality = HandCalibrationQuality.GOOD,
                        fps = 18.0,
                    ),
                    failureCause = null,
                    lowFpsWarning = true,
                    stillSampleCount = 45,
                    workingSampleCount = 45,
                ),
            ),
        )
        composeRule.onNodeWithTag(TAG_CALIBRATE_SUCCESS).performScrollTo().assertIsDisplayed()

        // Toggle preview and press Stop.
        composeRule.onNodeWithTag(TAG_PREVIEW_SWITCH).performScrollTo().performClick()
        assertTrue(previewToggled)
        composeRule.onNodeWithTag(TAG_COMPANION_STOP).performScrollTo().performClick()
        assertEquals(1, stopCalls)
    }
}
