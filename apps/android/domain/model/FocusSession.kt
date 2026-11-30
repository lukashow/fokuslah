package com.stuckqueuevalley.fokuslah.domain.model

data class FocusSession(
    val id: String,
    val durationSeconds: Long,
    val isCompleted: Boolean
)
