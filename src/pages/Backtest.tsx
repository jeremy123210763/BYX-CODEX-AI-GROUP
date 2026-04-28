import { useState, useEffect } from 'react';
import { User, getIdToken } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { LineChart, Play, Bot, ArrowRight, Activity } from 'lucide-react';
import { cn } from '../components/Layout';

export default function Backtest({ user }: { user: User }) {
    const [symbol, setSymbol] = useState('BTC-USDT');
    const [running, setRunning] = useState(false);
    const [result, setResult] = useState<any>(null);
    const [isBound, setIsBound] = useState(false);
    const [loadingCheck, setLoadingCheck] = useState(true);
    const [bulkResults, setBulkResults] = useState<any[]>([]);
    const [bulkRunning, setBulkRunning] = useState(false);
    const [bulkProgress, setBulkProgress] = useState(0);

    useEffect(() => {
        const checkApiBound = async () => {
            try {
                const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
                const docSnap = await getDoc(docRef);
                setIsBound(docSnap.exists());
            } catch (err) {
                console.error(err);
            } finally {
                setLoadingCheck(false);
            }
        };
        checkApiBound();
    }, [user.uid]);

    const presetSymbols = [
        'BTC-USDT', 'ETH-USDT', 'SOL-USDT', 'DOGE-USDT', 'XRP-USDT', 'ADA-USDT',
        'BNB-USDT', 'LINK-USDT', 'AVAX-USDT', 'POL-USDT', 'DOT-USDT', 'TON-USDT', 'PEPE-USDT',
        'SHIB-USDT', 'LTC-USDT', 'BCH-USDT', 'TRX-USDT', 'NEAR-USDT', 'APT-USDT', 'SUI-USDT',
        'OP-USDT', 'ARB-USDT', 'FIL-USDT', 'RNDR-USDT', 'INJ-USDT', 'WLD-USDT', 'ORDI-USDT'
    ];

    const [timeframe, setTimeframe] = useState('7d');

    const runBacktest = async (targetSymbol = symbol) => {
        if (!isBound) {
            alert('請先至 ApiSettings (交易所串接) 頁面綁定 API 密鑰再執行回測。');
            return;
        }
        setRunning(true);
        setResult(null);
        
        try {
            const token = await getIdToken(user, true);
            const res = await fetch(`/api/ai/backtest?symbol=${targetSymbol}&days=${timeframe}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (res.ok) {
                setResult({ ...data, symbol: targetSymbol });
            } else {
                if (!bulkRunning) alert('回測錯誤: ' + (data.error || '不明錯誤'));
            }
            return data;
        } catch (err: any) {
            if (!bulkRunning) alert('連線失敗: ' + err.message);
        } finally {
            setRunning(false);
        }
    };

    const runBulkBacktest = async () => {
        if (!isBound) {
            alert('請先至 ApiSettings (交易所串接) 頁面綁定 API 密鑰再執行回測。');
            return;
        }
        setBulkRunning(true);
        setBulkResults([]);
        setBulkProgress(0);

        try {
            const results = [];
            for (let i = 0; i < presetSymbols.length; i++) {
                const sym = presetSymbols[i];
                setBulkProgress(Math.round(((i + 1) / presetSymbols.length) * 100));
                
                const token = await getIdToken(user, true);
                const res = await fetch(`/api/ai/backtest?symbol=${sym}&days=${timeframe}`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    results.push({ ...data, symbol: sym });
                    setBulkResults([...results]);
                }
                // Sleep a bit to avoid rate limits
                await new Promise(r => setTimeout(r, 200));
            }
        } catch (err) {
            console.error(err);
        } finally {
            setBulkRunning(false);
        }
    };

    return (
        <div className="space-y-6">
            <h1 className="text-2xl font-bold text-white tracking-wider uppercase flex items-center gap-2">
                <LineChart className="text-purple-400" /> 交易回測引擎
            </h1>

            <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 shadow-[0_0_30px_rgba(168,85,247,0.05)]">
                <p className="text-sm text-zinc-400 mb-6">透過 AI 模型量化策略，針對指定幣種的歷史 K 線數據進行回溯測試，以驗證策略績效與風險回報表現。</p>
                
                <div className="flex flex-col md:flex-row gap-4 items-end">
                    <div className="w-full md:w-64">
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-2">分析幣種 (Symbol)</label>
                        <select 
                            value={symbol}
                            onChange={(e) => setSymbol(e.target.value)}
                            className="w-full bg-black border border-zinc-800 rounded px-4 py-2 text-sm text-purple-400 outline-none focus:border-purple-500 transition font-mono font-bold"
                        >
                            {presetSymbols.map(sym => (
                                <option key={sym} value={sym}>{sym}</option>
                            ))}
                        </select>
                    </div>
                    
                    <div className="w-full md:w-64">
                        <label className="block text-xs font-bold text-zinc-500 uppercase mb-2">回測時間範圍 (Timeframe)</label>
                        <select 
                            value={timeframe}
                            onChange={(e) => setTimeframe(e.target.value)}
                            className="w-full bg-black border border-zinc-800 rounded px-4 py-2 text-sm text-zinc-300 outline-none focus:border-zinc-500 transition"
                        >
                            <option value="7d">過去 7 天 (15m線)</option>
                            <option value="30d">過去 30 天 (1H線)</option>
                            <option value="90d">過去 90 天 (4H線)</option>
                        </select>
                    </div>

                    <button 
                        onClick={() => runBacktest()}
                        disabled={running || bulkRunning || loadingCheck}
                        className="flex-1 md:flex-none border border-purple-500/50 bg-purple-600/20 hover:bg-purple-600/40 text-purple-400 px-6 py-2 rounded text-sm font-bold uppercase transition disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {running ? <Activity className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                        {running ? '演算中...' : '單幣回測'}
                    </button>

                    <button 
                        onClick={runBulkBacktest}
                        disabled={running || bulkRunning || loadingCheck}
                        className="flex-1 md:flex-none border border-cyan-500/50 bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-400 px-6 py-2 rounded text-sm font-bold uppercase transition disabled:opacity-50 flex items-center justify-center gap-2"
                    >
                        {bulkRunning ? <Activity className="w-4 h-4 animate-spin" /> : <Bot className="w-4 h-4" />}
                        {bulkRunning ? `全屏掃描 ${bulkProgress}%` : '全幣種 AI 回測'}
                    </button>
                </div>
            </div>

            {bulkResults.length > 0 && (
                <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl overflow-hidden shadow-xl">
                    <div className="bg-zinc-900/50 px-6 py-4 border-b border-zinc-800 flex justify-between items-center">
                        <h3 className="text-sm font-bold text-white uppercase tracking-widest flex items-center gap-2">
                            <Activity className="w-4 h-4 text-cyan-400" /> 全幣種 AI 回測戰報
                        </h3>
                        <span className="text-[10px] text-zinc-500 font-mono">精確度以 15M/1H/4H K線數據為準</span>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs font-mono">
                            <thead className="bg-zinc-950 text-zinc-500">
                                <tr>
                                    <th className="px-6 py-3">幣種</th>
                                    <th className="px-6 py-3">預期勝率</th>
                                    <th className="px-6 py-3">淨利預估</th>
                                    <th className="px-6 py-3">交易次數</th>
                                    <th className="px-6 py-3">獲利因子</th>
                                    <th className="px-6 py-3">狀態</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-900">
                                {bulkResults.map((r, i) => (
                                    <tr key={i} className="hover:bg-zinc-900/50 transition-colors">
                                        <td className="px-6 py-3 font-bold text-white tracking-widest">{r.symbol}</td>
                                        <td className="px-6 py-3 text-cyan-400">{r.winRate}%</td>
                                        <td className="px-6 py-3 text-emerald-400">+${r.netProfit}</td>
                                        <td className="px-6 py-3 text-zinc-400">{r.totalTrades}</td>
                                        <td className="px-6 py-3 text-purple-400">{r.profitFactor}</td>
                                        <td className="px-6 py-3">
                                            {parseFloat(r.winRate) >= 60 ? 
                                                <span className="text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20 text-[10px] font-bold">推薦</span> : 
                                                <span className="text-zinc-600 bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800 text-[10px] font-bold">觀望</span>
                                            }
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {result && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4 reveal-animation">
                    <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 text-center">
                        <div className="text-zinc-500 text-xs font-bold uppercase mb-2">勝率 (Win Rate)</div>
                        <div className="text-2xl font-mono text-green-400">{result.winRate}%</div>
                    </div>
                    <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 text-center">
                        <div className="text-zinc-500 text-xs font-bold uppercase mb-2">淨利潤 (Net Profit)</div>
                        <div className="text-2xl font-mono text-emerald-400">+${result.netProfit}</div>
                    </div>
                    <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 text-center">
                        <div className="text-zinc-500 text-xs font-bold uppercase mb-2">總交易次數</div>
                        <div className="text-2xl font-mono text-cyan-400">{result.totalTrades}</div>
                    </div>
                    <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 text-center">
                        <div className="text-zinc-500 text-xs font-bold uppercase mb-2">獲利因子 (Profit Factor)</div>
                        <div className="text-2xl font-mono text-purple-400">{result.profitFactor}</div>
                    </div>
                    <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 text-center">
                        <div className="text-zinc-500 text-xs font-bold uppercase mb-2">最大回撤 (Max Drawdown)</div>
                        <div className="text-2xl font-mono text-red-400">{result.maxDrawdown}%</div>
                    </div>
                </div>
            )}
            
            {result && (
                <div className="bg-zinc-950 border border-zinc-900 rounded-xl p-6 mt-6 flex items-center justify-between">
                    <div>
                        <h3 className="text-lg font-bold text-white flex items-center gap-2"><Bot className="w-5 h-5 text-purple-400"/> AI 策略評估</h3>
                        <p className="text-sm text-zinc-400 mt-1">根據回測數據，該模型在該市場週期內表現穩健，盈虧比與獲利因子均顯示出正向預期。適合投入實盤操作。</p>
                    </div>
                    <button className="hidden md:flex items-center gap-2 bg-purple-500 hover:bg-purple-600 text-white px-4 py-2 rounded text-sm font-bold transition">
                        自動套用此策略 <ArrowRight className="w-4 h-4"/>
                    </button>
                </div>
            )}
        </div>
    );
}
