package lk.isuruengineers.workshop.sync

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

object SyncScheduler {
    private const val PERIODIC_SYNC = "workshop-jobs-periodic-sync"
    private const val ONE_TIME_SYNC = "workshop-jobs-one-time-sync"

    fun schedule(context: Context) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()
        val workManager = WorkManager.getInstance(context)
        workManager.enqueueUniqueWork(
            ONE_TIME_SYNC,
            ExistingWorkPolicy.KEEP,
            OneTimeWorkRequestBuilder<JobsSyncWorker>()
                .setConstraints(constraints)
                .build(),
        )
        workManager.enqueueUniquePeriodicWork(
            PERIODIC_SYNC,
            ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<JobsSyncWorker>(6, TimeUnit.HOURS)
                .setConstraints(constraints)
                .build(),
        )
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(ONE_TIME_SYNC)
        WorkManager.getInstance(context).cancelUniqueWork(PERIODIC_SYNC)
    }
}
