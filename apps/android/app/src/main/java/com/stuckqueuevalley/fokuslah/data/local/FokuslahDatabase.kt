package com.stuckqueuevalley.fokuslah.data.local

import androidx.room.ColumnInfo
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.RoomDatabase

/** Queued blocked-app intercept awaiting WorkManager batch upload (FR-ENF-08, architecture/android.md §5). */
@Entity(tableName = "queued_intercepts")
data class InterceptEntity(
    @PrimaryKey
    val id: String,
    @ColumnInfo(name = "package_name")
    val packageName: String,
    @ColumnInfo(name = "occurred_at_epoch_ms")
    val occurredAtEpochMs: Long,
)

@Dao
interface InterceptDao {
    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insert(entity: InterceptEntity)

    @Query("SELECT * FROM queued_intercepts ORDER BY occurred_at_epoch_ms ASC LIMIT :limit")
    suspend fun oldestBatch(limit: Int = 50): List<InterceptEntity>

    @Query("DELETE FROM queued_intercepts WHERE id IN (:ids)")
    suspend fun deleteByIds(ids: List<String>)

    @Query("DELETE FROM queued_intercepts")
    suspend fun clearAll()
}

@Database(
    entities = [InterceptEntity::class],
    version = 1,
    exportSchema = false,
)
abstract class FokuslahDatabase : RoomDatabase() {
    abstract fun interceptDao(): InterceptDao
}
