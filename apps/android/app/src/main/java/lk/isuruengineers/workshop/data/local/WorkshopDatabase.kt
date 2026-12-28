package lk.isuruengineers.workshop.data.local

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.Upsert
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "cached_jobs")
data class CachedJobEntity(
    @PrimaryKey val id: String,
    val jobCode: String,
    val title: String,
    val customerName: String,
    val jobTypeName: String,
    val status: String,
    val description: String?,
    val startDate: String?,
    val dueDate: String?,
    val completedAt: String?,
    val estimatedAmount: Double?,
    val notes: String?,
    val updatedAt: String,
)

@Entity(tableName = "cached_account")
data class CachedAccountEntity(
    @PrimaryKey val id: String,
    val username: String,
    val fullName: String,
    val role: String,
    val mustChangePassword: Boolean,
)

@Entity(tableName = "sync_metadata")
data class SyncMetadataEntity(
    @PrimaryKey val id: Int = 1,
    val lastSuccessfulSync: Long,
)

@Entity(tableName = "cached_materials")
data class CachedMaterialEntity(
    @PrimaryKey val id: String,
    val sku: String?,
    val name: String,
    val category: String?,
    val subcategoryName: String?,
    val subcategoryImageUrl: String?,
    val sizeDetails: String?,
    val costPrice: Double?,
    val sellingPrice: Double?,
    val rack: String?,
    val unit: String?,
    val trackingMethod: String,
    val reorderLevel: Double,
    val currentStock: Double,
)

@Entity(tableName = "cached_dashboard")
data class CachedDashboardEntity(
    @PrimaryKey val id: Int = 1,
    val activeCustomers: Int,
    val activeMaterials: Int,
    val openJobs: Int,
)

@Entity(tableName = "cached_customers")
data class CachedCustomerEntity(
    @PrimaryKey val id: String,
    val customerCode: String?,
    val name: String,
    val phone: String?,
    val email: String?,
    val address: String?,
    val customerType: String,
    val notes: String?,
    val isActive: Boolean,
    val updatedAt: String?,
)

@Entity(tableName = "cached_suppliers")
data class CachedSupplierEntity(
    @PrimaryKey val id: String,
    val supplierCode: String?,
    val name: String,
    val contactPerson: String?,
    val phone: String?,
    val email: String?,
    val address: String?,
    val notes: String?,
    val isActive: Boolean,
)

@Dao
interface JobDao {
    @Query("SELECT * FROM cached_jobs ORDER BY updatedAt DESC")
    fun observeAll(): Flow<List<CachedJobEntity>>

    @Upsert
    suspend fun upsertAll(jobs: List<CachedJobEntity>)

    @Query("DELETE FROM cached_jobs WHERE id NOT IN (:ids)")
    suspend fun deleteMissing(ids: List<String>)

    @Query("DELETE FROM cached_jobs")
    suspend fun deleteAll()
}

@Dao
interface MaterialDao {
    @Query("SELECT * FROM cached_materials ORDER BY name COLLATE NOCASE")
    fun observeAll(): Flow<List<CachedMaterialEntity>>

    @Upsert
    suspend fun upsertAll(materials: List<CachedMaterialEntity>)

    @Query("DELETE FROM cached_materials WHERE id NOT IN (:ids)")
    suspend fun deleteMissing(ids: List<String>)

    @Query("DELETE FROM cached_materials")
    suspend fun deleteAll()
}

@Dao
interface CustomerDao {
    @Query("SELECT * FROM cached_customers ORDER BY name COLLATE NOCASE")
    fun observeAll(): Flow<List<CachedCustomerEntity>>

    @Upsert
    suspend fun upsertAll(customers: List<CachedCustomerEntity>)

    @Upsert
    suspend fun upsert(customer: CachedCustomerEntity)

    @Query("DELETE FROM cached_customers WHERE id NOT IN (:ids)")
    suspend fun deleteMissing(ids: List<String>)

    @Query("DELETE FROM cached_customers")
    suspend fun deleteAll()
}

@Dao
interface SupplierDao {
    @Query("SELECT * FROM cached_suppliers ORDER BY name COLLATE NOCASE")
    fun observeAll(): Flow<List<CachedSupplierEntity>>

    @Upsert
    suspend fun upsertAll(suppliers: List<CachedSupplierEntity>)

    @Upsert
    suspend fun upsert(supplier: CachedSupplierEntity)

    @Query("DELETE FROM cached_suppliers WHERE id NOT IN (:ids)")
    suspend fun deleteMissing(ids: List<String>)

    @Query("DELETE FROM cached_suppliers")
    suspend fun deleteAll()
}

@Dao
interface AccountDao {
    @Query("SELECT * FROM cached_account LIMIT 1")
    suspend fun get(): CachedAccountEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun save(account: CachedAccountEntity)

    @Query("DELETE FROM cached_account")
    suspend fun clear()
}

@Dao
interface SyncMetadataDao {
    @Query("SELECT * FROM sync_metadata WHERE id = 1")
    suspend fun get(): SyncMetadataEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun save(metadata: SyncMetadataEntity)

    @Query("DELETE FROM sync_metadata")
    suspend fun clear()
}

@Dao
interface DashboardDao {
    @Query("SELECT * FROM cached_dashboard WHERE id = 1")
    suspend fun get(): CachedDashboardEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun save(summary: CachedDashboardEntity)

    @Query("DELETE FROM cached_dashboard")
    suspend fun clear()
}

@Database(
    entities = [
        CachedJobEntity::class,
        CachedAccountEntity::class,
        SyncMetadataEntity::class,
        CachedMaterialEntity::class,
        CachedDashboardEntity::class,
        CachedCustomerEntity::class,
        CachedSupplierEntity::class,
    ],
    version = 9,
    exportSchema = true,
)
abstract class WorkshopDatabase : RoomDatabase() {
    abstract fun jobDao(): JobDao
    abstract fun materialDao(): MaterialDao
    abstract fun customerDao(): CustomerDao
    abstract fun supplierDao(): SupplierDao
    abstract fun accountDao(): AccountDao
    abstract fun dashboardDao(): DashboardDao
    abstract fun syncMetadataDao(): SyncMetadataDao

    companion object {
        private val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS `cached_materials` " +
                        "(`id` TEXT NOT NULL, `sku` TEXT, `name` TEXT NOT NULL, `category` TEXT, " +
                        "`unit` TEXT, `trackingMethod` TEXT NOT NULL, `reorderLevel` REAL NOT NULL, " +
                        "`currentStock` REAL NOT NULL, PRIMARY KEY(`id`))",
                )
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS `cached_dashboard` " +
                        "(`id` INTEGER NOT NULL, `activeCustomers` INTEGER NOT NULL, " +
                        "`activeMaterials` INTEGER NOT NULL, `openJobs` INTEGER NOT NULL, PRIMARY KEY(`id`))",
                )
            }
        }

        private val MIGRATION_2_3 = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `cached_jobs` ADD COLUMN `description` TEXT")
                db.execSQL("ALTER TABLE `cached_jobs` ADD COLUMN `startDate` TEXT")
                db.execSQL("ALTER TABLE `cached_jobs` ADD COLUMN `completedAt` TEXT")
                db.execSQL("ALTER TABLE `cached_jobs` ADD COLUMN `estimatedAmount` REAL")
                db.execSQL("ALTER TABLE `cached_jobs` ADD COLUMN `notes` TEXT")
            }
        }

        private val MIGRATION_3_4 = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS `cached_customers` " +
                        "(`id` TEXT NOT NULL, `customerCode` TEXT, `name` TEXT NOT NULL, " +
                        "`phone` TEXT, `email` TEXT, `address` TEXT, `customerType` TEXT NOT NULL, " +
                        "`notes` TEXT, `isActive` INTEGER NOT NULL, `updatedAt` TEXT, PRIMARY KEY(`id`))",
                )
            }
        }

        private val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "CREATE TABLE IF NOT EXISTS `cached_suppliers` " +
                        "(`id` TEXT NOT NULL, `supplierCode` TEXT, `name` TEXT NOT NULL, " +
                        "`contactPerson` TEXT, `phone` TEXT, `email` TEXT, `address` TEXT, " +
                        "`notes` TEXT, `isActive` INTEGER NOT NULL, PRIMARY KEY(`id`))",
                )
            }
        }

        private val MIGRATION_5_6 = object : Migration(5, 6) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `cached_materials` ADD COLUMN `subcategoryName` TEXT")
                db.execSQL("ALTER TABLE `cached_materials` ADD COLUMN `subcategoryImageUrl` TEXT")
            }
        }

        private val MIGRATION_6_7 = object : Migration(6, 7) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `cached_materials` ADD COLUMN `sizeDetails` TEXT")
            }
        }

        private val MIGRATION_7_8 = object : Migration(7, 8) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `cached_materials` ADD COLUMN `costPrice` REAL")
                db.execSQL("ALTER TABLE `cached_materials` ADD COLUMN `sellingPrice` REAL")
            }
        }

        private val MIGRATION_8_9 = object : Migration(8, 9) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE `cached_materials` ADD COLUMN `rack` TEXT")
            }
        }

        fun create(context: Context): WorkshopDatabase =
            Room.databaseBuilder(context, WorkshopDatabase::class.java, "isuru-workshop.db")
                .addMigrations(
                    MIGRATION_1_2,
                    MIGRATION_2_3,
                    MIGRATION_3_4,
                    MIGRATION_4_5,
                    MIGRATION_5_6,
                    MIGRATION_6_7,
                    MIGRATION_7_8,
                    MIGRATION_8_9,
                )
                .build()
    }
}
