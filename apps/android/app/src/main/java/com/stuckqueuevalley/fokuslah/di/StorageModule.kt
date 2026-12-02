package com.stuckqueuevalley.fokuslah.di

import android.content.Context
import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStore
import com.stuckqueuevalley.fokuslah.data.local.InstallationId
import com.stuckqueuevalley.fokuslah.data.local.InstallationIdProvider
import com.stuckqueuevalley.fokuslah.data.local.TokenStorage
import com.stuckqueuevalley.fokuslah.data.local.TokenStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object StorageModule {

    @Provides
    @Singleton
    fun provideTokenStorage(@ApplicationContext context: Context): TokenStorage =
        TokenStore(context)

    @Provides
    @Singleton
    fun provideInstallationIdProvider(@ApplicationContext context: Context): InstallationIdProvider =
        InstallationId(context)

    @Provides
    @Singleton
    fun provideDeviceIdStorage(@ApplicationContext context: Context): DeviceIdStorage =
        DeviceIdStore(context)
}
