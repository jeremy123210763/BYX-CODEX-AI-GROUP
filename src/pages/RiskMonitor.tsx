import React, { useEffect, useState } from 'react';
import { User, getIdToken } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ShieldAlert, Activity, RefreshCw } from 'lucide-react';
import { cn } from '../components/Layout';

export default function RiskMonitor({ user }: { user: User }) {
    const [balance, setBalance] = useState<any>(null);
    const [positions, setPositions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    
    const fetchData = async () => {
        setLoading(true);
        setError('');
        try {
            const token = await getIdToken(user, true);
            const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
            const docSnap = await getDoc(docRef);
            
            const headers: any = { 'Authorization': `Bearer ${token}` };
            if (docSnap.exists()) {
                const apiData = docSnap.data();
                headers['x-bingx-api-key'] = apiData.bingx_api_key_encrypted;
                headers['x-bingx-secret-key'] = apiData.bingx_secret_key_encrypted;
            }
            
            const [balRes, posRes] = await Promise.all([
                fetch('/api/bingx/balance', { headers }),
                fetch('/api/bingx/positions', { headers })
            ]);
            
            const balData = await balRes.json();
            const posData = await posRes.json();
            
            if (!balRes.ok) throw new Error(balData.error || '取得資金失敗');
            if (!posRes.ok) throw new Error(posData.error || '取得倉位失敗');
            
            setBalance(balData);
            
            // Normalized extraction for positions
            const rawPos = Array.isArray(posData) ? posData : (posData.data || posData.positions || []);
            const filtered = rawPos.filter((p: any) => 
                parseFloat(p.positionAmt || p.amount || p.size || '0') !== 0
            ).map((p: any) => ({
                ...p,
                symbol: p.symbol || 'Unknown',
                side: p.side || p.positionSide || 'LONG',
                quantity: p.positionAmt || p.amount || p.size || '0',
                leverage: p.leverage || '1',
                unrealizedProfit: p.unrealizedProfit || p.pnl || '0',
                markPrice: p.markPrice || p.avgPrice || '0',
                entryPrice: p.avgPrice || p.entryPrice || '0',
                liquidationPrice: p.liquidationPrice || p.liqPrice || '0'
            }));
            
            setPositions(filtered);
        } catch (err: any) {
            setError(err.message || '連線或授權失敗');
        } finally {
            setLoading(false);
        }
    };

    const closePosition = async (p: any) => {
        if (!confirm(`確定要市價全平 ${p.symbol} 的 ${p.side} 倉位嗎？`)) return;
        
        try {
            const token = await getIdToken(user, true);
            const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
            const docSnap = await getDoc(docRef);
            
            const headers: any = {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            };
            
            if (docSnap.exists()) {
                const apiData = docSnap.data();
                headers['x-bingx-api-key'] = apiData.bingx_api_key_encrypted;
                headers['x-bingx-secret-key'] = apiData.bingx_secret_key_encrypted;
            }

            // For single position closing, call close-all but with symbol and positionId if supported,
            // Since our backend bingx/close-all doesn't take params yet, let's update it to take a single close too.
            // Actually, BingX provides /openApi/swap/v2/trade/closeAllPositions which closes EVERYTHING.
            
            // To close a single position, we should use the regular order endpoint with reduceOnly.
            const isLong = p.positionSide === 'LONG' || parseFloat(p.positionAmt) > 0;
            const res = await fetch('/api/bingx/order', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    symbol: p.symbol,
                    side: isLong ? 'SELL' : 'BUY',
                    positionSide: p.positionSide || (isLong ? 'LONG' : 'SHORT'),
                    type: 'MARKET',
                    quantity: Math.abs(parseFloat(p.positionAmt || p.quantity || "0")),
                    reduceOnly: "true"
                })
            });
            
            if (!res.ok) {
                const errData = await res.json();
                throw new Error(errData.error || '平倉失敗');
            }
            
            alert('✅ 平倉指令已發送');
            fetchData();
        } catch (err: any) {
            alert('❌ 錯誤: ' + err.message);
        }
    };
    
    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 10000); // 10s auto refresh for risk monitoring
        return () => clearInterval(interval);
    }, [user.uid]);
    
    // Risk assessment logic
    const posArray = Array.isArray(positions) ? positions.filter(p => Math.abs(parseFloat(p.positionAmt || "0")) > 0) : [];
    
    const totalMargin = posArray.reduce((acc, p) => acc + (parseFloat(p.margin || p.isolatedMargin || "0") || 0), 0);
    const unrealizedPnL = posArray.reduce((acc, p) => acc + (parseFloat(p.unrealizedProfit || p.unrealizedPnl || p.pnl || '0') || 0), 0);
    
    // Improved data extraction
    const parseVal = (data: any, key: string) => {
        if (!data) return 0;
        if (typeof data === 'string' || typeof data === 'number') return parseFloat(data.toString()) || 0;
        const b = Array.isArray(data) ? data[0] : (data.balance || data);
        if (typeof b === 'string' || typeof b === 'number') return parseFloat(b.toString()) || 0;
        return parseFloat(b?.[key] || b?.balance || b?.asset || "0") || 0;
    };

    const rawBalance = parseVal(balance, 'balance');
    const equityVal = parseVal(balance, 'equity');
    const equity = equityVal > 0 ? equityVal : (rawBalance + unrealizedPnL);
    
    const marginRatio = equity > 0 ? (totalMargin / equity) * 100 : 0;
    
    let riskLevel = 'LOW';
    let riskColor = 'text-emerald-400';
    let riskBg = 'bg-emerald-500/10 border-emerald-500/30';
    
    if (marginRatio > 80) {
        riskLevel = 'DANGER (爆倉風險極高)';
        riskColor = 'text-red-500 animate-pulse';
        riskBg = 'bg-red-500/20 border-red-500 animate-pulse';
    } else if (marginRatio > 50) {
        riskLevel = 'WARNING (高風險)';
        riskColor = 'text-amber-500';
        riskBg = 'bg-amber-500/10 border-amber-500/50';
    } else if (marginRatio > 20) {
        riskLevel = 'MODERATE (中等風險)';
        riskColor = 'text-yellow-400';
        riskBg = 'bg-yellow-500/10 border-yellow-500/30';
    }

    return (
        <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-white tracking-wider flex items-center gap-2">
                    <ShieldAlert className="text-red-400" />
                    即時風險監控防爆倉系統
                </h1>
                <button onClick={fetchData} className="p-2 bg-zinc-800 rounded hover:bg-zinc-700 transition" disabled={loading}>
                    <RefreshCw className={cn("w-5 h-5 text-zinc-400", loading && "animate-spin")} />
                </button>
            </div>
            
            {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/50 text-red-500 rounded-xl font-bold text-sm">
                    ⚠️ {error}
                </div>
            )}
            
            <div className={cn("rounded-xl border p-6 flex flex-col md:flex-row items-center justify-between gap-6", riskBg)}>
                <div>
                    <h2 className="text-zinc-400 uppercase font-bold text-sm tracking-widest">保證金使用率 / 風險評估</h2>
                    <p className={cn("text-3xl font-black mt-2", riskColor)}>
                        {marginRatio.toFixed(2)}% <span className="text-lg opacity-80">({riskLevel})</span>
                    </p>
                    {marginRatio > 80 && (
                         <div className="mt-2 text-red-400 font-bold text-sm bg-red-950/50 p-2 rounded border border-red-500 inline-block">
                             ⚠️ 緊急提醒：您的艙位極有可能面臨強制平倉 (爆倉)，請立即減倉或補充保證金！
                         </div>
                    )}
                </div>
                <div className="flex flex-col gap-2 text-right">
                    <p className="text-zinc-400 text-sm">帳戶總權益 (包含未實現盈虧): <span className="text-white font-mono ml-2">${equity.toFixed(2)}</span></p>
                    <p className="text-zinc-400 text-sm">已用保證金: <span className="text-white font-mono ml-2">${totalMargin.toFixed(2)}</span></p>
                    <p className="text-zinc-400 text-sm">總未實現盈虧: <span className={cn("font-mono font-bold ml-2", unrealizedPnL >= 0 ? "text-emerald-400" : "text-red-400")}>${unrealizedPnL.toFixed(2)}</span></p>
                </div>
            </div>
            
            <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 shadow-xl">
                <h3 className="text-lg font-bold text-zinc-200 mb-4 flex items-center gap-2">
                    <Activity className="w-5 h-5 text-cyan-400" /> 當前持倉詳情
                </h3>
                
                {posArray.length === 0 ? (
                    <p className="text-zinc-500 py-8 text-center bg-zinc-900/50 rounded-lg">目前無任何持倉</p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-zinc-800 text-xs font-bold text-zinc-500 uppercase tracking-widest">
                                    <th className="py-3 px-4">交易對</th>
                                    <th className="py-3 px-4">方向</th>
                                    <th className="py-3 px-4">槓桿</th>
                                    <th className="py-3 px-4 text-right">開倉價</th>
                                    <th className="py-3 px-4 text-right">標記價</th>
                                    <th className="py-3 px-4 text-right">強平價格</th>
                                    <th className="py-3 px-4 text-right">未實現盈虧</th>
                                    <th className="py-3 px-4 text-right">操作</th>
                                </tr>
                            </thead>
                            <tbody>
                                {positions.map((p, i) => {
                                    const isLong = p.side === 'LONG' || p.side === 'BUY' || parseFloat(p.quantity) > 0;
                                    const pnl = parseFloat(p.unrealizedProfit || '0');
                                    let liqRisk = false;
                                    const openP = parseFloat(p.entryPrice || '0');
                                    const markP = parseFloat(p.markPrice || '0');
                                    const liqP = parseFloat(p.liquidationPrice || '0');
                                    
                                    if (liqP > 0 && markP > 0) {
                                        const dist = isLong ? (markP - liqP) / markP : (liqP - markP) / markP;
                                        if (dist < 0.05) liqRisk = true; 
                                    }

                                    return (
                                        <tr key={i} className="border-b border-zinc-900 last:border-0 hover:bg-zinc-900/50 transition">
                                            <td className="py-3 px-4 font-bold font-mono text-zinc-200">{p.symbol}</td>
                                            <td className="py-3 px-4">
                                                <span className={cn("px-2 py-1 rounded text-xs font-bold", isLong ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400")}>
                                                    {isLong ? '做多 (LONG)' : '做空 (SHORT)'}
                                                </span>
                                            </td>
                                            <td className="py-3 px-4 text-cyan-400 font-mono text-sm">{p.leverage}x</td>
                                            <td className="py-3 px-4 text-right font-mono text-zinc-400">{openP > 0 ? openP.toFixed(openP < 1 ? 5 : 2) : '-'}</td>
                                            <td className="py-3 px-4 text-right font-mono text-zinc-200">{markP > 0 ? markP.toFixed(markP < 1 ? 5 : 2) : '-'}</td>
                                            <td className="py-3 px-4 text-right font-mono">
                                                <span className={cn("px-2 py-1 rounded bg-zinc-900", liqRisk && "text-red-400 font-bold ring-1 ring-red-500 bg-red-950")}>
                                                    {liqP > 0 ? liqP.toFixed(liqP < 1 ? 5 : 2) : '-'}
                                                </span>
                                            </td>
                                            <td className={cn("py-3 px-4 text-right font-mono font-bold", pnl >= 0 ? "text-emerald-400" : "text-red-400")}>
                                                {pnl > 0 ? '+' : ''}{pnl.toFixed(2)}
                                            </td>
                                            <td className="py-3 px-4 text-right">
                                                <button 
                                                    onClick={() => closePosition(p)}
                                                    className="px-2 py-1 bg-red-500/10 text-red-500 hover:bg-red-500 hover:text-white rounded text-[10px] font-bold transition border border-red-500/20"
                                                >
                                                    全平
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
