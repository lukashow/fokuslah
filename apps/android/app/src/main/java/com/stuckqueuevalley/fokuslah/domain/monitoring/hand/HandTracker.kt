package com.stuckqueuevalley.fokuslah.domain.monitoring.hand

import kotlin.math.max

data class TrackedFrameMotion(
    val travelSpeed: Double,
    val fingerSpeed: Double,
    val filteredHands: List<HandLandmarks>,
    val glitchesInFrame: Int,
)

/**
 * Matches hands across frames by nearest palm centroid (never by MediaPipe handedness label)
 * and maintains per-track One Euro filters and glitch counting (BR-MON-20 a/b, FR-ATT-14, AC-ATT-14).
 */
class HandTracker(
    private val maxHands: Int = HandConstants.HAND_NUM_HANDS,
    private val maxTrackSpeed: Double = HandConstants.HAND_MAX_TRACK_SPEED,
) {
    private data class Track(
        val id: Int,
        val filterBank: HandLandmarkFilterBank,
        var lastRawCentroid: Point2D,
        var lastRawPalmWidth: Double,
        var lastFiltered: HandLandmarks,
        var lastTimestampMs: Long,
    )

    private val tracks = mutableListOf<Track>()
    private var nextTrackId = 1

    var totalGlitches: Int = 0
        private set

    fun update(rawHands: List<HandLandmarks>, timestampMs: Long): TrackedFrameMotion {
        val limited = rawHands.take(maxHands)
        if (limited.isEmpty()) {
            tracks.clear()
            return TrackedFrameMotion(
                travelSpeed = 0.0,
                fingerSpeed = 0.0,
                filteredHands = emptyList(),
                glitchesInFrame = 0,
            )
        }

        // Greedy nearest-centroid matching between existing tracks and current detections.
        data class CandidatePair(val trackIndex: Int, val handIndex: Int, val distance: Double)

        val candidates = mutableListOf<CandidatePair>()
        for (ti in tracks.indices) {
            val prevCentroid = tracks[ti].lastRawCentroid
            for (hi in limited.indices) {
                val dist = prevCentroid.distanceTo(limited[hi].palmCentroid)
                candidates += CandidatePair(ti, hi, dist)
            }
        }
        candidates.sortBy { it.distance }

        val matchedTrackIndices = BooleanArray(tracks.size)
        val matchedHandIndices = BooleanArray(limited.size)
        val nextTracks = mutableListOf<Track>()
        val filteredHands = mutableListOf<HandLandmarks>()

        var maxTravel = 0.0
        var maxFinger = 0.0
        var frameGlitches = 0

        for (pair in candidates) {
            if (matchedTrackIndices[pair.trackIndex] || matchedHandIndices[pair.handIndex]) continue
            matchedTrackIndices[pair.trackIndex] = true
            matchedHandIndices[pair.handIndex] = true

            val track = tracks[pair.trackIndex]
            val currentRaw = limited[pair.handIndex]
            val dtSeconds = (timestampMs - track.lastTimestampMs) / 1000.0
            val palmWidth = 0.5 * (track.lastRawPalmWidth + currentRaw.palmWidth)
            val impliedSpeed = if (dtSeconds > 0.0) {
                pair.distance / (palmWidth * dtSeconds)
            } else {
                0.0
            }

            if (dtSeconds > 0.0 && impliedSpeed > maxTrackSpeed) {
                // Reject tracking glitch: do not contribute motion and re-seed filter at new pose.
                frameGlitches++
                totalGlitches++
                val freshBank = HandLandmarkFilterBank()
                val seeded = freshBank.filter(currentRaw, 0.0)
                filteredHands += seeded
                nextTracks += Track(
                    id = nextTrackId++,
                    filterBank = freshBank,
                    lastRawCentroid = currentRaw.palmCentroid,
                    lastRawPalmWidth = currentRaw.palmWidth,
                    lastFiltered = seeded,
                    lastTimestampMs = timestampMs,
                )
            } else {
                val previousFiltered = track.lastFiltered
                val currentFiltered = track.filterBank.filter(currentRaw, dtSeconds)
                filteredHands += currentFiltered
                if (dtSeconds > 0.0) {
                    val reading = HandMotionAnalyzer.compute(
                        previous = previousFiltered,
                        current = currentFiltered,
                        dtSeconds = dtSeconds,
                    )
                    maxTravel = max(maxTravel, reading.travelSpeed)
                    maxFinger = max(maxFinger, reading.fingerSpeed)
                }
                track.lastRawCentroid = currentRaw.palmCentroid
                track.lastRawPalmWidth = currentRaw.palmWidth
                track.lastFiltered = currentFiltered
                track.lastTimestampMs = timestampMs
                nextTracks += track
            }
        }

        // Initialize new tracks for any unmatched detections.
        for (hi in limited.indices) {
            if (matchedHandIndices[hi]) continue
            val raw = limited[hi]
            val bank = HandLandmarkFilterBank()
            val seeded = bank.filter(raw, 0.0)
            filteredHands += seeded
            nextTracks += Track(
                id = nextTrackId++,
                filterBank = bank,
                lastRawCentroid = raw.palmCentroid,
                lastRawPalmWidth = raw.palmWidth,
                lastFiltered = seeded,
                lastTimestampMs = timestampMs,
            )
        }

        tracks.clear()
        tracks.addAll(nextTracks)

        return TrackedFrameMotion(
            travelSpeed = maxTravel,
            fingerSpeed = maxFinger,
            filteredHands = filteredHands,
            glitchesInFrame = frameGlitches,
        )
    }

    fun reset() {
        tracks.clear()
        totalGlitches = 0
    }
}
