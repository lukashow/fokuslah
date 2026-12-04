package com.stuckqueuevalley.fokuslah.data.api

import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.EnforcementStateStorage
import com.stuckqueuevalley.fokuslah.data.local.InterceptDao
import com.stuckqueuevalley.fokuslah.data.local.InterceptEntity
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.data.realtime.DeviceSocketClient
import com.stuckqueuevalley.fokuslah.data.realtime.RealtimeCodec
import com.stuckqueuevalley.fokuslah.domain.enforcement.NotificationSuppressionMode
import com.stuckqueuevalley.fokuslah.domain.enforcement.PersistedEnforcementState
import com.stuckqueuevalley.fokuslah.sdk.FokuslahSdk
import com.stuckqueuevalley.fokuslah.sdk.api.AuthApi
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import com.stuckqueuevalley.fokuslah.sdk.api.EnforcementApi
import com.stuckqueuevalley.fokuslah.sdk.model.RealtimeEnforcementAck
import com.stuckqueuevalley.fokuslah.sdk.model.UpdateEnforcementSettingsDto
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.util.UUID

class EnforcementRepositoryTest {

    private lateinit var server: MockWebServer
    private lateinit var stateStore: InMemoryEnforcementStateStorage
    private lateinit var interceptDao: InMemoryInterceptDao
    private val deviceId = UUID.randomUUID().toString()

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        stateStore = InMemoryEnforcementStateStorage()
        interceptDao = InMemoryInterceptDao()
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    private fun createRepo(dispatcher: kotlinx.coroutines.CoroutineDispatcher): EnforcementRepository {
        val client = OkHttpClient.Builder().build()
        val retrofit = FokuslahSdk.create(server.url("/").toString(), client)
        val authApi = retrofit.create(AuthApi::class.java)
        val tokenStorage = StubTokenStorage()
        val authenticator = TokenAuthenticator(tokenStorage, authApi)
        val socketClient = DeviceSocketClient(tokenStorage, authenticator, dispatcher)
        return EnforcementRepository(
            enforcementApi = retrofit.create(EnforcementApi::class.java),
            devicesApi = retrofit.create(DevicesApi::class.java),
            stateStore = stateStore,
            interceptDao = interceptDao,
            deviceIdStore = StubDeviceIdStorage(deviceId),
            deviceSocketClient = socketClient,
            io = dispatcher,
        )
    }

    @Test
    fun syncStatePersistsLeaseAndAcknowledgesViaRestFallbackWhenSocketOffline() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val repo = createRepo(dispatcher)
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(ENFORCEMENT_STATE_JSON),
        )
        server.enqueue(MockResponse().setResponseCode(204))

        val result = repo.syncState()
        assertTrue(result.isSuccess)
        val persisted = stateStore.state.value!!
        assertEquals(42L, persisted.version)
        assertTrue(persisted.androidActive)
        assertTrue(persisted.suppressNotifications)
        assertEquals(listOf("com.instagram.android"), persisted.blockedPackages)
        assertEquals(NotificationSuppressionMode.BLOCKED_APPS, persisted.notificationSuppressionMode)

        val stateReq = server.takeRequest()
        assertEquals("GET", stateReq.method)
        assertEquals("/api/v1/enforcement/state", stateReq.path)

        val ackReq = server.takeRequest()
        assertEquals("POST", ackReq.method)
        assertEquals("/api/v1/enforcement/ack", ackReq.path)
        val ackBody = ackReq.body.readUtf8()
        assertTrue(ackBody.contains(deviceId))
        assertTrue(ackBody.contains("\"version\":42"))
        assertTrue(ackBody.contains("\"applied\":true"))
        assertFalse("REST ack must omit null error field", ackBody.contains("\"error\""))

        val socketAck = RealtimeCodec.encodeEnforcementAckJson(
            RealtimeEnforcementAck(
                applied = true,
                deviceId = UUID.fromString(deviceId),
                version = 42L,
                error = null,
            ),
        )
        assertFalse("Socket ack must omit null error field", socketAck.contains("\"error\""))
    }

    @Test
    fun partialUpdateSettingsOmitsNullFields() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val repo = createRepo(dispatcher)
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(
                    """{"focusModeEnabled":false,"dailyAccountabilityEnabled":false,"webStrategy":"BLOCKLIST","androidFocusEnabled":true,"androidDailyEnabled":false,"suppressNotifications":true}""",
                ),
        )

        val res = repo.updateSettings(UpdateEnforcementSettingsDto(androidFocusEnabled = true))
        assertTrue(res.isSuccess)
        val req = server.takeRequest()
        assertEquals("PATCH", req.method)
        assertEquals("/api/v1/enforcement/settings", req.path)
        val body = req.body.readUtf8()
        assertTrue(body.contains("\"androidFocusEnabled\":true"))
        assertFalse("Partial PATCH must omit null fields", body.contains("null"))
    }

    @Test
    fun enqueueInterceptDeduplicatesWithin60sAndFlushUploadsAndClearsRoom() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val repo = createRepo(dispatcher)

        assertTrue(repo.enqueueIntercept("com.instagram.android", nowEpochMs = 1_700_000_000_000L))
        assertFalse(repo.enqueueIntercept("com.instagram.android", nowEpochMs = 1_700_000_030_000L))
        assertTrue(repo.enqueueIntercept("com.instagram.android", nowEpochMs = 1_700_000_060_000L))
        assertEquals(2, interceptDao.oldestBatch(50).size)

        server.enqueue(
            MockResponse()
                .setResponseCode(201)
                .addHeader("Content-Type", "application/json")
                .setBody("""{"accepted":2}"""),
        )

        val flushed = repo.flushIntercepts()
        assertEquals(2, flushed.getOrThrow())
        assertTrue(interceptDao.oldestBatch(50).isEmpty())

        val req = server.takeRequest()
        assertEquals("/api/v1/enforcement/intercepts", req.path)
        val body = req.body.readUtf8()
        assertTrue(body.contains("\"platform\":\"ANDROID\""))
        assertTrue(body.contains("\"target\":\"com.instagram.android\""))
    }

    @Test
    fun claimLockdownCodeClaimsAndImmediatelyForceSyncsState() = runTest {
        val dispatcher = StandardTestDispatcher(testScheduler)
        val repo = createRepo(dispatcher)

        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(DEVICE_JSON),
        )
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .addHeader("Content-Type", "application/json")
                .setBody(ENFORCEMENT_STATE_JSON),
        )
        server.enqueue(MockResponse().setResponseCode(204))

        val res = repo.claimLockdownCode("fokuslah://lockdown?code=abcd-1234")
        assertTrue(res.isSuccess)

        val claimReq = server.takeRequest()
        assertEquals("/api/v1/pairing-codes/claim", claimReq.path)
        assertTrue(claimReq.body.readUtf8().contains("ABCD1234"))
    }

    private class InMemoryEnforcementStateStorage : EnforcementStateStorage {
        private val _state = MutableStateFlow<PersistedEnforcementState?>(null)
        override val state: StateFlow<PersistedEnforcementState?> = _state.asStateFlow()
        override suspend fun getCurrent(): PersistedEnforcementState? = _state.value
        override suspend fun saveIfNewer(next: PersistedEnforcementState): Boolean {
            val current = _state.value
            if (current != null && next.version <= current.version) return false
            _state.value = next
            return true
        }
        override suspend fun clear() {
            _state.value = null
        }
    }

    private class InMemoryInterceptDao : InterceptDao {
        private val rows = LinkedHashMap<String, InterceptEntity>()
        override suspend fun insert(entity: InterceptEntity) {
            rows.putIfAbsent(entity.id, entity)
        }
        override suspend fun oldestBatch(limit: Int): List<InterceptEntity> =
            rows.values.sortedBy { it.occurredAtEpochMs }.take(limit)
        override suspend fun deleteByIds(ids: List<String>) {
            ids.forEach { rows.remove(it) }
        }
        override suspend fun clearAll() {
            rows.clear()
        }
    }

    private class StubDeviceIdStorage(private var id: String?) : DeviceIdStorage {
        override val deviceId: Flow<String?> = MutableStateFlow(id)
        override suspend fun get(): String? = id
        override suspend fun save(deviceId: String) { id = deviceId }
        override suspend fun clear() { id = null }
    }

    private class StubTokenStorage : TokenStorage {
        override val isLoggedIn: Flow<Boolean> = MutableStateFlow(true)
        override val accessToken: Flow<String?> = MutableStateFlow("tok")
        override suspend fun getAccessToken(): String = "tok"
        override suspend fun getRefreshToken(): String = "ref"
        override suspend fun save(accessToken: String, refreshToken: String) = Unit
        override suspend fun clear() = Unit
    }

    companion object {
        private const val ENFORCEMENT_STATE_JSON = """
            {
              "version": 42,
              "computedAt": "2026-12-03T10:00:00.000Z",
              "validUntil": "2026-12-03T10:15:00.000Z",
              "focusLock": {
                "active": true,
                "sessionId": "5145ac7d-bcc9-4d85-bfd5-f83fe1d08a86",
                "endsAtEstimate": "2026-12-03T10:25:00.000Z"
              },
              "dailyLock": {
                "active": false,
                "progressMinutes": 20,
                "targetMinutes": 60
              },
              "web": {
                "mode": "OFF",
                "blockedDomains": [],
                "allowedDomains": []
              },
              "android": {
                "active": true,
                "blockedPackages": ["com.instagram.android"],
                "suppressNotifications": true,
                "notificationSuppressionMode": "BLOCKED_APPS"
              }
            }
        """

        private const val DEVICE_JSON = """
            {
              "id": "6145ac7d-bcc9-4d85-bfd5-f83fe1d08a86",
              "type": "ANDROID",
              "platform": "ANDROID",
              "name": "Pixel 9",
              "appVersion": "0.1.0",
              "capabilities": ["APP_BLOCKING"],
              "lastSeenAt": "2026-12-03T10:00:00.000Z",
              "revokedAt": null,
              "createdAt": "2026-12-03T09:00:00.000Z",
              "updatedAt": "2026-12-03T10:00:00.000Z"
            }
        """
    }
}
