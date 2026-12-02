package com.stuckqueuevalley.fokuslah.data.api

import android.os.Build
import com.stuckqueuevalley.fokuslah.BuildConfig
import com.stuckqueuevalley.fokuslah.data.local.InstallationIdProvider
import com.stuckqueuevalley.fokuslah.di.IoDispatcher
import com.stuckqueuevalley.fokuslah.sdk.api.DevicesApi
import com.stuckqueuevalley.fokuslah.sdk.model.DeviceWithPresenceOutput
import com.stuckqueuevalley.fokuslah.sdk.model.UpdateDevice
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class DeviceRepository @Inject constructor(
    private val devicesApi: DevicesApi,
    private val installationId: InstallationIdProvider,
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
            val response = devicesApi.devicesRegister(JsonObject(body))
            if (!response.isSuccessful) {
                return@withContext Result.failure(DeviceRegistrationException(response.code()))
            }
            val device = response.body()
                ?: return@withContext Result.failure(DeviceRegistrationException(0))
            Result.success(device.id.toString())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e)
        }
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

    suspend fun updateFcmToken(deviceId: String, token: String): Result<Unit> = withContext(io) {
        try {
            val response = devicesApi.devicesUpdate(deviceId, UpdateDevice(fcmToken = token))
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

    suspend fun rename(deviceId: String, name: String): Result<Unit> = withContext(io) {
        try {
            val response = devicesApi.devicesUpdate(deviceId, UpdateDevice(name = name))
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
}

class DeviceRegistrationException(val httpCode: Int) : Exception("Device registration failed: HTTP $httpCode")
