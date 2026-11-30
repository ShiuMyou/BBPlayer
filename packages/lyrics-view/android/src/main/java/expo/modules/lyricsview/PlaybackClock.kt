package expo.modules.lyricsview

import expo.modules.orpheus.service.OrpheusMusicService
import kotlin.math.abs
import kotlin.math.max

/**
 * 每帧从 ExoPlayer 读取播放进度，并按帧间隔外推，避免 offload 等场景下进度跳变导致逐字动画抖动。
 * 只能在主线程调用（ExoPlayer 绑定在主线程 Looper 上）。
 */
internal class PlaybackClock(
    private val readSnapshot: () -> PlaybackSnapshot? = {
        OrpheusMusicService.instance?.player?.let {
            PlaybackSnapshot(
                positionMs = it.currentPosition,
                isPlaying = it.isPlaying,
                speed = it.playbackParameters.speed,
            )
        }
    },
) {
    private var predictedMs = 0.0
    private var lastFrameNanos = 0L
    private var lastActualMs = 0.0
    private var lastActualChangeNanos = 0L
    private var hasBaseline = false
    private var seeked = false

    var isPlaying = false
        private set

    fun sample(frameNanos: Long): Long {
        val snapshot = readSnapshot() ?: return predictedMs.toLong()
        val actualMs = snapshot.positionMs.toDouble()
        val elapsedMs = if (lastFrameNanos == 0L) {
            0.0
        } else {
            ((frameNanos - lastFrameNanos) / 1_000_000.0).coerceAtLeast(0.0)
        }
        lastFrameNanos = frameNanos
        isPlaying = snapshot.isPlaying

        if (!hasBaseline) {
            hasBaseline = true
            predictedMs = actualMs
            lastActualMs = actualMs
            lastActualChangeNanos = frameNanos
            return predictedMs.toLong()
        }

        if (actualMs != lastActualMs) {
            val actualDeltaMs = actualMs - lastActualMs
            val sinceActualChangeMs =
                ((frameNanos - lastActualChangeNanos) / 1_000_000.0)
                    .coerceIn(0.0, MAX_TRUSTED_GAP_MS)
            val expectedActualDeltaMs =
                if (isPlaying) sinceActualChangeMs * snapshot.speed else 0.0
            val toleranceMs = max(SEEK_THRESHOLD_MS, expectedActualDeltaMs * DRIFT_SLACK)
            val detectedSeek = when {
                // 正常播放时底层位置本身应单调；明显倒退只可能来自 seek 或切歌
                actualDeltaMs < -SEEK_THRESHOLD_MS -> true
                // 暂停时位置本应不变，变化超过抖动范围就是拖动/跳转
                !isPlaying -> abs(actualDeltaMs) > toleranceMs
                // 粗粒度进度源会隔一段时间一次补上全部增量，这里比较的是同一段时间内的推进量
                else -> actualDeltaMs > expectedActualDeltaMs + toleranceMs
            }
            lastActualMs = actualMs
            lastActualChangeNanos = frameNanos

            if (detectedSeek) {
                predictedMs = actualMs
                seeked = true
                return predictedMs.toLong()
            }
        }

        val expectedMs = if (isPlaying) predictedMs + elapsedMs * snapshot.speed else predictedMs
        // 底层位置超过一段时间没变化时说明只是采样滞后，不能拿它反向修正已经外推的时间。
        // 非跳转场景一律保持单调，避免逐字颜色覆盖在视觉上倒退。
        val actualIsFresh =
            isPlaying && (frameNanos - lastActualChangeNanos) / 1_000_000.0 <= STALE_AFTER_MS
        val correctedMs = when {
            !isPlaying -> actualMs
            actualIsFresh -> expectedMs + (actualMs - expectedMs) * DRIFT_CORRECTION
            else -> expectedMs
        }
        predictedMs = max(predictedMs, correctedMs)
        return predictedMs.toLong()
    }

    /** 读取并清除「上一帧之后发生过跳转」的标记 */
    fun consumeSeek(): Boolean {
        val result = seeked
        seeked = false
        return result
    }

    private companion object {
        const val SEEK_THRESHOLD_MS = 150.0
        const val DRIFT_CORRECTION = 0.1
        const val DRIFT_SLACK = 0.5
        const val MAX_TRUSTED_GAP_MS = 800.0
        const val STALE_AFTER_MS = 100.0
    }
}

internal data class PlaybackSnapshot(
    val positionMs: Long,
    val isPlaying: Boolean,
    val speed: Float,
)
