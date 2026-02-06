// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;
import "forge-std/Test.sol";
import "../contracts/CLAWDTimelock.sol";
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";

contract MockCLAWD is ERC20 {
    constructor() ERC20("CLAWD", "CLAWD") { _mint(msg.sender, 100e27); }
}

contract CLAWDTimelockTest is Test {
    CLAWDTimelock public tl;
    MockCLAWD public clawd;
    address owner = address(0xBEEF);
    address alice = address(0xA11CE);
    address constant DEAD = 0x000000000000000000000000000000000000dEaD;
    uint256 constant AMT = 1_000_000 * 1e18;

    function setUp() public {
        clawd = new MockCLAWD();
        tl = new CLAWDTimelock(address(clawd), 200, owner); // 2%
        clawd.transfer(alice, 10e24);
        vm.prank(alice); clawd.approve(address(tl), type(uint256).max);
    }

    function test_Lock() public {
        vm.prank(alice);
        uint256 id = tl.lock(AMT, 7 days);
        assertEq(id, 0);
        (address o, uint256 a, uint256 ut, bool w) = tl.locks(0);
        assertEq(o, alice);
        assertEq(a, AMT);
        assertEq(ut, block.timestamp + 7 days);
        assertFalse(w);
    }

    function test_WithdrawAfterUnlock() public {
        vm.prank(alice); tl.lock(AMT, 1 hours);
        vm.warp(block.timestamp + 2 hours);
        uint256 before = clawd.balanceOf(alice);
        vm.prank(alice); tl.withdraw(0);
        assertEq(clawd.balanceOf(alice), before + AMT); // full, no penalty
    }

    function test_EarlyWithdrawPenalty() public {
        vm.prank(alice); tl.lock(AMT, 7 days);
        uint256 before = clawd.balanceOf(alice);
        uint256 deadBefore = clawd.balanceOf(DEAD);
        vm.prank(alice); tl.withdraw(0); // early
        uint256 burn = AMT * 200 / 10000;
        assertEq(clawd.balanceOf(alice), before + AMT - burn);
        assertEq(clawd.balanceOf(DEAD), deadBefore + burn);
    }

    function test_RevertDoubleWithdraw() public {
        vm.prank(alice); tl.lock(AMT, 1 hours);
        vm.prank(alice); tl.withdraw(0);
        vm.prank(alice);
        vm.expectRevert("Already withdrawn");
        tl.withdraw(0);
    }

    function test_RevertNotOwner() public {
        vm.prank(alice); tl.lock(AMT, 1 hours);
        vm.expectRevert("Not owner");
        tl.withdraw(0);
    }

    function test_RevertMinDuration() public {
        vm.prank(alice);
        vm.expectRevert("Min 1 hour");
        tl.lock(AMT, 30 minutes);
    }

    function test_UserLocks() public {
        vm.startPrank(alice);
        tl.lock(AMT, 1 hours);
        tl.lock(AMT, 2 hours);
        vm.stopPrank();
        uint256[] memory ids = tl.getUserLocks(alice);
        assertEq(ids.length, 2);
        assertEq(ids[0], 0);
        assertEq(ids[1], 1);
    }

    function test_TotalLocked() public {
        vm.prank(alice); tl.lock(AMT, 1 hours);
        assertEq(tl.totalLocked(), AMT);
        vm.prank(alice); tl.withdraw(0);
        assertEq(tl.totalLocked(), 0);
    }
}
