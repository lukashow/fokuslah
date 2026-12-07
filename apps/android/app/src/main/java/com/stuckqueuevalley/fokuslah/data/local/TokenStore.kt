package com.stuckqueuevalley.fokuslah.data.local

import android.content.Context
import android.util.Log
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
import java.io.IOException
import java.security.GeneralSecurityException
import java.security.KeyStore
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
        val handle = buildKeysetHandle()
        handle.getPrimitive(RegistryConfiguration.get(), Aead::class.java)
    }

    private fun buildKeysetHandle(): KeysetHandle {
        return try {
            createKeysetHandle()
        } catch (e: GeneralSecurityException) {
            resetCorruptedKeyset(e)
            createKeysetHandle()
        } catch (e: IOException) {
            resetCorruptedKeyset(e)
            createKeysetHandle()
        }
    }

    private fun createKeysetHandle(): KeysetHandle =
        AndroidKeysetManager.Builder()
            .withSharedPref(context, KEYSET_NAME, KEYSET_PREFS_NAME)
            .withKeyTemplate(KeyTemplates.get("AES256_GCM"))
            .withMasterKeyUri(MASTER_KEY_URI)
            .build()
            .keysetHandle

    private fun resetCorruptedKeyset(cause: Exception) {
        Log.w(TAG, "Recovering from corrupted Tink keyset", cause)
        context.getSharedPreferences(KEYSET_PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .clear()
            .commit()
        runCatching {
            val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE)
            keyStore.load(null)
            if (keyStore.containsAlias(MASTER_KEY_ALIAS)) {
                keyStore.deleteEntry(MASTER_KEY_ALIAS)
            }
        }.onFailure {
            Log.w(TAG, "Failed to delete AndroidKeyStore master key during recovery", it)
        }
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
        private const val TAG = "TokenStore"
        private const val KEYSET_NAME = "fokuslah_keyset"
        private const val KEYSET_PREFS_NAME = "fokuslah_keyset_prefs"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val MASTER_KEY_ALIAS = "fokuslah_master_key"
        private const val MASTER_KEY_URI = "android-keystore://$MASTER_KEY_ALIAS"
        private val KEY_ACCESS = stringPreferencesKey("access_token")
        private val KEY_REFRESH = stringPreferencesKey("refresh_token")
    }
}
