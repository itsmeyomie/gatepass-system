package com.dessra.gatepass.util

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class OdometerOcrTest {
    @Test
    fun extractOdometer_parsesPlainNumber() {
        assertEquals(45230.0, OdometerOcr.extractOdometer("45230")!!, 0.01)
    }

    @Test
    fun extractOdometer_parsesFormattedNumber() {
        assertEquals(78120.0, OdometerOcr.extractOdometer("Odo 78,120 km")!!, 0.01)
    }

    @Test
    fun extractOdometer_picksLargestPlausibleValue() {
        assertEquals(120450.0, OdometerOcr.extractOdometer("ODO 120450 km")!!, 0.01)
    }

    @Test
    fun extractOdometer_returnsNullForEmpty() {
        assertNull(OdometerOcr.extractOdometer(""))
    }
}
