package com.stuckqueuevalley.fokuslah.di

import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferAcceptClient
import com.stuckqueuevalley.fokuslah.data.api.CompanionOfferRepository
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocket
import com.stuckqueuevalley.fokuslah.data.realtime.CompanionSocketClient
import com.stuckqueuevalley.fokuslah.domain.companion.ForegroundStateProvider
import com.stuckqueuevalley.fokuslah.domain.companion.OfferNotificationBridge
import com.stuckqueuevalley.fokuslah.service.AppForegroundTracker
import com.stuckqueuevalley.fokuslah.service.CompanionOfferNotifier
import dagger.Binds
import dagger.Module
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
abstract class CompanionModule {

    @Binds
    @Singleton
    abstract fun bindCompanionSocket(impl: CompanionSocketClient): CompanionSocket

    @Binds
    @Singleton
    abstract fun bindCompanionOfferAcceptClient(
        impl: CompanionOfferRepository,
    ): CompanionOfferAcceptClient

    @Binds
    @Singleton
    abstract fun bindOfferNotificationBridge(
        impl: CompanionOfferNotifier,
    ): OfferNotificationBridge

    @Binds
    @Singleton
    abstract fun bindForegroundStateProvider(
        impl: AppForegroundTracker,
    ): ForegroundStateProvider
}
