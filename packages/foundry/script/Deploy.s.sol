//SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;
import "./DeployHelpers.s.sol";
import { DeployCLAWDTimelock } from "./DeployCLAWDTimelock.s.sol";
contract DeployScript is ScaffoldETHDeploy {
  function run() external { DeployCLAWDTimelock d = new DeployCLAWDTimelock(); d.run(); }
}
