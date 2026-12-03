package com.stuckqueuevalley.fokuslah.camera

import android.content.Context
import android.graphics.Bitmap
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.handlandmarker.HandLandmarker
import com.google.mediapipe.tasks.vision.objectdetector.ObjectDetector
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandConstants
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.HandLandmarks
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.NormalizedBox
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.PhoneDetection
import com.stuckqueuevalley.fokuslah.domain.monitoring.hand.Point2D
import kotlin.math.max

/**
 * On-device MediaPipe Tasks Vision runner (ADR 0022, FR-AND-10, FR-ATT-13).
 *
 * Loads bundled APK model assets only (zero network requests):
 * - Hand Landmarker (float16, [RunningMode.VIDEO], up to [HandConstants.HAND_NUM_HANDS] hands,
 *   GPU with CPU fallback) so MediaPipe's inter-frame landmark tracker stays active.
 * - Object Detector (int8 EfficientDet-Lite0, [RunningMode.IMAGE], CPU delegate mandatory
 *   per SPIKE-0002 §3.3).
 */
class MediaPipeHandDetector(context: Context) : AutoCloseable {

    private val handLandmarker: HandLandmarker = createHandLandmarker(context)
    private val objectDetector: ObjectDetector = createObjectDetector(context)
    private var lastVideoTimestampMs: Long = 0L

    fun detectHands(bitmap: Bitmap, timestampMs: Long): List<HandLandmarks> {
        val videoTs = max(timestampMs, lastVideoTimestampMs + 1L)
        lastVideoTimestampMs = videoTs
        val mpImage = BitmapImageBuilder(bitmap).build()
        return try {
            val result = handLandmarker.detectForVideo(mpImage, videoTs)
            result.landmarks().mapNotNull { hand ->
                if (hand.size != HandLandmarks.LANDMARK_COUNT) return@mapNotNull null
                HandLandmarks(hand.map { lm -> Point2D(lm.x().toDouble(), lm.y().toDouble()) })
            }
        } finally {
            mpImage.close()
        }
    }

    fun detectPhones(bitmap: Bitmap): List<PhoneDetection> {
        val width = bitmap.width.toDouble()
        val height = bitmap.height.toDouble()
        if (width <= 0.0 || height <= 0.0) return emptyList()

        val mpImage = BitmapImageBuilder(bitmap).build()
        return try {
            val result = objectDetector.detect(mpImage)
            result.detections().mapNotNull { det ->
                val category = det.categories().maxByOrNull { it.score() } ?: return@mapNotNull null
                val rect = det.boundingBox()
                PhoneDetection(
                    box = NormalizedBox(
                        left = (rect.left / width).coerceIn(0.0, 1.0),
                        top = (rect.top / height).coerceIn(0.0, 1.0),
                        right = (rect.right / width).coerceIn(0.0, 1.0),
                        bottom = (rect.bottom / height).coerceIn(0.0, 1.0),
                    ),
                    score = category.score().toDouble(),
                    label = category.categoryName() ?: PhoneDetection.CELL_PHONE_LABEL,
                )
            }
        } finally {
            mpImage.close()
        }
    }

    override fun close() {
        runCatching { handLandmarker.close() }
        runCatching { objectDetector.close() }
    }

    private fun createHandLandmarker(context: Context): HandLandmarker {
        fun buildWith(delegate: Delegate): HandLandmarker {
            val baseOptions = BaseOptions.builder()
                .setModelAssetPath(HAND_MODEL_ASSET)
                .setDelegate(delegate)
                .build()
            val options = HandLandmarker.HandLandmarkerOptions.builder()
                .setBaseOptions(baseOptions)
                .setRunningMode(RunningMode.VIDEO)
                .setNumHands(HandConstants.HAND_NUM_HANDS)
                .setMinHandDetectionConfidence(HandConstants.HAND_MIN_DETECTION_CONFIDENCE)
                .setMinHandPresenceConfidence(HandConstants.HAND_MIN_PRESENCE_CONFIDENCE)
                .setMinTrackingConfidence(HandConstants.HAND_MIN_TRACKING_CONFIDENCE)
                .build()
            return HandLandmarker.createFromOptions(context, options)
        }

        return runCatching { buildWith(Delegate.GPU) }
            .getOrElse { buildWith(Delegate.CPU) }
    }

    private fun createObjectDetector(context: Context): ObjectDetector {
        // SPIKE-0002 §3.3 & FR-AND-10: int8 EfficientDet-Lite0 MUST use CPU delegate.
        val baseOptions = BaseOptions.builder()
            .setModelAssetPath(PHONE_MODEL_ASSET)
            .setDelegate(Delegate.CPU)
            .build()
        val options = ObjectDetector.ObjectDetectorOptions.builder()
            .setBaseOptions(baseOptions)
            .setRunningMode(RunningMode.IMAGE)
            .setScoreThreshold(HandConstants.PHONE_SCORE_PREFILTER)
            .setCategoryAllowlist(listOf(PhoneDetection.CELL_PHONE_LABEL))
            .setMaxResults(MAX_PHONE_RESULTS)
            .build()
        return ObjectDetector.createFromOptions(context, options)
    }

    companion object {
        const val HAND_MODEL_ASSET = "models/hand_landmarker.task"
        const val PHONE_MODEL_ASSET = "models/efficientdet_lite0.tflite"
        private const val MAX_PHONE_RESULTS = 3
    }
}
