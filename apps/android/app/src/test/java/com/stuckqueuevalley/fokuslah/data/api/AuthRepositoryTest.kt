package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.InstallationIdProvider
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import java.util.UUID
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class FakeTokenStorage : TokenStorage {
    private val access = MutableStateFlow<String?>(null)
    private var refresh: String? = null

    override val accessToken: Flow<String?> = access

    override val isLoggedIn: Flow<Boolean> = access.map { it != null }

    override suspend fun getAccessToken(): String? = access.value

    override suspend fun getRefreshToken(): String? = refresh

    override suspend fun save(accessToken: String, refreshToken: String) {
        access.value = accessToken
        refresh = refreshToken
    }

    override suspend fun clear() {
        access.value = null
        refresh = null
    }
}

class FakeInstallationIdProvider : InstallationIdProvider {
    private val id = UUID.randomUUID()
    override suspend fun get(): UUID = id
}

class FakeDeviceIdStorage : DeviceIdStorage {
    var stored: String? = null
    override val deviceId: Flow<String?> = MutableStateFlow(null)
    override suspend fun get(): String? = stored
    override suspend fun save(deviceId: String) { stored = deviceId }
    override suspend fun clear() { stored = null }
}

class AuthRepositoryTest {
    private lateinit var server: MockWebServer
    private lateinit var tokenStorage: FakeTokenStorage
    private lateinit var deviceIdStorage: FakeDeviceIdStorage

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        tokenStorage = FakeTokenStorage()
        deviceIdStorage = FakeDeviceIdStorage()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    private fun createUnauthenticatedApi(): AuthApi {
        val client = OkHttpClient.Builder()
            .addInterceptor { chain ->
                chain.proceed(
                    chain.request().newBuilder()
                        .header("X-Client-Type", "ANDROID")
                        .build(),
                )
            }
            .build()
        return FokuslahSdk.create(server.url("/").toString(), client).create(AuthApi::class.java)
    }

    private fun createAuthenticatedApi(unauthenticatedApi: AuthApi): AuthApi {
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(tokenStorage))
            .authenticator(TokenAuthenticator(tokenStorage, unauthenticatedApi))
            .build()
        return FokuslahSdk.create(server.url("/").toString(), client).create(AuthApi::class.java)
    }

    private fun createDevicesApi(): DevicesApi {
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthInterceptor(tokenStorage))
            .build()
        return FokuslahSdk.create(server.url("/").toString(), client).create(DevicesApi::class.java)
    }

    private fun createRepo(dispatcher: kotlinx.coroutines.CoroutineDispatcher): AuthRepository {
        val unauthApi = createUnauthenticatedApi()
        val deviceRepo = DeviceRepository(createDevicesApi(), FakeInstallationIdProvider(), OkHttpClient(), server.url("/").toString(), dispatcher)
        return AuthRepository(
            unauthApi, createAuthenticatedApi(unauthApi), tokenStorage,
            deviceIdStorage, deviceRepo, dispatcher,
        )
    }

    @Test
    fun loginStoresTokensAndSendsAndroidClientHeaderWithoutBearer() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        tokenStorage.save("stale-access", "stale-refresh")
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(VALID_AUTH_RESULT_JSON),
        )

        server.enqueue(MockResponse().setResponseCode(500))
        val repo = createRepo(dispatcher)
        val result = repo.login("  user@example.com ", "secret123")

        assertTrue(result.isSuccess)
        assertEquals("access-1", tokenStorage.getAccessToken())
        assertEquals("refresh-1", tokenStorage.getRefreshToken())

        val recorded = server.takeRequest()
        assertEquals("/api/v1/auth/login", recorded.path)
        assertEquals("ANDROID", recorded.getHeader("X-Client-Type"))
        assertNull(recorded.getHeader("Authorization"))
        assertTrue(recorded.body.readUtf8().contains("user@example.com"))
    }

    @Test
    fun login401MapsInvalidCredentialsAndNeverTriggersRefresh() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        tokenStorage.save("existing-access", "existing-refresh")
        server.enqueue(
            MockResponse()
                .setResponseCode(401)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """{"error":{"code":"AUTH_INVALID_CREDENTIALS","message":"Invalid","requestId":"req-1"}}""",
                ),
        )

        val repo = createRepo(dispatcher)
        val result = repo.login("user@example.com", "wrong")

        assertTrue(result.isFailure)
        val err = result.exceptionOrNull() as AuthFailureException
        assertEquals(AuthFailureReason.INVALID_CREDENTIALS, err.reason)
        assertEquals(1, server.requestCount)
        assertEquals("/api/v1/auth/login", server.takeRequest().path)
    }

    @Test
    fun logoutAlwaysClearsLocalTokensEvenWhenServerFails() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        tokenStorage.save("access-1", "refresh-1")
        server.enqueue(MockResponse().setResponseCode(500))

        val repo = createRepo(dispatcher)
        repo.logout()

        assertNull(tokenStorage.getAccessToken())
        assertNull(tokenStorage.getRefreshToken())
        val recorded = server.takeRequest()
        assertEquals("/api/v1/auth/logout", recorded.path)
        assertEquals("Bearer access-1", recorded.getHeader("Authorization"))
    }

    companion object {
        const val VALID_AUTH_RESULT_JSON = """
            {
              "accessToken": "access-1",
              "accessTokenExpiresAt": "2026-12-02T15:00:00Z",
              "refreshToken": "refresh-1",
              "user": {
                "id": "00000000-0000-0000-0000-000000000001",
                "email": "user@example.com",
                "displayName": "Student",
                "role": "USER",
                "status": "ACTIVE",
                "emailVerified": true,
                "focusAims": [],
                "userCategory": "STUDENT",
                "onboardingCompleted": true,
                "onboarding": { "completed": true, "nextStep": null },
                "preferences": { "locale": "en", "theme": "SYSTEM", "timezone": "Asia/Kuala_Lumpur" }
              }
            }
        """
    }
}
