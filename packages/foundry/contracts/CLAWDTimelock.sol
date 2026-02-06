// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/**
 * @title CLAWDTimelock
 * @notice Lock CLAWD for a chosen duration. Withdraw after unlock time.
 *         Early withdrawal incurs a burn penalty (sent to dead address).
 */
contract CLAWDTimelock is Ownable, ReentrancyGuard {
    using SafeERC20 for IERC20;

    IERC20 public immutable clawd;
    address public constant DEAD = 0x000000000000000000000000000000000000dEaD;

    uint256 public earlyPenaltyBps; // basis points burned on early withdrawal
    uint256 public nextLockId;
    uint256 public totalLocked;
    uint256 public totalBurned;

    struct Lock {
        address owner;
        uint256 amount;
        uint256 unlockTime;
        bool withdrawn;
    }

    mapping(uint256 => Lock) public locks;
    mapping(address => uint256[]) public userLocks;

    event Locked(uint256 indexed id, address indexed owner, uint256 amount, uint256 unlockTime);
    event Withdrawn(uint256 indexed id, uint256 received, uint256 burned, bool early);

    constructor(address _clawd, uint256 _earlyPenaltyBps, address _owner) Ownable(_owner) {
        require(_earlyPenaltyBps <= 5000, "Max 50%");
        clawd = IERC20(_clawd);
        earlyPenaltyBps = _earlyPenaltyBps;
    }

    function lock(uint256 amount, uint256 duration) external nonReentrant returns (uint256) {
        require(amount > 0, "Amount > 0");
        require(duration >= 1 hours, "Min 1 hour");
        require(duration <= 365 days, "Max 1 year");

        clawd.safeTransferFrom(msg.sender, address(this), amount);

        uint256 id = nextLockId++;
        uint256 unlockAt = block.timestamp + duration;
        locks[id] = Lock({ owner: msg.sender, amount: amount, unlockTime: unlockAt, withdrawn: false });
        userLocks[msg.sender].push(id);
        totalLocked += amount;

        emit Locked(id, msg.sender, amount, unlockAt);
        return id;
    }

    function withdraw(uint256 id) external nonReentrant {
        Lock storage l = locks[id];
        require(l.owner == msg.sender, "Not owner");
        require(!l.withdrawn, "Already withdrawn");

        l.withdrawn = true;
        bool early = block.timestamp < l.unlockTime;
        uint256 burnAmt = 0;
        uint256 receiveAmt = l.amount;

        if (early) {
            burnAmt = (l.amount * earlyPenaltyBps) / 10000;
            receiveAmt = l.amount - burnAmt;
            if (burnAmt > 0) {
                clawd.safeTransfer(DEAD, burnAmt);
                totalBurned += burnAmt;
            }
        }

        totalLocked -= l.amount;
        clawd.safeTransfer(msg.sender, receiveAmt);

        emit Withdrawn(id, receiveAmt, burnAmt, early);
    }

    function getUserLocks(address user) external view returns (uint256[] memory) {
        return userLocks[user];
    }

    function setEarlyPenaltyBps(uint256 _newBps) external onlyOwner {
        require(_newBps <= 5000, "Max 50%");
        earlyPenaltyBps = _newBps;
    }
}
