// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;
import "./DeployHelpers.s.sol";
import "../contracts/CLAWDTimelock.sol";

contract DeployCLAWDTimelock is ScaffoldETHDeploy {
    function run() external ScaffoldEthDeployerRunner {
        CLAWDTimelock t = new CLAWDTimelock(
            0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07,
            200, // 2% early penalty
            0x11ce532845cE0eAcdA41f72FDc1C88c335981442
        );
        console.logString(string.concat("CLAWDTimelock deployed at: ", vm.toString(address(t))));
    }
}
