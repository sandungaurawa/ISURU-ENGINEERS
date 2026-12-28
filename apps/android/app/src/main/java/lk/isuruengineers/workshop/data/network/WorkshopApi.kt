package lk.isuruengineers.workshop.data.network

import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Query
import retrofit2.http.Url
import com.google.gson.JsonObject

interface WorkshopApi {
    @GET
    suspend fun module(@Url url: String): JsonObject

    @POST("api/auth/login")
    suspend fun login(@Body request: LoginRequest): LoginResponse

    @POST("api/auth/change-password")
    suspend fun changePassword(
        @Header("Origin") origin: String,
        @Body request: ChangePasswordRequest,
    ): JsonObject

    @GET("api/auth/me")
    suspend fun currentUser(): SessionResponse

    @POST("api/auth/logout")
    suspend fun logout(@Header("Origin") origin: String): LogoutResponse

    @GET("api/jobs")
    suspend fun jobs(@Query("page") page: Int = 1): JobsResponse

    @GET("api/dashboard")
    suspend fun dashboard(): DashboardSummaryResponse

    @GET("api/inventory?racks=true")
    suspend fun inventory(): MaterialsResponse

    @GET("api/customers")
    suspend fun customers(
        @Query("include_inactive") includeInactive: Boolean = false,
    ): CustomersResponse

    @POST("api/customers")
    suspend fun createCustomer(
        @Header("Origin") origin: String,
        @Body request: CustomerWriteRequest,
    ): CustomerMutationResponse

    @PATCH("api/customers")
    suspend fun updateCustomer(
        @Header("Origin") origin: String,
        @Body request: CustomerWriteRequest,
    ): CustomerMutationResponse

    @PATCH("api/customers")
    suspend fun updateCustomerStatus(
        @Header("Origin") origin: String,
        @Body request: CustomerStatusRequest,
    ): CustomerMutationResponse

    @GET("api/suppliers")
    suspend fun suppliers(
        @Query("include_inactive") includeInactive: Boolean = false,
    ): SuppliersResponse

    @POST("api/suppliers")
    suspend fun createSupplier(
        @Header("Origin") origin: String,
        @Body request: SupplierWriteRequest,
    ): SupplierMutationResponse

    @PATCH("api/suppliers")
    suspend fun updateSupplier(
        @Header("Origin") origin: String,
        @Body request: SupplierWriteRequest,
    ): SupplierMutationResponse

    @PATCH("api/suppliers")
    suspend fun updateSupplierStatus(
        @Header("Origin") origin: String,
        @Body request: SupplierStatusRequest,
    ): SupplierMutationResponse
}
