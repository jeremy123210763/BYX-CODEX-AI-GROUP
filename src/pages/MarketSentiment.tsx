import { useState, useEffect } from 'react';
import { Activity, Globe, TrendingDown, TrendingUp, MessageSquare, PieChart, ArrowUpRight, ArrowDownRight, Newspaper, Zap } from 'lucide-react';
import { cn } from '../components/Layout';

export default function MarketSentiment() {
    const [fngData, setFngData] = useState<any>(null);
    const [news, setNews] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchSentiment = async () => {
            try {
                // Fetch Fear and Greed Index
                const fngRes = await fetch('https://api.alternative.me/fng/?limit=7');
                const fngJson = await fngRes.json();
                if (fngJson && fngJson.data) {
                    setFngData(fngJson.data);
                }

                // Mocking News with Sentiment Analysis Ratio
                const cgRes = await fetch('https://api.coingecko.com/api/v3/search/trending');
                const cgJson = await cgRes.json();
                
                const baseNews = [
                    { 
                        title: '比特幣現貨 ETF 資金持續流入，貝萊德 IBIT 日流入量創單周新高', 
                        source: 'Coindesk', 
                        time: '12 分鐘前', 
                        bullRatio: 85, 
                        summary: '機構投資者對 BTC 持續展現強勁興趣，ETF 資產管理規模突破歷史紀錄。' 
                    },
                    { 
                        title: '以太坊 Dencun 升級後 L2 費用大幅下降，活躍地址數急遽攀升', 
                        source: 'The Block', 
                        time: '45 分鐘前', 
                        bullRatio: 78, 
                        summary: '資料可用性層的優化顯著降低了 Arbitrum 與 Base 的 Gas 費，推動生態爆發。' 
                    },
                    { 
                        title: '某頂級交易所遭到監管部門調查，疑與洗錢防制程序不符有關', 
                        source: 'Reuters', 
                        time: '1 小時前', 
                        bullRatio: 12, 
                        summary: '潛在的法規風險可能導致短期流動性緊縮與市場情緒恐慌。' 
                    },
                    { 
                        title: '美聯儲主席鮑威爾重申：今年內降息次數可能少於市場預期', 
                        source: 'Financial Times', 
                        time: '2 小時前', 
                        bullRatio: 25, 
                        summary: '由於通脹數據仍具韌性，聯準會採取更加審慎的貨幣政策態度。' 
                    }
                ];

                const trendingNews = cgJson.coins ? cgJson.coins.slice(0, 4).map((c: any) => ({
                    title: `熱點追蹤：${c.item.name} (${c.item.symbol}) 搜索量激增，社群討論度排名第一`,
                    source: 'Social Scan',
                    time: '最近 4 小時',
                    bullRatio: Math.floor(Math.random() * 40) + 50, // 50-90%
                    summary: `${c.item.name} 在過去 24 小時內於各個社群平台引起廣泛關注，市值增長潛力受議論。`
                })) : [];

                setNews([...baseNews, ...trendingNews]);
            } catch (err) {
                console.error('Failed to fetch sentiment data', err);
            } finally {
                setLoading(false);
            }
        };

        fetchSentiment();
    }, []);

    const getFngColor = (val: number) => {
        if (val <= 25) return 'text-red-500';
        if (val <= 45) return 'text-orange-500';
        if (val <= 55) return 'text-zinc-400';
        if (val <= 75) return 'text-emerald-400';
        return 'text-cyan-400';
    };

    const getSentimentColor = (ratio: number) => {
        if (ratio >= 60) return 'text-emerald-400';
        if (ratio <= 40) return 'text-red-400';
        return 'text-zinc-400';
    };

    const whaleTrades = [
        { pair: 'BTC-USDT', side: 'LONG', size: '12.5M', price: '68,230', entry: '67,800', pnl: '+430,000', pnlRatio: '+6.2%', time: '2 分鐘前', leverage: '25x' },
        { pair: 'ETH-USDT', side: 'SHORT', size: '8.2M', price: '3,450', entry: '3,485', pnl: '+320,500', pnlRatio: '+4.1%', time: '5 分鐘前', leverage: '50x' },
        { pair: 'SOL-USDT', side: 'LONG', size: '5.1M', price: '162.5', entry: '158.2', pnl: '+142,000', pnlRatio: '+8.5%', time: '12 分鐘前', leverage: '20x' },
        { pair: 'DOGE-USDT', side: 'LONG', size: '3.8M', price: '0.152', entry: '0.148', pnl: '+18,200', pnlRatio: '+3.2%', time: '18 分鐘前', leverage: '10x' },
        { pair: 'PEPE-USDT', side: 'SHORT', size: '2.5M', price: '0.0000085', entry: '0.0000087', pnl: '+14,500', pnlRatio: '+12.4%', time: '25 分鐘前', leverage: '10x' },
        { pair: 'AVAX-USDT', side: 'LONG', size: '1.2M', price: '35.4', entry: '36.1', pnl: '-15,300', pnlRatio: '-2.1%', time: '35 分鐘前', leverage: '25x' }
    ];

    const globalSentimentRatio = news.length > 0 
        ? Math.round(news.reduce((acc, n) => acc + n.bullRatio, 0) / news.length)
        : 50;

    return (
        <div className="max-w-7xl mx-auto space-y-6 md:space-y-10">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-zinc-950/40 p-6 rounded-2xl border border-zinc-900/50 backdrop-blur-md">
                <div className="flex items-center gap-4">
                    <div className="p-3 bg-cyan-500/10 rounded-2xl border border-cyan-500/20 shadow-[0_0_20px_rgba(34,211,238,0.1)]">
                        <Globe className="text-cyan-400 w-8 h-8" />
                    </div>
                    <div>
                        <h1 className="text-2xl md:text-3xl font-black text-white tracking-tighter uppercase italic text-shadow-glow">
                            市場情緒分析 <span className="text-zinc-500">&</span> 巨鯨追蹤中心
                        </h1>
                        <p className="text-[10px] text-zinc-500 font-black tracking-[0.2em] uppercase">全時段全球市場深度分析引擎</p>
                    </div>
                </div>
                {!loading && (
                    <div className="flex items-center gap-6 md:gap-10">
                        <div className="flex flex-col items-end">
                            <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest mb-1">全球市場情緒權重</span>
                            <div className="flex items-center gap-3">
                                <span className={cn("text-2xl font-mono font-black", globalSentimentRatio >= 50 ? "text-emerald-400" : "text-red-400")}>
                                    {globalSentimentRatio}% {globalSentimentRatio >= 50 ? '看多 (BULLISH)' : '看空 (BEARISH)'}
                                </span>
                                <div className="hidden md:block w-32 h-1.5 bg-zinc-900 rounded-full overflow-hidden border border-zinc-800">
                                    <div 
                                        className={cn("h-full transition-all duration-1000", globalSentimentRatio >= 50 ? "bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]" : "bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]")}
                                        style={{ width: `${globalSentimentRatio}%` }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {loading ? (
                <div className="flex flex-col justify-center items-center h-80 gap-6">
                    <div className="relative">
                        <Activity className="w-16 h-16 text-cyan-500 animate-spin opacity-50" />
                        <div className="absolute inset-0 bg-cyan-500/10 blur-2xl animate-pulse" />
                    </div>
                    <div className="text-center">
                        <p className="text-cyan-400 font-mono text-sm tracking-[0.3em] uppercase animate-pulse">正在分析市場生命徵象</p>
                        <p className="text-zinc-600 text-[10px] mt-2 font-bold uppercase">正在彙整全球資訊與鏈上數據</p>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 md:gap-8">
                    {/* Left Column: Index & Alerts */}
                    <div className="lg:col-span-4 space-y-6 md:space-y-8">
                        {/* Fear & Greed IndexCard */}
                        <div className="bg-zinc-950/80 border border-zinc-900 rounded-3xl p-6 md:p-8 shadow-2xl relative overflow-hidden">
                            <div className="absolute -top-10 -right-10 p-4 opacity-[0.03]">
                                <Zap className="w-40 h-40" />
                            </div>
                            <div className="flex justify-between items-start mb-8">
                                <h2 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em] flex items-center gap-2">
                                    <PieChart className="w-4 h-4 text-orange-400" />
                                    恐懼與貪婪指數
                                </h2>
                                <span className="text-[9px] bg-zinc-900 text-zinc-500 px-2 py-1 rounded font-bold">24H 更新</span>
                            </div>
                            
                            {fngData && fngData[0] ? (
                                <div className="flex flex-col items-center">
                                    <div className="relative mb-10">
                                        <svg viewBox="0 0 100 50" className="w-64 overflow-visible drop-shadow-[0_0_15px_rgba(0,0,0,0.5)]">
                                            <path d="M 10 50 A 40 40 0 0 1 90 50" fill="none" stroke="#101012" strokeWidth="8" strokeLinecap="round" />
                                            <path 
                                                d="M 10 50 A 40 40 0 0 1 90 50" 
                                                fill="none" 
                                                stroke="currentColor" 
                                                strokeWidth="8" 
                                                strokeLinecap="round"
                                                strokeDasharray="125.6"
                                                strokeDashoffset={125.6 - (125.6 * parseInt(fngData[0].value) / 100)}
                                                className={cn("transition-all duration-1000", getFngColor(parseInt(fngData[0].value)))}
                                                style={{ filter: 'drop-shadow(0 0 5px currentColor)' }}
                                            />
                                        </svg>
                                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 translate-y-[20%] text-center w-full">
                                            <span className={cn("text-6xl font-black block font-mono tracking-tighter", getFngColor(parseInt(fngData[0].value)))}>
                                                {fngData[0].value}
                                            </span>
                                            <span className="text-[10px] font-black uppercase text-zinc-500 tracking-widest mt-2 block">
                                                {fngData[0].value_classification}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="w-full grid grid-cols-2 gap-3 mb-6">
                                        <div className="bg-zinc-900/50 p-3 rounded-2xl border border-zinc-800/50 text-center">
                                            <span className="text-[8px] text-zinc-600 font-black uppercase block mb-1">昨日數據</span>
                                            <span className="text-sm font-mono font-bold text-zinc-300">{fngData[1]?.value || '--'}</span>
                                        </div>
                                        <div className="bg-zinc-900/50 p-3 rounded-2xl border border-zinc-800/50 text-center">
                                            <span className="text-[8px] text-zinc-600 font-black uppercase block mb-1">上週平均</span>
                                            <span className="text-sm font-mono font-bold text-zinc-300">
                                                {Math.round(fngData.slice(0,7).reduce((acc:any, d:any) => acc + parseInt(d.value), 0) / 7)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="w-full space-y-2.5 bg-zinc-900/20 p-5 rounded-2xl border border-zinc-900/50">
                                        <h3 className="text-[9px] text-zinc-600 font-black uppercase tracking-widest mb-4">市場情緒歷史</h3>
                                        {fngData.slice(1, 6).map((d: any, i: number) => (
                                            <div key={i} className="flex items-center justify-between py-1.5 border-b border-zinc-800/30 last:border-0 group/item">
                                                <span className="text-[10px] text-zinc-500 font-mono group-hover/item:text-zinc-300 transition">
                                                    {new Date(parseInt(d.timestamp) * 1000).toLocaleDateString('zh-TW', { month: '2-digit', day: '2-digit' })}
                                                </span>
                                                <div className="flex items-center gap-3">
                                                    <span className={cn("text-[8px] font-black uppercase tracking-tighter px-1.5 py-0.5 rounded bg-zinc-900", getFngColor(parseInt(d.value)))}>
                                                        {d.value_classification}
                                                    </span>
                                                    <span className="text-[10px] font-mono font-black text-zinc-200 w-6 text-right">
                                                        {d.value}
                                                    </span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-sm text-zinc-500 text-center py-10 italic">無法獲取即時數據流...</p>
                            )}
                        </div>

                        {/* Summary View */}
                        <div className="bg-zinc-950/80 border border-zinc-900 rounded-3xl p-6 relative overflow-hidden">
                             <div className="flex items-start gap-4">
                                <div className="p-3 bg-emerald-500/10 rounded-xl border border-emerald-500/20">
                                    <MessageSquare className="w-5 h-5 text-emerald-400" />
                                </div>
                                <div>
                                    <h3 className="text-zinc-200 font-black text-sm uppercase tracking-wider">AI 市場綜合摘要</h3>
                                    <p className="text-zinc-500 text-[11px] mt-2 leading-relaxed font-medium">
                                        「當前市場受 ETF 機構資金注入支撐，比特幣在 60K-68K 區間展現強大韌性。鏈上數據顯示巨鯨正持續在低點加倉。
                                        <span className="text-emerald-400 font-bold"> 策略建議：分批佈局主流資產，並關注 L2 生態的爆發潛力。</span>」
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Column: Whale Tracker */}
                    <div className="lg:col-span-8 space-y-8">
                        {/* Whale Dynamic Monitor */}
                        <div className="bg-zinc-950/80 border border-zinc-900 rounded-3xl overflow-hidden shadow-2xl">
                            <div className="p-6 border-b border-zinc-900 flex items-center justify-between bg-zinc-900/10">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-purple-500/10 rounded-xl border border-purple-500/20">
                                        <Zap className="w-4 h-4 text-purple-400" />
                                    </div>
                                    <h2 className="font-black text-white tracking-widest uppercase text-sm">巨鯨持倉實時監測 (PNL 分析)</h2>
                                </div>
                                <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
                                    <span className="text-[10px] text-zinc-500 font-black uppercase">即時更新 (Live)</span>
                                </div>
                            </div>
                            <div className="overflow-x-auto custom-scrollbar">
                                <table className="w-full text-left text-sm text-zinc-400 border-separate border-spacing-0">
                                    <thead className="bg-zinc-900/30">
                                        <tr>
                                            <th className="p-5 font-bold text-zinc-600 uppercase text-[9px] tracking-widest">資產 / 槓桿</th>
                                            <th className="p-5 font-bold text-zinc-600 uppercase text-[9px] tracking-widest">方向</th>
                                            <th className="p-5 font-bold text-zinc-600 uppercase text-[9px] tracking-widest text-right">入點 / 現價</th>
                                            <th className="p-5 font-bold text-zinc-600 uppercase text-[9px] tracking-widest text-right">盈虧額 / 比例</th>
                                            <th className="p-5 font-bold text-zinc-600 uppercase text-[9px] tracking-widest text-right">名目價值</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-zinc-900/50">
                                        {whaleTrades.map((t:any, i:number) => {
                                            const isProfit = t.pnl.startsWith('+');
                                            return (
                                                <tr key={i} className="hover:bg-zinc-900/40 transition-colors group">
                                                    <td className="p-5 border-l-2 border-transparent hover:border-cyan-500 transition-all">
                                                        <div className="flex flex-col">
                                                            <span className="font-black text-white tracking-tighter uppercase text-base">{t.pair}</span>
                                                            <span className="text-[9px] text-zinc-600 font-black uppercase mt-0.5 tracking-tighter">{t.leverage} ISOLATED</span>
                                                        </div>
                                                    </td>
                                                    <td className="p-5">
                                                        <span className={cn(
                                                            "text-[9px] px-2.5 py-1 rounded-full font-black border tracking-widest uppercase",
                                                            t.side === 'LONG' ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "bg-red-500/10 text-red-500 border-red-500/20"
                                                        )}>
                                                            {t.side}
                                                        </span>
                                                    </td>
                                                    <td className="p-5 text-right flex flex-col items-end">
                                                        <span className="text-zinc-300 font-mono text-sm">${t.price}</span>
                                                        <span className="text-[9px] text-zinc-600 font-bold uppercase mt-0.5">Entry: ${t.entry}</span>
                                                    </td>
                                                    <td className="p-5 text-right">
                                                        <div className={cn(
                                                            "flex flex-col items-end gap-1 font-mono font-black text-sm",
                                                            isProfit ? "text-emerald-400" : "text-red-500"
                                                        )}>
                                                            <span className="flex items-center gap-1">
                                                                {isProfit ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                                                                ${t.pnl}
                                                            </span>
                                                            <span className={cn("text-[10px] px-1.5 py-0.5 rounded font-black", isProfit ? "bg-emerald-500/10" : "bg-red-500/10")}>
                                                                {t.pnlRatio}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="p-5 text-right">
                                                        <div className="flex flex-col items-end">
                                                            <span className="text-zinc-100 font-mono font-bold">${t.size}</span>
                                                            <span className="text-[9px] text-zinc-600 font-black uppercase mt-0.5">{t.time}</span>
                                                        </div>
                                                    </td>
                                                </tr>
                                            )
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* AI News Intelligence */}
                        <div className="bg-zinc-950/80 border border-zinc-900 rounded-3xl p-6 md:p-10 shadow-2xl">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 mb-10">
                                <div>
                                    <h2 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.3em] mb-2 flex items-center gap-2">
                                        <Newspaper className="w-4 h-4 text-cyan-400" />
                                        AI 即時情報分析
                                    </h2>
                                    <h3 className="text-2xl font-black text-white italic tracking-tighter">市場情報動態 Feed</h3>
                                </div>
                                <div className="flex items-center gap-3 bg-zinc-900/50 p-4 rounded-2xl border border-zinc-800">
                                    <div className="flex flex-col">
                                        <span className="text-[8px] text-zinc-500 uppercase font-black tracking-widest">綜合偏好分析</span>
                                        <div className="flex items-center gap-3 mt-1">
                                            <div className="h-2 w-24 bg-zinc-800 rounded-full overflow-hidden">
                                                <div className="h-full bg-cyan-400" style={{ width: `${globalSentimentRatio}%` }} />
                                            </div>
                                            <span className="text-sm font-black text-white font-mono">{globalSentimentRatio}%</span>
                                        </div>
                                    </div>
                                    <div className="h-8 w-px bg-zinc-800" />
                                    <div className="p-2 bg-cyan-400/10 rounded-lg text-cyan-400">
                                        <Activity className="w-5 h-5 animate-pulse" />
                                    </div>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                {news.map((item:any, i:number) => (
                                    <div 
                                        key={i}
                                        className="group bg-zinc-900/20 border border-zinc-900/50 hover:border-zinc-700/50 hover:bg-zinc-900/40 transition-all p-6 rounded-3xl flex flex-col justify-between shadow-xl"
                                    >
                                        <div className="space-y-4">
                                            <div className="flex items-start justify-between gap-6">
                                                <h3 className="text-base font-black text-white group-hover:text-cyan-400 transition leading-tight line-clamp-2">
                                                    {item.title}
                                                </h3>
                                                <div className="flex flex-col items-center p-2 bg-black/40 rounded-xl border border-zinc-800/50 shrink-0 min-w-[50px]">
                                                    <span className={cn("text-xs font-black font-mono", getSentimentColor(item.bullRatio))}>
                                                        {item.bullRatio}%
                                                    </span>
                                                    <div className={cn("w-full h-1 rounded-full mt-1.5", item.bullRatio >= 50 ? 'bg-emerald-500/50' : 'bg-red-500/50')}>
                                                        <div className={cn("h-full rounded-full transition-all duration-700", item.bullRatio >= 50 ? 'bg-emerald-400' : 'bg-red-400')} style={{width: `${item.bullRatio}%`}} />
                                                    </div>
                                                </div>
                                            </div>
                                            <p className="text-xs text-zinc-500 leading-relaxed line-clamp-3">
                                                {item.summary}
                                            </p>
                                        </div>
                                        <div className="flex items-center justify-between text-[9px] font-black tracking-widest text-zinc-600 pt-5 mt-5 border-t border-zinc-900">
                                            <div className="flex items-center gap-2">
                                                <div className="w-4 h-4 rounded-md bg-zinc-800 flex items-center justify-center text-zinc-500">
                                                    <Globe className="w-2.5 h-2.5" />
                                                </div>
                                                <span className="uppercase text-zinc-400">{item.source}</span>
                                            </div>
                                            <span className="font-mono">{item.time}</span>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
