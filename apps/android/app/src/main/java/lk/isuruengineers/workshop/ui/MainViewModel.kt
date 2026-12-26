package lk.isuruengineers.workshop.ui

import android.app.Application
import android.util.Log
import com.google.gson.JsonObject
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import lk.isuruengineers.workshop.BuildConfig
import lk.isuruengineers.workshop.WorkshopApplication
import lk.isuruengineers.workshop.data.local.CachedAccountEntity
import lk.isuruengineers.workshop.data.local.CachedCustomerEntity
import lk.isuruengineers.workshop.data.local.CachedSupplierEntity
import lk.isuruengineers.workshop.data.local.CachedDashboardEntity
import lk.isuruengineers.workshop.data.local.CachedJobEntity
import lk.isuruengineers.workshop.data.local.CachedMaterialEntity
import lk.isuruengineers.workshop.data.network.LocalNetworkAccess
import lk.isuruengineers.workshop.data.network.LoginRequest
import lk.isuruengineers.workshop.data.network.ChangePasswordRequest
import lk.isuruengineers.workshop.data.network.CustomerStatusRequest
import lk.isuruengineers.workshop.data.network.CustomerWriteRequest
import lk.isuruengineers.workshop.data.network.SupplierStatusRequest
import lk.isuruengineers.workshop.data.network.SupplierWriteRequest
import lk.isuruengineers.workshop.sync.SyncScheduler
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import okhttp3.HttpUrl.Companion.toHttpUrl
import org.json.JSONException
import org.json.JSONObject
import retrofit2.HttpException
import java.io.IOException

data class AppUiState(
    val account: CachedAccountEntity? = null,
    val dashboard: CachedDashboardEntity? = null,
    val jobs: List<CachedJobEntity> = emptyList(),
    val materials: List<CachedMaterialEntity> = emptyList(),
    val customers: List<CachedCustomerEntity> = emptyList(),
    val suppliers: List<CachedSupplierEntity> = emptyList(),
    val loading: Boolean = true,
    val refreshing: Boolean = false,
    val dashboardLoading: Boolean = false,
    val materialsLoading: Boolean = false,
    val customersLoading: Boolean = false,
    val customersSaving: Boolean = false,
    val customersOffline: Boolean = true,
    val customersError: String? = null,
    val customersMessage: String? = null,
    val suppliersLoading: Boolean = false,
    val suppliersSaving: Boolean = false,
    val suppliersOffline: Boolean = true,
    val suppliersError: String? = null,
    val suppliersMessage: String? = null,
    val moduleTitle: String? = null,
    val moduleJson: JsonObject? = null,
    val moduleLoading: Boolean = false,
    val moduleError: String? = null,
    val offline: Boolean = false,
    val error: String? = null,
    val lastSync: Long? = null,
)

class MainViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application as WorkshopApplication
    private val graph = app.graph
    private val state = MutableStateFlow(AppUiState())
    val uiState = state.asStateFlow()

    init {
        viewModelScope.launch {
            graph.repository.jobs.collect { jobs ->
                state.update { it.copy(jobs = jobs) }
            }
        }
        viewModelScope.launch {
            graph.repository.materials.collect { materials ->
                state.update { it.copy(materials = materials) }
            }
        }
        viewModelScope.launch {
            graph.repository.customers.collect { customers ->
                state.update { it.copy(customers = customers) }
            }
        }
        viewModelScope.launch {
            graph.repository.suppliers.collect { suppliers ->
                state.update { it.copy(suppliers = suppliers) }
            }
        }
        viewModelScope.launch { restoreCachedSession() }
    }

    fun login(username: String, password: String) {
        viewModelScope.launch {
            state.update { it.copy(loading = true, error = null) }
            try {
                val response = graph.api.login(LoginRequest(username.trim(), password))
                graph.repository.saveAccount(response.user)
                val account = graph.repository.cachedAccount()
                state.update { it.copy(account = account, loading = false, offline = false) }
                if (response.user.mustChangePassword) {
                    state.update {
                        it.copy(error = "Change your password in the web app before using the Android app.")
                    }
                    return@launch
                }
                SyncScheduler.schedule(app)
                refreshJobs()
                refreshDashboard()
                refreshCustomers()
                refreshSuppliers()
            } catch (error: IOException) {
                Log.e(TAG, "Workshop login request failed.", error)
                val detail = error.localizedMessage?.takeIf(String::isNotBlank)
                state.update {
                    it.copy(
                        loading = false,
                        error = detail?.let { message -> "Connection failed: $message" }
                            ?: "Cannot reach the workshop server. Check your connection.",
                    )
                }
            } catch (error: HttpException) {
                state.update { it.copy(loading = false, error = responseError(error)) }
            }
        }
    }

    fun changePassword(currentPassword: String, newPassword: String, confirmPassword: String) {
        viewModelScope.launch {
            if (newPassword.length !in 8..128) {
                state.update { it.copy(error = "New password must contain 8 to 128 characters.") }
                return@launch
            }
            if (newPassword != confirmPassword) {
                state.update { it.copy(error = "New passwords do not match.") }
                return@launch
            }
            if (newPassword == currentPassword) {
                state.update { it.copy(error = "New password must be different from current password.") }
                return@launch
            }
            state.update { it.copy(loading = true, error = null) }
            try {
                graph.api.changePassword(
                    apiOrigin(),
                    ChangePasswordRequest(currentPassword, newPassword, confirmPassword),
                )
                val user = graph.api.currentUser().user ?: error("Your session expired. Please sign in again.")
                graph.repository.saveAccount(user)
                state.update { it.copy(account = graph.repository.cachedAccount(), loading = false, error = null) }
            } catch (error: IOException) {
                state.update { it.copy(loading = false, error = "Cannot reach the workshop server. Check your connection.") }
            } catch (error: HttpException) {
                if (error.code() == 401) expireSession()
                else state.update { it.copy(loading = false, error = responseError(error)) }
            } catch (error: IllegalStateException) {
                state.update { it.copy(loading = false, error = error.message) }
            }
        }
    }

    fun refreshJobs() {
        viewModelScope.launch {
            state.update { it.copy(refreshing = true, error = null) }
            try {
                graph.repository.refreshJobs()
                val lastSync = graph.repository.lastSuccessfulSync()
                state.update { it.copy(refreshing = false, offline = false, lastSync = lastSync) }
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        refreshing = false,
                        offline = true,
                        error = if (it.jobs.isEmpty()) {
                            "Offline and no jobs have been cached yet."
                        } else {
                            "Offline mode: showing saved jobs."
                        },
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) {
                    expireSession()
                } else {
                    state.update {
                        it.copy(
                            refreshing = false,
                            error = responseError(error),
                        )
                    }
                }
            }
        }
    }

    fun refreshDashboard() {
        viewModelScope.launch {
            state.update { it.copy(dashboardLoading = true, error = null) }
            try {
                val dashboard = graph.repository.refreshDashboard()
                state.update {
                    it.copy(
                        dashboard = dashboard,
                        dashboardLoading = false,
                        offline = false,
                    )
                }
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        dashboardLoading = false,
                        offline = true,
                        error = "Offline mode: showing the last saved dashboard summary.",
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) {
                    expireSession()
                } else {
                    state.update {
                        it.copy(
                            dashboardLoading = false,
                            error = responseError(error),
                        )
                    }
                }
            }
        }
    }

    fun refreshMaterials() {
        viewModelScope.launch {
            state.update { it.copy(materialsLoading = true, error = null) }
            try {
                graph.repository.refreshMaterials()
                state.update {
                    it.copy(
                        materialsLoading = false,
                        offline = false,
                    )
                }
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        materialsLoading = false,
                        offline = true,
                        error = if (it.materials.isEmpty()) {
                            "Offline and no materials have been cached yet."
                        } else {
                            "Offline mode: showing saved materials."
                        },
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) {
                    expireSession()
                } else {
                    state.update {
                        it.copy(
                            materialsLoading = false,
                            error = responseError(error),
                        )
                    }
                }
            }
        }
    }

    fun refreshCustomers() {
        viewModelScope.launch {
            state.update {
                it.copy(customersLoading = true, customersError = null, customersMessage = null)
            }
            try {
                graph.repository.refreshCustomers()
                state.update {
                    it.copy(customersLoading = false, customersOffline = false)
                }
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        customersLoading = false,
                        customersOffline = true,
                        customersError = if (it.customers.isEmpty()) {
                            "Offline and no customers have been cached yet."
                        } else {
                            "Offline mode: showing saved customers. Changes are disabled."
                        },
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) {
                    expireSession()
                } else {
                    state.update {
                        it.copy(
                            customersLoading = false,
                            customersOffline = error.code() >= 500,
                            customersError = responseError(error),
                        )
                    }
                }
            }
        }
    }

    fun saveCustomer(
        id: String?,
        customerCode: String,
        name: String,
        phone: String,
        email: String,
        address: String,
        customerType: String,
        notes: String,
        onSuccess: () -> Unit,
    ) {
        viewModelScope.launch {
            state.update {
                it.copy(customersSaving = true, customersError = null, customersMessage = null)
            }
            try {
                val request = CustomerWriteRequest(
                    id = id,
                    customerCode = customerCode.trim(),
                    name = name.trim(),
                    phone = phone.trim(),
                    email = email.trim(),
                    address = address.trim(),
                    customerType = customerType,
                    notes = notes.trim(),
                )
                val origin = apiOrigin()
                val result = if (id == null) {
                    graph.api.createCustomer(origin, request)
                } else {
                    graph.api.updateCustomer(origin, request)
                }
                val customer = result.customer
                    ?: error("Customer save response did not include the saved customer.")
                graph.repository.saveCustomer(customer)
                state.update {
                    it.copy(
                        customersSaving = false,
                        customersOffline = false,
                        customersMessage = if (id == null) {
                            "Customer added successfully."
                        } else {
                            "Customer updated successfully."
                        },
                    )
                }
                onSuccess()
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        customersSaving = false,
                        customersOffline = true,
                        customersError = "Could not save customer while offline. No changes were saved.",
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) {
                    expireSession()
                } else {
                    state.update {
                        it.copy(
                            customersSaving = false,
                            customersOffline = error.code() >= 500,
                            customersError = responseError(error),
                        )
                    }
                }
            } catch (error: IllegalStateException) {
                state.update {
                    it.copy(customersSaving = false, customersError = error.message)
                }
            }
        }
    }

    fun setCustomerActive(customer: CachedCustomerEntity, isActive: Boolean) {
        viewModelScope.launch {
            state.update {
                it.copy(customersSaving = true, customersError = null, customersMessage = null)
            }
            try {
                val result = graph.api.updateCustomerStatus(
                    apiOrigin(),
                    CustomerStatusRequest(customer.id, isActive),
                )
                val updatedCustomer = result.customer
                    ?: error("Customer status response did not include the updated customer.")
                graph.repository.saveCustomer(updatedCustomer)
                state.update {
                    it.copy(
                        customersSaving = false,
                        customersOffline = false,
                        customersMessage = if (isActive) {
                            "Customer activated."
                        } else {
                            "Customer deactivated."
                        },
                    )
                }
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        customersSaving = false,
                        customersOffline = true,
                        customersError = "Could not update customer while offline. No changes were saved.",
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) {
                    expireSession()
                } else {
                    state.update {
                        it.copy(
                            customersSaving = false,
                            customersOffline = error.code() >= 500,
                            customersError = responseError(error),
                        )
                    }
                }
            } catch (error: IllegalStateException) {
                state.update {
                    it.copy(customersSaving = false, customersError = error.message)
                }
            }
        }
    }

    fun refreshSuppliers() {
        viewModelScope.launch {
            state.update {
                it.copy(suppliersLoading = true, suppliersError = null, suppliersMessage = null)
            }
            try {
                graph.repository.refreshSuppliers()
                state.update {
                    it.copy(suppliersLoading = false, suppliersOffline = false)
                }
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        suppliersLoading = false,
                        suppliersOffline = true,
                        suppliersError = if (it.suppliers.isEmpty()) {
                            "Offline and no suppliers have been cached yet."
                        } else {
                            "Offline mode: showing saved suppliers. Changes are disabled."
                        },
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) expireSession()
                else state.update {
                    it.copy(
                        suppliersLoading = false,
                        suppliersOffline = error.code() >= 500,
                        suppliersError = responseError(error),
                    )
                }
            }
        }
    }

    fun saveSupplier(
        id: String?,
        supplierCode: String,
        name: String,
        contactPerson: String,
        phone: String,
        email: String,
        address: String,
        notes: String,
        onSuccess: () -> Unit,
    ) {
        viewModelScope.launch {
            state.update {
                it.copy(suppliersSaving = true, suppliersError = null, suppliersMessage = null)
            }
            try {
                val request = SupplierWriteRequest(
                    id = id,
                    supplierCode = supplierCode.trim(),
                    name = name.trim(),
                    contactPerson = contactPerson.trim(),
                    phone = phone.trim(),
                    email = email.trim(),
                    address = address.trim(),
                    notes = notes.trim(),
                )
                val origin = apiOrigin()
                val result = if (id == null) {
                    graph.api.createSupplier(origin, request)
                } else {
                    graph.api.updateSupplier(origin, request)
                }
                val supplier = result.supplier
                    ?: error("Supplier save response did not include the saved supplier.")
                graph.repository.saveSupplier(supplier)
                state.update {
                    it.copy(
                        suppliersSaving = false,
                        suppliersOffline = false,
                        suppliersMessage = if (id == null) {
                            "Supplier created successfully."
                        } else {
                            "Supplier updated successfully."
                        },
                    )
                }
                onSuccess()
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        suppliersSaving = false,
                        suppliersOffline = true,
                        suppliersError = "Could not save supplier while offline. No changes were saved.",
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) expireSession()
                else state.update {
                    it.copy(
                        suppliersSaving = false,
                        suppliersOffline = error.code() >= 500,
                        suppliersError = responseError(error),
                    )
                }
            } catch (error: IllegalStateException) {
                state.update {
                    it.copy(suppliersSaving = false, suppliersError = error.message)
                }
            }
        }
    }

    fun setSupplierActive(supplier: CachedSupplierEntity, isActive: Boolean) {
        viewModelScope.launch {
            state.update {
                it.copy(suppliersSaving = true, suppliersError = null, suppliersMessage = null)
            }
            try {
                val result = graph.api.updateSupplierStatus(
                    apiOrigin(),
                    SupplierStatusRequest(supplier.id, isActive),
                )
                val updatedSupplier = result.supplier
                    ?: error("Supplier status response did not include the updated supplier.")
                graph.repository.saveSupplier(updatedSupplier)
                state.update {
                    it.copy(
                        suppliersSaving = false,
                        suppliersOffline = false,
                        suppliersMessage = if (isActive) {
                            "Supplier activated."
                        } else {
                            "Supplier deactivated."
                        },
                    )
                }
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        suppliersSaving = false,
                        suppliersOffline = true,
                        suppliersError = "Could not update supplier while offline. No changes were saved.",
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) expireSession()
                else state.update {
                    it.copy(
                        suppliersSaving = false,
                        suppliersOffline = error.code() >= 500,
                        suppliersError = responseError(error),
                    )
                }
            } catch (error: IllegalStateException) {
                state.update {
                    it.copy(suppliersSaving = false, suppliersError = error.message)
                }
            }
        }
    }

    fun openModule(title: String, apiPath: String) {
        viewModelScope.launch {
            state.update {
                it.copy(
                    moduleTitle = title,
                    moduleLoading = true,
                    moduleError = null,
                    moduleJson = null,
                )
            }
            try {
                val result = graph.api.module(apiPath)
                state.update {
                    it.copy(moduleLoading = false, moduleJson = result)
                }
            } catch (error: IOException) {
                state.update {
                    it.copy(
                        moduleLoading = false,
                        moduleError = "Offline: ${title} data is not available yet.",
                    )
                }
            } catch (error: HttpException) {
                if (error.code() == 401) expireSession()
                else state.update {
                    it.copy(
                        moduleLoading = false,
                        moduleError = responseError(error),
                    )
                }
            }
        }
    }

    fun logout() {
        viewModelScope.launch {
            state.update { it.copy(loading = true, error = null) }
            try {
                val origin = BuildConfig.API_BASE_URL.toHttpUrl().newBuilder()
                    .encodedPath("/")
                    .build()
                    .toString()
                    .removeSuffix("/")
                graph.api.logout(origin)
                graph.cookieJar.clear()
                graph.repository.clearPrivateData()
                SyncScheduler.cancel(app)
                state.value = AppUiState(loading = false)
            } catch (error: IOException) {
                state.update {
                    it.copy(loading = false, error = "Could not log out while offline. Please try again when connected.")
                }
            } catch (error: HttpException) {
                state.update { it.copy(loading = false, error = responseError(error)) }
            }
        }
    }

    private suspend fun restoreCachedSession() {
        val account = graph.repository.cachedAccount()
        if (account == null) {
            state.update { it.copy(loading = false) }
            return
        }

        state.update {
            it.copy(
                account = account,
                dashboard = graph.repository.cachedDashboard(),
                loading = false,
                lastSync = graph.repository.lastSuccessfulSync(),
            )
        }
        if (account.mustChangePassword) return
        if (!LocalNetworkAccess.isGranted(app)) {
            state.update {
                it.copy(
                    offline = true,
                    error = "Allow local network access in Android settings to sync workshop data.",
                )
            }
            return
        }

        SyncScheduler.schedule(app)
        try {
            val currentUser = graph.api.currentUser().user
            if (currentUser == null) {
                expireSession()
                return
            }
            graph.repository.saveAccount(currentUser)
            state.update { it.copy(account = graph.repository.cachedAccount()) }
            refreshJobs()
            refreshDashboard()
            refreshCustomers()
            refreshSuppliers()
        } catch (error: IOException) {
            state.update {
                it.copy(offline = true, error = "Offline mode: showing saved jobs.")
            }
        } catch (error: HttpException) {
            state.update {
                it.copy(
                    offline = true,
                    error = if (error.code() >= 500) {
                        "Workshop server is unavailable. Showing saved jobs."
                    } else {
                        responseError(error)
                    },
                )
            }
        }
    }

    private suspend fun expireSession() {
        graph.cookieJar.clear()
        graph.repository.clearPrivateData()
        SyncScheduler.cancel(app)
        state.value = AppUiState(
            loading = false,
            error = "Your session has expired. Please sign in again.",
        )
    }

    private fun responseError(error: HttpException): String {
        val body = error.response()?.errorBody()?.string()
        if (body != null) {
            try {
                JSONObject(body).optString("error").takeIf(String::isNotBlank)?.let { return it }
            } catch (_: JSONException) {
                return "Request failed with HTTP ${error.code()}."
            }
        }
        return "Request failed with HTTP ${error.code()}."
    }

    private fun apiOrigin(): String = BuildConfig.API_BASE_URL.toHttpUrl()
        .newBuilder()
        .encodedPath("/")
        .build()
        .toString()
        .removeSuffix("/")

    private companion object {
        const val TAG = "MainViewModel"
    }
}
