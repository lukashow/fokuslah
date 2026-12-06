package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.AnalyticsApi
import com.stuckqueuevalley.fokuslah.sdk.api.FocusSessionsApi
import com.stuckqueuevalley.fokuslah.sdk.api.HabitsApi
import com.stuckqueuevalley.fokuslah.sdk.api.HydrationApi
import com.stuckqueuevalley.fokuslah.sdk.api.TasksApi
import com.stuckqueuevalley.fokuslah.sdk.api.UsersApi
import com.stuckqueuevalley.fokuslah.sdk.model.CreateTaskDto
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

@OptIn(ExperimentalCoroutinesApi::class)
class ProductivityRepositoryTest {
    private lateinit var server: MockWebServer

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    private fun createRepo(dispatcher: kotlinx.coroutines.CoroutineDispatcher): ProductivityRepository {
        val retrofit = FokuslahSdk.create(server.url("/").toString(), OkHttpClient())
        return ProductivityRepository(
            usersApi = retrofit.create(UsersApi::class.java),
            analyticsApi = retrofit.create(AnalyticsApi::class.java),
            focusSessionsApi = retrofit.create(FocusSessionsApi::class.java),
            tasksApi = retrofit.create(TasksApi::class.java),
            habitsApi = retrofit.create(HabitsApi::class.java),
            hydrationApi = retrofit.create(HydrationApi::class.java),
            io = dispatcher,
        )
    }

    @Test
    fun getHydrationSummaryAndLogWaterSucceed() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody("""{"totalMl": 750, "count": 3}"""),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(201)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """
                    {
                      "id": "00000000-0000-0000-0000-000000000010",
                      "amountMl": 250,
                      "habitCheckInId": null,
                      "localDate": "2026-12-06",
                      "loggedAt": "2026-12-06T07:00:00Z"
                    }
                    """.trimIndent(),
                ),
        )

        val repo = createRepo(dispatcher)
        val summary = repo.getHydrationSummary()
        assertTrue(summary.isSuccess)
        assertEquals(750L, summary.getOrThrow().totalMl)
        assertEquals(3L, summary.getOrThrow().count)

        val logged = repo.logWater(250)
        assertTrue(logged.isSuccess)
        assertEquals(250, logged.getOrThrow().amountMl)
        assertEquals("/api/v1/hydration-logs/summary", server.takeRequest().path)
        assertEquals("/api/v1/hydration-logs", server.takeRequest().path)
    }

    @Test
    fun createTaskTrimsTitleAndPostsToTasksEndpoint() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        server.enqueue(
            MockResponse()
                .setResponseCode(201)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """
                    {
                      "id": "00000000-0000-0000-0000-000000000020",
                      "title": "Finish revision",
                      "notes": null,
                      "priority": "HIGH",
                      "status": "TODO",
                      "dueDate": null,
                      "estimatedMinutes": 45,
                      "productiveSecondsTotal": 0,
                      "sortOrder": 1,
                      "createdInSessionId": null,
                      "createdAt": "2026-12-06T07:00:00Z",
                      "completedAt": null
                    }
                    """.trimIndent(),
                ),
        )

        val repo = createRepo(dispatcher)
        val result = repo.createTask("  Finish revision  ", CreateTaskDto.Priority.HIGH, 45)
        assertTrue(result.isSuccess)
        assertEquals("Finish revision", result.getOrThrow().title)
        val req = server.takeRequest()
        assertEquals("POST", req.method)
        assertEquals("/api/v1/tasks", req.path)
        assertTrue(req.body.readUtf8().contains("\"Finish revision\""))
    }

    @Test
    fun getOverviewParsesDailyAnalyticsPayload() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """
                    {
                      "period": "DAILY",
                      "startDate": "2026-12-06",
                      "endDate": "2026-12-06",
                      "focusSeconds": 3600,
                      "productiveSeconds": 3240,
                      "productivityPercent": 90.0,
                      "monitoredShare": 1.0,
                      "targetMinutes": 120,
                      "completionPercent": 45.0,
                      "completionPercentCapped": 45.0,
                      "onTrack": true,
                      "live": null
                    }
                    """.trimIndent(),
                ),
        )

        val repo = createRepo(dispatcher)
        val overview = repo.getOverview(AnalyticsApi.PeriodAnalyticsOverview.DAILY)
        assertTrue(overview.isSuccess)
        assertEquals(3600L, overview.getOrThrow().focusSeconds)
        assertEquals(120L, overview.getOrThrow().targetMinutes)
    }
}
