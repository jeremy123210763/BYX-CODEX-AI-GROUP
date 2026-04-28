import React, { useEffect, useState } from 'react';
import { User, getIdToken } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import TradingViewWidget from '../components/TradingViewWidget';
import { Activity, Brain, Target, Search, DollarSign, ShieldCheck, Key, TrendingUp, TrendingDown, RefreshCw, Clock, Lock, XCircle, AlertCircle, Zap } from 'lucide-react';
import { cn } from '../components/Layout';
import { generateQuantPrediction } from '../lib/quantLogic';
import { motion, AnimatePresence } from 'framer-motion';

export default function Dashboard({ user }: { user: User }) {
    const [symbol, setSymbol] = useState('BTC-USDT');
    const [searchInput, setSearchInput] = useState('');
    const [prediction, setPrediction] = useState<any>(null);
    const [loadingPred, setLoadingPred] = useState(false);
    const [volume, setVolume] = useState('10');
    const [leverage, setLeverage] = useState('10');
    const [amountPercent, setAmountPercent] = useState(10); // Percentage of equity
    const [tradeMode, setTradeMode] = useState<'SCALP' | 'SWING' | 'POSITION'>('SCALP');
    const [placingOrder, setPlacingOrder] = useState(false);
    const [equity, setEquity] = useState<string | null>(null);
    const [unPnl, setUnPnl] = useState<string | null>(null);
    const [balanceVal, setBalanceVal] = useState<number>(0);
    const [stopLoss, setStopLoss] = useState('');
    const [tp1, setTp1] = useState('');
    const [tp2, setTp2] = useState('');
    const [tp3, setTp3] = useState('');
    const [dynamicPairs, setDynamicPairs] = useState<string[]>([]);
    const [filteredPairs, setFilteredPairs] = useState<string[]>([]);
    const [symbolInfoMap, setSymbolInfoMap] = useState<Record<string, any>>({});
    const [hasApiKeys, setHasApiKeys] = useState<boolean | null>(null);
    const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null);
    const [toast, setToast] = useState<{msg: string, type: 'error'|'success'|'info'} | null>(null);
    const [confirmDialog, setConfirmDialog] = useState<{msg: string, onConfirm: () => void} | null>(null);
    const [interval, setIntervalVal] = useState('5m');

    useEffect(() => {
        const unsubscribeSub = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
            if (docSnap.exists() && docSnap.data().subscription_end_date) {
                const endDate = new Date(docSnap.data().subscription_end_date);
                setIsSubscribed(endDate > new Date());
            } else {
                setIsSubscribed(user.email === 'pengyinxun@gmail.com');
            }
        });

        const unsubscribeApi = onSnapshot(doc(db, 'users', user.uid, 'private', 'api_keys'), (docSnap) => {
            setHasApiKeys(docSnap.exists());
        });

        return () => {
            unsubscribeSub();
            unsubscribeApi();
        };
    }, [user.uid, user.email]);

    useEffect(() => {
        const fetchSymbols = async () => {
            try {
                const res = await fetch('/api/bingx/symbols');
                const data = await res.json();
                if (data && data.code === 0 && data.data) {
                    const map: Record<string, any> = {};
                    data.data.forEach((sym: any) => {
                        map[sym.symbol] = sym;
                    });
                    setSymbolInfoMap(map);
                    const symbols = data.data.map((item: any) => item.symbol);
                    setDynamicPairs(symbols);
                    setFilteredPairs(symbols);
                }
            } catch (err) {
                console.error("Failed to fetch symbols", err);
            }
        };
        fetchSymbols();
    }, []);

    const showToast = (msg: any, type: 'error'|'success'|'info' = 'info') => {
        const textMsg = typeof msg === 'string' ? msg : JSON.stringify(msg);
        setToast({msg: textMsg, type});
        setTimeout(() => setToast(null), 3000);
    };

    // Unified Amount/Volume updater
    const updateAmount = (val: string, fromSlider: boolean = false) => {
        setVolume(val);
        const v = parseFloat(val) || 0;
        const total = balanceVal > 0 ? balanceVal : 1000;
        
        if (!fromSlider && total > 0) {
            const p = Math.min(Math.round((v / total) * 100), 100);
            setAmountPercent(p || 1);
        }
        
        // Auto-leverage sync
        if (symbolInfoMap[symbol] && prediction) {
            const info = symbolInfoMap[symbol];
            const price = parseFloat(prediction.latestPrice || prediction.entryPoint || '0');
            if (price > 0 && v > 0) {
                const minNotional = parseFloat(info.minQty || '0.0001') * price * 1.05;
                const currentLev = parseFloat(leverage);
                if (v * currentLev < minNotional) {
                    const reqLev = Math.ceil(minNotional / v);
                    setLeverage(Math.min(reqLev, 50).toString());
                }
            }
        }
    };

    const presetSymbols = dynamicPairs.length > 0 ? dynamicPairs : [
        'BTC-USDT', 'ETH-USDT', 'SOL-USDT', 'DOGE-USDT', 'XRP-USDT', 'ADA-USDT',
        'BNB-USDT', 'LINK-USDT', 'AVAX-USDT', 'POL-USDT', 'DOT-USDT'
    ];

    const [recentHistory, setRecentHistory] = useState<any[]>([]);
    const [loadingHistory, setLoadingHistory] = useState(false);

    useEffect(() => {
        let mounted = true;
        if (mounted) {
            fetchPrediction(symbol);
            fetchEquity();
            fetchRecentHistory();
        }
        return () => { mounted = false; };
    }, [symbol]);

    const fetchRecentHistory = async () => {
        setLoadingHistory(true);
        try {
            const token = await getIdToken(user, true); // Force refresh token
            const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
            const docSnap = await getDoc(docRef);
            
            const headers: any = { 'Authorization': `Bearer ${token}` };
            if (docSnap.exists()) {
                const apiData = docSnap.data();
                headers['x-bingx-api-key'] = apiData.bingx_api_key_encrypted;
                headers['x-bingx-secret-key'] = apiData.bingx_secret_key_encrypted;
            }

            const res = await fetch(`/api/bingx/history?symbol=${symbol}&limit=5`, { headers });
            if (res.ok) {
                const data = await res.json();
                setRecentHistory(Array.isArray(data) ? data.slice(0, 5) : []);
            } else {
                console.warn('[Dashboard] Recent history fetch failed with status:', res.status);
            }
        } catch (e: any) {
            console.error('[Dashboard] Failed to fetch recent history', e.message);
        } finally {
            setLoadingHistory(false);
        }
    };

    const fetchEquity = async () => {
        try {
            const token = await getIdToken(user, true); // Force refresh token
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
            
            if (!balRes.ok || !posRes.ok) {
                console.warn('[Dashboard] Equity/Balance fetch partially failed');
                return;
            }

            const balData = await balRes.json();
            const posData = await posRes.json();

            // Usually bingx API returns data.data.balance.equity or similar
            let currentEquity = 0;
            let currentPnl = 0;
            
            if (posData && Array.isArray(posData)) {
                currentPnl = posData.reduce((acc: number, p: any) => acc + (parseFloat(p.unrealizedProfit) || 0), 0);
            }

            const rawB = balData;
            if (rawB) {
                const bVal = rawB.equity || rawB.balance || rawB.accountEquity || rawB.availableMargin || (rawB.balance && typeof rawB.balance === 'object' ? (rawB.balance.equity || rawB.balance.balance) : '0');
                const b = parseFloat(String(bVal));
                
                setBalanceVal(b || 0);
                const eqVal = parseFloat(String(rawB.equity || bVal || '0'));
                currentEquity = eqVal + currentPnl;
                setEquity((currentEquity || 0).toFixed(2));
            }
            setUnPnl(currentPnl.toFixed(2));
        } catch (e) {
            console.error('Failed to fetch equity', e);
        }
    };

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        if (searchInput.trim()) {
            let s = searchInput.trim().toUpperCase();
            if (!s.includes('-') && s.length > 3) {
                if (s.endsWith('USDT')) s = s.replace('USDT', '-USDT');
            }
            if (!s.includes('-')) s = s + '-USDT';
            setSymbol(s);
            setSearchInput('');
        }
    };

    const fetchPrediction = async (targetSymbol = symbol, targetInterval = interval) => {
        setLoadingPred(true);
        setPrediction(null);
        try {
            const token = await getIdToken(user, true);
            const res = await fetch(`/api/ai/predict/data?symbol=${targetSymbol}&interval=${targetInterval}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const indicatorData = await res.json();
            if (!res.ok) {
                console.warn('[Dashboard] fetchPrediction failed:', indicatorData);
                // Only show toast if user actually clicked refresh, but here we can't easily tell. 
                // We will render the error state in the UI instead of a popup toast bug code.
                setPrediction({ 
                    suggestion: 'HOLD', 
                    reason: indicatorData.error || indicatorData.details || '分析失敗，請稍後再試。' 
                });
                return;
            }
            
            const predictionData = generateQuantPrediction(targetSymbol, indicatorData, tradeMode);
            setPrediction(predictionData);
            setStopLoss(predictionData.stopLoss?.toString() || '');
            setTp1(predictionData.tp1?.toString() || '');
            setTp2(predictionData.tp2?.toString() || '');
            setTp3(predictionData.tp3?.toString() || '');
            setLeverage(predictionData.leverage?.toString() || '10');

        } catch (err: any) {
            console.error('Fetch Prediction Error:', err);
            showToast('連線失敗或發生預期外的錯誤：' + (err.message || '未知錯誤'), 'error');
        } finally {
            setLoadingPred(false);
        }
    };

    const executeTrade = async () => {
        if (!prediction || placingOrder) return;
        
        if (prediction.suggestion === 'HOLD') {
            showToast('AI 建議目前觀望，不建議下單。', 'info');
            return;
        }

        setConfirmDialog({
            msg: `確定要根據 AI 分析執行 ${symbol} 的 ${prediction.suggestion === 'BUY' ? '做多' : '做空'} 交易嗎？`,
            onConfirm: () => performOrderRequest()
        });
    };

    const performOrderRequest = async () => {
        setConfirmDialog(null);
        setPlacingOrder(true);
        const toastId = showToast('正在提交預測訂單到交易所...', 'info');
        try {
            const token = await getIdToken(user, true);
            
            const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
            const docSnap = await getDoc(docRef);
            if (!docSnap.exists()) {
                showToast('請先至 ApiSettings 頁面綁定 BingX 交易所密鑰', 'error');
                setPlacingOrder(false);
                return;
            }
            const apiData = docSnap.data();
            if (!apiData) {
                showToast('API 密鑰資料異常，請重新綁定', 'error');
                setPlacingOrder(false);
                return;
            }
            const { bingx_api_key_encrypted, bingx_secret_key_encrypted } = apiData;

            const side = prediction.suggestion; // 'BUY' or 'SELL'
            const positionSide = side === 'BUY' ? 'LONG' : 'SHORT';
            const price = parseFloat(prediction.price || prediction.entryPoint || prediction.latestPrice);
            const amt = parseFloat(volume);
            const lev = parseFloat(leverage || '10');
            
            if (isNaN(amt) || amt <= 0) {
                showToast('請輸入有效的下單金額', 'error');
                setPlacingOrder(false);
                return;
            }

            if (isNaN(price) || price <= 0) {
                showToast('無效的入場價格，請刷新預測信號', 'error');
                setPlacingOrder(false);
                return;
            }

            const calculatedQuantity = (amt * lev) / price;
            if (isNaN(calculatedQuantity) || calculatedQuantity <= 0) {
                showToast('計算出的下單數量無效', 'error');
                setPlacingOrder(false);
                return;
            }

            const payload = {
                symbol,
                side,
                positionSide,
                type: 'MARKET',
                quantity: calculatedQuantity,
                leverage: lev.toString(),
                stopLoss: stopLoss,
                takeProfit: tp1,
                tp1: tp1,
                tp2: tp2,
                tp3: tp3
            };

            const res = await fetch('/api/bingx/order', {
                method: 'POST',
                headers: { 
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json',
                    'x-bingx-api-key': bingx_api_key_encrypted,
                    'x-bingx-secret-key': bingx_secret_key_encrypted
                },
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            
            if (res.ok) {
                showToast(`下單成功！單號: ${data.orderId || 'OK'}`, 'success');
                setPrediction(null);
                fetchEquity();
            } else {
                showToast(`下單失敗: ${data.error || '交易所拒絕或密鑰未綁定'}`, 'error');
            }
        } catch (err: any) {
            console.error('Failed to execute order', err);
            showToast(`下單過程發生錯誤: ${err.message}`, 'error');
        } finally {
            setPlacingOrder(false);
        }
    };

    return (
        <div className="space-y-6 flex flex-col h-full min-h-0">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-8">
                <div className="flex flex-col">
                    <h1 className="text-3xl md:text-4xl font-black text-white tracking-widest uppercase flex items-center gap-3">
                        <div className="p-2 bg-gradient-to-br from-purple-600 to-indigo-600 rounded-lg shadow-[0_0_15px_rgba(168,85,247,0.4)]">
                            <Brain className="w-6 h-6 text-white" />
                        </div>
                        BingX 智慧量化 <span className="text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-emerald-400">Pro</span>
                    </h1>
                    <div className="text-xs text-zinc-500 mt-1 font-bold uppercase tracking-widest flex items-center gap-2">
                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                        雲端引擎實時鏈接中
                    </div>
                </div>
                
                {equity !== null && (
                    <div className="bg-zinc-950/80 border border-zinc-900 px-8 py-4 rounded-2xl flex items-center gap-10 shadow-xl backdrop-blur-md group hover:border-cyan-500/50 transition-all">
                        <div className="flex flex-col items-end">
                            <span className="text-[11px] text-zinc-500 font-bold uppercase tracking-widest mb-2 group-hover:text-cyan-400">當前權益 (Equity)</span>
                            <div className="flex items-baseline gap-2">
                                <span className="text-xs text-zinc-600 font-bold">USDT</span>
                                <span className="text-3xl font-black text-white font-mono tracking-tighter">{equity}</span>
                            </div>
                        </div>
                        {unPnl !== null && (
                            <div className="flex flex-col items-end border-l border-zinc-800 pl-8">
                                <span className="text-[11px] text-zinc-500 font-bold uppercase tracking-widest mb-2">未實現盈虧</span>
                                <span className={cn("text-2xl font-black font-mono tracking-tighter", parseFloat(unPnl) >= 0 ? "text-emerald-400" : "text-red-400")}>
                                    {parseFloat(unPnl) >= 0 ? '+' : ''}{unPnl}
                                </span>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <div className="bg-zinc-950/80 border border-zinc-900 rounded-2xl p-5 shadow-[0_0_40px_rgba(34,211,238,0.03)] backdrop-blur-sm">
                <div className="flex flex-col md:flex-row items-center gap-5">
                    <div className="flex items-center gap-3 w-full md:w-auto">
                        <div className="bg-zinc-900 p-2 rounded-lg">
                            <Target className="w-4 h-4 text-cyan-400" />
                        </div>
                        <select 
                            value={presetSymbols.includes(symbol) ? symbol : ''}
                            onChange={(e) => {
                                if (e.target.value) setSymbol(e.target.value);
                            }}
                            className="flex-1 md:w-48 bg-zinc-900 border border-zinc-800 rounded-xl px-4 py-2.5 text-sm text-white outline-none focus:ring-2 focus:ring-cyan-500/20 focus:border-cyan-500 transition font-mono font-bold appearance-none cursor-pointer"
                        >
                            <option value="" disabled>快速切換交易對</option>
                            {presetSymbols.map(sym => (
                                <option key={sym} value={sym}>{sym}</option>
                            ))}
                        </select>
                    </div>
                    
                    <div className="hidden md:block w-px h-8 bg-zinc-900" />

                    <form onSubmit={handleSearch} className="flex relative items-center w-full md:max-w-md group">
                        <div className="absolute left-4 text-zinc-600 group-focus-within:text-cyan-400 transition-colors">
                            <Search className="w-4 h-4" />
                        </div>
                        <input
                            required
                            placeholder="手動搜尋標的 (如: SOL, ETH, PEPE)"
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            className="w-full bg-zinc-900 border border-zinc-800 group-hover:border-zinc-700 focus:border-cyan-500 text-white placeholder-zinc-600 rounded-xl pl-11 pr-4 py-2.5 text-sm outline-none transition uppercase font-bold"
                        />
                        <button type="submit" className="absolute right-2 px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-400 rounded-lg text-[10px] font-black uppercase tracking-widest transition">
                            搜尋
                        </button>
                    </form>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
                
                {/* Advanced Chart & History */}
                <div className="lg:col-span-2 space-y-6 flex flex-col h-full overflow-hidden">
                    <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-4 shadow-[0_0_30px_rgba(34,211,238,0.05)] flex flex-col h-[350px] md:h-[450px] overflow-hidden">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-widest">{symbol} 全功能分析圖表</h2>
                            <div className="flex items-center gap-2">
                                <span className="text-[10px] text-zinc-600 font-bold uppercase">專業版圖表已就緒</span>
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            </div>
                        </div>
                        <div className="flex-1 w-full relative">
                            <TradingViewWidget symbol={symbol} />
                        </div>
                    </div>

                    {/* Recent History Preview */}
                    <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-5 shadow-xl flex-1 min-h-[200px] flex flex-col overflow-hidden">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-sm font-bold text-zinc-400 uppercase tracking-widest flex items-center gap-2">
                                <Activity className="w-4 h-4 text-cyan-400" /> 該幣種近期交易動態
                            </h2>
                            <button onClick={fetchRecentHistory} className="text-[10px] text-zinc-500 hover:text-cyan-400 uppercase font-black transition flex items-center gap-1">
                                <RefreshCw className={cn("w-3 h-3", loadingHistory && "animate-spin")} />
                                重新同步
                            </button>
                        </div>
                        
                        <div className="flex-1 overflow-auto custom-scrollbar">
                            {recentHistory.length > 0 ? (
                                <table className="w-full text-left text-xs text-zinc-400">
                                    <thead className="sticky top-0 bg-zinc-950 text-zinc-600 uppercase font-bold border-b border-zinc-900">
                                        <tr>
                                            <th className="pb-2 font-normal">時間</th>
                                            <th className="pb-2 font-normal">方向</th>
                                            <th className="pb-2 font-normal text-right">數量</th>
                                            <th className="pb-2 font-normal text-right">實現 PNL</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-900">
                                        {recentHistory.map((h, i) => {
                                            const pnl = parseFloat(h.pnl || h.income || h.realizedPnl || '0');
                                            const time = h.time || h.updateTime || h.createTime;
                                            return (
                                                <tr key={i} className="hover:bg-zinc-900/40 transition-colors">
                                                    <td className="py-2.5 font-mono text-[10px]">
                                                        {time ? new Date(parseInt(time.toString())).toLocaleTimeString() : '-'}
                                                    </td>
                                                    <td className="py-2.5">
                                                        <span className={cn(
                                                            "px-1.5 py-0.5 rounded-[4px] text-[9px] font-black uppercase",
                                                            (h.side === 'BUY' || h.side === 'LONG') ? "bg-emerald-500/10 text-emerald-400" : "bg-red-500/10 text-red-400"
                                                        )}>
                                                            {(h.side === 'BUY' || h.side === 'LONG') ? '多' : '空'}
                                                        </span>
                                                    </td>
                                                    <td className="py-2.5 text-right font-mono">{h.quantity || h.amount || '-'}</td>
                                                    <td className={cn(
                                                        "py-2.5 text-right font-mono font-bold",
                                                        pnl > 0 ? "text-emerald-400" : pnl < 0 ? "text-red-400" : "text-zinc-600"
                                                    )}>
                                                        {pnl > 0 ? '+' : ''}{pnl.toFixed(2)}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            ) : (
                                <div className="h-full flex flex-col items-center justify-center text-zinc-600 space-y-2 opacity-40">
                                    <Clock className="w-8 h-8" />
                                    <span className="text-[10px] font-bold uppercase tracking-widest">目前無近期成交紀錄</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* AI Prediction Core */}
                <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 shadow-[0_0_30px_rgba(168,85,247,0.05)] flex flex-col h-full overflow-y-auto relative">
                    {/* Access Locks */}
                    {isSubscribed === false && (
                        <div className="absolute inset-0 z-40 bg-zinc-950/90 backdrop-blur-md flex items-center justify-center p-6 text-center rounded-2xl">
                            <div className="max-w-xs space-y-6">
                                <div className="w-20 h-20 bg-amber-500/10 border border-amber-500/30 rounded-full flex items-center justify-center mx-auto shadow-[0_0_30px_rgba(245,158,11,0.1)]">
                                    <Lock className="w-8 h-8 text-amber-500" />
                                </div>
                                <div>
                                    <h3 className="text-xl font-black text-white mb-2 uppercase tracking-tighter">分析引擎已鎖定</h3>
                                    <p className="text-zinc-500 text-sm leading-relaxed font-medium">您目前的通行證已到期或尚未激活，無法查看 AI 決策邏輯。請前往歷史卡密激活。</p>
                                </div>
                                <button 
                                    onClick={() => window.location.href='/license'}
                                    className="w-full py-4 bg-amber-500 hover:bg-amber-400 text-black font-black uppercase tracking-widest rounded-xl transition shadow-lg shadow-amber-500/20"
                                >
                                    解鎖全功能權限
                                </button>
                            </div>
                        </div>
                    )}

                    <div className="flex items-center justify-between mb-8 pb-4 border-b border-zinc-900">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-cyan-500/10 rounded-lg">
                                <Zap className="w-5 h-5 text-cyan-400" />
                            </div>
                            <h2 className="text-sm font-black text-white uppercase tracking-widest">AI 量化決策核心</h2>
                        </div>
                        <button 
                            onClick={() => fetchPrediction()} 
                            disabled={loadingPred}
                            className="p-2 hover:bg-zinc-900 rounded-lg transition-colors group"
                        >
                            <RefreshCw className={cn("w-4 h-4 text-zinc-500", loadingPred && "animate-spin")} />
                        </button>
                    </div>

                    <div className="flex bg-zinc-900/50 p-1 rounded-lg border border-zinc-800 mb-6">
                        {[
                            { label: '短單 (5M)', value: '5m' },
                            { label: '常單 (1H)', value: '1h' },
                            { label: '長波段 (4H)', value: '4h' }
                        ].map(opt => (
                            <button
                                key={opt.value}
                                onClick={() => {
                                    setIntervalVal(opt.value);
                                    fetchPrediction(symbol, opt.value);
                                }}
                                className={cn(
                                    "flex-1 py-1.5 text-[10px] font-bold uppercase rounded transition",
                                    interval === opt.value ? "bg-zinc-800 text-cyan-400 shadow-inner" : "text-zinc-500 hover:text-zinc-300"
                                )}
                            >
                                {opt.label}
                            </button>
                        ))}
                    </div>

                    {prediction ? (
                        <AnimatePresence mode="wait">
                            <motion.div 
                                key={`prediction-${symbol}-${interval}`}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, y: -10 }}
                                className={cn("flex-1 flex flex-col justify-between", isSubscribed === false && "opacity-20 pointer-events-none")}
                            >
                                <div className="space-y-6">
                                    <div className="flex items-end justify-between px-1">
                                        <div className="flex flex-col">
                                            <span className="text-[11px] bg-cyan-500/10 text-cyan-400 px-3 py-1 rounded-lg border border-cyan-500/20 font-black uppercase tracking-widest mb-2 w-fit">{prediction.tradeType || 'SCALP'}</span>
                                            <h3 className="text-zinc-500 text-xs font-black uppercase tracking-widest">目前演算信號</h3>
                                        </div>
                                        <div className={cn(
                                            "text-4xl font-black tracking-tighter leading-none italic",
                                            prediction.suggestion === 'BUY' ? "text-emerald-400 drop-shadow-[0_0_20px_rgba(52,211,153,0.4)]" :
                                            prediction.suggestion === 'SELL' ? "text-red-400 drop-shadow-[0_0_20px_rgba(248,113,113,0.4)]" : "text-zinc-400"
                                        )}>
                                            {prediction.suggestion === 'BUY' ? '做多 LONG' : 
                                             prediction.suggestion === 'SELL' ? '做空 SHORT' : '等待 WAIT'}
                                        </div>
                                    </div>

                                    <div className="space-y-5">
                                        <div className="space-y-2.5">
                                            <div className="flex justify-between items-center px-1">
                                                <div className="flex items-center gap-2">
                                                    <div className="w-1.5 h-1.5 rounded-full bg-cyan-500 animate-pulse" />
                                                    <span className="text-[10px] font-black text-white uppercase tracking-[0.2em]">AI 量化置信度</span>
                                                </div>
                                                <span className="text-cyan-400 font-mono text-sm font-black">{prediction.confidenceScore || 0}%</span>
                                            </div>
                                            <div className="h-1.5 w-full bg-zinc-900 rounded-full overflow-hidden border border-zinc-800/50">
                                                <motion.div 
                                                    initial={{ width: 0 }}
                                                    animate={{ width: `${prediction.confidenceScore || 0}%` }}
                                                    className="h-full bg-gradient-to-r from-cyan-600 to-cyan-400 shadow-[0_0_10px_rgba(34,211,238,0.3)]"
                                                />
                                            </div>
                                        </div>

                                        <div className="bg-zinc-900/50 border border-zinc-800 p-5 rounded-2xl relative overflow-hidden group">
                                            <div className="flex items-center gap-2 mb-3">
                                                <Brain className="w-4 h-4 text-cyan-400" />
                                                <span className="text-xs text-zinc-500 font-black uppercase tracking-widest">核心推理路徑 (SYSTEM LOGIC)</span>
                                            </div>
                                            <div className="max-h-48 overflow-y-auto custom-scrollbar">
                                                <p className="text-sm text-zinc-300 leading-relaxed font-bold">
                                                    {prediction.reasoning || "分析資料中..."}
                                                </p>
                                            </div>
                                        </div>

                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="bg-zinc-900/80 border border-zinc-800 p-4 rounded-2xl text-center shadow-lg group hover:border-cyan-500/30 transition-all">
                                                    <div className="text-[10px] text-zinc-600 font-black uppercase tracking-widest mb-2 group-hover:text-cyan-400 underline decoration-cyan-500/20 underline-offset-4 font-sans">參考開倉價</div>
                                                    <div className="text-2xl font-black text-white font-mono tracking-tighter italic">
                                                        ${prediction.latestPrice || prediction.entryPoint || '0.00'}
                                                    </div>
                                                </div>
                                                <div className="bg-zinc-900/80 border border-zinc-800 p-4 rounded-2xl text-center shadow-lg group hover:border-emerald-500/30 transition-all">
                                                    <div className="text-[10px] text-zinc-600 font-black uppercase tracking-widest mb-2 group-hover:text-emerald-400 underline decoration-emerald-500/20 underline-offset-4 font-sans">止盈目標 (TP)</div>
                                                    <div className="flex flex-col gap-0.5">
                                                        <span className="text-base font-black text-emerald-400 font-mono italic tracking-tighter">目標 1 (TP1): ${tp1}</span>
                                                        <span className="text-[11px] font-bold text-emerald-500/60 font-mono italic tracking-tight">目標 2 (TP2): ${tp2}</span>
                                                        <span className="text-[10px] font-bold text-emerald-600/40 font-mono italic tracking-tight">目標 3 (TP3): ${tp3}</span>
                                                    </div>
                                                </div>
                                            </div>

                                        <div className="bg-zinc-900/30 border border-zinc-800/50 p-4 rounded-2xl space-y-4">
                                            <div className="flex items-center gap-2 mb-2">
                                                <Target className="w-3 h-3 text-cyan-400" />
                                                <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">策略參數微調</span>
                                            </div>

                                            <div className="grid grid-cols-3 gap-2">
                                                <div className="space-y-1">
                                                    <label className="text-[8px] text-zinc-600 font-black uppercase tracking-tighter italic">TP1 (50%)</label>
                                                    <input type="text" value={tp1} onChange={(e) => setTp1(e.target.value)} className="w-full bg-black border border-zinc-800/50 rounded-xl px-2 py-2 text-[10px] font-mono outline-none transition text-center text-emerald-400" />
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="text-[8px] text-zinc-600 font-black uppercase tracking-tighter italic">TP2 (30%)</label>
                                                    <input type="text" value={tp2} onChange={(e) => setTp2(e.target.value)} className="w-full bg-black border border-zinc-800/50 rounded-xl px-2 py-2 text-[10px] font-mono outline-none transition text-center text-emerald-500/80" />
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="text-[8px] text-zinc-600 font-black uppercase tracking-tighter italic">TP3 (20%)</label>
                                                    <input type="text" value={tp3} onChange={(e) => setTp3(e.target.value)} className="w-full bg-black border border-zinc-800/50 rounded-xl px-2 py-2 text-[10px] font-mono outline-none transition text-center text-emerald-600/60" />
                                                </div>
                                            </div>

                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-1">
                                                    <label className="text-[8px] text-zinc-600 font-black uppercase tracking-widest">止損 (SL)</label>
                                                    <input type="text" value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} className="w-full bg-black border border-red-900/30 rounded-xl px-3 py-2 text-xs font-mono text-red-500 outline-none" />
                                                </div>
                                                <div className="space-y-1">
                                                    <label className="text-[8px] text-zinc-600 font-black uppercase tracking-widest">槓桿 (Lev)</label>
                                                    <input type="text" value={leverage} onChange={(e) => setLeverage(e.target.value)} className="w-full bg-black border border-purple-900/30 rounded-xl px-3 py-2 text-xs font-mono text-purple-400 outline-none" />
                                                </div>
                                            </div>

                                            <div className="pt-2">
                                                <div className="flex justify-between items-end mb-2">
                                                    <div className="flex flex-col">
                                                        <span className="text-[9px] text-zinc-600 font-black uppercase tracking-widest">投入資金</span>
                                                        <div className="flex items-baseline gap-1">
                                                            <span className="text-2xl font-black text-white font-mono italic">{volume || '0'}</span>
                                                            <span className="text-[10px] text-zinc-700 font-bold">USDT</span>
                                                        </div>
                                                    </div>
                                                    <div className="px-2 py-0.5 bg-cyan-500/10 border border-cyan-500/30 rounded-lg">
                                                        <span className="text-[9px] text-cyan-400 font-black font-mono">{amountPercent}%</span>
                                                    </div>
                                                </div>
                                                <input 
                                                    type="range" min="1" max="100" step="1" 
                                                    value={amountPercent} 
                                                    onChange={(e) => {
                                                        const p = parseInt(e.target.value);
                                                        setAmountPercent(p);
                                                        const total = balanceVal > 0 ? balanceVal : 1000;
                                                        const v = total * (p / 100);
                                                        updateAmount(v.toFixed(2), true);
                                                    }}
                                                    className="w-full h-1 bg-zinc-900 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="pt-6">
                                        <button 
                                            type="button"
                                            onClick={executeTrade}
                                            disabled={placingOrder || prediction.suggestion === 'HOLD'}
                                            className={cn(
                                                "w-full py-5 rounded-xl font-black uppercase tracking-[0.2em] transition-all shadow-xl group overflow-hidden relative text-lg",
                                                prediction.suggestion === 'BUY' ? "bg-emerald-500 hover:bg-emerald-400 text-black shadow-emerald-500/20" :
                                                prediction.suggestion === 'SELL' ? "bg-red-500 hover:bg-red-400 text-white shadow-red-500/20" :
                                                "bg-zinc-800 text-zinc-500"
                                            )}
                                        >
                                            <div className="relative z-10 flex items-center justify-center gap-2">
                                                <Zap className="w-6 h-6 fill-current" />
                                                {placingOrder ? '訂單提交中...' : `立即執行 ${prediction.suggestion === 'BUY' ? '做多' : '做空'} 策略`}
                                            </div>
                                            <div className="absolute inset-0 bg-white/10 opacity-0 group-hover:opacity-100 transition-opacity" />
                                        </button>
                                        <p className="text-[10px] text-zinc-600 mt-3 text-center uppercase tracking-widest font-bold">實時對接 BingX 專用 API 通道</p>
                                    </div>
                                </div>
                            </motion.div>
                        </AnimatePresence>
                        ) : (
                            <div className="flex-1 flex flex-col items-center justify-center space-y-6 py-20 px-8 text-center bg-zinc-900/20 rounded-3xl border border-dashed border-zinc-800">
                                <div className="w-16 h-16 bg-zinc-900 rounded-3xl flex items-center justify-center border border-zinc-800 shadow-inner group">
                                    <Brain className="w-8 h-8 text-zinc-700 group-hover:text-cyan-500/50 transition-colors" />
                                </div>
                                <div className="space-y-2">
                                    <h3 className="text-lg font-black text-white uppercase tracking-widest">等待模型加載</h3>
                                    <p className="text-xs text-zinc-500 leading-relaxed font-medium">請點擊上方刷新按鈕或切換交易對，來從雲端 AI 調用最新的行情分析與開倉建議。</p>
                                </div>
                                <button 
                                    onClick={() => fetchPrediction()}
                                    className="px-6 py-2 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl text-[10px] font-black text-cyan-500 uppercase tracking-widest transition shadow-lg"
                                >
                                    即刻生成預測
                                </button>
                                <p className="text-[8px] text-zinc-600 mt-2 text-center uppercase tracking-widest font-bold">實時對接 BingX 專用 API 通道</p>
                            </div>
                        )}
                </div>
            </div>

            {toast && (
                <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-right-10 duration-300">
                    <div className={cn(
                        "px-5 py-4 rounded-2xl border shadow-[0_10px_40px_rgba(0,0,0,0.5)] max-w-sm flex items-center gap-4 backdrop-blur-xl",
                        toast.type === 'error' ? "bg-red-950/40 border-red-500/50 text-red-200" :
                        toast.type === 'success' ? "bg-emerald-950/40 border-emerald-500/50 text-emerald-200" :
                        "bg-zinc-900/80 border-zinc-800 text-zinc-200"
                    )}>
                        {toast.type === 'error' ? <XCircle className="w-6 h-6 text-red-500 shrink-0" /> :
                         toast.type === 'success' ? <ShieldCheck className="w-6 h-6 text-emerald-500 shrink-0" /> :
                         <div className="bg-cyan-500/10 p-1.5 rounded-lg"><Activity className="w-5 h-5 text-cyan-400 shrink-0" /></div>}
                        <div className="flex flex-col">
                            <span className="text-[10px] font-black uppercase tracking-widest opacity-50 mb-0.5">系統核心通知</span>
                            <p className="text-sm font-bold tracking-tight">{toast.msg}</p>
                        </div>
                    </div>
                </div>
            )}

            {confirmDialog && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="bg-zinc-950 border border-zinc-900 rounded-3xl p-8 max-w-sm w-full shadow-2xl scale-in-95 group">
                        <div className="w-16 h-16 bg-cyan-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-cyan-500/20">
                            <Brain className="w-8 h-8 text-cyan-400" />
                        </div>
                        <h3 className="text-xl font-black text-white mb-2 text-center uppercase tracking-tighter">AI 執行確認</h3>
                        <p className="text-zinc-400 text-sm mb-8 text-center leading-relaxed font-medium">
                            {confirmDialog.msg}
                        </p>
                        <div className="flex flex-col gap-3">
                            <button 
                                type="button"
                                onClick={confirmDialog.onConfirm}
                                className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 text-black font-black uppercase tracking-widest rounded-xl transition shadow-lg shadow-emerald-500/20"
                            >
                                立即執行策略
                            </button>
                            <button 
                                type="button"
                                onClick={() => setConfirmDialog(null)}
                                className="w-full py-3 text-zinc-500 hover:text-zinc-300 font-bold uppercase tracking-widest text-[10px] transition"
                            >
                                取消操作
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
