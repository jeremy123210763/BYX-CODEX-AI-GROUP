import { useState, useEffect } from 'react';
import { User, getIdToken } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Activity, Wallet, PieChart, RefreshCw, AlertTriangle, ShieldCheck, Zap } from 'lucide-react';
import { cn } from '../components/Layout';

interface Props {
    user: User;
}

export default function AccountDashboard({ user }: Props) {
    const [balance, setBalance] = useState<any>(null);
    const [positions, setPositions] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const fetchData = async () => {
        setLoading(true);
        setError('');
        try {
            const token = await getIdToken(user, true);
            
            // Fetch keys from client-side Firestore since it's confirmed working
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
            setPositions(posData || []);
        } catch (err: any) {
            console.error('Fetch Account Data Error:', err);
            let msg = err.message || '連線或授權失敗';
            if (msg.includes('PERMISSION_DENIED')) {
                msg = '權限不足 (7 PERMISSION_DENIED)。請檢查交易所密鑰是否正確且具備足夠權限。';
            }
            setError(msg);
        } finally {
            setLoading(false);
        }
    };
    
    useEffect(() => {
        fetchData();
        const interval = setInterval(fetchData, 15000); // 15s refetch
        return () => clearInterval(interval);
    }, [user.uid]);

    const posArray = Array.isArray(positions) ? positions.filter(p => Math.abs(parseFloat(p.positionAmt || p.amount || "0")) > 0) : [];
    
    const totalMargin = posArray.reduce((acc, p) => acc + (parseFloat(p.margin || p.isolatedMargin || "0") || 0), 0);
    const unrealizedPnL = posArray.reduce((acc, p) => acc + (parseFloat(p.unrealizedProfit || p.unrealizedPnl || p.pnl || '0') || 0), 0);
    
    // Improved balance parsing for Account Overview
    const parseBalanceValue = (data: any) => {
        if (!data) return 0;
        // Check if data is already the balance object from useEffect's setBalance(balData)
        // Expected Structure: { code: 0, data: { balance: { equity: "...", balance: "..." } } }
        const innerData = data.data?.balance || data.data || data.balance || data;
        
        if (typeof innerData === 'string' || typeof innerData === 'number') return parseFloat(innerData.toString()) || 0;
        
        const b = Array.isArray(innerData) ? innerData[0] : innerData;
        
        return parseFloat(b?.equity || b?.balance || b?.asset || b?.balanceAmount || "0") || 0;
    };

    const rawBalance = parseBalanceValue(balance);
    
    const parseEquityValue = (data: any) => {
        if (!data) return 0;
        const innerData = data.data?.balance || data.data || data.balance || data;
        
        if (typeof innerData === 'string' || typeof innerData === 'number') return parseFloat(innerData.toString()) || 0;
        
        const b = Array.isArray(innerData) ? innerData[0] : innerData;
        
        return parseFloat(b?.equity || b?.balance || b?.asset || "0") || 0;
    };

    const equityValue = parseEquityValue(balance);
    const equity = equityValue > 0 ? equityValue : (rawBalance + unrealizedPnL);
    
    const marginRatio = equity > 0 ? (totalMargin / equity) * 100 : 0;

    let riskLevel = '安全 (LOW)';
    let riskColor = 'text-emerald-400';
    let riskIcon = <ShieldCheck className="w-5 h-5 text-emerald-400" />;
    
    if (marginRatio > 80) {
        riskLevel = '極度危險 (DANGER) - 接近爆倉';
        riskColor = 'text-red-500 animate-pulse';
        riskIcon = <AlertTriangle className="w-5 h-5 text-red-500 animate-bounce" />;
    } else if (marginRatio > 50) {
        riskLevel = '高風險 (WARNING)';
        riskColor = 'text-orange-500';
        riskIcon = <AlertTriangle className="w-5 h-5 text-orange-500" />;
    } else if (marginRatio > 20) {
        riskLevel = '中等風險 (MODERATE)';
        riskColor = 'text-yellow-400';
        riskIcon = <Activity className="w-5 h-5 text-yellow-400" />;
    }

    return (
        <div className="max-w-6xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
                <h1 className="text-2xl font-bold text-white tracking-wider flex items-center gap-2">
                    <Wallet className="text-cyan-400" />
                    帳戶儀表板 <span className="text-sm font-normal text-zinc-500 ml-2">即時綜合視角</span>
                </h1>
                <button type="button" onClick={fetchData} className="p-2 bg-zinc-800 rounded hover:bg-zinc-700 transition" disabled={loading}>
                    <RefreshCw className={cn("w-5 h-5 text-zinc-400", loading && "animate-spin")} />
                </button>
            </div>

            {error && (
                <div className="p-4 bg-red-500/10 border border-red-500/50 text-red-500 rounded-xl font-bold text-sm">
                    {error} (若首次使用，請確認是否已至 ApiSettings 綁定 BingX 密鑰)
                </div>
            )}

            {/* Top Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-5 shadow-xl relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-4 opacity-5">
                        <Wallet className="w-24 h-24" />
                    </div>
                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2">總權益 (Equity)</p>
                    <p className="text-3xl font-black text-cyan-400 font-mono">
                        {loading && !balance ? '---' : `$${equity.toFixed(2)}`}
                    </p>
                    <p className="text-xs text-zinc-600 mt-2">可用資金 + 未實現盈虧</p>
                </div>

                <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-5 shadow-xl relative overflow-hidden">
                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2">錢包餘額 (Balance)</p>
                    <p className="text-2xl font-bold text-white font-mono">
                        {loading && !balance ? '---' : `$${rawBalance.toFixed(2)}`}
                    </p>
                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mt-4 mb-1">使用中保證金</p>
                    <p className="text-lg font-bold text-zinc-300 font-mono">
                        {loading && !balance ? '---' : `$${totalMargin.toFixed(2)}`}
                    </p>
                </div>

                <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-5 shadow-xl relative overflow-hidden">
                    <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest mb-2">未實現盈虧 (Unrealized PNL)</p>
                    <p className={cn("text-3xl font-black font-mono flex items-center gap-2", 
                        unrealizedPnL > 0 ? "text-emerald-400" : unrealizedPnL < 0 ? "text-red-400" : "text-zinc-300"
                    )}>
                        {loading && !balance ? '---' : (
                            <>
                                {unrealizedPnL > 0 ? '+' : ''}{unrealizedPnL.toFixed(2)}
                            </>
                        )}
                    </p>
                    <p className="text-xs text-zinc-600 mt-2">所有開倉部位之合計盈虧</p>
                </div>

                <div className={cn("border rounded-xl p-5 shadow-xl relative overflow-hidden", 
                    marginRatio > 80 ? "bg-red-950/30 border-red-900" : "bg-zinc-950/80 border-zinc-900"
                )}>
                    <div className="flex items-center justify-between mb-2">
                        <p className="text-xs font-bold text-zinc-500 uppercase tracking-widest">爆倉風險 / 保證金率</p>
                        {riskIcon}
                    </div>
                    <p className={cn("text-3xl font-black font-mono", riskColor)}>
                        {loading && !balance ? '---' : `${marginRatio.toFixed(2)}%`}
                    </p>
                    <p className={cn("text-xs mt-2 font-bold", riskColor)}>{loading && !balance ? '---' : riskLevel}</p>
                </div>
            </div>

            {/* AI Insight Box */}
            <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-5 flex items-start gap-4">
                <div className="p-3 bg-cyan-500/10 rounded-full shrink-0">
                    <Zap className="w-6 h-6 text-cyan-400" />
                </div>
                <div>
                    <h3 className="text-cyan-400 font-bold text-sm tracking-widest uppercase mb-1">AI 帳戶診斷書</h3>
                    <p className="text-zinc-300 text-sm leading-relaxed">
                        {!loading && balance ? (
                            marginRatio > 80 ? "🚨 您的帳戶淨值面臨極大威脅，極高機率被強制平倉！強烈建議立即手動平倉部分虧損部位，或存入額外保證金。" :
                            unrealizedPnL < 0 && marginRatio > 50 ? "⚠️ 部位處於高度虧損且保證金水位較緊繃，建議重新審視交易策略，必要時設定停損。" :
                            unrealizedPnL > 0 && marginRatio < 30 ? "✅ 帳戶狀態極為健康！部位持有穩定獲利，風險承受度佳，請保持紀律持續觀察趨勢。" :
                            marginRatio === 0 ? "ℹ️ 目前處於空倉觀望狀態。您可以前往「AI 全市場掃描」尋找具有高勝率的潛在交易機會。" :
                            "您的帳戶風險處於可控範圍。請持續緊盯關鍵壓力與支撐位，適時鎖定利潤。"
                        ) : (
                            "正在掃描帳戶狀態..."
                        )}
                    </p>
                </div>
            </div>

            {/* AI Warning Banner (if risk is high) */}
            {marginRatio > 80 && (
                <div className="bg-red-500/10 border border-red-500 rounded-xl p-4 flex items-start gap-4">
                    <div className="p-2 bg-red-500/20 rounded-full">
                        <AlertTriangle className="w-6 h-6 text-red-500 blink" />
                    </div>
                    <div>
                        <h3 className="text-red-500 font-bold text-lg">系統緊急警告：面臨爆倉風險</h3>
                        <p className="text-red-200 text-sm mt-1">
                            您的保證金使用率已高達 {marginRatio.toFixed(2)}%，部位承受巨大虧損風險。
                            <strong className="block mt-2">AI 建議：立即手動平倉部分虧損部位，或存入保證金，避免被交易所強制清算。</strong>
                        </p>
                    </div>
                </div>
            )}

            {/* Positions List */}
            <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl overflow-hidden shadow-xl">
                <div className="p-5 border-b border-zinc-900 flex items-center gap-2">
                    <PieChart className="w-5 h-5 text-purple-400" />
                    <h2 className="font-bold text-zinc-300">目前持有部位 (Positions)</h2>
                    <span className="ml-auto bg-zinc-800 text-zinc-300 text-xs px-2 py-1 rounded-full font-bold">
                        {positions.length}
                    </span>
                </div>
                
                {posArray.length === 0 ? (
                    <div className="p-8 text-center text-zinc-500 bg-zinc-900/20">
                        目前沒有持有任何合約部位。
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 p-5">
                        {posArray.map((p, i) => {
                            const pnl = parseFloat(p.unrealizedProfit || p.unrealizedPnl || p.pnl || '0') || 0;
                            const isLong = p.positionSide === 'LONG' || parseFloat(p.positionAmt) > 0;
                            
                            return (
                                <div key={i} className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 relative overflow-hidden group hover:border-zinc-700 transition">
                                    <div className={cn("absolute top-0 left-0 w-1 h-full", isLong ? "bg-emerald-500" : "bg-red-500")} />
                                    
                                    <div className="flex justify-between items-start mb-3">
                                        <div>
                                            <h3 className="font-black text-lg text-white flex items-center gap-2">
                                                {p.symbol}
                                                <span className={cn("text-xs px-2 py-0.5 rounded font-bold", 
                                                    isLong ? "bg-emerald-500/20 text-emerald-400" : "bg-red-500/20 text-red-400"
                                                )}>
                                                    {isLong ? '做多' : '做空'} {p.leverage}x
                                                </span>
                                            </h3>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] text-zinc-500 font-bold uppercase mb-1">未實現盈虧</p>
                                            <p className={cn("font-mono font-bold text-lg", pnl >= 0 ? "text-emerald-400" : "text-red-400")}>
                                                {pnl >= 0 ? '+' : ''}{pnl.toFixed(4)}
                                            </p>
                                        </div>
                                    </div>
                                    
                                    <div className="grid grid-cols-2 gap-3 mt-4 pt-3 border-t border-zinc-800/50">
                                        <div>
                                            <p className="text-[10px] text-zinc-500 uppercase">持倉量</p>
                                            <p className="text-zinc-300 font-mono text-sm">{p.positionAmt}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] text-zinc-500 uppercase">保證金</p>
                                            <p className="text-zinc-300 font-mono text-sm">${parseFloat(p.margin).toFixed(2)}</p>
                                        </div>
                                        <div>
                                            <p className="text-[10px] text-zinc-500 uppercase">開倉均價</p>
                                            <p className="text-zinc-300 font-mono text-sm">{p.avgPrice}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] text-zinc-500 uppercase text-orange-400/80">預計爆倉價</p>
                                            <p className="text-orange-400 font-mono text-sm">
                                                {parseFloat(p.liquidationPrice || p.liqPrice || '0') > 0 ? (p.liquidationPrice || p.liqPrice) : '--'}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
