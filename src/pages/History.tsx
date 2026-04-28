import { useEffect, useState } from 'react';
import { User, getIdToken } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { History as HistoryIcon, TrendingUp, TrendingDown, Clock, CreditCard, Download, X, ShieldCheck, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

function cn(...inputs: any[]) {
    return inputs.filter(Boolean).join(' ');
}

export default function History({ user }: { user: User }) {
    const [history, setHistory] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [symbolFilter, setSymbolFilter] = useState('ALL');

    const downloadCSV = () => {
        if (history.length === 0) return;
        
        // Define headers
        const headers = ['Time', 'Symbol', 'Side', 'Quantity', 'Price', 'PNL'];
        
        // Convert records to rows
        const rows = history.map(record => {
            const timestamp = record.time || record.updateTime || record.createTime;
            const timeStr = timestamp ? new Date(parseInt(timestamp.toString())).toLocaleString().replace(',', '') : '-';
            return [
                timeStr,
                record.symbol,
                record.side,
                record.quantity,
                record.price || record.avgPrice || record.fillPrice || '0',
                record.pnl || '0'
            ].join(',');
        });
        
        // Create CSV content
        const csvContent = [headers.join(','), ...rows].join('\n');
        
        // Create blob and download
        const blob = new Blob(["\ufeff" + csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', `BYX_CODEX_History_${new Date().toISOString().slice(0, 10)}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const [toast, setToast] = useState<{msg: string, type: 'error' | 'success'} | null>(null);

    const showToast = (msg: any, type: 'error' | 'success' = 'error') => {
        const textMsg = typeof msg === 'string' ? msg : JSON.stringify(msg);
        setToast({ msg: textMsg, type });
        setTimeout(() => setToast(null), 3000);
    };

    const fetchHistory = async () => {
        setLoading(true);
        try {
            const token = await getIdToken(user, true);
            const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
            const docSnap = await getDoc(docRef);
            
            const headers: any = { 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' };
            if (docSnap.exists()) {
                const apiData = docSnap.data();
                headers['x-bingx-api-key'] = apiData.bingx_api_key_encrypted;
                headers['x-bingx-secret-key'] = apiData.bingx_secret_key_encrypted;
            } else {
                showToast('請先綁定交易所 API 密鑰', 'error');
                setLoading(false);
                return;
            }

            const url = symbolFilter === 'ALL' || !symbolFilter 
                ? '/api/bingx/history?limit=200' 
                : `/api/bingx/history?symbol=${symbolFilter.toUpperCase()}&limit=200`;

            const res = await fetch(url, { headers });
            if (res.ok) {
                const data = await res.json();
                
                const extractArray = (d: any) => {
                    if (!d) return [];
                    if (Array.isArray(d)) return d;
                    if (d.data && Array.isArray(d.data)) return d.data;
                    if (d.orders && Array.isArray(d.orders)) return d.orders;
                    if (d.fill_orders && Array.isArray(d.fill_orders)) return d.fill_orders;
                    if (d.list && Array.isArray(d.list)) return d.list;
                    return [];
                };

                let recordsRaw = extractArray(data);
                
                try {
                    const incRes = await fetch(`/api/bingx/income?limit=100${symbolFilter !== 'ALL' ? `&symbol=${symbolFilter.toUpperCase()}` : ''}`, { headers });
                    if (incRes.ok) {
                        const incData = await incRes.ok ? await incRes.json() : { data: [] };
                        const incRecords = extractArray(incData);
                        const seenIds = new Set(recordsRaw.map((r: any) => r.orderId || r.id || r.incomeId));
                        const uniqueInc = incRecords.filter((ir: any) => !seenIds.has(ir.incomeId || ir.id));
                        recordsRaw = [...recordsRaw, ...uniqueInc];
                    }
                } catch (e) {}

                const normalized = recordsRaw.map((r: any) => {
                    const price = r.price || r.avgPrice || r.fillPrice || '0';
                    const qty = r.quantity || r.filledQty || r.amount || r.positionAmt || '0';
                    const pnl = r.pnl || r.realizedPnl || r.income || r.unrealizedProfit || '0';
                    const timeRaw = r.time || r.updateTime || r.createTime || r.timestamp || Date.now().toString();
                    let parsedTime = Date.now();
                    if (typeof timeRaw === 'number') {
                        parsedTime = timeRaw;
                    } else if (typeof timeRaw === 'string') {
                        if (timeRaw.includes('-') || timeRaw.includes('T')) {
                            parsedTime = new Date(timeRaw).getTime();
                        } else {
                            parsedTime = parseInt(timeRaw, 10);
                        }
                    }

                    return {
                        symbol: r.symbol || r.asset || 'USDT',
                        side: (r.side || r.positionSide || r.incomeType || r._type || 'N/A').toUpperCase(),
                        quantity: typeof qty === 'number' ? qty.toString() : qty,
                        price: typeof price === 'number' ? price.toString() : price,
                        pnl: typeof pnl === 'number' ? pnl.toString() : pnl,
                        time: isNaN(parsedTime) ? Date.now() : parsedTime
                    };
                });
                
                normalized.sort((a: any, b: any) => b.time - a.time);
                setHistory(normalized);
                if (normalized.length === 0) {
                    showToast('目前暫無交易紀錄', 'success');
                }
            } else {
                const err = await res.json().catch(() => ({}));
                showToast(`讀取失敗: ${err.error || '交易所 API 異常'}`, 'error');
                setHistory([]);
            }
        } catch (error: any) {
            console.error(error);
            showToast(`同步失敗: ${error.message}`, 'error');
            setHistory([]);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchHistory();
    }, [user]);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center p-20 text-cyan-400 space-y-4">
                <div className="animate-spin h-8 w-8 border-4 border-cyan-500 border-t-transparent rounded-full"></div>
                <div className="animate-pulse font-mono tracking-widest uppercase text-sm">正在同步交易所數據...</div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h1 className="text-2xl font-bold text-white tracking-wider uppercase flex items-center gap-2">
                    <HistoryIcon className="text-cyan-400" /> 交易紀錄
                </h1>
                <div className="flex items-center gap-2">
                    <div className="bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-1.5 flex items-center gap-2">
                        <span className="text-xs text-zinc-500 uppercase font-bold">篩選</span>
                        <input 
                            type="text" 
                            placeholder="如: BTC-USDT 或 ALL"
                            value={symbolFilter} 
                            onChange={(e) => setSymbolFilter(e.target.value.toUpperCase())}
                            onKeyDown={(e) => e.key === 'Enter' && fetchHistory()}
                            className="bg-transparent border-none text-white text-sm outline-none w-32 font-mono"
                        />
                    </div>
                    <button 
                        onClick={fetchHistory}
                        className="p-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-lg transition"
                        title="同步最近10筆資料"
                    >
                        <Clock className="w-5 h-5" />
                    </button>
                    <button 
                        onClick={downloadCSV}
                        disabled={history.length === 0}
                        className="flex items-center gap-2 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg transition text-xs font-bold disabled:opacity-50 disabled:grayscale"
                        title="匯出 CSV"
                    >
                        <Download className="w-4 h-4" />
                        <span className="hidden sm:inline">匯出數據</span>
                    </button>
                </div>
            </div>
            
            <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl overflow-hidden shadow-[0_0_30px_rgba(34,211,238,0.05)]">
                {history.length === 0 ? (
                    <div className="p-12 text-center text-zinc-500 flex flex-col items-center">
                        <Clock className="w-12 h-12 mb-4 opacity-50" />
                        <p>目前查無交易紀錄或持倉。</p>
                        <p className="text-xs mt-2">（此頁面會顯示從BingX拉取的近期持倉或歷史訂單）</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm text-zinc-300">
                            <thead className="bg-zinc-900 text-zinc-500 uppercase text-xs">
                                <tr>
                                    <th className="px-6 py-4">時間</th>
                                    <th className="px-6 py-4">交易對</th>
                                    <th className="px-6 py-4">方向</th>
                                    <th className="px-6 py-4">成交數量</th>
                                    <th className="px-6 py-4">成交價</th>
                                    <th className="px-6 py-4">實現代幣盈虧</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-zinc-900">
                                {history.map((record, i) => (
                                    <tr key={i} className="hover:bg-zinc-900/40 transition-colors group">
                                        <td className="px-6 py-4">
                                            <div className="flex flex-col">
                                                <span className="text-[11px] text-zinc-500 font-mono">
                                                    {(() => {
                                                        const timestamp = record.time;
                                                        return timestamp && !isNaN(timestamp) ? new Date(timestamp).toLocaleString() : '-';
                                                    })()}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 font-mono text-sm font-bold text-white group-hover:text-cyan-400 transition-colors">
                                            {record.symbol}
                                        </td>
                                        <td className="px-6 py-4">
                                            {record.side === 'BUY' || record.side === 'LONG' ? (
                                                <span className="px-2 py-1 bg-emerald-500/10 text-emerald-500 text-[10px] font-black uppercase rounded border border-emerald-500/20">做多</span>
                                            ) : (
                                                <span className="px-2 py-1 bg-red-500/10 text-red-500 text-[10px] font-black uppercase rounded border border-red-500/20">做空</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 font-mono text-sm text-zinc-300">{record.quantity}</td>
                                        <td className="px-6 py-4 font-mono text-sm text-zinc-300">${record.price || record.avgPrice || record.fillPrice || '-'}</td>
                                        <td className={cn(
                                            "px-6 py-4 font-mono font-bold text-sm",
                                            parseFloat(record.pnl || '0') > 0 ? "text-emerald-400" : parseFloat(record.pnl || '0') < 0 ? "text-red-400" : "text-zinc-500"
                                        )}>
                                            {parseFloat(record.pnl || '0') > 0 ? '+' : ''}{parseFloat(record.pnl || '0').toFixed(2)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Toast Notification */}
            <AnimatePresence>
                {toast && (
                    <motion.div 
                        initial={{ opacity: 0, y: 50, scale: 0.9 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 20, scale: 0.9 }}
                        className={cn(
                            "fixed bottom-8 right-8 z-[100] flex items-center gap-3 px-6 py-4 rounded-2xl shadow-2xl backdrop-blur-xl border",
                            toast.type === 'error' ? "bg-red-500/20 border-red-500/50 text-red-200" : "bg-emerald-500/20 border-emerald-500/50 text-emerald-200"
                        )}
                    >
                        {toast.type === 'error' ? <X className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                        <span className="text-sm font-bold tracking-wide">{toast.msg}</span>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
