package com.stuckqueuevalley.fokuslah.di

import android.content.Context
import androidx.room.Room
import com.stuckqueuevalley.fokuslah.data.api.AuthHandoffCoordinator
import com.stuckqueuevalley.fokuslah.data.api.AuthHandoffManager
import com.stuckqueuevalley.fokuslah.data.local.AndroidRuntimeExemptPackagesProvider
import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStorage
import com.stuckqueuevalley.fokuslah.data.local.DeviceIdStore
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStorage
import com.stuckqueuevalley.fokuslah.data.local.EndpointConfigStore
import com.stuckqueuevalley.fokuslah.data.local.EnforcementStateStorage
import com.stuckqueuevalley.fokuslah.data.local.EnforcementStateStore
import com.stuckqueuevalley.fokuslah.data.local.FokuslahDatabase
import com.stuckqueuevalley.fokuslah.data.local.InstallationId
import com.stuckqueuevalley.fokuslah.data.local.InstallationIdProvider
import com.stuckqueuevalley.fokuslah.data.local.InterceptDao
import com.stuckqueuevalley.fokuslah.data.local.RuntimeExemptPackagesProvider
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

    @Provides
    @Singleton
    fun provideEnforcementStateStorage(@ApplicationContext context: Context): EnforcementStateStorage =
        EnforcementStateStore(context)

    @Provides
    @Singleton
    fun provideEndpointConfigStorage(@ApplicationContext context: Context): EndpointConfigStorage =
        EndpointConfigStore(context)

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): FokuslahDatabase =
        Room.databaseBuilder(context, FokuslahDatabase::class.java, "fokuslah.db")
            .fallbackToDestructiveMigration(dropAllTables = true)
            .build()

    @Provides
    @Singleton
    fun provideInterceptDao(db: FokuslahDatabase): InterceptDao = db.interceptDao()

    @Provides
    @Singleton
    fun provideRuntimeExemptPackagesProvider(
        impl: AndroidRuntimeExemptPackagesProvider,
    ): RuntimeExemptPackagesProvider = impl

    @Provides
    @Singleton
    fun provideAuthHandoffCoordinator(
        impl: AuthHandoffManager,
    ): AuthHandoffCoordinator = impl
}
