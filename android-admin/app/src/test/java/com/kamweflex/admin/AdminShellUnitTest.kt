package com.kamweflex.admin

import org.junit.Assert.assertEquals
import org.junit.Test

class AdminShellUnitTest {
    @Test
    fun `package and admin entry contract stay isolated from consumer app`() {
        assertEquals("com.kamweflex.admin", BuildConfig.APPLICATION_ID)
        assertEquals("https://kamweflex-bf4ae.web.app", BuildConfig.KAMWEFLEX_WEB_URL)
    }
}
