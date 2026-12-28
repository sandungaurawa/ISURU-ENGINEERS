package lk.isuruengineers.workshop.data.network

import com.google.gson.annotations.SerializedName

data class LoginRequest(
    val username: String,
    val password: String,
)

data class ChangePasswordRequest(
    @SerializedName("currentPassword") val currentPassword: String,
    @SerializedName("newPassword") val newPassword: String,
    @SerializedName("confirmPassword") val confirmPassword: String,
)

data class LoginResponse(
    val success: Boolean,
    val user: ApiUser,
)

data class SessionResponse(
    val user: ApiUser?,
)

data class ApiUser(
    val id: String,
    val username: String,
    val role: String,
    @SerializedName(value = "full_name", alternate = ["fullName"])
    val fullName: String? = null,
    @SerializedName(value = "must_change_password", alternate = ["mustChangePassword"])
    val mustChangePassword: Boolean = false,
)

data class JobsResponse(
    val jobs: List<ApiJob>,
    @SerializedName("page_size")
    val pageSize: Int,
    val total: Int,
)

data class ApiJob(
    val id: String,
    @SerializedName("job_code")
    val jobCode: String,
    val title: String,
    @SerializedName("customer_name")
    val customerName: String,
    @SerializedName("job_type_name")
    val jobTypeName: String,
    val status: String,
    val description: String?,
    @SerializedName("start_date")
    val startDate: String?,
    @SerializedName("due_date")
    val dueDate: String?,
    @SerializedName("completed_at")
    val completedAt: String?,
    @SerializedName("estimated_amount")
    val estimatedAmount: Double,
    val notes: String?,
    @SerializedName("updated_at")
    val updatedAt: String,
)

data class LogoutResponse(
    val success: Boolean,
)

data class DashboardSummaryResponse(
    val activeCustomers: Int,
    val activeMaterials: Int,
    val openJobs: Int,
)

data class MaterialsResponse(
    val materials: List<ApiMaterial>,
)

data class CustomersResponse(
    val customers: List<ApiCustomer>,
)

data class ApiCustomer(
    val id: String,
    @SerializedName("customer_code")
    val customerCode: String?,
    val name: String,
    val phone: String?,
    val email: String?,
    val address: String?,
    @SerializedName("customer_type")
    val customerType: String,
    val notes: String?,
    @SerializedName("is_active")
    val isActive: Boolean,
    @SerializedName("updated_at")
    val updatedAt: String?,
)

data class CustomerWriteRequest(
    val id: String? = null,
    @SerializedName("customer_code")
    val customerCode: String,
    val name: String,
    val phone: String,
    val email: String,
    val address: String,
    @SerializedName("customer_type")
    val customerType: String,
    val notes: String,
)

data class CustomerStatusRequest(
    val id: String,
    @SerializedName("is_active")
    val isActive: Boolean,
)

data class CustomerMutationResponse(
    val message: String,
    val customer: ApiCustomer?,
)

data class SuppliersResponse(
    val suppliers: List<ApiSupplier>,
)

data class ApiSupplier(
    val id: String,
    @SerializedName("supplier_code")
    val supplierCode: String?,
    val name: String,
    @SerializedName("contact_person")
    val contactPerson: String?,
    val phone: String?,
    val email: String?,
    val address: String?,
    val notes: String?,
    @SerializedName("is_active")
    val isActive: Boolean,
)

data class SupplierWriteRequest(
    val id: String? = null,
    @SerializedName("supplier_code")
    val supplierCode: String,
    val name: String,
    @SerializedName("contact_person")
    val contactPerson: String,
    val phone: String,
    val email: String,
    val address: String,
    val notes: String,
)

data class SupplierStatusRequest(
    val id: String,
    @SerializedName("is_active")
    val isActive: Boolean,
)

data class SupplierMutationResponse(
    val message: String,
    val supplier: ApiSupplier?,
)

data class ApiMaterial(
    val id: String,
    val sku: String?,
    val name: String,
    val category: String?,
    @SerializedName("subcategory_name")
    val subcategoryName: String? = null,
    @SerializedName("subcategory_image_url")
    val subcategoryImageUrl: String? = null,
    @SerializedName("size_details")
    val sizeDetails: String? = null,
    @SerializedName("cost_price")
    val costPrice: Double? = null,
    @SerializedName("selling_price")
    val sellingPrice: Double? = null,
    val rack: String? = null,
    val unit: String?,
    @SerializedName("tracking_method")
    val trackingMethod: String,
    @SerializedName("reorder_level")
    val reorderLevel: Double,
    @SerializedName("current_stock")
    val currentStock: Double,
)
