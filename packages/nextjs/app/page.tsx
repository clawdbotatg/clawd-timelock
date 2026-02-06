"use client";

import { useState, useEffect } from "react";
import type { NextPage } from "next";
import { formatUnits, parseUnits } from "viem";
import { useAccount } from "wagmi";
import { useScaffoldReadContract, useScaffoldWriteContract } from "~~/hooks/scaffold-eth";

const CLAWD_TOKEN = "0x9f86dB9fc6f7c9408e8Fda3Ff8ce4e78ac7a6b07";
const TIMELOCK_ADDRESS = "0x35F5c4308D075C0b2Ee27Dd2377e218f887B0CA3";

const formatClawd = (v: bigint | undefined): string => {
  if (!v) return "0";
  const n = parseFloat(formatUnits(v, 18));
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toFixed(0);
};

const DURATIONS = [
  { label: "1 Hour", seconds: 3600 },
  { label: "1 Day", seconds: 86400 },
  { label: "1 Week", seconds: 604800 },
  { label: "1 Month", seconds: 2592000 },
  { label: "3 Months", seconds: 7776000 },
  { label: "1 Year", seconds: 31536000 },
];

const Home: NextPage = () => {
  const { address } = useAccount();
  const [amount, setAmount] = useState("");
  const [durIdx, setDurIdx] = useState(2);
  const [isLocking, setIsLocking] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState<number | null>(null);
  const [now, setNow] = useState(Math.floor(Date.now() / 1000));

  const { data: totalLocked } = useScaffoldReadContract({ contractName: "CLAWDTimelock", functionName: "totalLocked" });
  const { data: totalBurned } = useScaffoldReadContract({ contractName: "CLAWDTimelock", functionName: "totalBurned" });
  const { data: penaltyBps } = useScaffoldReadContract({ contractName: "CLAWDTimelock", functionName: "earlyPenaltyBps" });
  const { data: userLockIds } = useScaffoldReadContract({ contractName: "CLAWDTimelock", functionName: "getUserLocks", args: [address] });
  const { data: clawdBal } = useScaffoldReadContract({ contractName: "CLAWD", functionName: "balanceOf", args: [address] });
  const { data: allowance } = useScaffoldReadContract({ contractName: "CLAWD", functionName: "allowance", args: [address, TIMELOCK_ADDRESS] });

  const { writeContractAsync: writeTL } = useScaffoldWriteContract("CLAWDTimelock");
  const { writeContractAsync: writeClawd } = useScaffoldWriteContract("CLAWD");

  useEffect(() => { const i = setInterval(() => setNow(Math.floor(Date.now() / 1000)), 1000); return () => clearInterval(i); }, []);

  const amtBigInt = amount ? parseUnits(amount, 18) : 0n;
  const needsApproval = amtBigInt > 0n && (!allowance || allowance < amtBigInt);
  const penaltyPct = Number(penaltyBps || 200) / 100;

  const handleApprove = async () => {
    setIsApproving(true);
    try { await writeClawd({ functionName: "approve", args: [TIMELOCK_ADDRESS, amtBigInt * 100n] }); }
    catch (e) { console.error(e); } finally { setIsApproving(false); }
  };

  const handleLock = async () => {
    if (!amount) return;
    setIsLocking(true);
    try {
      await writeTL({ functionName: "lock", args: [amtBigInt, BigInt(DURATIONS[durIdx].seconds)] });
      setAmount("");
    } catch (e) { console.error(e); } finally { setIsLocking(false); }
  };

  const handleWithdraw = async (id: number) => {
    setIsWithdrawing(id);
    try { await writeTL({ functionName: "withdraw", args: [BigInt(id)] }); }
    catch (e) { console.error(e); } finally { setIsWithdrawing(null); }
  };

  const fmtTime = (seconds: number) => {
    if (seconds <= 0) return "Unlocked ✅";
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  };

  return (
    <div className="flex flex-col items-center grow pt-6 px-4 pb-12">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <h1 className="text-5xl mb-4">⏰</h1>
          <h2 className="text-3xl font-bold mb-2">CLAWD Timelock</h2>
          <p className="opacity-60">Lock CLAWD. {penaltyPct}% penalty for early withdrawal.</p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="bg-base-200 rounded-xl p-3 text-center">
            <p className="text-xl font-bold text-primary">{formatClawd(totalLocked)}</p>
            <p className="text-xs opacity-60">Locked</p>
          </div>
          <div className="bg-base-200 rounded-xl p-3 text-center">
            <p className="text-xl font-bold text-error">{formatClawd(totalBurned)}</p>
            <p className="text-xs opacity-60">Burned 🔥</p>
          </div>
          <div className="bg-base-200 rounded-xl p-3 text-center">
            <p className="text-xl font-bold">{penaltyPct}%</p>
            <p className="text-xs opacity-60">Early Penalty</p>
          </div>
        </div>

        {address ? (
          <>
            <div className="bg-base-200 rounded-2xl p-6 mb-6">
              <h3 className="font-bold mb-3">Create Lock</h3>
              <input className="input input-bordered w-full mb-3" type="number" placeholder="Amount (CLAWD)" value={amount} onChange={e => setAmount(e.target.value)} />
              <div className="flex flex-wrap gap-2 mb-3">
                {DURATIONS.map((d, i) => (
                  <button key={i} className={`btn btn-sm ${i === durIdx ? "btn-primary" : "btn-ghost"}`} onClick={() => setDurIdx(i)}>{d.label}</button>
                ))}
              </div>
              <p className="text-xs opacity-40 mb-3">Balance: {formatClawd(clawdBal)} CLAWD</p>
              {needsApproval ? (
                <button className="btn btn-primary w-full" disabled={isApproving} onClick={handleApprove}>{isApproving ? "Approving..." : "Approve"}</button>
              ) : (
                <button className="btn btn-primary w-full" disabled={isLocking || !amount} onClick={handleLock}>{isLocking ? "Locking..." : `Lock for ${DURATIONS[durIdx].label}`}</button>
              )}
            </div>

            {userLockIds && userLockIds.length > 0 && (
              <div className="bg-base-200 rounded-2xl p-6">
                <h3 className="font-bold mb-3">Your Locks</h3>
                <div className="space-y-3">
                  {[...userLockIds].reverse().map(id => (
                    <LockRow key={Number(id)} id={Number(id)} now={now} onWithdraw={handleWithdraw} isWithdrawing={isWithdrawing} fmtTime={fmtTime} />
                  ))}
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="bg-base-200 rounded-2xl p-12 text-center opacity-40">Connect wallet to lock</div>
        )}
      </div>
    </div>
  );
};

function LockRow({ id, now, onWithdraw, isWithdrawing, fmtTime }: { id: number; now: number; onWithdraw: (id: number) => void; isWithdrawing: number | null; fmtTime: (s: number) => string }) {
  const { data } = useScaffoldReadContract({ contractName: "CLAWDTimelock", functionName: "locks", args: [BigInt(id)] });
  if (!data) return null;
  const [, amount, unlockTime, withdrawn] = data as [string, bigint, bigint, boolean];
  const remaining = Number(unlockTime) - now;
  const isUnlocked = remaining <= 0;

  return (
    <div className="flex justify-between items-center bg-base-300 rounded-xl p-3">
      <div>
        <span className="font-bold">{formatClawd(amount)} CLAWD</span>
        <span className={`text-sm ml-2 ${isUnlocked ? "text-success" : "text-warning"}`}>{fmtTime(remaining)}</span>
      </div>
      {withdrawn ? (
        <span className="badge badge-ghost">Withdrawn</span>
      ) : (
        <button className={`btn btn-sm ${isUnlocked ? "btn-success" : "btn-warning"}`} disabled={isWithdrawing === id} onClick={() => onWithdraw(id)}>
          {isWithdrawing === id ? "..." : isUnlocked ? "Withdraw" : "Early Exit"}
        </button>
      )}
    </div>
  );
}

export default Home;
