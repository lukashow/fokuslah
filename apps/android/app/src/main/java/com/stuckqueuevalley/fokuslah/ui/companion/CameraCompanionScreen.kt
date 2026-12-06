package com.stuckqueuevalley.fokuslah.ui.companion

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.PackageManager
import android.view.WindowManager
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.Preview
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionConnectionState
import com.stuckqueuevalley.fokuslah.domain.companion.CameraCompanionError
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionMonitoringState
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.CalibrationFailureCause
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.CalibrationPhase
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandActivityState
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCalibrationQuality
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandCheckResult
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahPillShape
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahRadii
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors
import kotlin.math.ceil

/**
 * Camera companion screen opened after accepting a Companion Offer (FR-AND-09..12, android-app.md §5).
 * Requests CAMERA permission on first use, starts [CameraCompanionService], keeps the screen awake,
 * shows live hand/check/fps status, optional camera preview, and the two-phase hand calibration wizard.
 */
@Composable
fun CameraCompanionScreen(
    connectionState: CompanionConnectionState,
    monitoringState: CompanionMonitoringState,
    onStartService: () -> Unit,
    onStartCalibration: () -> Unit,
    onCancelCalibration: () -> Unit,
    onTogglePreview: () -> Unit,
    onAttachPreview: (Preview.SurfaceProvider) -> Unit,
    onDetachPreview: () -> Unit,
    onStop: () -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val palette = MaterialTheme.fokuslahColors
    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED,
        )
    }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        hasCameraPermission = granted
    }

    BackHandler(onBack = onStop)

    LaunchedEffect(Unit) {
        if (!hasCameraPermission) {
            permissionLauncher.launch(Manifest.permission.CAMERA)
        }
    }

    val socketActive = connectionState is CompanionConnectionState.Connecting ||
        connectionState is CompanionConnectionState.Connected
    LaunchedEffect(hasCameraPermission, socketActive) {
        if (hasCameraPermission && socketActive) {
            onStartService()
        }
    }

    DisposableEffect(lifecycleOwner, context) {
        val observer = LifecycleEventObserver { _, event ->
            if (event == Lifecycle.Event.ON_RESUME) {
                hasCameraPermission =
                    ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                        PackageManager.PERMISSION_GRANTED
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
        }
    }

    DisposableEffect(context) {
        val window = context.findActivity()?.window
        window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose {
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    FokuslahAuraBackground {
        Scaffold(containerColor = Color.Transparent) { padding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 20.dp)
                    .testTag(TAG_COMPANION_SCREEN),
                verticalArrangement = Arrangement.spacedBy(14.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                FokuslahCard(
                    containerColor = palette.lavenderTile,
                    contentColor = palette.onLavenderTile,
                    borderColor = palette.cardBorder,
                ) {
                    Column(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Icon(
                            painter = painterResource(
                                if (connectionState is CompanionConnectionState.Connected) {
                                    R.drawable.ic_tabler_circle_check
                                } else {
                                    R.drawable.ic_tabler_camera
                                },
                            ),
                            contentDescription = null,
                            tint = palette.onLavenderTile,
                            modifier = Modifier.size(38.dp),
                        )

                        Text(
                            text = stringResource(R.string.companion_screen_title),
                            style = MaterialTheme.typography.headlineSmall,
                            textAlign = TextAlign.Center,
                        )

                        ConnectionStatusText(connectionState)
                    }
                }

                if (!hasCameraPermission) {
                    FokuslahCard {
                        Text(
                            text = stringResource(R.string.companion_camera_permission_rationale),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Button(
                            onClick = { permissionLauncher.launch(Manifest.permission.CAMERA) },
                            shape = FokuslahPillShape,
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Text(stringResource(R.string.companion_camera_permission_grant))
                        }
                    }
                } else {
                    monitoringState.cameraError?.let { error ->
                        val errorRes = when (error) {
                            CameraCompanionError.CAMERA_UNAVAILABLE ->
                                R.string.companion_error_camera_unavailable
                            CameraCompanionError.DETECTOR_INIT_FAILED ->
                                R.string.companion_error_detector_init
                        }
                        FokuslahCard(
                            containerColor = MaterialTheme.colorScheme.errorContainer,
                            contentColor = MaterialTheme.colorScheme.onErrorContainer,
                        ) {
                            Text(
                                text = stringResource(errorRes),
                                style = MaterialTheme.typography.bodySmall,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.fillMaxWidth(),
                            )
                        }
                    }

                    LiveStatusCard(monitoringState)

                    FokuslahCard {
                        PreviewToggleRow(
                            enabled = monitoringState.previewEnabled,
                            onToggle = onTogglePreview,
                        )

                        if (monitoringState.previewEnabled) {
                            DisposableEffect(Unit) {
                                onDispose { onDetachPreview() }
                            }
                            AndroidView(
                                factory = { ctx ->
                                    PreviewView(ctx).apply {
                                        scaleType = PreviewView.ScaleType.FILL_CENTER
                                        onAttachPreview(surfaceProvider)
                                    }
                                },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .aspectRatio(4f / 3f)
                                    .clip(RoundedCornerShape(FokuslahRadii.Tile))
                                    .testTag(TAG_COMPANION_PREVIEW),
                            )
                        }
                    }

                    CalibrationWizardCard(
                        monitoringState = monitoringState,
                        onStartCalibration = onStartCalibration,
                        onCancelCalibration = onCancelCalibration,
                    )
                }

                OutlinedButton(
                    onClick = onStop,
                    shape = FokuslahPillShape,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag(TAG_COMPANION_STOP),
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_tabler_player_stop),
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.size(8.dp))
                    Text(stringResource(R.string.companion_stop))
                }
            }
        }
    }
}

@Composable
private fun ConnectionStatusText(connectionState: CompanionConnectionState) {
    val palette = MaterialTheme.fokuslahColors
    when (connectionState) {
        CompanionConnectionState.Connecting -> {
            CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp)
            Text(
                text = stringResource(R.string.companion_status_connecting),
                style = MaterialTheme.typography.bodyMedium,
                color = palette.onLavenderTile.copy(alpha = 0.82f),
            )
        }
        is CompanionConnectionState.Connected -> {
            val statusRes = if (connectionState.boundSessionId != null) {
                R.string.companion_status_bound
            } else {
                R.string.companion_status_connected
            }
            Text(
                text = stringResource(statusRes),
                style = MaterialTheme.typography.bodyMedium,
                color = palette.onLavenderTile,
                textAlign = TextAlign.Center,
            )
        }
        is CompanionConnectionState.Failed -> {
            Text(
                text = stringResource(R.string.companion_status_failed),
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.error,
                textAlign = TextAlign.Center,
            )
        }
        CompanionConnectionState.Disconnected -> {
            Text(
                text = stringResource(R.string.companion_status_disconnected),
                style = MaterialTheme.typography.bodyMedium,
                color = palette.onLavenderTile.copy(alpha = 0.78f),
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun LiveStatusCard(state: CompanionMonitoringState) {
    val palette = MaterialTheme.fokuslahColors
    FokuslahCard(
        modifier = Modifier.testTag(TAG_HAND_STATUS_CARD),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val handLabelRes = when (state.handState) {
                HandActivityState.WORKING -> R.string.companion_hand_state_working
                HandActivityState.IDLE -> R.string.companion_hand_state_idle
                HandActivityState.NO_HANDS -> R.string.companion_hand_state_no_hands
                HandActivityState.PHONE -> R.string.companion_hand_state_phone
                HandActivityState.UNCALIBRATED -> R.string.companion_hand_state_uncalibrated
            }
            Text(
                text = stringResource(handLabelRes),
                style = MaterialTheme.typography.titleMedium,
                modifier = Modifier.testTag(TAG_HAND_STATE_TEXT),
            )
            FokuslahBadge(
                text = stringResource(R.string.companion_fps_format, state.fps),
                containerColor = palette.skyTile,
                contentColor = palette.onSkyTile,
            )
        }

        if (state.calibrationQuality != null) {
            val checkRes = when (state.handCheck) {
                HandCheckResult.PENDING -> R.string.companion_check_pending
                HandCheckResult.PASS -> R.string.companion_check_pass
                HandCheckResult.NO_HANDS -> R.string.companion_check_no_hands
                HandCheckResult.NOISY -> R.string.companion_check_noisy
            }
            Text(
                text = stringResource(checkRes),
                style = MaterialTheme.typography.bodySmall,
                color = when (state.handCheck) {
                    HandCheckResult.NO_HANDS, HandCheckResult.NOISY -> MaterialTheme.colorScheme.error
                    HandCheckResult.PASS -> palette.accentIndigo
                    HandCheckResult.PENDING -> MaterialTheme.colorScheme.onSurfaceVariant
                },
            )
        }
    }
}

@Composable
private fun PreviewToggleRow(enabled: Boolean, onToggle: () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = stringResource(R.string.companion_preview_toggle),
            style = MaterialTheme.typography.bodyMedium,
        )
        Switch(
            checked = enabled,
            onCheckedChange = { onToggle() },
            modifier = Modifier.testTag(TAG_PREVIEW_SWITCH),
        )
    }
}

@Composable
private fun CalibrationWizardCard(
    monitoringState: CompanionMonitoringState,
    onStartCalibration: () -> Unit,
    onCancelCalibration: () -> Unit,
) {
    val progress = monitoringState.calibrationProgress
    val palette = MaterialTheme.fokuslahColors
    FokuslahCard(
        modifier = Modifier.testTag(TAG_CALIBRATION_CARD),
    ) {
        Text(
            text = stringResource(R.string.companion_calibration_title),
            style = MaterialTheme.typography.titleMedium,
        )

        when (progress.phase) {
            CalibrationPhase.IDLE -> {
                val statusRes = when (monitoringState.calibrationQuality) {
                    HandCalibrationQuality.GOOD -> R.string.companion_calibration_status_good
                    HandCalibrationQuality.WEAK -> R.string.companion_calibration_status_weak
                    else -> R.string.companion_calibration_status_none
                }
                Text(
                    text = stringResource(statusRes),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Button(
                    onClick = onStartCalibration,
                    shape = FokuslahPillShape,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag(TAG_CALIBRATE_START),
                ) {
                    Text(
                        stringResource(
                            if (monitoringState.calibrationQuality != null) {
                                R.string.companion_calibration_recalibrate
                            } else {
                                R.string.companion_calibration_start
                            },
                        ),
                    )
                }
            }

            CalibrationPhase.STILL, CalibrationPhase.WORKING -> {
                val secs = ceil(progress.remainingPhaseSeconds).toInt().coerceAtLeast(0)
                val stepRes = if (progress.phase == CalibrationPhase.STILL) {
                    R.string.companion_calibration_step_still
                } else {
                    R.string.companion_calibration_step_working
                }
                Text(
                    text = stringResource(stepRes, secs),
                    style = MaterialTheme.typography.bodyMedium,
                    modifier = Modifier.testTag(TAG_CALIBRATE_STEP),
                )
                if (!progress.handsVisible) {
                    Text(
                        text = stringResource(R.string.companion_calibration_show_hands),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
                OutlinedButton(
                    onClick = onCancelCalibration,
                    shape = FokuslahPillShape,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag(TAG_CALIBRATE_CANCEL),
                ) {
                    Text(stringResource(R.string.cancel))
                }
            }

            CalibrationPhase.COMPLETED -> {
                val result = progress.result
                if (result != null && result.isBad) {
                    val causeRes = when (result.failureCause) {
                        CalibrationFailureCause.INSUFFICIENT_SAMPLES ->
                            R.string.companion_calibration_fail_samples
                        CalibrationFailureCause.HAND_MOVED_DURING_STILL ->
                            R.string.companion_calibration_fail_moved
                        CalibrationFailureCause.LOW_SEPARATION ->
                            R.string.companion_calibration_fail_separation
                        CalibrationFailureCause.LOW_GAP, null ->
                            R.string.companion_calibration_fail_gap
                    }
                    Text(
                        text = stringResource(causeRes),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                        modifier = Modifier.testTag(TAG_CALIBRATE_ERROR),
                    )
                    if (result.lowFpsWarning) {
                        Text(
                            text = stringResource(R.string.companion_calibration_low_fps),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Button(
                        onClick = onStartCalibration,
                        shape = FokuslahPillShape,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag(TAG_CALIBRATE_RETRY),
                    ) {
                        Text(stringResource(R.string.retry))
                    }
                } else {
                    val qualityRes = if (result?.calibration?.quality == HandCalibrationQuality.WEAK) {
                        R.string.companion_calibration_status_weak
                    } else {
                        R.string.companion_calibration_status_good
                    }
                    Text(
                        text = stringResource(qualityRes),
                        style = MaterialTheme.typography.bodyMedium,
                        color = palette.accentIndigo,
                        modifier = Modifier.testTag(TAG_CALIBRATE_SUCCESS),
                    )
                    if (result?.lowFpsWarning == true) {
                        Text(
                            text = stringResource(R.string.companion_calibration_low_fps),
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Spacer(Modifier.height(4.dp))
                    OutlinedButton(
                        onClick = onStartCalibration,
                        shape = FokuslahPillShape,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag(TAG_CALIBRATE_START),
                    ) {
                        Text(stringResource(R.string.companion_calibration_recalibrate))
                    }
                }
            }
        }
    }
}

const val TAG_COMPANION_SCREEN = "camera_companion_screen"
const val TAG_COMPANION_STOP = "camera_companion_stop"
const val TAG_COMPANION_PREVIEW = "camera_companion_preview"
const val TAG_PREVIEW_SWITCH = "camera_companion_preview_switch"
const val TAG_HAND_STATUS_CARD = "camera_companion_hand_status_card"
const val TAG_HAND_STATE_TEXT = "camera_companion_hand_state_text"
const val TAG_CALIBRATION_CARD = "camera_companion_calibration_card"
const val TAG_CALIBRATE_START = "camera_companion_calibrate_start"
const val TAG_CALIBRATE_STEP = "camera_companion_calibrate_step"
const val TAG_CALIBRATE_CANCEL = "camera_companion_calibrate_cancel"
const val TAG_CALIBRATE_RETRY = "camera_companion_calibrate_retry"
const val TAG_CALIBRATE_ERROR = "camera_companion_calibrate_error"
const val TAG_CALIBRATE_SUCCESS = "camera_companion_calibrate_success"

private tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}
