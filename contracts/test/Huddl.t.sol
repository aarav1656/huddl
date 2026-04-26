// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test, console} from "forge-std/Test.sol";
import {Huddl} from "../src/Huddl.sol";
import {MockUSDC} from "../src/MockUSDC.sol";
import {ISignatureTransfer} from "permit2/interfaces/ISignatureTransfer.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";

// ============================================================
//  Mock Permit2 — skips sig verification, directly transfers
// ============================================================
contract MockPermit2 {
    function permitTransferFrom(
        ISignatureTransfer.PermitTransferFrom calldata permit,
        ISignatureTransfer.SignatureTransferDetails calldata transferDetails,
        address owner,
        bytes calldata /* signature */
    ) external {
        IERC20(permit.permitted.token).transferFrom(owner, transferDetails.to, transferDetails.requestedAmount);
    }
}

// ============================================================
//  Huddl Tests
// ============================================================
contract HuddlTest is Test {
    Huddl public huddl;
    MockUSDC public usdc;
    MockPermit2 public mockPermit2;

    address public owner = address(0xA0);
    address public vendorEOA = address(0xB0);
    address public vendorPayout = address(0xB1);
    address public alice = address(0xC1);
    address public bob = address(0xC2);
    address public carol = address(0xC3);
    address public dave = address(0xC4);
    address public stranger = address(0xD0);

    uint256 public constant PRICE = 4e6;   // 4 USDC
    uint32 public constant MIN_SEATS = 3;
    uint32 public constant MAX_SEATS = 5;
    uint256 public constant DURATION = 1 days;
    bytes32 public constant DESC_HASH = keccak256("deal description");
    bytes32 public constant WID_GROUP = bytes32(uint256(0xABCD));
    uint256 public constant PLATFORM_FEE_BPS = 500; // 5%

    uint256[8] internal _proof; // zero proof — testnet bypass

    // ---------------------------------------------------------------
    // Setup
    // ---------------------------------------------------------------

    function setUp() public {
        usdc = new MockUSDC();
        mockPermit2 = new MockPermit2();

        vm.prank(owner);
        huddl = new Huddl(address(mockPermit2), owner, PLATFORM_FEE_BPS);

        // worldIdVerifier = address(0) by default → proof check skipped

        // Fund and approve
        address[4] memory users = [alice, bob, carol, dave];
        for (uint256 i = 0; i < users.length; i++) {
            usdc.mint(users[i], 1000e6);
            vm.prank(users[i]);
            usdc.approve(address(mockPermit2), type(uint256).max);
        }

        // Register vendor
        vm.prank(vendorEOA);
        huddl.registerVendor(vendorPayout);
    }

    // ---------------------------------------------------------------
    // Helpers
    // ---------------------------------------------------------------

    function _permit(address token, uint256 amount) internal view returns (ISignatureTransfer.PermitTransferFrom memory) {
        return ISignatureTransfer.PermitTransferFrom({
            permitted: ISignatureTransfer.TokenPermissions({token: token, amount: amount}),
            nonce: 0,
            deadline: block.timestamp + 1 days
        });
    }

    function _createDeal() internal returns (uint256 dealId) {
        vm.prank(vendorEOA);
        dealId = huddl.createDeal(
            address(usdc),
            PRICE,
            MIN_SEATS,
            MAX_SEATS,
            DURATION,
            DESC_HASH,
            WID_GROUP
        );
    }

    function _joinAs(address user, uint256 dealId, uint256 nullifier) internal {
        vm.prank(user);
        huddl.joinDeal(dealId, nullifier, _proof, _permit(address(usdc), PRICE), hex"");
    }

    // ---------------------------------------------------------------
    // 1. Vendor registration happy path
    // ---------------------------------------------------------------
    function test_vendorRegistration() public {
        address newVendor = address(0xE1);
        address newPayout = address(0xE2);

        vm.prank(newVendor);
        huddl.registerVendor(newPayout);

        (bool registered, address payout) = huddl.vendors(newVendor);
        assertTrue(registered);
        assertEq(payout, newPayout);
    }

    // ---------------------------------------------------------------
    // 2. Unregistered vendor cannot create deal
    // ---------------------------------------------------------------
    function test_unregisteredVendorCannotCreateDeal() public {
        vm.prank(stranger);
        vm.expectRevert(Huddl.VendorNotRegistered.selector);
        huddl.createDeal(address(usdc), PRICE, MIN_SEATS, MAX_SEATS, DURATION, DESC_HASH, WID_GROUP);
    }

    // ---------------------------------------------------------------
    // 3. Create deal happy path
    // ---------------------------------------------------------------
    function test_createDeal() public {
        uint256 dealId = _createDeal();

        Huddl.Deal memory d = huddl.getDeal(dealId);
        assertEq(d.vendor, vendorEOA);
        assertEq(d.token, address(usdc));
        assertEq(d.pricePerSeat, PRICE);
        assertEq(d.minSeats, MIN_SEATS);
        assertEq(d.maxSeats, MAX_SEATS);
        assertEq(uint8(d.status), uint8(Huddl.DealStatus.Open));
        assertEq(d.seatsFilled, 0);
    }

    // ---------------------------------------------------------------
    // 4. Join deal pulls USDC from joiner
    // ---------------------------------------------------------------
    function test_joinDealPullsUSDC() public {
        uint256 dealId = _createDeal();
        uint256 balBefore = usdc.balanceOf(alice);

        _joinAs(alice, dealId, 1001);

        assertEq(usdc.balanceOf(alice), balBefore - PRICE);
        assertEq(usdc.balanceOf(address(huddl)), PRICE);

        Huddl.Deal memory d = huddl.getDeal(dealId);
        assertEq(d.seatsFilled, 1);
        assertTrue(huddl.joined(dealId, alice));
    }

    // ---------------------------------------------------------------
    // 5. Cannot join with same nullifier twice
    // ---------------------------------------------------------------
    function test_cannotJoinWithSameNullifier() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 9999);

        vm.prank(bob);
        vm.expectRevert(Huddl.NullifierAlreadyUsed.selector);
        huddl.joinDeal(dealId, 9999, _proof, _permit(address(usdc), PRICE), hex"");
    }

    // ---------------------------------------------------------------
    // 6. Cannot join after deadline
    // ---------------------------------------------------------------
    function test_cannotJoinAfterDeadline() public {
        uint256 dealId = _createDeal();
        vm.warp(block.timestamp + DURATION + 1);

        vm.prank(alice);
        vm.expectRevert(Huddl.DealExpired.selector);
        huddl.joinDeal(dealId, 1001, _proof, _permit(address(usdc), PRICE), hex"");
    }

    // ---------------------------------------------------------------
    // 7. Cannot join past maxSeats
    // ---------------------------------------------------------------
    function test_cannotJoinPastMaxSeats() public {
        uint256 dealId = _createDeal();

        // Fill all MAX_SEATS (5)
        address[5] memory users = [alice, bob, carol, dave, address(0xF1)];
        usdc.mint(address(0xF1), 1000e6);
        vm.prank(address(0xF1));
        usdc.approve(address(mockPermit2), type(uint256).max);

        for (uint256 i = 0; i < 5; i++) {
            _joinAs(users[i], dealId, 2000 + i);
        }

        // Deal should be Settled now (auto-settle at maxSeats)
        Huddl.Deal memory d = huddl.getDeal(dealId);
        assertEq(uint8(d.status), uint8(Huddl.DealStatus.Settled));

        // Any further join should revert DealNotOpen
        address extra = address(0xF2);
        usdc.mint(extra, 1000e6);
        vm.prank(extra);
        usdc.approve(address(mockPermit2), type(uint256).max);

        vm.prank(extra);
        vm.expectRevert(Huddl.DealNotOpen.selector);
        huddl.joinDeal(dealId, 9998, _proof, _permit(address(usdc), PRICE), hex"");
    }

    // ---------------------------------------------------------------
    // 8. Auto-settle when maxSeats is hit
    // ---------------------------------------------------------------
    function test_autoSettleWhenMaxSeatsHit() public {
        uint256 dealId = _createDeal();

        uint256 vendorBalBefore = usdc.balanceOf(vendorPayout);

        address[5] memory users = [alice, bob, carol, dave, address(0xF1)];
        usdc.mint(address(0xF1), 1000e6);
        vm.prank(address(0xF1));
        usdc.approve(address(mockPermit2), type(uint256).max);

        for (uint256 i = 0; i < 5; i++) {
            _joinAs(users[i], dealId, 3000 + i);
        }

        Huddl.Deal memory d = huddl.getDeal(dealId);
        assertEq(uint8(d.status), uint8(Huddl.DealStatus.Settled));

        uint256 gross = 5 * PRICE;
        uint256 fee = (gross * PLATFORM_FEE_BPS) / 10_000;
        uint256 vendorExpected = gross - fee;

        assertEq(usdc.balanceOf(vendorPayout), vendorBalBefore + vendorExpected);
        assertEq(huddl.accruedFees(address(usdc)), fee);
    }

    // ---------------------------------------------------------------
    // 9. Manual settle when minSeats reached (before deadline, before max)
    // ---------------------------------------------------------------
    function test_manualSettleWhenMinSeatsMet() public {
        uint256 dealId = _createDeal();

        // Fill MIN_SEATS (3) only
        _joinAs(alice, dealId, 4001);
        _joinAs(bob, dealId, 4002);
        _joinAs(carol, dealId, 4003);

        uint256 vendorBalBefore = usdc.balanceOf(vendorPayout);

        // Anyone can trigger settle
        huddl.settle(dealId);

        Huddl.Deal memory d = huddl.getDeal(dealId);
        assertEq(uint8(d.status), uint8(Huddl.DealStatus.Settled));

        uint256 gross = 3 * PRICE;
        uint256 fee = (gross * PLATFORM_FEE_BPS) / 10_000;
        assertEq(usdc.balanceOf(vendorPayout), vendorBalBefore + gross - fee);
    }

    // ---------------------------------------------------------------
    // 10. Settle reverts if minSeats not met
    // ---------------------------------------------------------------
    function test_settleRevertsIfBelowMinSeats() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 5001);

        vm.expectRevert(Huddl.MinSeatsNotMet.selector);
        huddl.settle(dealId);
    }

    // ---------------------------------------------------------------
    // 11. Refund when expired and below minSeats (mass refund)
    // ---------------------------------------------------------------
    function test_refundWhenExpiredBelowMin() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 6001);
        _joinAs(bob, dealId, 6002);

        uint256 aliceBefore = usdc.balanceOf(alice);
        uint256 bobBefore = usdc.balanceOf(bob);

        vm.warp(block.timestamp + DURATION + 1);
        huddl.refund(dealId);

        Huddl.Deal memory d = huddl.getDeal(dealId);
        assertEq(uint8(d.status), uint8(Huddl.DealStatus.Refunded));
        assertEq(usdc.balanceOf(alice), aliceBefore + PRICE);
        assertEq(usdc.balanceOf(bob), bobBefore + PRICE);
    }

    // ---------------------------------------------------------------
    // 12. claimRefund pull pattern
    // ---------------------------------------------------------------
    function test_claimRefundPullPattern() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 7001);

        uint256 aliceBefore = usdc.balanceOf(alice);

        vm.warp(block.timestamp + DURATION + 1);

        vm.prank(alice);
        huddl.claimRefund(dealId);

        assertEq(usdc.balanceOf(alice), aliceBefore + PRICE);
    }

    // ---------------------------------------------------------------
    // 13. claimRefund cannot be called twice
    // ---------------------------------------------------------------
    function test_claimRefundCannotClaimTwice() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 8001);
        vm.warp(block.timestamp + DURATION + 1);

        vm.prank(alice);
        huddl.claimRefund(dealId);

        vm.prank(alice);
        vm.expectRevert(Huddl.RefundAlreadyClaimed.selector);
        huddl.claimRefund(dealId);
    }

    // ---------------------------------------------------------------
    // 14. Platform fee math correct
    // ---------------------------------------------------------------
    function test_platformFeeMath() public {
        uint256 dealId = _createDeal();

        _joinAs(alice, dealId, 9001);
        _joinAs(bob, dealId, 9002);
        _joinAs(carol, dealId, 9003);

        huddl.settle(dealId);

        uint256 gross = 3 * PRICE; // 12 USDC
        uint256 expectedFee = (gross * PLATFORM_FEE_BPS) / 10_000; // 5% = 0.6 USDC
        uint256 expectedVendor = gross - expectedFee; // 11.4 USDC

        assertEq(huddl.accruedFees(address(usdc)), expectedFee);
        assertEq(usdc.balanceOf(vendorPayout), expectedVendor);
    }

    // ---------------------------------------------------------------
    // 15. Only owner can withdrawFees
    // ---------------------------------------------------------------
    function test_onlyOwnerCanWithdrawFees() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 10001);
        _joinAs(bob, dealId, 10002);
        _joinAs(carol, dealId, 10003);
        huddl.settle(dealId);

        vm.prank(stranger);
        vm.expectRevert();
        huddl.withdrawFees(address(usdc), stranger);

        uint256 fees = huddl.accruedFees(address(usdc));
        assertTrue(fees > 0);

        uint256 ownerBalBefore = usdc.balanceOf(owner);
        vm.prank(owner);
        huddl.withdrawFees(address(usdc), owner);

        assertEq(usdc.balanceOf(owner), ownerBalBefore + fees);
        assertEq(huddl.accruedFees(address(usdc)), 0);
    }

    // ---------------------------------------------------------------
    // 16. Cap on platformFeeBps (max 15%)
    // ---------------------------------------------------------------
    function test_platformFeeCapEnforced() public {
        vm.prank(owner);
        vm.expectRevert(Huddl.FeeBpsTooHigh.selector);
        huddl.setPlatformFee(1501);
    }

    // ---------------------------------------------------------------
    // 17. seatsRemaining view
    // ---------------------------------------------------------------
    function test_seatsRemaining() public {
        uint256 dealId = _createDeal();
        assertEq(huddl.seatsRemaining(dealId), MAX_SEATS);

        _joinAs(alice, dealId, 11001);
        assertEq(huddl.seatsRemaining(dealId), MAX_SEATS - 1);
    }

    // ---------------------------------------------------------------
    // 18. Refund reverts if deal not expired yet
    // ---------------------------------------------------------------
    function test_refundRevertsIfNotExpired() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 12001);

        vm.expectRevert(Huddl.DealNotExpired.selector);
        huddl.refund(dealId);
    }

    // ---------------------------------------------------------------
    // 19. Cannot join same deal address twice
    // ---------------------------------------------------------------
    function test_cannotJoinTwiceSameAddress() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 13001);

        vm.prank(alice);
        vm.expectRevert(Huddl.AlreadyJoined.selector);
        huddl.joinDeal(dealId, 13002, _proof, _permit(address(usdc), PRICE), hex"");
    }

    // ---------------------------------------------------------------
    // 20. non-member cannot claimRefund
    // ---------------------------------------------------------------
    function test_nonMemberCannotClaimRefund() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 14001);
        vm.warp(block.timestamp + DURATION + 1);

        vm.prank(stranger);
        vm.expectRevert(Huddl.NotAMember.selector);
        huddl.claimRefund(dealId);
    }

    // ---------------------------------------------------------------
    // 21. getMembers returns correct list
    // ---------------------------------------------------------------
    function test_getMembers() public {
        uint256 dealId = _createDeal();
        _joinAs(alice, dealId, 15001);
        _joinAs(bob, dealId, 15002);

        address[] memory members = huddl.getMembers(dealId);
        assertEq(members.length, 2);
        assertEq(members[0], alice);
        assertEq(members[1], bob);
    }

    // ---------------------------------------------------------------
    // 22. createDeal rejects maxSeats > 50
    // ---------------------------------------------------------------
    function test_maxSeatsCapped() public {
        vm.prank(vendorEOA);
        vm.expectRevert(Huddl.InvalidSeats.selector);
        huddl.createDeal(address(usdc), PRICE, 1, 51, DURATION, DESC_HASH, WID_GROUP);
    }

    // ---------------------------------------------------------------
    // 23. createDeal rejects duration > 7 days
    // ---------------------------------------------------------------
    function test_durationCapped() public {
        vm.prank(vendorEOA);
        vm.expectRevert(Huddl.InvalidDuration.selector);
        huddl.createDeal(address(usdc), PRICE, MIN_SEATS, MAX_SEATS, 7 days + 1, DESC_HASH, WID_GROUP);
    }
}
