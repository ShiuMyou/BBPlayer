package expo.modules.lyricsview

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PlaybackClockTest {
    @Test
    fun staleRawPositionDoesNotRollBackOrReportSeek() {
        val harness = Harness()
        var last = harness.frame(actualMs = 1000)

        repeat(30) {
            val sample = harness.frame(actualMs = 1000)
            assertTrue(sample >= last)
            last = sample
        }

        val beforeCatchUp = harness.lastSample
        val afterCatchUp = harness.frame(actualMs = 1500)

        assertTrue(afterCatchUp >= beforeCatchUp)
        assertFalse(harness.lastSeek)
    }

    @Test
    fun coarsePositionUpdatesRemainMonotonicWithoutSeek() {
        val harness = Harness()
        var last = Long.MIN_VALUE

        repeat(120) { frame ->
            val actual = 1000L + (frame / 30) * 500L
            val sample = harness.frame(actualMs = actual)
            assertTrue("sample $frame regressed: $last -> $sample", sample >= last)
            assertFalse("frame $frame was treated as seek", harness.lastSeek)
            last = sample
        }
    }

    @Test
    fun smallBackwardRawJitterStaysMonotonicAndIsNotSeek() {
        val harness = Harness()
        harness.frame(actualMs = 1000)
        harness.frame(actualMs = 1016)
        val beforeJitter = harness.lastSample

        val afterJitter = harness.frame(actualMs = 1005)

        assertTrue(afterJitter >= beforeJitter)
        assertFalse(harness.lastSeek)
    }

    @Test
    fun backwardSeekResetsClockAndReportsSeek() {
        val harness = Harness()
        harness.frame(actualMs = 10_000)

        val sample = harness.frame(actualMs = 5_000)

        assertEquals(5_000, sample)
        assertTrue(harness.lastSeek)
    }

    @Test
    fun forwardSeekResetsClockAndReportsSeek() {
        val harness = Harness()
        harness.frame(actualMs = 1_000)

        val sample = harness.frame(actualMs = 30_000)

        assertEquals(30_000, sample)
        assertTrue(harness.lastSeek)
    }

    @Test
    fun seekWhilePausedResetsClockAndReportsSeek() {
        val harness = Harness()
        harness.frame(actualMs = 1_000)
        harness.isPlaying = false
        harness.frame(actualMs = 1_000)

        val sample = harness.frame(actualMs = 1_400)

        assertEquals(1_400, sample)
        assertTrue(harness.lastSeek)
    }

    private class Harness {
        private var nowNanos = 0L
        private var actualMs = 0L

        var isPlaying = true
        var speed = 1f
        var lastSample = 0L
            private set
        var lastSeek = false
            private set

        private val clock = PlaybackClock {
            PlaybackSnapshot(
                positionMs = actualMs,
                isPlaying = isPlaying,
                speed = speed,
            )
        }

        fun frame(advanceMs: Long = 16, actualMs: Long): Long {
            nowNanos += advanceMs * 1_000_000
            this.actualMs = actualMs
            lastSample = clock.sample(nowNanos)
            lastSeek = clock.consumeSeek()
            return lastSample
        }
    }
}
