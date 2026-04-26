// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console} from "forge-std/Script.sol";
import {Huddl} from "../src/Huddl.sol";
import {MockUSDC} from "../src/MockUSDC.sol";

/// @notice Deploy MockUSDC + Huddl, register a test vendor, mint test tokens.
///         Outputs JSON-friendly address lines for bash deploy scripts to parse:
///           MOCK_USDC=0x...
///           HUDDL=0x...
contract DeployScript is Script {
    // Canonical Permit2 address (same across all EVM chains)
    address constant PERMIT2 = 0x000000000022D473030F116dDEE9F6B43aC78BA3;

    // Platform fee: 5% (500 bps)
    uint256 constant PLATFORM_FEE_BPS = 500;

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(deployerKey);

        console.log("chainId:", block.chainid);
        console.log("deployer:", deployer);
        console.log("permit2:", PERMIT2);

        vm.startBroadcast(deployerKey);

        // Deploy MockUSDC (testnet only — replace with real USDC on mainnet)
        MockUSDC usdc = new MockUSDC();

        // Mint 10,000 USDC to deployer for testing
        usdc.mint(deployer, 10_000 * 1e6);

        // Deploy Huddl with deployer as owner and 5% platform fee
        Huddl huddl = new Huddl(PERMIT2, deployer, PLATFORM_FEE_BPS);

        // Register deployer as a test vendor (payout goes back to deployer)
        huddl.registerVendor(deployer);

        vm.stopBroadcast();

        // JSON-friendly output for bash parsing
        console.log("MOCK_USDC=%s", address(usdc));
        console.log("HUDDL=%s", address(huddl));
        console.log("DEPLOYER=%s", deployer);
        console.log("PLATFORM_FEE_BPS=%s", PLATFORM_FEE_BPS);
    }
}
