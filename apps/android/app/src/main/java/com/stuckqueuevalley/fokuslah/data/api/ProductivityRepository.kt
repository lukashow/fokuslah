package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.di.IoDispatcher
import com.stuckqueuevalley.fokuslah.sdk.api.AnalyticsApi
import com.stuckqueuevalley.fokuslah.sdk.api.FocusSessionsApi
import com.stuckqueuevalley.fokuslah.sdk.api.HabitsApi
import com.stuckqueuevalley.fokuslah.sdk.api.HydrationApi
import com.stuckqueuevalley.fokuslah.sdk.api.TasksApi
import com.stuckqueuevalley.fokuslah.sdk.api.UsersApi
import com.stuckqueuevalley.fokuslah.sdk.model.ActiveFocusSessionDtoOutputSession
import com.stuckqueuevalley.fokuslah.sdk.model.AnalyticsOverviewDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.AnalyticsTrendDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.CreateHabitCheckInDto
import com.stuckqueuevalley.fokuslah.sdk.model.CreateHydrationLogDto
import com.stuckqueuevalley.fokuslah.sdk.model.CreateTaskDto
import com.stuckqueuevalley.fokuslah.sdk.model.FocusSessionListDtoOutputItemsInner
import com.stuckqueuevalley.fokuslah.sdk.model.HabitWithStatsDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.HydrationLogDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.HydrationSummaryDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.MeDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.TaskDetailDtoOutputTask
import com.stuckqueuevalley.fokuslah.sdk.model.TaskDtoOutput
import com.stuckqueuevalley.fokuslah.sdk.model.UpdateTaskDto
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.withContext
import retrofit2.Response
import java.io.IOException
import java.time.LocalDate
import java.util.UUID
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Fetches and mutates web-parity productivity data (profile, focus sessions,
 * analytics, tasks, habits, and hydration) using the generated Retrofit SDK.
 */
@Singleton
class ProductivityRepository @Inject constructor(
    private val usersApi: UsersApi,
    private val analyticsApi: AnalyticsApi,
    private val focusSessionsApi: FocusSessionsApi,
    private val tasksApi: TasksApi,
    private val habitsApi: HabitsApi,
    private val hydrationApi: HydrationApi,
    @IoDispatcher private val io: CoroutineDispatcher,
) {
    suspend fun getMe(): Result<MeDtoOutput> = safeCall { usersApi.usersMe() }

    suspend fun getActiveSession(): Result<ActiveFocusSessionDtoOutputSession?> =
        safeCall { focusSessionsApi.focusSessionsActive() }.map { it.session }

    suspend fun getOverview(
        period: AnalyticsApi.PeriodAnalyticsOverview = AnalyticsApi.PeriodAnalyticsOverview.DAILY,
        date: LocalDate? = null,
    ): Result<AnalyticsOverviewDtoOutput> = safeCall {
        analyticsApi.analyticsOverview(date = date, period = period)
    }

    suspend fun getTrends(days: Long): Result<AnalyticsTrendDtoOutput> = safeCall {
        val today = LocalDate.now()
        val from = today.minusDays((days - 1L).coerceAtLeast(0L))
        analyticsApi.analyticsTrends(
            from = from,
            to = today,
            granularity = AnalyticsApi.GranularityAnalyticsTrends.DAY,
        )
    }

    suspend fun getRecentSessions(limit: Int = 20): Result<List<FocusSessionListDtoOutputItemsInner>> =
        safeCall { focusSessionsApi.focusSessionsList(page = 1, limit = limit) }.map { it.items }

    suspend fun getTasks(limit: Int = 50): Result<List<TaskDetailDtoOutputTask>> =
        safeCall { tasksApi.tasksList(page = 1, limit = limit) }.map { it.items }

    suspend fun createTask(
        title: String,
        priority: CreateTaskDto.Priority = CreateTaskDto.Priority.MEDIUM,
        estimatedMinutes: Int? = null,
    ): Result<TaskDtoOutput> = safeCall {
        tasksApi.tasksCreate(
            CreateTaskDto(
                title = title.trim(),
                priority = priority,
                estimatedMinutes = estimatedMinutes,
            ),
        )
    }

    suspend fun updateTaskStatus(
        id: UUID,
        status: UpdateTaskDto.Status,
    ): Result<TaskDtoOutput> = safeCall {
        tasksApi.tasksUpdate(id, UpdateTaskDto(status = status))
    }

    suspend fun getHabits(): Result<List<HabitWithStatsDtoOutput>> = safeCall {
        habitsApi.habitsList(includeArchived = HabitsApi.IncludeArchivedHabitsList.`false`)
    }

    suspend fun checkInHabit(
        id: UUID,
        localDate: LocalDate? = null,
    ): Result<HabitWithStatsDtoOutput> = safeCall {
        habitsApi.habitsCheckInsCreate(id, CreateHabitCheckInDto(localDate = localDate))
    }

    suspend fun undoHabitCheckIn(
        id: UUID,
        localDate: LocalDate,
    ): Result<HabitWithStatsDtoOutput> = safeCall {
        habitsApi.habitsCheckInsDelete(id, localDate)
    }

    suspend fun getHydrationSummary(date: LocalDate? = null): Result<HydrationSummaryDtoOutput> =
        safeCall { hydrationApi.hydrationLogsSummary(date = date) }

    suspend fun logWater(amountMl: Int = 250): Result<HydrationLogDtoOutput> = safeCall {
        hydrationApi.hydrationLogsCreate(CreateHydrationLogDto(amountMl = amountMl))
    }

    private suspend fun <T> safeCall(block: suspend () -> Response<T>): Result<T> =
        withContext(io) {
            try {
                val response = block()
                val body = response.body()
                if (response.isSuccessful && body != null) {
                    Result.success(body)
                } else {
                    Result.failure(IOException("HTTP ${response.code()}"))
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
}
