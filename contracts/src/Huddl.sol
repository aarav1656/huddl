// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {ISignatureTransfer} from "permit2/interfaces/ISignatureTransfer.sol";

/// @title Huddl
/// @notice Verified-human group-buy platform on World Chain.
///         Pinduoduo-style: vendor lists a deal with discounted price contingent on group size.
///         WorldID nullifier prevents sybil attacks — each verified human can join a deal once.
///         Permit2 SignatureTransfer pulls USDC from each joiner without prior ERC20 approval to Huddl.
contract Huddl is ReentrancyGuard, Ownable {
    using SafeERC20 for IERC20;

    // -------------------------------------------------------------------------
    // Constants
    // -------------------------------------------------------------------------

    uint256 public constant MAX_SEATS = 50;
    uint256 public constant MAX_DURATION = 7 days;
    uint256 public constant MAX_PLATFORM_FEE_BPS = 1500; // 15%
    uint256 public constant BPS_DENOMINATOR = 10_000;

    // -------------------------------------------------------------------------
    // Types
    // -------------------------------------------------------------------------

    enum DealStatus {
        Open,
        Filled,
        Settled,
        Refunded
    }

    struct Deal {
        address vendor;
        address token;
        uint256 pricePerSeat;
        uint32 minSeats;
        uint32 maxSeats;
        uint64 deadline;
        bytes32 descriptionHash; // keccak256 of off-chain content CID / JSON
        bytes32 worldIdGroupHash;
        DealStatus status;
        uint32 seatsFilled;
    }

    struct Vendor {
        bool registered;
        address payoutAddress;
    }

    // -------------------------------------------------------------------------
    // Storage
    // -------------------------------------------------------------------------

    ISignatureTransfer public immutable permit2;

    /// @notice WorldID verifier. address(0) = testnet bypass (no proof check).
    address public worldIdVerifier;

    uint256 public platformFeeBps; // e.g. 500 = 5%
    uint256 public nextDealId;

    mapping(address => Vendor) public vendors;
    mapping(uint256 => Deal) private _deals;

    /// @notice dealId => ordered list of member addresses
    mapping(uint256 => address[]) private _members;

    /// @notice dealId => member => joined
    mapping(uint256 => mapping(address => bool)) public joined;

    /// @notice dealId => nullifierHash => used
    mapping(uint256 => mapping(uint256 => bool)) public nullifierUsed;

    /// @notice dealId => member => refund claimed
    mapping(uint256 => mapping(address => bool)) public refundClaimed;

    /// @notice token => accumulated platform fees
    mapping(address => uint256) public accruedFees;

    // -------------------------------------------------------------------------
    // Events
    // -------------------------------------------------------------------------

    event VendorRegistered(address indexed vendor, address indexed payoutAddress);
    event DealCreated(
        uint256 indexed dealId,
        address indexed vendor,
        address token,
        uint256 pricePerSeat,
        uint32 minSeats,
        uint32 maxSeats,
        uint64 deadline,
        bytes32 descriptionHash,
        bytes32 worldIdGroupHash
    );
    event DealJoined(uint256 indexed dealId, address indexed member, uint256 nullifierHash, uint32 seatsFilled);
    event DealSettled(uint256 indexed dealId, address indexed vendor, uint256 totalPaid, uint256 platformFee);
    event DealRefunded(uint256 indexed dealId, uint32 seatsToRefund);
    event RefundClaimed(uint256 indexed dealId, address indexed member, uint256 amount);
    event FeesWithdrawn(address indexed token, address indexed to, uint256 amount);
    event WorldIdVerifierUpdated(address indexed verifier);
    event PlatformFeeUpdated(uint256 newFeeBps);

    // -------------------------------------------------------------------------
    // Errors
    // -------------------------------------------------------------------------

    error VendorNotRegistered();
    error VendorAlreadyRegistered();
    error NotVendor();
    error DealNotFound();
    error DealNotOpen();
    error DealExpired();
    error DealNotExpired();
    error DealFull();
    error AlreadyJoined();
    error NullifierAlreadyUsed();
    error MinSeatsNotMet();
    error CannotRefundSettled();
    error RefundAlreadyClaimed();
    error NotAMember();
    error FeeBpsTooHigh();
    error InvalidSeats();
    error InvalidDuration();
    error ZeroAddress();
    error InsufficientFees();

    // -------------------------------------------------------------------------
    // Constructor
    // -------------------------------------------------------------------------

    constructor(address _permit2, address _owner, uint256 _platformFeeBps) Ownable(_owner) {
        if (_permit2 == address(0)) revert ZeroAddress();
        if (_platformFeeBps > MAX_PLATFORM_FEE_BPS) revert FeeBpsTooHigh();
        permit2 = ISignatureTransfer(_permit2);
        platformFeeBps = _platformFeeBps;
    }

    // -------------------------------------------------------------------------
    // Admin
    // -------------------------------------------------------------------------

    /// @notice Set the WorldID proof verifier. address(0) disables on-chain proof check (testnet mode).
    function setWorldIdVerifier(address verifier) external onlyOwner {
        worldIdVerifier = verifier;
        emit WorldIdVerifierUpdated(verifier);
    }

    /// @notice Update platform fee. Hard-capped at MAX_PLATFORM_FEE_BPS.
    function setPlatformFee(uint256 bps) external onlyOwner {
        if (bps > MAX_PLATFORM_FEE_BPS) revert FeeBpsTooHigh();
        platformFeeBps = bps;
        emit PlatformFeeUpdated(bps);
    }

    /// @notice Withdraw accumulated platform fees for a token.
    function withdrawFees(address token, address to) external onlyOwner nonReentrant {
        if (to == address(0)) revert ZeroAddress();
        uint256 amount = accruedFees[token];
        if (amount == 0) revert InsufficientFees();
        accruedFees[token] = 0;
        IERC20(token).safeTransfer(to, amount);
        emit FeesWithdrawn(token, to, amount);
    }

    // -------------------------------------------------------------------------
    // Vendor
    // -------------------------------------------------------------------------

    /// @notice Self-register as a vendor with a payout address.
    function registerVendor(address payoutAddress) external {
        if (payoutAddress == address(0)) revert ZeroAddress();
        if (vendors[msg.sender].registered) revert VendorAlreadyRegistered();
        vendors[msg.sender] = Vendor({registered: true, payoutAddress: payoutAddress});
        emit VendorRegistered(msg.sender, payoutAddress);
    }

    // -------------------------------------------------------------------------
    // Deal lifecycle
    // -------------------------------------------------------------------------

    /// @notice Create a new group-buy deal. Only registered vendors.
    /// @param token         ERC20 token for payments (e.g. USDC)
    /// @param pricePerSeat  Amount each joiner pays
    /// @param minSeats      Minimum seats to fill; below this → refund on expiry
    /// @param maxSeats      Maximum seats; on fill → auto-settle
    /// @param durationSeconds  Deal lifetime in seconds, max 7 days
    /// @param descriptionHash  keccak256 of off-chain deal content
    /// @param worldIdGroupHash WorldID group hash for this deal
    /// @return dealId       Incremental deal identifier
    function createDeal(
        address token,
        uint256 pricePerSeat,
        uint32 minSeats,
        uint32 maxSeats,
        uint256 durationSeconds,
        bytes32 descriptionHash,
        bytes32 worldIdGroupHash
    ) external returns (uint256 dealId) {
        if (!vendors[msg.sender].registered) revert VendorNotRegistered();
        if (token == address(0)) revert ZeroAddress();
        if (minSeats == 0 || maxSeats == 0 || minSeats > maxSeats) revert InvalidSeats();
        if (maxSeats > MAX_SEATS) revert InvalidSeats();
        if (durationSeconds == 0 || durationSeconds > MAX_DURATION) revert InvalidDuration();

        dealId = nextDealId++;

        _deals[dealId] = Deal({
            vendor: msg.sender,
            token: token,
            pricePerSeat: pricePerSeat,
            minSeats: minSeats,
            maxSeats: maxSeats,
            deadline: uint64(block.timestamp + durationSeconds),
            descriptionHash: descriptionHash,
            worldIdGroupHash: worldIdGroupHash,
            status: DealStatus.Open,
            seatsFilled: 0
        });

        emit DealCreated(
            dealId,
            msg.sender,
            token,
            pricePerSeat,
            minSeats,
            maxSeats,
            uint64(block.timestamp + durationSeconds),
            descriptionHash,
            worldIdGroupHash
        );
    }

    /// @notice Join a deal by paying via Permit2 SignatureTransfer.
    ///         WorldID nullifier prevents the same human from joining twice.
    ///         If joining fills maxSeats, the deal is auto-settled.
    /// @param dealId        Deal to join
    /// @param nullifierHash WorldID nullifier hash — one per human per deal
    /// @param proof         WorldID ZK proof (verified on-chain if worldIdVerifier != address(0))
    /// @param permitMsg     Permit2 PermitTransferFrom message signed by the joiner
    /// @param signature     Permit2 signature over permitMsg
    function joinDeal(
        uint256 dealId,
        uint256 nullifierHash,
        uint256[8] calldata proof,
        ISignatureTransfer.PermitTransferFrom calldata permitMsg,
        bytes calldata signature
    ) external nonReentrant {
        Deal storage d = _deals[dealId];

        if (d.vendor == address(0)) revert DealNotFound();
        if (d.status != DealStatus.Open) revert DealNotOpen();
        if (block.timestamp >= d.deadline) revert DealExpired();
        if (d.seatsFilled >= d.maxSeats) revert DealFull();
        if (joined[dealId][msg.sender]) revert AlreadyJoined();
        if (nullifierUsed[dealId][nullifierHash]) revert NullifierAlreadyUsed();

        // WorldID proof verification — skipped on testnet when verifier is address(0)
        if (worldIdVerifier != address(0)) {
            _verifyWorldIdProof(d.worldIdGroupHash, nullifierHash, proof);
        }

        // Mark membership before external calls (CEI pattern)
        joined[dealId][msg.sender] = true;
        nullifierUsed[dealId][nullifierHash] = true;
        _members[dealId].push(msg.sender);
        d.seatsFilled += 1;

        // Pull payment via Permit2 SignatureTransfer
        permit2.permitTransferFrom(
            permitMsg,
            ISignatureTransfer.SignatureTransferDetails({
                to: address(this),
                requestedAmount: d.pricePerSeat
            }),
            msg.sender,
            signature
        );

        emit DealJoined(dealId, msg.sender, nullifierHash, d.seatsFilled);

        // Auto-settle when maxSeats reached
        if (d.seatsFilled == d.maxSeats) {
            _settle(dealId, d);
        }
    }

    /// @notice Manually settle a deal after minSeats has been reached.
    ///         Can be called by anyone once minSeats is met (even before deadline).
    function settle(uint256 dealId) external nonReentrant {
        Deal storage d = _deals[dealId];
        if (d.vendor == address(0)) revert DealNotFound();
        if (d.status != DealStatus.Open) revert DealNotOpen();
        if (d.seatsFilled < d.minSeats) revert MinSeatsNotMet();
        _settle(dealId, d);
    }

    /// @notice Trigger a mass refund after deadline if minSeats was not met.
    ///         Refunds all members in one transaction. For large groups, use claimRefund instead.
    function refund(uint256 dealId) external nonReentrant {
        Deal storage d = _deals[dealId];
        if (d.vendor == address(0)) revert DealNotFound();
        if (d.status != DealStatus.Open) revert DealNotOpen();
        if (block.timestamp < d.deadline) revert DealNotExpired();
        if (d.seatsFilled >= d.minSeats) revert CannotRefundSettled();

        d.status = DealStatus.Refunded;

        uint32 count = d.seatsFilled;
        uint256 amount = d.pricePerSeat;
        address token = d.token;

        emit DealRefunded(dealId, count);

        address[] storage members = _members[dealId];
        for (uint256 i = 0; i < members.length; i++) {
            address member = members[i];
            if (!refundClaimed[dealId][member]) {
                refundClaimed[dealId][member] = true;
                IERC20(token).safeTransfer(member, amount);
                emit RefundClaimed(dealId, member, amount);
            }
        }
    }

    /// @notice Pull-pattern alternative to mass refund. Each member claims their own refund.
    ///         Safe for large groups where a single-tx mass refund would hit gas limits.
    function claimRefund(uint256 dealId) external nonReentrant {
        Deal storage d = _deals[dealId];
        if (d.vendor == address(0)) revert DealNotFound();

        // Allow claim if: deal is already Refunded (mass refund marked it), OR
        // deal is still Open but expired and below minSeats (lazy refund path)
        bool canRefund = (d.status == DealStatus.Refunded)
            || (
                d.status == DealStatus.Open
                    && block.timestamp >= d.deadline
                    && d.seatsFilled < d.minSeats
            );

        if (!canRefund) revert DealNotOpen();

        // Mark as Refunded if status is still Open (lazy transition)
        if (d.status == DealStatus.Open) {
            d.status = DealStatus.Refunded;
            emit DealRefunded(dealId, d.seatsFilled);
        }

        if (!joined[dealId][msg.sender]) revert NotAMember();
        if (refundClaimed[dealId][msg.sender]) revert RefundAlreadyClaimed();

        refundClaimed[dealId][msg.sender] = true;

        uint256 amount = d.pricePerSeat;
        IERC20(d.token).safeTransfer(msg.sender, amount);
        emit RefundClaimed(dealId, msg.sender, amount);
    }

    // -------------------------------------------------------------------------
    // View functions
    // -------------------------------------------------------------------------

    function getDeal(uint256 dealId) external view returns (Deal memory) {
        return _deals[dealId];
    }

    function getMembers(uint256 dealId) external view returns (address[] memory) {
        return _members[dealId];
    }

    function seatsRemaining(uint256 dealId) external view returns (uint256) {
        Deal storage d = _deals[dealId];
        if (d.maxSeats <= d.seatsFilled) return 0;
        return d.maxSeats - d.seatsFilled;
    }

    // -------------------------------------------------------------------------
    // Internal helpers
    // -------------------------------------------------------------------------

    /// @dev Internal settle logic shared by joinDeal auto-settle and public settle().
    function _settle(uint256 dealId, Deal storage d) internal {
        d.status = DealStatus.Settled;

        uint256 gross = uint256(d.seatsFilled) * d.pricePerSeat;
        uint256 fee = (gross * platformFeeBps) / BPS_DENOMINATOR;
        uint256 vendorAmount = gross - fee;

        accruedFees[d.token] += fee;

        address payoutAddress = vendors[d.vendor].payoutAddress;
        IERC20(d.token).safeTransfer(payoutAddress, vendorAmount);

        emit DealSettled(dealId, d.vendor, vendorAmount, fee);
    }

    /// @dev Stub WorldID on-chain verifier. Calls the verifier contract with the proof.
    ///      On mainnet, wire this to the real WorldID IdentityManager/Router.
    ///      When worldIdVerifier == address(0), this is never called (testnet bypass).
    function _verifyWorldIdProof(
        bytes32 groupHash,
        uint256 nullifierHash,
        uint256[8] calldata proof
    ) internal view {
        // Call worldIdVerifier.verifyProof — interface mirrors Worldcoin's IWorldID
        (bool success,) = worldIdVerifier.staticcall(
            abi.encodeWithSignature(
                "verifyProof(bytes32,uint256,uint256[8])",
                groupHash,
                nullifierHash,
                proof
            )
        );
        require(success, "WorldID: proof verification failed");
    }
}
