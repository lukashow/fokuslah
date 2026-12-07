package com.stuckqueuevalley.fokuslah.data.api

import android.os.Build
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.local.InstallationIdProvider
import com.stuckqueuevalley.fokuslah.di.IoDispatcher
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import com.stuckqueuevalley.fokuslah.sdk.infrastructure.Serializer
import com.stuckqueuevalley.fokuslah.sdk.model.DeviceOutput
import com.stuckqueuevalley.fokuslah.sdk.model.DeviceWithPresenceOutput
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import javax.inject.Inject
import javax.inject.Named
import javax.inject.Singleton

@Singleton
class DeviceRepository @Inject constructor(
    private val devicesApi: DevicesApi,
    private val installationId: InstallationIdProvider,
    private val httpClient: OkHttpClient,
    @Named("apiBaseUrl") private val baseUrl: String,
    @IoDispatcher private val io: CoroutineDispatcher,
) {

    suspend fun register(fcmToken: String? = null): Result<String> = withContext(io) {
        try {
            val id = installationId.get()
            val body = buildMap {
                put("type", JsonPrimitive("ANDROID"))
                put("platform", JsonPrimitive("ANDROID"))
                put("installationId", JsonPrimitive(id.toString()))
                put("name", JsonPrimitive("${Build.MANUFACTURER} ${Build.MODEL}"))
                put("appVersion", JsonPrimitive(BuildConfig.VERSION_NAME))
                put("osVersion", JsonPrimitive("Android ${Build.VERSION.RELEASE}"))
                if (fcmToken != null) put("fcmToken", JsonPrimitive(fcmToken))
            }
            val json = JsonObject(body).toString()
            val requestBody = json.toRequestBody("application/json".toMediaType())
            val request = Request.Builder()
                .url("${baseUrl.trimEnd('/')}/api/v1/devices")
                .header("X-Fokuslah-App-Blocking", if (BuildConfig.ENABLE_APP_BLOCKING) "1" else "0")
                .post(requestBody)
                .build()
            httpClient.newCall(request).execute().use { response ->
                if (response.code == 409) {
                    return@withContext recoverFromConflict(id)
                }
                if (!response.isSuccessful) {
                    return@withContext Result.failure(DeviceRegistrationException(response.code))
                }
                val responseBody = response.body?.string()
                    ?: return@withContext Result.failure(DeviceRegistrationException(0))
                val device = Serializer.kotlinxSerializationJson.decodeFromString<DeviceOutput>(responseBody)
                Result.success(device.id.toString())
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private suspend fun recoverFromConflict(installId: java.util.UUID): Result<String> {
        val devices = list().getOrNull() ?: return Result.failure(DeviceRegistrationException(409))
        val match = devices.firstOrNull {
            it.type == DeviceWithPresenceOutput.Type.ANDROID && it.revokedAt == null
        } ?: return Result.failure(DeviceRegistrationException(409))
        return Result.success(match.id.toString())
    }

    suspend fun list(): Result<List<DeviceWithPresenceOutput>> = withContext(io) {
        try {
            val response = devicesApi.devicesList()
            if (!response.isSuccessful) {
                return@withContext Result.failure(Exception("HTTP ${response.code()}"))
            }
            Result.success(response.body().orEmpty())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun updateFcmToken(deviceId: String, token: String): Result<Unit> =
        patchDevice(deviceId, mapOf("fcmToken" to token))

    suspend fun rename(deviceId: String, name: String): Result<Unit> =
        patchDevice(deviceId, mapOf("name" to name))

    suspend fun remove(deviceId: String): Result<Unit> = withContext(io) {
        try {
            val response = devicesApi.devicesRemove(deviceId)
            if (!response.isSuccessful) {
                return@withContext Result.failure(Exception("HTTP ${response.code()}"))
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private suspend fun patchDevice(deviceId: String, fields: Map<String, String>): Result<Unit> =
        withContext(io) {
            try {
                val body = JsonObject(fields.mapValues { JsonPrimitive(it.value) })
                val request = Request.Builder()
                    .url("${baseUrl.trimEnd('/')}/api/v1/devices/$deviceId")
                    .patch(body.toString().toRequestBody("application/json".toMediaType()))
                    .build()
                httpClient.newCall(request).execute().use { response ->
                    if (!response.isSuccessful) {
                        return@withContext Result.failure(Exception("HTTP ${response.code}"))
                    }
                    Result.success(Unit)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
}

class DeviceRegistrationException(val httpCode: Int) : Exception("Device registration failed: HTTP $httpCode")
