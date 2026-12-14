package lk.isuruengineers.workshop

import android.app.Application
import lk.isuruengineers.workshop.data.WorkshopRepository
import lk.isuruengineers.workshop.data.local.WorkshopDatabase
import lk.isuruengineers.workshop.data.network.PersistentSessionCookieJar
import lk.isuruengineers.workshop.data.network.WorkshopApi
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory

class WorkshopApplication : Application() {
    lateinit var graph: AppGraph
        private set

    override fun onCreate() {
        super.onCreate()
        val cookieJar = PersistentSessionCookieJar(this)
        val httpClient = OkHttpClient.Builder()
            .cookieJar(cookieJar)
            .build()
        val api = Retrofit.Builder()
            .baseUrl(BuildConfig.API_BASE_URL)
            .client(httpClient)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(WorkshopApi::class.java)
        val database = WorkshopDatabase.create(this)
        graph = AppGraph(api, database, cookieJar, WorkshopRepository(api, database))
    }
}

data class AppGraph(
    val api: WorkshopApi,
    val database: WorkshopDatabase,
    val cookieJar: PersistentSessionCookieJar,
    val repository: WorkshopRepository,
)
