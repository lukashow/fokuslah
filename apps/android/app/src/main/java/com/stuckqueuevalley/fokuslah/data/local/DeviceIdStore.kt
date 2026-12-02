package com.stuckqueuevalley.fokuslah.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.deviceIdDataStore by preferencesDataStore(name = "fokuslah_device_id")

interface DeviceIdStorage {
    val deviceId: Flow<String?>
    suspend fun get(): String?
    suspend fun save(deviceId: String)
    suspend fun clear()
}

class DeviceIdStore(private val context: Context) : DeviceIdStorage {

    override val deviceId: Flow<String?> = context.deviceIdDataStore.data.map { it[KEY] }

    override suspend fun get(): String? = context.deviceIdDataStore.data.first()[KEY]

    override suspend fun save(deviceId: String) {
        context.deviceIdDataStore.edit { it[KEY] = deviceId }
    }

    override suspend fun clear() {
        context.deviceIdDataStore.edit { it.remove(KEY) }
    }

    companion object {
        private val KEY = stringPreferencesKey("device_id")
    }
}
