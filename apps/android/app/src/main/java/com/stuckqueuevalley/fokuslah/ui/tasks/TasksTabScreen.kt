package com.stuckqueuevalley.fokuslah.ui.tasks

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.stuckqueuevalley.fokuslah.R
import com.stuckqueuevalley.fokuslah.sdk.model.CreateTaskDto
import com.stuckqueuevalley.fokuslah.sdk.model.HabitWithStatsDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.TaskDetailDtoOutputTask
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahAuraBackground
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahBadge
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahCard
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahOutlinedPillButton
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPastelTile
import com.stuckqueuevalley.fokuslah.ui.design.FokuslahPillButton
import com.stuckqueuevalley.fokuslah.ui.design.RefreshOnResumeEffect
import com.stuckqueuevalley.fokuslah.ui.theme.FokuslahPillShape
import com.stuckqueuevalley.fokuslah.ui.theme.fokuslahColors

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TasksTabScreen(
    state: TasksTabUiState,
    onRefresh: () -> Unit,
    onAutoRefresh: () -> Unit = onRefresh,
    onSelectFilter: (TaskFilter) -> Unit,
    onToggleTaskDone: (TaskDetailDtoOutputTask) -> Unit,
    onCreateTask: (title: String, priority: CreateTaskDto.Priority, estimatedMinutes: Int?, onDone: () -> Unit) -> Unit,
    onClearCreateError: () -> Unit,
    onToggleHabitCheckIn: (HabitWithStatsDtoOutput) -> Unit,
    onLogWater: (Int) -> Unit,
    contentPadding: PaddingValues = PaddingValues(0.dp),
) {
    val palette = MaterialTheme.fokuslahColors
    var showCreateDialog by remember { mutableStateOf(false) }

    val filteredTasks = remember(state.tasks, state.filter) {
        when (state.filter) {
            TaskFilter.ACTIVE -> state.tasks.filter {
                it.status != TaskDetailDtoOutputTask.Status.DONE
            }
            TaskFilter.DONE -> state.tasks.filter {
                it.status == TaskDetailDtoOutputTask.Status.DONE
            }
        }
    }

    RefreshOnResumeEffect(onRefresh = onAutoRefresh)

    FokuslahAuraBackground {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(contentPadding),
        ) {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent),
                title = {
                    Text(
                        text = stringResource(R.string.nav_tasks),
                        style = MaterialTheme.typography.headlineMedium,
                    )
                },
                actions = {
                    IconButton(
                        onClick = {
                            onClearCreateError()
                            showCreateDialog = true
                        },
                    ) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_plus),
                            contentDescription = stringResource(R.string.tasks_add_button),
                        )
                    }
                    IconButton(onClick = onRefresh, enabled = !state.isRefreshing) {
                        if (state.isRefreshing) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(20.dp),
                                strokeWidth = 2.dp,
                            )
                        } else {
                            Icon(
                                painter = painterResource(R.drawable.ic_tabler_refresh),
                                contentDescription = stringResource(R.string.home_sync_now),
                            )
                        }
                    }
                },
            )

            PullToRefreshBox(
                isRefreshing = state.isRefreshing,
                onRefresh = onRefresh,
                modifier = Modifier.fillMaxSize(),
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 16.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                ) {
                if (state.error) {
                    FokuslahCard(
                        containerColor = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                    ) {
                        Text(
                            text = stringResource(R.string.tasks_load_error),
                            style = MaterialTheme.typography.bodyMedium,
                        )
                        FokuslahOutlinedPillButton(
                            text = stringResource(R.string.retry),
                            onClick = onRefresh,
                        )
                    }
                }

                // 1. Hydration Bento Tracker
                HydrationCard(
                    totalMl = state.hydrationMl,
                    count = state.hydrationCount,
                    targetMl = state.hydrationTargetMl,
                    isLogging = state.isLoggingWater,
                    onLogWater = onLogWater,
                )

                // 2. Daily Habits Section
                Text(
                    text = stringResource(R.string.habits_section_title),
                    style = MaterialTheme.typography.titleMedium,
                    modifier = Modifier.padding(top = 4.dp, start = 4.dp),
                )
                if (state.habits.isEmpty() && !state.isLoading) {
                    FokuslahCard {
                        Text(
                            text = stringResource(R.string.habits_empty),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                } else {
                    for (habit in state.habits) {
                        HabitRowCard(
                            habit = habit,
                            busy = habit.id in state.busyHabitIds,
                            onToggle = { onToggleHabitCheckIn(habit) },
                        )
                    }
                }

                // 3. Tasks Section
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp, start = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        text = stringResource(R.string.tasks_section_title),
                        style = MaterialTheme.typography.titleMedium,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = state.filter == TaskFilter.ACTIVE,
                            onClick = { onSelectFilter(TaskFilter.ACTIVE) },
                            label = { Text(stringResource(R.string.tasks_filter_active)) },
                        )
                        FilterChip(
                            selected = state.filter == TaskFilter.DONE,
                            onClick = { onSelectFilter(TaskFilter.DONE) },
                            label = { Text(stringResource(R.string.tasks_filter_done)) },
                        )
                    }
                }

                if (filteredTasks.isEmpty() && !state.isLoading) {
                    FokuslahCard {
                        Text(
                            text = stringResource(
                                if (state.filter == TaskFilter.ACTIVE) R.string.tasks_empty_active
                                else R.string.tasks_empty_done,
                            ),
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        if (state.filter == TaskFilter.ACTIVE) {
                            FokuslahPillButton(
                                text = stringResource(R.string.tasks_add_button),
                                onClick = {
                                    onClearCreateError()
                                    showCreateDialog = true
                                },
                                iconRes = R.drawable.ic_tabler_plus,
                            )
                        }
                    }
                } else {
                    for (task in filteredTasks) {
                        TaskRowCard(
                            task = task,
                            busy = task.id in state.busyTaskIds,
                            onToggle = { onToggleTaskDone(task) },
                        )
                    }
                }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateTaskDialog(
            isSaving = state.isCreatingTask,
            hasError = state.createError,
            onConfirm = { title, priority, estimate ->
                onCreateTask(title, priority, estimate) {
                    showCreateDialog = false
                }
            },
            onDismiss = {
                if (!state.isCreatingTask) showCreateDialog = false
            },
        )
    }
}

@Composable
private fun HydrationCard(
    totalMl: Int,
    count: Int,
    targetMl: Int,
    isLogging: Boolean,
    onLogWater: (Int) -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    val progress = (totalMl.toFloat() / targetMl.coerceAtLeast(1).toFloat()).coerceIn(0f, 1f)

    FokuslahPastelTile(
        containerColor = palette.waterTile,
        contentColor = palette.onWaterTile,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Icon(
                    painter = painterResource(R.drawable.ic_tabler_droplet),
                    contentDescription = null,
                    modifier = Modifier.size(22.dp),
                )
                Text(
                    text = stringResource(R.string.home_hydration_title),
                    style = MaterialTheme.typography.titleMedium,
                )
            }
            Text(
                text = stringResource(R.string.hydration_progress_format, totalMl, targetMl),
                style = MaterialTheme.typography.labelLarge,
            )
        }
        LinearProgressIndicator(
            progress = { progress },
            color = palette.onWaterTile,
            trackColor = palette.onWaterTile.copy(alpha = 0.2f),
            modifier = Modifier
                .fillMaxWidth()
                .height(8.dp)
                .clip(FokuslahPillShape),
        )
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Text(
                text = stringResource(R.string.hydration_glasses_count, count),
                style = MaterialTheme.typography.bodySmall,
                color = palette.onWaterTile.copy(alpha = 0.8f),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FokuslahPillButton(
                    text = stringResource(R.string.hydration_quick_add_250),
                    onClick = { onLogWater(250) },
                    enabled = !isLogging,
                )
                FokuslahPillButton(
                    text = stringResource(R.string.hydration_quick_add_500),
                    onClick = { onLogWater(500) },
                    enabled = !isLogging,
                )
            }
        }
    }
}

@Composable
private fun HabitRowCard(
    habit: HabitWithStatsDtoOutput,
    busy: Boolean,
    onToggle: () -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    val met = habit.today.met
    FokuslahCard(
        containerColor = if (met) palette.sageTile else palette.cardSurface,
        contentColor = if (met) palette.onSageTile else MaterialTheme.colorScheme.onSurface,
        borderColor = palette.cardBorder,
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp),
            ) {
                Text(
                    text = habit.name,
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                if (habit.description.isNotBlank()) {
                    Text(
                        text = habit.description,
                        style = MaterialTheme.typography.bodySmall,
                        color = (if (met) palette.onSageTile else MaterialTheme.colorScheme.onSurfaceVariant)
                            .copy(alpha = 0.85f),
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    FokuslahBadge(
                        text = stringResource(
                            R.string.habit_today_progress,
                            habit.today.count,
                            habit.today.target,
                        ),
                        containerColor = palette.cardSurface,
                        contentColor = MaterialTheme.colorScheme.onSurface,
                    )
                    if (habit.currentStreak > 0) {
                        FokuslahBadge(
                            text = stringResource(R.string.habit_streak_days, habit.currentStreak.toInt()),
                            containerColor = palette.peachTile,
                            contentColor = palette.onPeachTile,
                            iconRes = R.drawable.ic_tabler_flame,
                        )
                    }
                }
            }
            Surface(
                shape = FokuslahPillShape,
                color = if (met) palette.onSageTile else MaterialTheme.colorScheme.primary,
                contentColor = if (met) palette.sageTile else MaterialTheme.colorScheme.onPrimary,
                modifier = Modifier
                    .size(42.dp)
                    .clip(FokuslahPillShape)
                    .clickable(enabled = !busy, onClick = onToggle),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                ) {
                    if (busy) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            strokeWidth = 2.dp,
                            color = if (met) palette.sageTile else MaterialTheme.colorScheme.onPrimary,
                        )
                    } else {
                        Icon(
                            painter = painterResource(
                                if (met) R.drawable.ic_tabler_check else R.drawable.ic_tabler_plus,
                            ),
                            contentDescription = stringResource(R.string.habit_check_in_action),
                            modifier = Modifier.size(20.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun TaskRowCard(
    task: TaskDetailDtoOutputTask,
    busy: Boolean,
    onToggle: () -> Unit,
) {
    val palette = MaterialTheme.fokuslahColors
    val isDone = task.status == TaskDetailDtoOutputTask.Status.DONE
    val (priorityBg, priorityFg, priorityRes) = when (task.priority) {
        TaskDetailDtoOutputTask.Priority.HIGH ->
            Triple(palette.peachTile, palette.onPeachTile, R.string.task_priority_high)
        TaskDetailDtoOutputTask.Priority.MEDIUM ->
            Triple(palette.skyTile, palette.onSkyTile, R.string.task_priority_medium)
        else ->
            Triple(palette.mistTile, palette.onMistTile, R.string.task_priority_low)
    }

    FokuslahCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Surface(
                shape = FokuslahPillShape,
                color = if (isDone) palette.sageTile else Color.Transparent,
                border = BorderStroke(
                    width = 1.5.dp,
                    color = if (isDone) palette.onSageTile else MaterialTheme.colorScheme.outline,
                ),
                modifier = Modifier
                    .size(28.dp)
                    .clip(FokuslahPillShape)
                    .clickable(enabled = !busy, onClick = onToggle),
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center,
                ) {
                    if (busy) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(14.dp),
                            strokeWidth = 2.dp,
                        )
                    } else if (isDone) {
                        Icon(
                            painter = painterResource(R.drawable.ic_tabler_check),
                            contentDescription = null,
                            tint = palette.onSageTile,
                            modifier = Modifier.size(16.dp),
                        )
                    }
                }
            }
            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Text(
                    text = task.title,
                    style = MaterialTheme.typography.titleMedium,
                    textDecoration = if (isDone) TextDecoration.LineThrough else TextDecoration.None,
                    color = if (isDone) {
                        MaterialTheme.colorScheme.onSurfaceVariant
                    } else {
                        MaterialTheme.colorScheme.onSurface
                    },
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    FokuslahBadge(
                        text = stringResource(priorityRes),
                        containerColor = priorityBg,
                        contentColor = priorityFg,
                    )
                    task.dueDate?.let { due ->
                        Text(
                            text = due.toString(),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    task.estimatedMinutes?.let { mins ->
                        Text(
                            text = stringResource(R.string.task_estimate_minutes, mins),
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CreateTaskDialog(
    isSaving: Boolean,
    hasError: Boolean,
    onConfirm: (String, CreateTaskDto.Priority, Int?) -> Unit,
    onDismiss: () -> Unit,
) {
    var title by remember { mutableStateOf("") }
    var priority by remember { mutableStateOf(CreateTaskDto.Priority.MEDIUM) }
    var estimateText by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(stringResource(R.string.tasks_create_title)) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it },
                    enabled = !isSaving,
                    label = { Text(stringResource(R.string.tasks_create_title_label)) },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(
                        CreateTaskDto.Priority.LOW to R.string.task_priority_low,
                        CreateTaskDto.Priority.MEDIUM to R.string.task_priority_medium,
                        CreateTaskDto.Priority.HIGH to R.string.task_priority_high,
                    ).forEach { (item, labelRes) ->
                        FilterChip(
                            selected = priority == item,
                            onClick = { priority = item },
                            enabled = !isSaving,
                            label = { Text(stringResource(labelRes)) },
                        )
                    }
                }
                OutlinedTextField(
                    value = estimateText,
                    onValueChange = { input ->
                        estimateText = input.filter { it.isDigit() }.take(3)
                    },
                    enabled = !isSaving,
                    label = { Text(stringResource(R.string.tasks_create_estimate_label)) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth(),
                )
                if (hasError) {
                    Text(
                        text = stringResource(R.string.tasks_create_error),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.error,
                    )
                }
            }
        },
        confirmButton = {
            TextButton(
                onClick = {
                    val mins = estimateText.toIntOrNull()?.takeIf { it in 1..480 }
                    onConfirm(title, priority, mins)
                },
                enabled = !isSaving && title.isNotBlank(),
            ) {
                Text(stringResource(R.string.tasks_create_submit))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !isSaving) {
                Text(stringResource(R.string.cancel))
            }
        },
    )
}
