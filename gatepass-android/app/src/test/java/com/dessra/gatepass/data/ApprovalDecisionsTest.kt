package com.dessra.gatepass.data

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ApprovalDecisionsTest {

    @Test
    fun canAction_allowsPendingAndOnHold() {
        assertTrue(ApprovalDecisions.canAction(ApprovalDecisions.PENDING))
        assertTrue(ApprovalDecisions.canAction(ApprovalDecisions.ON_HOLD))
        assertFalse(ApprovalDecisions.canAction(ApprovalDecisions.APPROVED))
    }

    @Test
    fun allowsTransition_supportsHoldWorkflow() {
        assertTrue(ApprovalDecisions.allowsTransition(ApprovalDecisions.PENDING, ApprovalDecisions.ON_HOLD))
        assertTrue(ApprovalDecisions.allowsTransition(ApprovalDecisions.ON_HOLD, ApprovalDecisions.APPROVED))
        assertTrue(ApprovalDecisions.allowsTransition(ApprovalDecisions.ON_HOLD, ApprovalDecisions.REJECTED))
        assertFalse(ApprovalDecisions.allowsTransition(ApprovalDecisions.ON_HOLD, ApprovalDecisions.ON_HOLD))
        assertFalse(ApprovalDecisions.allowsTransition(ApprovalDecisions.APPROVED, ApprovalDecisions.ON_HOLD))
    }

    @Test
    fun shouldNotifyGate_coversHoldRelease() {
        assertTrue(
            ApprovalDecisions.shouldNotifyGate(ApprovalDecisions.PENDING, ApprovalDecisions.ON_HOLD),
        )
        assertTrue(
            ApprovalDecisions.shouldNotifyGate(ApprovalDecisions.ON_HOLD, ApprovalDecisions.APPROVED),
        )
        assertFalse(
            ApprovalDecisions.shouldNotifyGate(ApprovalDecisions.ON_HOLD, ApprovalDecisions.ON_HOLD),
        )
    }
}
