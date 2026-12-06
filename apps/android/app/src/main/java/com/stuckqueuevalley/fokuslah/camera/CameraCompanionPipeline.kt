package com.stuckqueuevalley.fokuslah.camera

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.stuckqueuevalley.fokuslah.domain.companion.CameraCompanionError
import com.stuckqueuevalley.fokuslah.domain.companion.CompanionMonitoringController
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandConstants
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandLandmarks
import dagger.hilt.android.qualifiers.ApplicationContext
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Binds CameraX [ImageAnalysis] (and optional [Preview]) to [MediaPipeHandDetector] and
 * [CompanionMonitoringController] (FR-AND-10, FR-ATT-13, ADR 0022).
 *
 * Model initialization runs off the UI thread on the analysis executor; phone object detection
 * runs on a dedicated single-thread CPU executor at most once per
 * [HandConstants.PHONE_DETECT_INTERVAL_MS], only while a hand is visible, and skips while a
 * previous call is still running so it never blocks frame analysis.
 */
@Singleton
class CameraCompanionPipeline @Inject constructor(
    @ApplicationContext private val context: Context,
    private val controller: CompanionMonitoringController,
) {
    private val lock = Any()
    private val handDetectorLock = Any()
    private val phoneDetectorLock = Any()
    private var cameraProvider: ProcessCameraProvider? = null
    private var lifecycleOwner: LifecycleOwner? = null
    private var previewUseCase: Preview? = null
    private var surfaceProvider: Preview.SurfaceProvider? = null
    private var detector: MediaPipeHandDetector? = null
    private var analysisExecutor: ExecutorService? = null
    private var phoneExecutor: ExecutorService? = null

    private val phoneBusy = AtomicBoolean(false)
    @Volatile private var lastPhoneDispatchMs: Long = 0L
    @Volatile private var running: Boolean = false
    @Volatile private var sessionGeneration: Long = 0L

    fun start(owner: LifecycleOwner) {
        val generation: Long
        val initExecutor: ExecutorService
        synchronized(lock) {
            if (running && lifecycleOwner === owner) return
            stopLocked()
            lifecycleOwner = owner
            running = true
            generation = ++sessionGeneration
            initExecutor = Executors.newSingleThreadExecutor { r ->
                Thread(r, "fokuslah-hand-analysis")
            }
            analysisExecutor = initExecutor
            phoneExecutor = Executors.newSingleThreadExecutor { r ->
                Thread(r, "fokuslah-phone-detect")
            }
        }

        controller.setCameraError(null)
        // Load MediaPipe models off the main thread before binding CameraX on MainExecutor.
        initExecutor.execute {
            val createdDetector = try {
                MediaPipeHandDetector(context)
            } catch (e: Throwable) {
                Log.w(TAG, "Failed to initialize MediaPipe detectors", e)
                if (running && sessionGeneration == generation) {
                    controller.setCameraError(CameraCompanionError.DETECTOR_INIT_FAILED)
                }
                return@execute
            }

            if (!running || sessionGeneration != generation) {
                createdDetector.close()
                return@execute
            }

            val future = ProcessCameraProvider.getInstance(context)
            future.addListener(
                {
                    try {
                        val provider = future.get()
                        synchronized(lock) {
                            if (!running || sessionGeneration != generation || lifecycleOwner !== owner) {
                                createdDetector.close()
                                return@addListener
                            }
                            cameraProvider = provider
                            detector = createdDetector
                            bindUseCasesLocked(provider, owner, generation)
                        }
                    } catch (e: Throwable) {
                        Log.w(TAG, "Failed to bind CameraX", e)
                        createdDetector.close()
                        if (running && sessionGeneration == generation) {
                            controller.setCameraError(CameraCompanionError.CAMERA_UNAVAILABLE)
                        }
                    }
                },
                ContextCompat.getMainExecutor(context),
            )
        }
    }

    fun setPreviewSurfaceProvider(provider: Preview.SurfaceProvider?) {
        ContextCompat.getMainExecutor(context).execute {
            synchronized(lock) {
                val hadProvider = surfaceProvider != null
                surfaceProvider = provider
                val hasProvider = provider != null
                val camProvider = cameraProvider
                val owner = lifecycleOwner
                if (running && camProvider != null && owner != null) {
                    if (hadProvider != hasProvider) {
                        bindUseCasesLocked(camProvider, owner, sessionGeneration)
                    } else {
                        previewUseCase?.surfaceProvider = provider
                    }
                }
            }
        }
    }

    fun stop() {
        synchronized(lock) {
            stopLocked()
        }
    }

    private fun bindUseCasesLocked(
        provider: ProcessCameraProvider,
        owner: LifecycleOwner,
        generation: Long,
    ) {
        val executor = analysisExecutor ?: return
        val analysis = ImageAnalysis.Builder()
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
            .build()
            .also { useCase ->
                useCase.setAnalyzer(executor) { imageProxy ->
                    analyzeFrame(imageProxy, generation)
                }
            }

        val preview = Preview.Builder().build().also { it.surfaceProvider = surfaceProvider }
        previewUseCase = preview

        val selector = when {
            provider.hasCamera(CameraSelector.DEFAULT_FRONT_CAMERA) ->
                CameraSelector.DEFAULT_FRONT_CAMERA
            provider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA) ->
                CameraSelector.DEFAULT_BACK_CAMERA
            else -> {
                controller.setCameraError(CameraCompanionError.CAMERA_UNAVAILABLE)
                return
            }
        }

        provider.unbindAll()
        if (surfaceProvider != null) {
            provider.bindToLifecycle(owner, selector, preview, analysis)
        } else {
            provider.bindToLifecycle(owner, selector, analysis)
        }
    }

    private fun analyzeFrame(imageProxy: ImageProxy, generation: Long) {
        var rotated: Bitmap? = null
        var rawBitmap: Bitmap? = null
        var phoneBitmap: Bitmap? = null
        var phoneBitmapDispatched = false
        try {
            val activeDetector = synchronized(lock) {
                if (running && sessionGeneration == generation) detector else null
            } ?: return
            rawBitmap = imageProxy.toBitmap()
            val rotation = imageProxy.imageInfo.rotationDegrees
            rotated = if (rotation != 0) {
                val matrix = Matrix().apply { postRotate(rotation.toFloat()) }
                Bitmap.createBitmap(rawBitmap, 0, 0, rawBitmap.width, rawBitmap.height, matrix, false)
            } else {
                rawBitmap
            }

            val timestampMs = SystemClock.elapsedRealtime()

            // Pre-copy bitmap for phone detection before detectHands() closes
            // the MpImage (which may recycle the underlying bitmap).
            val mayRunPhone = running &&
                sessionGeneration == generation &&
                timestampMs - lastPhoneDispatchMs >= HandConstants.PHONE_DETECT_INTERVAL_MS &&
                !phoneBusy.get()
            phoneBitmap = if (mayRunPhone) {
                rotated.copy(Bitmap.Config.ARGB_8888, false)
            } else {
                null
            }

            val hands = synchronized(handDetectorLock) {
                if (!running || sessionGeneration != generation) {
                    phoneBitmap?.recycle()
                    phoneBitmap = null
                    return
                }
                val detected = activeDetector.detectHands(rotated, timestampMs)
                if (!running || sessionGeneration != generation) {
                    phoneBitmap?.recycle()
                    phoneBitmap = null
                    return
                }
                controller.onCameraFrame(detected, timestampMs)
                detected
            }

            // FR-ATT-13: Run object detector at most once per PHONE_DETECT_INTERVAL_MS,
            // only while a hand is visible, and never block the camera pipeline.
            if (hands.isNotEmpty() &&
                phoneBitmap != null &&
                running &&
                sessionGeneration == generation &&
                phoneBusy.compareAndSet(false, true)
            ) {
                lastPhoneDispatchMs = timestampMs
                val executor = synchronized(lock) {
                    if (running && sessionGeneration == generation) phoneExecutor else null
                }
                if (executor != null) {
                    phoneBitmapDispatched = true
                    dispatchPhoneDetection(
                        executor = executor,
                        activeDetector = activeDetector,
                        bitmap = phoneBitmap!!,
                        handsSnapshot = hands,
                        timestampMs = timestampMs,
                        generation = generation,
                    )
                } else {
                    phoneBitmap.recycle()
                    phoneBitmap = null
                    phoneBusy.set(false)
                }
            } else {
                phoneBitmap?.recycle()
                phoneBitmap = null
            }
        } catch (e: Throwable) {
            Log.w(TAG, "Frame analysis error", e)
        } finally {
            if (!phoneBitmapDispatched) {
                phoneBitmap?.recycle()
            }
            if (rotated != null && rotated !== rawBitmap) {
                rotated.recycle()
            }
            rawBitmap?.recycle()
            imageProxy.close()
        }
    }

    private fun dispatchPhoneDetection(
        executor: ExecutorService,
        activeDetector: MediaPipeHandDetector,
        bitmap: Bitmap,
        handsSnapshot: List<HandLandmarks>,
        timestampMs: Long,
        generation: Long,
    ) {
        try {
            executor.execute {
                try {
                    synchronized(phoneDetectorLock) {
                        if (!running || sessionGeneration != generation) return@execute
                        val detections = activeDetector.detectPhones(bitmap)
                        if (!running || sessionGeneration != generation) return@execute
                        controller.onPhoneDetections(detections, handsSnapshot, timestampMs)
                    }
                } catch (e: Throwable) {
                    Log.w(TAG, "Phone detector error", e)
                } finally {
                    bitmap.recycle()
                    phoneBusy.set(false)
                }
            }
        } catch (_: Throwable) {
            bitmap.recycle()
            phoneBusy.set(false)
        }
    }

    private fun stopLocked() {
        running = false
        val stoppedGen = ++sessionGeneration
        lifecycleOwner = null
        previewUseCase = null
        val provider = cameraProvider
        cameraProvider = null
        if (provider != null) {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                runCatching { provider.unbindAll() }
            } else {
                ContextCompat.getMainExecutor(context).execute {
                    synchronized(lock) {
                        if (sessionGeneration == stoppedGen) {
                            runCatching { provider.unbindAll() }
                        }
                    }
                }
            }
        }
        analysisExecutor?.shutdownNow()
        analysisExecutor = null
        phoneExecutor?.shutdownNow()
        phoneExecutor = null
        phoneBusy.set(false)
        lastPhoneDispatchMs = 0L
        val toClose = detector
        detector = null
        if (toClose != null) {
            synchronized(handDetectorLock) {
                synchronized(phoneDetectorLock) {
                    toClose.close()
                }
            }
        }
    }

    companion object {
        private const val TAG = "CameraCompanionPipeline"
    }
}
