package com.stuckqueuevalley.fokuslah.ui.tasks

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.stuckqueuevalley.fokuslah.data.api.ProductivityRepository
import com.stuckqueuevalley.fokuslah.sdk.model.CreateTaskDto
import com.stuckqueuevalley.fokuslah.sdk.model.HabitWithStatsDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.TaskDetailDtoOutputTask
import com.stuckqueuevalley.fokuslah.sdk.model.UpdateTaskDto
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.util.UUID
import javax.inject.Inject

enum class TaskFilter {
    ACTIVE,
    DONE,
}

data class TasksTabUiState(
    val isLoading: Boolean = true,
    val isRefreshing: Boolean = false,
    val error: Boolean = false,
    val tasks: List<TaskDetailDtoOutputTask> = emptyList(),
    val habits: List<HabitWithStatsDtoOutput> = emptyList(),
    val hydrationMl: Int = 0,
    val hydrationCount: Int = 0,
    val hydrationTargetMl: Int = 2000,
    val filter: TaskFilter = TaskFilter.ACTIVE,
    val busyTaskIds: Set<UUID> = emptySet(),
    val busyHabitIds: Set<UUID> = emptySet(),
    val isLoggingWater: Boolean = false,
    val isCreatingTask: Boolean = false,
    val createError: Boolean = false,
)

@HiltViewModel
class TasksTabViewModel @Inject constructor(
    private val repository: ProductivityRepository,
) : ViewModel() {

    private val _state = MutableStateFlow(TasksTabUiState())
    val state: StateFlow<TasksTabUiState> = _state.asStateFlow()
    private var lastRefreshStartedAtMs = 0L

    init {
        refresh()
    }

    fun refresh(silent: Boolean = false) {
        val current = _state.value
        if (current.isRefreshing) return
        val now = System.currentTimeMillis()
        if (silent && now - lastRefreshStartedAtMs < AUTO_REFRESH_MIN_INTERVAL_MS) return
        lastRefreshStartedAtMs = now
        if (!silent) {
            _state.update {
                it.copy(
                    isRefreshing = true,
                    error = false,
                )
            }
        }
        viewModelScope.launch {
            coroutineScope {
                val tasksDeferred = async { repository.getTasks(limit = 50) }
                val habitsDeferred = async { repository.getHabits() }
                val hydrationDeferred = async { repository.getHydrationSummary() }

                val tasksResult = tasksDeferred.await()
                val habitsResult = habitsDeferred.await()
                val hydrationResult = hydrationDeferred.await()

                val allFailed = tasksResult.isFailure && habitsResult.isFailure && hydrationResult.isFailure
                val habitsList = habitsResult.getOrNull() ?: _state.value.habits
                val waterHabitTarget = habitsList
                    .firstOrNull { it.hydrationAmountMl != null && it.dailyTarget > 0 }
                    ?.let { (it.hydrationAmountMl!! * it.dailyTarget).toInt().coerceAtLeast(500) }

                _state.update { state ->
                    state.copy(
                        isLoading = false,
                        isRefreshing = false,
                        error = allFailed,
                        tasks = tasksResult.getOrNull() ?: state.tasks,
                        habits = habitsList,
                        hydrationMl = hydrationResult.getOrNull()?.totalMl?.toInt()?.coerceAtLeast(0)
                            ?: state.hydrationMl,
                        hydrationCount = hydrationResult.getOrNull()?.count?.toInt()?.coerceAtLeast(0)
                            ?: state.hydrationCount,
                        hydrationTargetMl = waterHabitTarget ?: state.hydrationTargetMl,
                    )
                }
            }
        }
    }

    fun refreshIfStale() {
        refresh(silent = true)
    }

    fun setFilter(filter: TaskFilter) {
        _state.update { it.copy(filter = filter) }
    }

    fun toggleTaskDone(task: TaskDetailDtoOutputTask) {
        if (task.id in _state.value.busyTaskIds) return
        val nextStatus = if (task.status == TaskDetailDtoOutputTask.Status.DONE) {
            UpdateTaskDto.Status.TODO
        } else {
            UpdateTaskDto.Status.DONE
        }
        _state.update { it.copy(busyTaskIds = it.busyTaskIds + task.id) }
        viewModelScope.launch {
            repository.updateTaskStatus(task.id, nextStatus)
                .onSuccess { updated ->
                    val mappedStatus = when (updated.status.value) {
                        "DONE" -> TaskDetailDtoOutputTask.Status.DONE
                        "IN_PROGRESS" -> TaskDetailDtoOutputTask.Status.IN_PROGRESS
                        else -> TaskDetailDtoOutputTask.Status.TODO
                    }
                    _state.update { s ->
                        s.copy(
                            tasks = s.tasks.map { item ->
                                if (item.id == task.id) item.copy(status = mappedStatus) else item
                            },
                            busyTaskIds = s.busyTaskIds - task.id,
                        )
                    }
                }
                .onFailure {
                    _state.update { it.copy(busyTaskIds = it.busyTaskIds - task.id) }
                }
        }
    }

    fun createTask(
        title: String,
        priority: CreateTaskDto.Priority,
        estimatedMinutes: Int?,
        onCreated: () -> Unit,
    ) {
        val trimmed = title.trim()
        if (trimmed.isBlank() || _state.value.isCreatingTask) return
        _state.update { it.copy(isCreatingTask = true, createError = false) }
        viewModelScope.launch {
            repository.createTask(
                title = trimmed,
                priority = priority,
                estimatedMinutes = estimatedMinutes,
            )
                .onSuccess {
                    _state.update { it.copy(isCreatingTask = false, filter = TaskFilter.ACTIVE) }
                    onCreated()
                    refresh()
                }
                .onFailure {
                    _state.update { it.copy(isCreatingTask = false, createError = true) }
                }
        }
    }

    fun clearCreateError() {
        _state.update { it.copy(createError = false) }
    }

    fun toggleHabitCheckIn(habit: HabitWithStatsDtoOutput) {
        if (habit.id in _state.value.busyHabitIds) return
        _state.update { it.copy(busyHabitIds = it.busyHabitIds + habit.id) }
        viewModelScope.launch {
            val result = if (habit.today.met && habit.today.count > 0) {
                repository.undoHabitCheckIn(habit.id, habit.today.localDate)
            } else {
                repository.checkInHabit(habit.id, habit.today.localDate)
            }
            result
                .onSuccess { updated ->
                    _state.update { s ->
                        s.copy(
                            habits = s.habits.map { item ->
                                if (item.id == habit.id) updated else item
                            },
                            busyHabitIds = s.busyHabitIds - habit.id,
                        )
                    }
                }
                .onFailure {
                    _state.update { it.copy(busyHabitIds = it.busyHabitIds - habit.id) }
                }
        }
    }

    fun logWater(amountMl: Int) {
        if (_state.value.isLoggingWater) return
        _state.update { it.copy(isLoggingWater = true) }
        viewModelScope.launch {
            repository.logWater(amountMl)
                .onSuccess {
                    repository.getHydrationSummary()
                        .onSuccess { summary ->
                            _state.update {
                                it.copy(
                                    hydrationMl = summary.totalMl.toInt().coerceAtLeast(0),
                                    hydrationCount = summary.count.toInt().coerceAtLeast(0),
                                    isLoggingWater = false,
                                )
                            }
                        }
                        .onFailure {
                            _state.update {
                                it.copy(
                                    hydrationMl = it.hydrationMl + amountMl,
                                    hydrationCount = it.hydrationCount + 1,
                                    isLoggingWater = false,
                                )
                            }
                        }
                }
                .onFailure {
                    _state.update { it.copy(isLoggingWater = false) }
                }
        }
    }

    private companion object {
        const val AUTO_REFRESH_MIN_INTERVAL_MS = 1_500L
    }
}
