package com.stuckqueuevalley.fokuslah.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import com.google.crypto.tink.Aead
import com.google.crypto.tink.KeyTemplates
import com.google.crypto.tink.KeysetHandle
import com.google.crypto.tink.RegistryConfiguration
import com.google.crypto.tink.aead.AeadConfig
import com.google.crypto.tink.integration.android.AndroidKeysetManager
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import java.util.Base64

private val Context.tokenDataStore: DataStore<Preferences> by preferencesDataStore(name = "fokuslah_tokens")

interface TokenStorage {
    val accessToken: Flow<String?>
    val isLoggedIn: Flow<Boolean>
    suspend fun getAccessToken(): String?
    suspend fun getRefreshToken(): String?
    suspend fun save(accessToken: String, refreshToken: String)
    suspend fun clear()
}

class TokenStore(private val context: Context) : TokenStorage {

    private val aead: Aead by lazy {
        AeadConfig.register()
        val handle: KeysetHandle = AndroidKeysetManager.Builder()
            .withSharedPref(context, "fokuslah_keyset", "fokuslah_keyset_prefs")
            .withKeyTemplate(KeyTemplates.get("AES256_GCM"))
            .withMasterKeyUri("android-keystore://fokuslah_master_key")
            .build()
            .keysetHandle
        handle.getPrimitive(RegistryConfiguration.get(), Aead::class.java)
    }

    override val accessToken: Flow<String?> = context.tokenDataStore.data.map { prefs ->
        decrypt(prefs[KEY_ACCESS])
    }

    override val isLoggedIn: Flow<Boolean> = accessToken.map { it != null }

    override suspend fun getAccessToken(): String? = decrypt(read(KEY_ACCESS))

    override suspend fun getRefreshToken(): String? = decrypt(read(KEY_REFRESH))

    override suspend fun save(accessToken: String, refreshToken: String) {
        context.tokenDataStore.edit { prefs ->
            prefs[KEY_ACCESS] = encrypt(accessToken)
            prefs[KEY_REFRESH] = encrypt(refreshToken)
        }
    }

    override suspend fun clear() {
        context.tokenDataStore.edit { it.clear() }
    }

    private suspend fun read(key: Preferences.Key<String>): String? =
        context.tokenDataStore.data.first()[key]

    private fun encrypt(plaintext: String): String {
        val ciphertext = aead.encrypt(plaintext.toByteArray(Charsets.UTF_8), null)
        return Base64.getEncoder().encodeToString(ciphertext)
    }

    private fun decrypt(encoded: String?): String? {
        if (encoded == null) return null
        return try {
            val ciphertext = Base64.getDecoder().decode(encoded)
            String(aead.decrypt(ciphertext, null), Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    companion object {
        private val KEY_ACCESS = stringPreferencesKey("access_token")
        private val KEY_REFRESH = stringPreferencesKey("refresh_token")
    }
}
