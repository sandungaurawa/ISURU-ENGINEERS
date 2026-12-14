package lk.isuruengineers.workshop.sync

import android.content.Context
import android.util.Log
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import lk.isuruengineers.workshop.WorkshopApplication
import lk.isuruengineers.workshop.data.network.LocalNetworkAccess
import retrofit2.HttpException
import java.io.IOException

class JobsSyncWorker(
    context: Context,
    workerParameters: WorkerParameters,
) : CoroutineWorker(context, workerParameters) {
    override suspend fun doWork(): Result {
        val repository = (applicationContext as WorkshopApplication).graph.repository
        if (!LocalNetworkAccess.isGranted(applicationContext)) {
            Log.w(TAG, "Local network permission is missing; job refresh skipped.")
            return Result.failure()
        }
        return try {
            repository.refreshDashboard()
            repository.refreshJobs()
            repository.refreshMaterials()
            repository.refreshCustomers()
            repository.refreshSuppliers()
            Result.success()
        } catch (error: IOException) {
            Log.w(TAG, "Offline job refresh will retry.")
            Result.retry()
        } catch (error: HttpException) {
            Log.e(TAG, "Job refresh failed with HTTP ${error.code()}.")
            if (error.code() >= 500) Result.retry() else Result.failure()
        }
    }

    private companion object {
        const val TAG = "JobsSyncWorker"
    }
}
