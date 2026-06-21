package com.dessra.gatepass.util

import org.junit.Assert.assertEquals
import org.junit.Test

class PlateOcrTest {

    @Test
    fun extractPlate_parsesKenyanPlateWithSpaces() {
        assertEquals("KDP 192V", PlateOcr.extractPlate("Vehicle KDP 192V entering gate"))
    }

    @Test
    fun extractPlate_parsesKenyanPlateWithoutSpaces() {
        assertEquals("KDP 192V", PlateOcr.extractPlate("KDP192V"))
    }

    @Test
    fun extractPlate_stripsSpecialCharacters() {
        assertEquals("KDP 192V", PlateOcr.extractPlate("Plate: KDP-192V!!"))
    }

    @Test
    fun extractPlate_fallsBackToAlphanumericToken() {
        assertEquals("ABC1234", PlateOcr.extractPlate("unknown ABC1234 text"))
    }

    @Test
    fun extractPlate_handlesEmptyInput() {
        assertEquals("", PlateOcr.extractPlate(""))
    }

    @Test
    fun extractPlate_uppercasesResult() {
        assertEquals("KCA 456B", PlateOcr.extractPlate("kca 456b"))
    }
}
