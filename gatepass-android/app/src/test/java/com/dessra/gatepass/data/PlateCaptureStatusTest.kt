package com.dessra.gatepass.data

import org.junit.Assert.assertEquals
import org.junit.Test

class PlateCaptureStatusTest {

    @Test
    fun statusValues_matchFirestoreSchema() {
        assertEquals("PENDING", PlateCaptureStatus.PENDING.name)
        assertEquals("PROCESSED", PlateCaptureStatus.PROCESSED.name)
        assertEquals("MATCHED", PlateCaptureStatus.MATCHED.name)
    }

    @Test
    fun statusRoundTrip_fromSerializedName() {
        val serialized = PlateCaptureStatus.PROCESSED.name
        assertEquals(PlateCaptureStatus.PROCESSED, PlateCaptureStatus.valueOf(serialized))
    }
}
