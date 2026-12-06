package com.stuckqueuevalley.fokuslah.ui.lockdown

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.camera.core.CameraSelector
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.domain.enforcement.AllowedApps
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPillButton
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahRadii
import java.util.concurrent.Executors

/**
 * Manual lockdown QR scanner using CameraX + ML Kit Barcode Scanning (architecture/android.md §1,
 * device-pairing.md §9), with manual 8-char code entry fallback.
 */
@kotlin.OptIn(ExperimentalMaterial3Api::class)
@Composable
fun LockdownScanScreen(
    state: LockdownScanUiState,
    initialCode: String?,
    onCodeInputChange: (String) -> Unit,
    onSubmitCode: (String) -> Unit,
    onClaimed: () -> Unit,
    onBack: () -> Unit,
) {
    val context = LocalContext.current
    var hasCameraPermission by remember {
        mutableStateOf(
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                PackageManager.PERMISSION_GRANTED,
        )
    }
    val cameraPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestPermission(),
    ) { granted ->
        hasCameraPermission = granted
    }

    LaunchedEffect(initialCode) {
        if (!initialCode.isNullOrBlank()) {
            onCodeInputChange(initialCode)
            onSubmitCode(initialCode)
        }
    }

    LaunchedEffect(state.claimed) {
        if (state.claimed) onClaimed()
    }

    FokuslahAuraBackground {
        Scaffold(
            containerColor = Color.Transparent,
            topBar = {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
                    title = {
                        Text(
                            text = stringResource(R.string.lockdown_scan_title),
                            style = MaterialTheme.typography.headlineMedium,
                        )
                    },
                    navigationIcon = {
                        IconButton(onClick = onBack) {
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_arrow_left),
                                contentDescription = stringResource(R.string.common_back),
                            )
                        }
                    },
                )
            },
        ) { padding ->
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(padding)
                    .verticalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                FokuslahCard {
                    Text(
                        text = stringResource(R.string.lockdown_scan_hint),
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )

                    if (hasCameraPermission && !state.claimed) {
                        QrCameraPreview(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(260.dp)
                                .clip(RoundedCornerShape(FokuslahRadii.Tile)),
                            onCodeDetected = { raw ->
                                if (!state.isSubmitting) onSubmitCode(raw)
                            },
                        )
                    } else if (!hasCameraPermission) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(120.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            FokuslahOutlinedPillButton(
                                text = stringResource(R.string.lockdown_scan_grant_camera),
                                onClick = { cameraPermissionLauncher.launch(Manifest.permission.CAMERA) },
                            )
                        }
                    }
                }

                FokuslahCard {
                    OutlinedTextField(
                        value = state.codeInput,
                        onValueChange = onCodeInputChange,
                        singleLine = true,
                        enabled = !state.isSubmitting,
                        label = { Text(stringResource(R.string.lockdown_code_label)) },
                        modifier = Modifier.fillMaxWidth(),
                    )

                    state.error?.let { err ->
                        val msg = when (err) {
                            LockdownScanError.INVALID_CODE -> R.string.lockdown_error_invalid
                            LockdownScanError.ACCOUNT_MISMATCH -> R.string.lockdown_error_mismatch
                            LockdownScanError.RATE_LIMITED -> R.string.lockdown_error_rate_limited
                            LockdownScanError.FEATURE_DISABLED -> R.string.enforcement_error_disabled
                            LockdownScanError.NETWORK -> R.string.lockdown_error_network
                        }
                        Text(
                            text = stringResource(msg),
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall,
                        )
                    }

                    FokuslahPillButton(
                        text = stringResource(R.string.lockdown_submit_code),
                        onClick = { onSubmitCode(state.codeInput) },
                        enabled = !state.isSubmitting && state.codeInput.isNotBlank(),
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
            }
        }
    }
}

@OptIn(ExperimentalGetImage::class)
@Composable
private fun QrCameraPreview(
    modifier: Modifier = Modifier,
    onCodeDetected: (String) -> Unit,
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val currentOnCodeDetected by rememberUpdatedState(onCodeDetected)
    val previewView = remember { PreviewView(context) }
    val executor = remember { Executors.newSingleThreadExecutor() }
    val scanner = remember {
        val options = BarcodeScannerOptions.Builder()
            .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
            .build()
        BarcodeScanning.getClient(options)
    }

    DisposableEffect(lifecycleOwner) {
        var disposed = false
        var boundProvider: ProcessCameraProvider? = null
        var lastSubmittedCode: String? = null
        var lastSubmittedAtMs = 0L

        val providerFuture = ProcessCameraProvider.getInstance(context)
        val listener = Runnable {
            if (disposed) return@Runnable
            val provider = runCatching { providerFuture.get() }.getOrNull() ?: return@Runnable
            if (disposed) return@Runnable
            boundProvider = provider
            val preview = Preview.Builder().build().also {
                it.surfaceProvider = previewView.surfaceProvider
            }
            val analysis = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
            analysis.setAnalyzer(executor) { imageProxy ->
                if (disposed) {
                    imageProxy.close()
                    return@setAnalyzer
                }
                val mediaImage = imageProxy.image
                if (mediaImage == null) {
                    imageProxy.close()
                    return@setAnalyzer
                }
                val inputImage = InputImage.fromMediaImage(
                    mediaImage,
                    imageProxy.imageInfo.rotationDegrees,
                )
                scanner.process(inputImage)
                    .addOnSuccessListener { barcodes ->
                        if (disposed) return@addOnSuccessListener
                        val raw = barcodes.firstNotNullOfOrNull { it.rawValue } ?: return@addOnSuccessListener
                        val code = AllowedApps.extractLockdownCode(raw) ?: return@addOnSuccessListener
                        val now = System.currentTimeMillis()
                        if (code == lastSubmittedCode && now - lastSubmittedAtMs < SCAN_COOLDOWN_MS) {
                            return@addOnSuccessListener
                        }
                        lastSubmittedCode = code
                        lastSubmittedAtMs = now
                        currentOnCodeDetected(raw)
                    }
                    .addOnCompleteListener {
                        imageProxy.close()
                    }
            }
            runCatching {
                provider.unbindAll()
                provider.bindToLifecycle(
                    lifecycleOwner,
                    CameraSelector.DEFAULT_BACK_CAMERA,
                    preview,
                    analysis,
                )
            }
        }
        providerFuture.addListener(listener, ContextCompat.getMainExecutor(context))
        onDispose {
            disposed = true
            runCatching { boundProvider?.unbindAll() }
            scanner.close()
            executor.shutdown()
        }
    }

    AndroidView(factory = { previewView }, modifier = modifier)
}

private const val SCAN_COOLDOWN_MS = 3_000L
