package com.audioconverter;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;

class QuotaRulesTest {
    @Test
    void guestAndRegisteredDefaultFileSizesMatchPlans() {
        assertEquals(50L * 1024 * 1024, AuthService.effectiveMaxBytes("GUEST", null));
        assertEquals(150L * 1024 * 1024, AuthService.effectiveMaxBytes("USER", null));
    }

    @Test
    void customRegisteredFileSizeOverridesPlanDefault() {
        assertEquals(12L * 1024 * 1024, AuthService.effectiveMaxBytes("USER", 12L * 1024 * 1024));
    }

    @Test
    void administratorFileSizeRemainsCappedAtOneHundredFiftyMebibytes() {
        assertEquals(150L * 1024 * 1024, AuthService.effectiveMaxBytes("ADMIN", 20L * 1024 * 1024));
    }
}
