package com.stuckqueuevalley.fokuslah.data.local

import android.content.Context
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.first
import java.util.UUID

private val Context.installationDataStore by preferencesDataStore(name = "fokuslah_installation")

interface InstallationIdProvider {
    suspend fun get(): UUID
}

class InstallationId(private val context: Context) : InstallationIdProvider {

    override suspend fun get(): UUID {
        val prefs = context.installationDataStore.data.first()
        val existing = prefs[KEY]
        if (existing != null) return UUID.fromString(existing)

        val id = UUID.randomUUID()
        context.installationDataStore.edit { it[KEY] = id.toString() }
        return id
    }

    companion object {
        private val KEY = stringPreferencesKey("installation_id")
    }
}
