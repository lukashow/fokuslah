package com.stuckqueuevalley.fokuslah.ui.settings

import app.cash.turbine.test
import com.stuckqueuevalley.fokuslah.data.api.AuthRepository
import com.stuckqueuevalley.fokuslah.data.api.DeviceRepository
import com.stuckqueuevalley.fokuslah.data.api.FakeDeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.api.FakeInstallationIdProvider
import com.stuckqueuevalley.fokuslah.data.api.FakeTokenStorage
import com.stuckqueuevalley.fokuslah.data.api.ProductivityRepository
import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.AnalyticsApi
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import com.stuckqueuevalley.fokuslah.sdk.api.FocusSessionsApi
import com.stuckqueuevalley.fokuslah.sdk.api.HabitsApi
import com.stuckqueuevalley.fokuslah.sdk.api.HydrationApi
import com.stuckqueuevalley.fokuslah.sdk.api.TasksApi
import com.stuckqueuevalley.fokuslah.sdk.api.UsersApi
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.concurrent.TimeUnit

@OptIn(ExperimentalCoroutinesApi::class)
class SettingsViewModelTest {
    private val testDispatcher = UnconfinedTestDispatcher()
    private lateinit var server: MockWebServer
    private lateinit var tokenStorage: FakeTokenStorage
    private lateinit var viewModel: SettingsViewModel

    @Before
    fun setUp() {
        Dispatchers.setMain(testDispatcher)
        server = MockWebServer()
        server.start()
        tokenStorage = FakeTokenStorage()
        val retrofit = FokuslahSdk.create(server.url("/").toString(), OkHttpClient())
        val api = retrofit.create(AuthApi::class.java)
        val devicesApi = retrofit.create(DevicesApi::class.java)
        val deviceRepo = DeviceRepository(devicesApi, FakeInstallationIdProvider(), OkHttpClient(), server.url("/").toString(), testDispatcher)
        val repo = AuthRepository(api, api, tokenStorage, FakeDeviceIdStorage(), deviceRepo, testDispatcher)
        val productivityRepo = ProductivityRepository(
            usersApi = retrofit.create(UsersApi::class.java),
            analyticsApi = retrofit.create(AnalyticsApi::class.java),
            focusSessionsApi = retrofit.create(FocusSessionsApi::class.java),
            tasksApi = retrofit.create(TasksApi::class.java),
            habitsApi = retrofit.create(HabitsApi::class.java),
            hydrationApi = retrofit.create(HydrationApi::class.java),
            io = testDispatcher,
        )
        viewModel = SettingsViewModel(repo, productivityRepo)
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
        server.shutdown()
    }

    @Test
    fun logoutClearsTokensAndIgnoresDuplicateTapWhileInFlight() = runTest {
        tokenStorage.save("access-1", "refresh-1")
        server.enqueue(MockResponse().setResponseCode(204).setBodyDelay(50, TimeUnit.MILLISECONDS))

        var doneCount = 0
        viewModel.isLoggingOut.test {
            assertFalse(awaitItem())
            viewModel.logout { doneCount++ }
            assertTrue(awaitItem())
            // Second tap while logout is already running is ignored.
            viewModel.logout { doneCount++ }
            assertFalse(awaitItem())
        }

        assertEquals(1, doneCount)
        assertEquals(1, server.requestCount)
        assertNull(tokenStorage.getAccessToken())
    }
}
