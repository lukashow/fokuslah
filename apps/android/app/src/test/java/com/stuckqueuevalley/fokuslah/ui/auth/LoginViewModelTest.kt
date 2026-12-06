package com.stuckqueuevalley.fokuslah.ui.auth

import app.cash.turbine.test
import com.stuckqueuevalley.fokuslah.data.api.AuthHandoffCrypto
import com.stuckqueuevalley.fokuslah.data.api.AuthRepository
import com.stuckqueuevalley.fokuslah.data.api.AuthRepositoryTest
import com.stuckqueuevalley.fokuslah.data.api.BrowserAuthCallback
import com.stuckqueuevalley.fokuslah.data.api.DeviceRepository
import com.stuckqueuevalley.fokuslah.data.api.FakeDeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.api.FakeInstallationIdProvider
import com.stuckqueuevalley.fokuslah.data.api.FakeTokenStorage
import com.stuckqueuevalley.fokuslah.data.api.InMemoryAuthHandoffCoordinator
import com.stuckqueuevalley.fokuslah.data.local.InMemoryEndpointConfigStorage
import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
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

@OptIn(ExperimentalCoroutinesApi::class)
class LoginViewModelTest {
    private val testDispatcher = UnconfinedTestDispatcher()
    private lateinit var server: MockWebServer
    private lateinit var handoffCoordinator: InMemoryAuthHandoffCoordinator
    private lateinit var viewModel: LoginViewModel

    @Before
    fun setUp() {
        Dispatchers.setMain(testDispatcher)
        server = MockWebServer()
        server.start()
        val retrofit = FokuslahSdk.create(server.url("/").toString(), OkHttpClient())
        val api = retrofit.create(AuthApi::class.java)
        val devicesApi = retrofit.create(DevicesApi::class.java)
        val deviceRepo = DeviceRepository(devicesApi, FakeInstallationIdProvider(), OkHttpClient(), server.url("/").toString(), testDispatcher)
        val repo = AuthRepository(
            api,
            api,
            FakeTokenStorage(),
            FakeDeviceIdStorage(),
            deviceRepo,
            testDispatcher,
        )
        handoffCoordinator = InMemoryAuthHandoffCoordinator()
        viewModel = LoginViewModel(
            authRepository = repo,
            handoffCoordinator = handoffCoordinator,
            endpointConfigStorage = InMemoryEndpointConfigStorage(),
        )
    }

    @After
    fun tearDown() {
        Dispatchers.resetMain()
        server.shutdown()
    }

    @Test
    fun blankFieldsEmitRequiredFieldsError() = runTest(testDispatcher) {
        viewModel.state.test {
            assertNull(awaitItem().error)
            viewModel.login()
            assertEquals(LoginError.REQUIRED_FIELDS, awaitItem().error)
        }
        assertEquals(0, server.requestCount)
    }

    @Test
    fun successfulLoginTransitionsToSuccess() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(AuthRepositoryTest.VALID_AUTH_RESULT_JSON),
        )
        // Best-effort device registration runs after login succeeds.
        server.enqueue(MockResponse().setResponseCode(500))

        viewModel.onEmailChange("user@example.com")
        viewModel.onPasswordChange("secret123")

        viewModel.state.test {
            awaitItem() // initial state with credentials
            viewModel.login()
            var latest = awaitItem()
            while (latest.isLoading) {
                latest = awaitItem()
            }
            assertFalse(latest.isLoading)
            assertTrue(latest.isSuccess)
            assertNull(latest.error)
        }
    }

    @Test
    fun unauthorizedResponseSetsInvalidCredentialsError() = runTest {
        server.enqueue(MockResponse().setResponseCode(401))

        viewModel.onEmailChange("user@example.com")
        viewModel.onPasswordChange("bad-pass")

        viewModel.state.test {
            awaitItem() // initial state with credentials
            viewModel.login()
            var latest = awaitItem()
            while (latest.isLoading) {
                latest = awaitItem()
            }
            assertFalse(latest.isLoading)
            assertFalse(latest.isSuccess)
            assertEquals(LoginError.INVALID_CREDENTIALS, latest.error)
        }
    }

    @Test
    fun browserHandoffCallbackExchangesCodeAndTransitionsToSuccess() = runTest {
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(AuthRepositoryTest.VALID_AUTH_RESULT_JSON),
        )
        server.enqueue(MockResponse().setResponseCode(500))

        val url = viewModel.prepareBrowserSignIn("en-US")
        val state = Regex("state=([^&]+)").find(url)!!.groupValues[1]

        viewModel.state.test {
            awaitItem() // initial
            handoffCoordinator.deliverCallback(
                BrowserAuthCallback(code = "valid_handoff_code_1234567890", state = state),
            )
            var latest = awaitItem()
            while (latest.isLoading) {
                latest = awaitItem()
            }
            assertFalse(latest.isLoading)
            assertTrue(latest.isSuccess)
            assertNull(latest.error)
        }
    }

    @Test
    fun browserHandoffWithMismatchedStateFailsWithoutCallingServer() = runTest {
        viewModel.prepareBrowserSignIn("en-US")

        viewModel.state.test {
            awaitItem() // initial
            handoffCoordinator.deliverCallback(
                BrowserAuthCallback(
                    code = "valid_handoff_code_1234567890",
                    state = "wrong_state_value_1234567890",
                ),
            )
            val latest = awaitItem()
            assertFalse(latest.isSuccess)
            assertEquals(LoginError.HANDOFF_FAILED, latest.error)
        }
        assertEquals(0, server.requestCount)
    }
}
