import React, { useState, useEffect } from 'react';
import { User, getIdToken } from 'firebase/auth';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Brain, TrendingUp, TrendingDown, Activity, DollarSign, Crosshair, Zap, ShieldCheck, RefreshCw, List, Scan, Lock, XCircle, Search, AlertCircle } from 'lucide-react';
import { cn } from '../components/Layout';
import { generateQuantPrediction } from '../lib/quantLogic';
import { motion, AnimatePresence } from 'framer-motion';

const PAIRS = [
    'BTC-USDT', 'ETH-USDT', 'SOL-USDT', 'DOGE-USDT', 'XRP-USDT', 'ADA-USDT',
    'BNB-USDT', 'LINK-USDT', 'AVAX-USDT', 'POL-USDT', 'DOT-USDT', 'TON-USDT', 'PEPE-USDT',
    'SHIB-USDT', 'LTC-USDT', 'BCH-USDT', 'TRX-USDT', 'NEAR-USDT', 'APT-USDT', 'SUI-USDT',
    'OP-USDT', 'ARB-USDT', 'FIL-USDT', 'RNDR-USDT', 'INJ-USDT', 'WLD-USDT', 'ORDI-USDT',
    'TIA-USDT', 'STX-USDT', 'FET-USDT', 'GALA-USDT', 'FTM-USDT', 'ATOM-USDT', 'LDO-USDT',
    'ICP-USDT', 'AAVE-USDT', 'AR-USDT', 'TAO-USDT', 'MKR-USDT', 'MNT-USDT', 'XLM-USDT',
    'SEI-USDT', 'SND-USDT', 'MANA-USDT', 'CRV-USDT', 'ALGO-USDT', 'ENJ-USDT', 'VET-USDT',
    'SAND-USDT', 'AXS-USDT', 'RUNE-USDT', 'DYDX-USDT', 'KAS-USDT', 'JUP-USDT', 'PYTH-USDT'
];

export default function MarketScanner({ user }: { user: User }) {
    const [predictions, setPredictions] = useState<Record<string, any>>({});
    const [loading, setLoading] = useState(false);
    const [isBound, setIsBound] = useState(false);
    const [placingOrder, setPlacingOrder] = useState<string | null>(null);
    const [toast, setToast] = useState<{msg: string, type: 'error'|'success'|'info'} | null>(null);
    const [confirmDialog, setConfirmDialog] = useState<{msg: string, onConfirm: () => void} | null>(null);
    const [orderSizes, setOrderSizes] = useState<Record<string, string>>({});
    const [amountPercents, setAmountPercents] = useState<Record<string, number>>({});
    const [equity, setEquity] = useState<number>(0);
    const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null);
    const [interval, setIntervalVal] = useState('5m');
    const [overrides, setOverrides] = useState<Record<string, { tp1?: string, tp2?: string, tp3?: string, stopLoss?: string, leverage?: string }>>({});
    const [allPairs, setAllPairs] = useState<string[]>(PAIRS);
    const [selectedPairs, setSelectedPairs] = useState<string[]>(PAIRS.slice(0, 10)); // Default top 10
    const [showSelector, setShowSelector] = useState(false);
    const [symbolInfoMap, setSymbolInfoMap] = useState<Record<string, any>>({});

    const showToast = (msg: any, type: 'error'|'success'|'info' = 'info') => {
        const textMsg = typeof msg === 'string' ? msg : typeof msg === 'object' ? JSON.stringify(msg) : String(msg);
        setToast({msg: textMsg, type});
        setTimeout(() => setToast(null), 3000);
    };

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
            setIsBound(docSnap.exists());
        });

        return () => {
            unsubscribeSub();
            unsubscribeApi();
        };
    }, [user.uid, user.email]);

    useEffect(() => {
        const fetchBalance = async () => {
            try {
                const token = await getIdToken(user, true);
                
                // Fetch API keys from local Firestore to send in headers for performance/reliability as Dashboard does
                const apiSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'api_keys'));
                const headers: any = { 'Authorization': `Bearer ${token}` };
                if (apiSnap.exists()) {
                    const apiData = apiSnap.data();
                    headers['x-bingx-api-key'] = apiData.bingx_api_key_encrypted;
                    headers['x-bingx-secret-key'] = apiData.bingx_secret_key_encrypted;
                }

                const res = await fetch('/api/bingx/balance', { headers });
                if (!res.ok) {
                    console.error('[MarketScanner] Balance res not ok');
                    return;
                }
                const data = await res.json();
                if (data) {
                    // Try all possible keys for equity/balance
                    let balanceValue = 0;
                    if (data.balance && typeof data.balance === 'object') {
                        balanceValue = parseFloat(data.balance.equity || data.balance.balance || data.balance.availableMargin || '0');
                    } else if (Array.isArray(data)) {
                        const usdt = data.find((a: any) => a.asset === 'USDT' || a.currency === 'USDT') || data[0];
                        balanceValue = parseFloat(usdt?.equity || usdt?.balance || '0');
                    } else {
                        balanceValue = parseFloat(
                            data.equity || 
                            data.accountEquity || 
                            data.balance || 
                            data.availableMargin || 
                            data.accountBalance ||
                            '0'
                        );
                    }

                    if (!isNaN(balanceValue) && balanceValue > 0) {
                        setEquity(balanceValue);
                    }
                }
            } catch (err) {
                console.error('[MarketScanner] Balance fetch error', err);
            }
        };
        if (isBound) fetchBalance();
    }, [isBound, user.uid]);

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
                    setAllPairs(symbols);
                    // initially select top 10 from API if no valid pairs were pre-selected
                    setSelectedPairs(symbols.slice(0, 10));
                }
            } catch (err) {
                console.error("Failed to fetch symbols", err);
            }
        };
        fetchSymbols();
    }, []);

    useEffect(() => {
        // Recalculate order sizes if equity or amountPercents change
        const currentEquity = Number(equity) > 0 ? Number(equity) : 1000;
        const newOrderSizes: Record<string, string> = {};
        Object.entries(amountPercents).forEach(([sym, pct]) => {
            newOrderSizes[sym] = (currentEquity * (Number(pct) / 100)).toFixed(2);
        });
        setOrderSizes(prev => ({ ...prev, ...newOrderSizes }));
    }, [equity, amountPercents]);

    const updateLeverage = (sym: string, val: string) => {
        const lev = parseInt(val);
        if (isNaN(lev) || lev < 1 || lev > 125) return;
        setOverrides(prev => ({
            ...prev,
            [sym]: { ...prev[sym], leverage: lev.toString() }
        }));
    };

    const updateAmountFromPercent = (sym: string, pct: number, fromSlider: boolean = false) => {
        setAmountPercents(prev => ({ ...prev, [sym]: pct }));
        const currentEquity = Number(equity) > 0 ? Number(equity) : 1000;
        const sizeValue = currentEquity * (pct / 100);
        setOrderSizes(prev => ({ ...prev, [sym]: sizeValue.toFixed(2) }));
        
        // Auto-leverage logic: balance between minimum notional requirements and liquidation safety (AI automated)
        if (predictions[sym] && symbolInfoMap[sym]) {
            const symData = predictions[sym];
            const price = parseFloat(symData.latestPrice || symData.entryPoint || '0');
            
            if (price > 0 && sizeValue > 0) {
                // BingX generally requires ~5.5 USDT minimum notional to be safe
                const minNotional = 5.5; 
                let currentLev = parseFloat(overrides[sym]?.leverage || symData.leverage || '10');
                
                // 1. Minimum Notional Requirement: If amount * leverage < minNotional, we MUST increase leverage
                if (sizeValue * currentLev < minNotional) {
                    const requiredLev = Math.ceil(minNotional / sizeValue);
                    const safeLev = Math.min(requiredLev, 50); // limit to 50x for safety
                    updateLeverage(sym, safeLev.toString());
                } 
                // 2. Liquidation Safety: If the position size is large, scale down leverage
                else {
                    const currentNotional = sizeValue * currentLev;
                    let suggestedLev = currentLev;
                    
                    if (currentNotional > 500) suggestedLev = Math.min(suggestedLev, 10);
                    else if (currentNotional > 100) suggestedLev = Math.min(suggestedLev, 20);
                    
                    if (suggestedLev !== currentLev) {
                        updateLeverage(sym, suggestedLev.toString());
                    }
                }
            }
        }
    };

    const runScan = async (targetInterval = interval) => {
        if (selectedPairs.length === 0) {
            showToast('請至少選擇一個幣種進行掃描', 'error');
            return;
        }

        setLoading(true);
        setPredictions({});
        setShowSelector(false); // Hide selector when scanning
        
        try {
            const token = await getIdToken(user, true);
            const runPair = async (sym: string) => {
                try {
                    const res = await fetch(`/api/ai/predict/data?symbol=${sym}&interval=${targetInterval}`, {
                        headers: { 'Authorization': `Bearer ${token}` }
                    });
                    if (!res.ok) return;
                    const indicatorData = await res.json();
                    
                    const predictionData = generateQuantPrediction(sym, indicatorData);
                    
                    // Initialize default values for better UX - but don't overwrite if user just set them
                    setAmountPercents(prev => ({ ...prev, [sym]: prev[sym] ?? 10 }));
                    const effectiveEquity = equity > 0 ? equity : 1000;
                    setOrderSizes(prev => ({ ...prev, [sym]: prev[sym] || (effectiveEquity * (10 / 100)).toFixed(2) }));

                    setOverrides(prev => {
                        const existing = prev[sym] || {};
                        return {
                            ...prev,
                            [sym]: {
                                tp1: existing.tp1 || predictionData.tp1?.toString(),
                                tp2: existing.tp2 || predictionData.tp2?.toString(),
                                tp3: existing.tp3 || predictionData.tp3?.toString(),
                                stopLoss: existing.stopLoss || predictionData.stopLoss?.toString(),
                                leverage: existing.leverage || predictionData.leverage?.toString()
                            }
                        };
                    });

                    setPredictions(prev => ({
                        ...prev,
                        [sym]: predictionData
                    }));
                } catch (err) {
                    console.error('Failed on', sym, err);
                }
            };
            
            // Run in chunks of 5 to avoid rate limits
            for (let i = 0; i < selectedPairs.length; i += 5) {
                const chunk = selectedPairs.slice(i, i + 5);
                await Promise.all(chunk.map(sym => runPair(sym)));
                await new Promise(r => setTimeout(r, 200)); 
            }
        } catch (err: any) {
            console.error('掃描失敗:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        let mounted = true;
        if (mounted) {
            runScan(interval);
        }
        return () => { mounted = false; };
    }, []);

    const placeOrder = async (sym: string, pred: any) => {
        if (!isBound) {
            showToast('請先至 ApiSettings (交易所串接) 頁面綁定 API 密鑰再執行。', 'error');
            return;
        }

        const size = parseFloat(orderSizes[sym] || "0");
        if (!size || size <= 0) {
            showToast('請輸入有效的 USDT 數量', 'error');
            return;
        }

        setConfirmDialog({
            msg: `確定要按照 AI 建議執行 ${sym} 的交易嗎？`,
            onConfirm: () => executeOrder(sym, pred, size)
        });
    };

    const executeOrder = async (sym: string, pred: any, size: number) => {
        setConfirmDialog(null);
        setPlacingOrder(sym);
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
            } else {
                throw new Error('尚未綁定交易密鑰，請先至串接頁面設定');
            }

            const side = pred.suggestion === 'BUY' ? 'BUY' : 'SELL';
            const positionSide = pred.suggestion === 'BUY' ? 'LONG' : 'SHORT';
            
            const entryPrice = parseFloat(pred.price || pred.latestPrice || pred.entryPoint);
            if (isNaN(entryPrice) || entryPrice <= 0) {
                throw new Error('無效的參考價格，目前市場波動較大，請稍後再試');
            }

            const ov = overrides[sym] || {};
            const leverageToUse = parseInt(ov.leverage || pred.leverage || '10');
            const calculatedQuantity = (size * leverageToUse) / entryPrice;
            
            // Safety check for minQty from symbol info
            const symInfo = symbolInfoMap[sym];
            if (symInfo && symInfo.minQty) {
                const minQ = parseFloat(symInfo.minQty);
                if (calculatedQuantity < minQ) {
                    throw new Error(`計算出的下單量 (${calculatedQuantity.toFixed(4)}) 小於該幣種最小限制 (${minQ})，請提高投入金額或槓桿。`);
                }
            }

            const res = await fetch('/api/bingx/order', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    symbol: sym,
                    side: side,
                    positionSide: positionSide,
                    type: 'MARKET',
                    quantity: calculatedQuantity,
                    leverage: leverageToUse,
                    stopLoss: ov.stopLoss || pred.stopLoss,
                    takeProfit: ov.tp1 || pred.tp1 || pred.takeProfit,
                    tp1: ov.tp1 || pred.tp1,
                    tp2: ov.tp2 || pred.tp2,
                    tp3: ov.tp3 || pred.tp3
                })
            });

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || '下單失敗');

            showToast(`✅ ${sym} ${side} 開倉委託已發送`, 'success');
            setOrderSizes(prev => ({ ...prev, [sym]: '' })); // clear size
        } catch (err: any) {
            showToast('開倉失敗: ' + err.message, 'error');
        } finally {
            setPlacingOrder(null);
        }
    };

    const togglePair = (sym: string) => {
        setSelectedPairs(prev => 
            prev.includes(sym) ? prev.filter(p => p !== sym) : [...prev, sym]
        );
    };

    const handleBulkOrder = async () => {
        const actionableSymbols = Object.keys(predictions).filter(sym => {
            const pred = predictions[sym];
            const size = parseFloat(orderSizes[sym] || "0");
            return pred && (pred.suggestion === 'BUY' || pred.suggestion === 'SELL') && size > 0;
        });

        if (actionableSymbols.length === 0) {
            showToast('無可執行的跟單信號，請確保已輸入下單金額並有進場建議。', 'info');
            return;
        }

        if (!confirm(`確定要對 ${actionableSymbols.length} 個幣種執行一鍵跟單嗎？`)) return;

        for (const sym of actionableSymbols) {
            const pred = predictions[sym];
            const size = parseFloat(orderSizes[sym] || "0");
            await executeOrder(sym, pred, size);
            // Small delay between orders
            await new Promise(r => setTimeout(r, 300));
        }
    };

    return (
        <div className="max-w-7xl mx-auto space-y-8">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-4 border-b border-zinc-900/50">
                <div className="space-y-1">
                    <div className="flex items-center gap-2.5">
                        <div className="p-2.5 bg-purple-500/10 rounded-xl border border-purple-500/20">
                            <Scan className="w-5 h-5 text-purple-400" />
                        </div>
                        <h1 className="text-2xl font-black text-white tracking-tight uppercase italic">AI 矩陣掃描中心</h1>
                    </div>
                    <p className="text-zinc-500 text-xs font-bold uppercase tracking-widest ml-0.5">
                        <span className="text-purple-400 font-mono">{selectedPairs.length}</span> 個標的監測中 • 雲端引擎實時連結
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    <button 
                        type="button"
                        onClick={() => setShowSelector(!showSelector)}
                        className="bg-zinc-900/50 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 px-5 py-3 rounded-xl font-bold uppercase tracking-widest transition-all flex items-center gap-2 text-xs hover:text-white"
                    >
                        <List className="w-4 h-4" />
                        資產配置
                    </button>
                    <button 
                        type="button"
                        onClick={() => runScan(interval)}
                        disabled={loading || selectedPairs.length === 0}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white px-8 py-3 rounded-xl font-black uppercase tracking-widest transition-all disabled:opacity-50 flex items-center gap-2.5 text-xs shadow-xl shadow-indigo-600/20 active:scale-95 group"
                    >
                        {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Zap className="w-4 h-4" />}
                        {loading ? '矩陣掃描中...' : '啟動 AI 指令偵測'}
                    </button>
                    <button 
                        type="button"
                        onClick={handleBulkOrder}
                        disabled={loading || Object.keys(predictions).length === 0}
                        className="bg-cyan-600/10 hover:bg-cyan-500 border border-cyan-500/30 hover:border-cyan-500 text-cyan-400 hover:text-black px-6 py-3 rounded-xl font-black uppercase tracking-widest transition-all flex items-center gap-2 text-xs active:scale-95"
                    >
                        一鍵組合倉
                    </button>
                </div>
            </div>

            {/* Time Interval & Settings */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 bg-zinc-950/50 p-2 rounded-2xl border border-zinc-900 backdrop-blur-sm shadow-xl flex gap-2">
                    {[
                        { label: '短線超短 (5M)', value: '5m' },
                        { label: '標準備戰 (1H)', value: '1h' },
                        { label: '趨勢大波 (4H)', value: '4h' }
                    ].map(opt => (
                        <button
                            key={opt.value}
                            onClick={() => {
                                setIntervalVal(opt.value);
                                runScan(opt.value);
                            }}
                            className={cn(
                                "flex-1 py-4 text-xs font-black uppercase rounded-xl transition-all tracking-wider",
                                interval === opt.value 
                                    ? "bg-zinc-800/80 text-cyan-400 shadow-inner border border-zinc-700/50" 
                                    : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/30"
                            )}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
                <div className="lg:col-span-4 flex items-center gap-4 bg-zinc-900/40 rounded-2xl p-6 border border-zinc-800">
                    <div className="flex flex-col flex-1">
                        <span className="text-xs text-zinc-500 font-black uppercase tracking-widest mb-2">可用權益 (Equity)</span>
                        <div className="flex items-baseline gap-2">
                            <span className="text-3xl font-black text-white font-mono italic">${equity.toFixed(2)}</span>
                            <span className="text-xs text-zinc-600 font-bold">USDT</span>
                        </div>
                    </div>
                    <button 
                        onClick={async () => {
                            try {
                                const token = await getIdToken(user, true);
                                const res = await fetch('/api/bingx/balance', {
                                    headers: { 'Authorization': `Bearer ${token}` }
                                });
                                const data = await res.json();
                                if (data) {
                                    let balanceValue = 0;
                                    if (data.balance && typeof data.balance === 'object') {
                                        balanceValue = parseFloat(data.balance.equity || data.balance.balance || '0');
                                    } else if (Array.isArray(data)) {
                                        balanceValue = parseFloat(data[0]?.equity || data[0]?.balance || '0');
                                    } else {
                                        balanceValue = parseFloat(data.equity || data.accountEquity || data.balance || '0');
                                    }
                                    
                                    if (!isNaN(balanceValue)) {
                                        setEquity(balanceValue);
                                        showToast('餘額同步成功', 'success');
                                    }
                                }
                            } catch (err) {
                                showToast('餘額同步失敗', 'error');
                            }
                        }}
                        className="p-4 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 rounded-xl transition-all group active:scale-95"
                    >
                        <RefreshCw className="w-5 h-5 text-zinc-500 group-hover:text-cyan-400" />
                    </button>
                </div>
            </div>

            {/* Pair Selector Overlay */}
            <AnimatePresence>
                {showSelector && (
                    <motion.div 
                        initial={{ opacity: 0, scale: 0.95, y: -20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: -20 }}
                        className="bg-zinc-950 border border-zinc-800 rounded-3xl p-8 shadow-2xl z-20 relative overflow-hidden group"
                    >
                        <div className="absolute top-0 right-0 p-8 opacity-10 blur-2xl group-hover:opacity-20 transition-opacity">
                            <Brain className="w-48 h-48 text-purple-500" />
                        </div>
                        <div className="relative z-10 space-y-6">
                            <div className="flex items-center justify-between">
                                <h2 className="text-sm font-black text-white uppercase tracking-[0.2em] flex items-center gap-3">
                                    <Activity className="w-4 h-4 text-purple-400" /> 資產偵測範圍配置
                                </h2>
                                <div className="flex items-center gap-4">
                                    <button onClick={() => setSelectedPairs([...allPairs])} className="text-[10px] font-black text-purple-400 hover:text-purple-300 transition-colors uppercase">全選矩陣</button>
                                    <button onClick={() => setSelectedPairs([])} className="text-[10px] font-black text-zinc-600 hover:text-zinc-500 transition-colors uppercase">重置所有</button>
                                </div>
                            </div>
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-8 gap-3 max-h-[400px] overflow-y-auto pr-4 custom-scrollbar">
                                {allPairs.map(sym => (
                                    <button
                                        key={sym}
                                        onClick={() => togglePair(sym)}
                                        className={cn(
                                            "px-3 py-2.5 rounded-xl flex items-center justify-center text-[11px] font-mono font-bold transition-all border",
                                            selectedPairs.includes(sym) 
                                                ? "bg-purple-500/10 border-purple-500/50 text-purple-400 shadow-[0_0_15px_rgba(168,85,247,0.1)]"
                                                : "bg-zinc-900/50 border-zinc-800/50 text-zinc-600 hover:border-zinc-700 hover:text-zinc-400"
                                        )}
                                    >
                                        {sym}
                                    </button>
                                ))}
                            </div>
                            <div className="pt-4 border-t border-zinc-900 flex justify-end">
                                <button 
                                    onClick={() => runScan(interval)}
                                    className="px-8 py-3 bg-white text-black font-black uppercase tracking-widest rounded-xl text-xs hover:bg-zinc-200 transition-colors"
                                >
                                    保存並開始掃描
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Results Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6 relative">
                {/* Locked State Overlay */}
                {isSubscribed === false && (
                    <div className="fixed inset-0 z-50 bg-zinc-950/90 backdrop-blur-xl flex items-center justify-center p-8 text-center transition-all">
                        <div className="max-w-sm space-y-8">
                            <div className="w-24 h-24 bg-amber-500/10 border border-amber-500/30 rounded-3xl flex items-center justify-center mx-auto shadow-2xl shadow-amber-500/10 rotate-3">
                                <Lock className="w-10 h-10 text-amber-500" />
                            </div>
                            <div className="space-y-3">
                                <h3 className="text-3xl font-black text-white uppercase tracking-tighter italic">掃描系統已鎖定</h3>
                                <p className="text-zinc-500 text-sm leading-relaxed font-medium">目前的版本通行證未激活，無法執行全自動多幣種掃描。請激活後體驗 AI 的極致效率。</p>
                            </div>
                            <button 
                                onClick={() => window.location.hash = '#license'}
                                className="w-full py-5 bg-amber-500 hover:bg-amber-400 text-black font-black uppercase tracking-[0.3em] rounded-2xl transition-all shadow-xl shadow-amber-500/20 active:scale-95"
                            >
                                解鎖全盤權限
                            </button>
                        </div>
                    </div>
                )}

                <AnimatePresence mode="popLayout">
                    {selectedPairs.map((sym, idx) => {
                        const pred = predictions[sym];
                        
                        if (!pred && loading) {
                            return (
                                <motion.div 
                                    key={`skeleton-${sym}`}
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.9 }}
                                    className="bg-zinc-900/20 border border-zinc-900 p-6 rounded-3xl animate-pulse min-h-[400px] flex flex-col justify-between"
                                >
                                    <div className="space-y-6">
                                        <div className="flex justify-between items-center">
                                            <div className="w-20 h-6 bg-zinc-800 rounded-lg"></div>
                                            <div className="w-12 h-3 bg-zinc-800 rounded-lg"></div>
                                        </div>
                                        <div className="space-y-3">
                                            <div className="h-1.5 bg-zinc-800 rounded-full w-full"></div>
                                            <div className="h-1.5 bg-zinc-800 rounded-full w-2/3"></div>
                                        </div>
                                        <div className="h-24 bg-zinc-800/50 rounded-2xl"></div>
                                    </div>
                                    <div className="h-12 bg-zinc-800 rounded-2xl"></div>
                                </motion.div>
                            );
                        }
                        
                        if (!pred) return null;
                        
                        const isLong = pred.suggestion === 'BUY';
                        const isHold = pred.suggestion === 'HOLD';
                        
                        return (
                            <motion.div 
                                key={`prediction-${sym}-${interval}`}
                                initial={{ opacity: 0, scale: 0.95 }}
                                animate={{ opacity: 1, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.9 }}
                                transition={{ duration: 0.4, ease: "easeOut" }}
                                className={cn(
                                    "group relative flex flex-col justify-between p-6 rounded-[2rem] transition-all duration-300 border min-h-[500px] font-sans overflow-hidden",
                                    isLong ? "bg-zinc-950/80 border-emerald-900/30 hover:border-emerald-500/50 shadow-lg" :
                                    isHold ? "bg-zinc-950/80 border-zinc-900 hover:border-zinc-700 shadow-lg" :
                                    "bg-zinc-950/80 border-red-900/30 hover:border-red-500/50 shadow-lg"
                                )}
                            >
                                {/* Glow Effect */}
                                <div className={cn(
                                    "absolute -inset-1 opacity-0 group-hover:opacity-5 transition-opacity duration-700 pointer-events-none",
                                    isLong ? "bg-emerald-500 blur-2xl" : isHold ? "bg-zinc-500 blur-2xl" : "bg-red-500 blur-2xl"
                                )} />

                        <div className="relative z-10 space-y-4">
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-1">
                                            <h2 className="text-3xl font-black text-white font-sans tracking-tighter group-hover:text-cyan-400 transition-colors uppercase italic leading-none">{sym.split('-')[0]}</h2>
                                            <span className="text-[9px] text-zinc-500 font-black uppercase tracking-[0.1em]">{interval} 多因子深度掃描</span>
                                        </div>
                                        <div className={cn(
                                            "px-4 py-2 rounded-full text-xs font-black uppercase tracking-widest border flex items-center gap-2 shadow-sm",
                                            isLong ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" :
                                            isHold ? "bg-zinc-900 border-zinc-800 text-zinc-500" :
                                            "bg-red-500/10 border-red-500/20 text-red-400"
                                        )}>
                                            <div className={cn("w-2 h-2 rounded-full", isLong ? "bg-emerald-500 animate-pulse" : isHold ? "bg-zinc-500" : "bg-red-500 animate-pulse")} />
                                            {isLong ? '做多 BULLISH' : isHold ? '中立 NEUTRAL' : '做空 BEARISH'}
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <div className="space-y-1.5">
                                            <div className="flex justify-between items-center px-0.5">
                                                <div className="flex items-center gap-1">
                                                    <Brain className="w-3 h-3 text-purple-400/50" />
                                                    <span className="text-[10px] font-black text-white uppercase tracking-widest">AI 置信度</span>
                                                </div>
                                                <span className="text-white font-mono text-xs font-black italic">{pred.confidenceScore}%</span>
                                            </div>
                                            <div className="h-1 w-full bg-zinc-900 rounded-full overflow-hidden border border-zinc-800/30">
                                                <motion.div 
                                                    initial={{ width: 0 }}
                                                    animate={{ width: `${pred.confidenceScore}%` }}
                                                    className={cn("h-full rounded-full transition-all duration-700", isLong ? "bg-emerald-500" : isHold ? "bg-zinc-700" : "bg-red-500")}
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="bg-zinc-900/30 border border-zinc-800/40 p-3 rounded-2xl text-center">
                                                <span className="text-[9px] text-zinc-600 font-black uppercase mb-1 block tracking-widest opacity-60">參考開倉</span>
                                                <span className="text-base font-mono font-black text-white italic tracking-tighter">${pred.entryPoint}</span>
                                            </div>
                                            <div className="bg-zinc-900/30 border border-zinc-800/40 p-3 rounded-2xl text-center">
                                                <span className="text-[9px] text-zinc-600 font-black uppercase mb-1 block tracking-widest opacity-60">風盈比</span>
                                                <span className="text-base font-mono font-black text-cyan-400 italic tracking-tighter">1:{pred.riskRewardRatio}</span>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-3 gap-2">
                                            <div className="bg-zinc-900/20 border border-zinc-800/30 p-2.5 rounded-xl text-center">
                                                <span className="text-[8px] text-zinc-600 font-black uppercase block mb-1 opacity-50">TP1</span>
                                                <span className="text-xs font-mono font-bold text-emerald-400 tracking-tighter italic">${pred.tp1}</span>
                                            </div>
                                            <div className="bg-zinc-900/20 border border-zinc-800/30 p-2.5 rounded-xl text-center">
                                                <span className="text-[8px] text-zinc-600 font-black uppercase block mb-1 opacity-50">TP2</span>
                                                <span className="text-xs font-mono font-bold text-emerald-500 tracking-tighter italic">${pred.tp2}</span>
                                            </div>
                                            <div className="bg-zinc-900/20 border border-zinc-800/30 p-2.5 rounded-xl text-center">
                                                <span className="text-[8px] text-zinc-600 font-black uppercase block mb-1 opacity-50">TP3</span>
                                                <span className="text-xs font-mono font-bold text-emerald-600 tracking-tighter italic">${pred.tp3}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <div className="flex items-center gap-1 text-[8px] text-zinc-500 font-black uppercase tracking-widest">
                                            <Activity className="w-3 h-3 text-zinc-600" /> 決策路徑
                                        </div>
                                        <div className="bg-zinc-900/10 border border-zinc-900/50 p-3 rounded-xl h-20 overflow-y-auto custom-scrollbar italic leading-relaxed text-[11px] text-zinc-500 font-medium font-sans">
                                            {pred.reasoning}
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4 pt-4 border-t border-zinc-900 relative z-10">
                                    <div className="grid grid-cols-2 gap-4 px-1">
                                        <div className="flex flex-col">
                                            <span className="text-[7px] text-zinc-600 font-black uppercase tracking-widest mb-1 items-center flex gap-1">
                                                投入金額 ($USDT)
                                            </span>
                                            <div className="flex items-center gap-2">
                                                <input 
                                                    type="number" 
                                                    min="1" 
                                                    value={orderSizes[sym] || "10"}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setOrderSizes(prev => ({ ...prev, [sym]: val }));
                                                        // Sync percent if equity is available
                                                        if (equity > 0) {
                                                            const p = (parseFloat(val) / equity) * 100;
                                                            setAmountPercents(prev => ({ ...prev, [sym]: Math.round(p) }));
                                                        }
                                                    }}
                                                    className="w-full bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1 text-[11px] font-black text-white font-mono outline-none focus:border-cyan-500 transition"
                                                />
                                            </div>
                                            <div className="mt-1.5 flex items-center gap-2">
                                                <input 
                                                    type="range" min="1" max="100" 
                                                    value={amountPercents[sym] || 10}
                                                    onChange={(e) => updateAmountFromPercent(sym, parseInt(e.target.value), true)}
                                                    className="flex-1 h-1 bg-zinc-900 rounded-lg appearance-none cursor-pointer accent-cyan-500"
                                                />
                                                <span className="text-[9px] font-black text-zinc-500 font-mono">{amountPercents[sym] || 10}%</span>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end">
                                            <span className="text-[7px] text-zinc-600 font-black uppercase tracking-widest mb-1">槓桿倍數</span>
                                            <div className="flex items-center gap-1.5 h-full">
                                                <input 
                                                    type="number" 
                                                    min="1" 
                                                    max="125"
                                                    value={overrides[sym]?.leverage || (predictions[sym] ? predictions[sym].leverage : '10')}
                                                    onChange={(e) => updateLeverage(sym, e.target.value)}
                                                    className="w-14 bg-zinc-900 border border-zinc-800 rounded-lg px-2 py-1.5 text-[11px] font-black text-purple-400 font-mono text-center outline-none focus:border-purple-500 transition"
                                                />
                                                <span className="text-[9px] font-black text-zinc-600 font-mono uppercase">x</span>
                                            </div>
                                            <span className="text-[6px] text-zinc-700 font-bold uppercase mt-1">AI 預判: {predictions[sym]?.leverage || 10}x</span>
                                        </div>
                                    </div>

                                    <button 
                                        type="button"
                                        disabled={placingOrder === sym || isHold}
                                        onClick={() => placeOrder(sym, pred)}
                                        className={cn(
                                            "w-full py-3.5 rounded-xl text-[11px] font-black tracking-[0.1em] uppercase transition-all shadow-lg flex items-center justify-center gap-2 active:scale-95",
                                            isLong ? "bg-emerald-500 hover:bg-emerald-400 text-black shadow-emerald-500/10" : 
                                            isHold ? "bg-zinc-900 text-zinc-600 cursor-not-allowed border border-zinc-800" : 
                                            "bg-red-500 hover:bg-red-400 text-white shadow-red-500/10"
                                        )}
                                    >
                                        {placingOrder === sym ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Zap className="w-3.5 h-3.5 fill-current" />}
                                        {placingOrder === sym ? '處理中...' : isHold ? '等待信號' : '立即執行'}
                                    </button>
                                </div>
                            </motion.div>
                        );
                    })}
                </AnimatePresence>
            </div>

            {Object.keys(predictions).length === 0 && !loading && (
                <div className="flex flex-col items-center justify-center py-32 space-y-6 bg-zinc-900/10 rounded-[3rem] border-4 border-dashed border-zinc-900/50">
                    <div className="p-6 bg-zinc-950 rounded-3xl border border-zinc-900 shadow-inner">
                        <Activity className="w-16 h-16 text-zinc-800" />
                    </div>
                    <div className="space-y-2">
                        <h3 className="text-xl font-black text-zinc-700 uppercase tracking-widest">系統處於待命狀態</h3>
                        <p className="text-xs text-zinc-600 font-medium">請選擇交易對並點擊「啟動 AI 矩陣掃描」開始偵測全盤行情</p>
                    </div>
                </div>
            )}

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
                         <div className="bg-cyan-500/10 p-1.5 rounded-lg"><Zap className="w-5 h-5 text-cyan-400 shrink-0" /></div>}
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
                            <Zap className="w-8 h-8 text-cyan-400" />
                        </div>
                        <h3 className="text-xl font-black text-white mb-2 text-center uppercase tracking-tighter">AI 掃描器指令確認</h3>
                        <p className="text-zinc-400 text-sm mb-8 text-center leading-relaxed font-medium">
                            {confirmDialog.msg} - 系統將根據 AI 模型給出的進場建議立刻發送委託。
                        </p>
                        <div className="flex flex-col gap-3">
                            <button 
                                type="button"
                                onClick={confirmDialog.onConfirm}
                                className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 text-black font-black uppercase tracking-widest rounded-xl transition shadow-lg shadow-emerald-500/20"
                            >
                                立即執行系統建議
                            </button>
                            <button 
                                type="button"
                                onClick={() => setConfirmDialog(null)}
                                className="w-full py-3 text-zinc-500 hover:text-zinc-300 font-bold uppercase tracking-widest text-[10px] transition"
                            >
                                我再考慮一下
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
