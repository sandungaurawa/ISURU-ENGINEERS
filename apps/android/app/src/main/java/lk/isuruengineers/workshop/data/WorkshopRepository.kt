package lk.isuruengineers.workshop.data

import androidx.room.withTransaction
import lk.isuruengineers.workshop.data.local.CachedAccountEntity
import lk.isuruengineers.workshop.data.local.CachedCustomerEntity
import lk.isuruengineers.workshop.data.local.CachedSupplierEntity
import lk.isuruengineers.workshop.data.local.CachedDashboardEntity
import lk.isuruengineers.workshop.data.local.CachedJobEntity
import lk.isuruengineers.workshop.data.local.CachedMaterialEntity
import lk.isuruengineers.workshop.data.local.SyncMetadataEntity
import lk.isuruengineers.workshop.data.local.WorkshopDatabase
import lk.isuruengineers.workshop.data.network.ApiMaterial
import lk.isuruengineers.workshop.data.network.ApiCustomer
import lk.isuruengineers.workshop.data.network.ApiSupplier
import lk.isuruengineers.workshop.data.network.ApiJob
import lk.isuruengineers.workshop.data.network.ApiUser
import lk.isuruengineers.workshop.data.network.DashboardSummaryResponse
import lk.isuruengineers.workshop.data.network.WorkshopApi
import kotlinx.coroutines.flow.Flow

class WorkshopRepository(
    private val api: WorkshopApi,
    private val database: WorkshopDatabase,
) {
    val jobs: Flow<List<CachedJobEntity>> = database.jobDao().observeAll()
    val materials: Flow<List<CachedMaterialEntity>> = database.materialDao().observeAll()
    val customers: Flow<List<CachedCustomerEntity>> = database.customerDao().observeAll()
    val suppliers: Flow<List<CachedSupplierEntity>> = database.supplierDao().observeAll()

    suspend fun cachedAccount(): CachedAccountEntity? = database.accountDao().get()

    suspend fun cachedDashboard(): CachedDashboardEntity? = database.dashboardDao().get()

    suspend fun saveAccount(user: ApiUser) {
        database.accountDao().save(user.toEntity())
    }

    suspend fun refreshJobs() {
        val response = api.jobs(page = 1)
        val jobs = response.jobs.map { it.toEntity() }

        database.withTransaction {
            if (jobs.isNotEmpty()) {
                database.jobDao().upsertAll(jobs)
                database.jobDao().deleteMissing(jobs.map(CachedJobEntity::id))
            } else {
                database.jobDao().deleteAll()
            }
            database.syncMetadataDao().save(SyncMetadataEntity(lastSuccessfulSync = System.currentTimeMillis()))
        }
    }

    suspend fun lastSuccessfulSync(): Long? =
        database.syncMetadataDao().get()?.lastSuccessfulSync

    suspend fun refreshDashboard(): CachedDashboardEntity {
        val summary = api.dashboard()
        val cachedSummary = summary.toEntity()
        database.dashboardDao().save(cachedSummary)
        return cachedSummary
    }

    suspend fun refreshMaterials() {
        val response = api.inventory()
        val materials = response.materials.map { it.toEntity() }

        database.withTransaction {
            if (materials.isNotEmpty()) {
                database.materialDao().upsertAll(materials)
                database.materialDao().deleteMissing(materials.map(CachedMaterialEntity::id))
            } else {
                database.materialDao().deleteAll()
            }
        }
    }

    suspend fun refreshCustomers() {
        val role = cachedAccount()?.role?.lowercase()
        val response = api.customers(includeInactive = role == "admin" || role == "manager")
        val customers = response.customers.map { it.toEntity() }

        database.withTransaction {
            if (customers.isNotEmpty()) {
                database.customerDao().upsertAll(customers)
                database.customerDao().deleteMissing(customers.map(CachedCustomerEntity::id))
            } else {
                database.customerDao().deleteAll()
            }
        }
    }

    suspend fun saveCustomer(customer: ApiCustomer) {
        database.customerDao().upsert(customer.toEntity())
    }

    suspend fun refreshSuppliers() {
        val role = cachedAccount()?.role?.lowercase()
        val response = api.suppliers(includeInactive = role == "admin" || role == "manager")
        val suppliers = response.suppliers.map { it.toEntity() }

        database.withTransaction {
            if (suppliers.isNotEmpty()) {
                database.supplierDao().upsertAll(suppliers)
                database.supplierDao().deleteMissing(suppliers.map(CachedSupplierEntity::id))
            } else {
                database.supplierDao().deleteAll()
            }
        }
    }

    suspend fun saveSupplier(supplier: ApiSupplier) {
        database.supplierDao().upsert(supplier.toEntity())
    }

    suspend fun clearPrivateData() {
        database.withTransaction {
            database.jobDao().deleteAll()
            database.materialDao().deleteAll()
            database.customerDao().deleteAll()
            database.supplierDao().deleteAll()
            database.accountDao().clear()
            database.dashboardDao().clear()
            database.syncMetadataDao().clear()
        }
    }

    private fun ApiUser.toEntity() = CachedAccountEntity(
        id = id,
        username = username,
        fullName = fullName?.takeIf(String::isNotBlank) ?: username,
        role = role,
        mustChangePassword = mustChangePassword,
    )

    private fun ApiJob.toEntity() = CachedJobEntity(
        id = id,
        jobCode = jobCode,
        title = title,
        customerName = customerName,
        jobTypeName = jobTypeName,
        status = status,
        description = description,
        startDate = startDate,
        dueDate = dueDate,
        completedAt = completedAt,
        estimatedAmount = estimatedAmount,
        notes = notes,
        updatedAt = updatedAt,
    )

    private fun ApiMaterial.toEntity() = CachedMaterialEntity(
        id = id,
        sku = sku,
        name = name,
        category = category,
        subcategoryName = subcategoryName,
        subcategoryImageUrl = subcategoryImageUrl,
        sizeDetails = sizeDetails,
        costPrice = costPrice,
        sellingPrice = sellingPrice,
        rack = rack,
        unit = unit,
        trackingMethod = trackingMethod,
        reorderLevel = reorderLevel,
        currentStock = currentStock,
    )

    private fun ApiCustomer.toEntity() = CachedCustomerEntity(
        id = id,
        customerCode = customerCode,
        name = name,
        phone = phone,
        email = email,
        address = address,
        customerType = customerType,
        notes = notes,
        isActive = isActive,
        updatedAt = updatedAt,
    )

    private fun ApiSupplier.toEntity() = CachedSupplierEntity(
        id = id,
        supplierCode = supplierCode,
        name = name,
        contactPerson = contactPerson,
        phone = phone,
        email = email,
        address = address,
        notes = notes,
        isActive = isActive,
    )

    private fun DashboardSummaryResponse.toEntity() = CachedDashboardEntity(
        activeCustomers = activeCustomers,
        activeMaterials = activeMaterials,
        openJobs = openJobs,
    )
}
