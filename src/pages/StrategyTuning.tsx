import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { LayoutDashboard, Save, Activity, Sliders, ChevronDown } from 'lucide-react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

export default function StrategyTuning({ user }: { user: User }) {
    const [loading, setLoading] = useState(false);
    const [strategy, setStrategy] = useState('MACD_RSI');
    const [params, setParams] = useState({
        rsiPeriod: 14,
        rsiOverbought: 70,
        rsiOversold: 30,
        macdFast: 12,
        macdSlow: 26,
        macdSignal: 9,
        stopLossPct: 2.5,
        takeProfitPct: 5.0,
        leverage: 10
    });
    const [saved, setSaved] = useState(false);

    useEffect(() => {
        loadParams();
    }, []);

    const loadParams = async () => {
        try {
            const docRef = doc(db, 'users', user.uid, 'settings', 'strategy');
            const snap = await getDoc(docRef);
            if (snap.exists()) {
                const data = snap.data();
                if (data.strategy) setStrategy(data.strategy);
                if (data.params) setParams(data.params);
            }
        } catch (e) {
            console.error(e);
        }
    };

    const handleSave = async () => {
        setLoading(true);
        try {
            const docRef = doc(db, 'users', user.uid, 'settings', 'strategy');
            await setDoc(docRef, { strategy, params, updatedAt: new Date().toISOString() }, { merge: true });
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch (e) {
            console.error(e);
            alert('儲存失敗');
        }
        setLoading(false);
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setParams(prev => ({ ...prev, [name]: parseFloat(value) || 0 }));
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h1 className="text-xl md:text-2xl font-bold text-white tracking-wider flex items-center gap-2">
                    <Sliders className="text-cyan-400 w-6 h-6" />
                    策略參數調優
                </h1>
                <button 
                    onClick={handleSave}
                    disabled={loading}
                    className="bg-cyan-600/20 hover:bg-cyan-600/40 text-cyan-400 border border-cyan-500/50 px-6 py-2 rounded font-bold uppercase transition disabled:opacity-50 flex items-center justify-center gap-2"
                >
                    {loading ? <Activity className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                    {saved ? '已儲存' : '儲存參數'}
                </button>
            </div>

            <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 shadow-[0_0_30px_rgba(34,211,238,0.05)]">
                <div className="mb-6">
                    <label className="block text-sm font-semibold text-zinc-400 uppercase tracking-widest mb-2">主策略選擇</label>
                    <div className="relative">
                        <select 
                            value={strategy}
                            onChange={(e) => setStrategy(e.target.value)}
                            className="w-full bg-black/40 border border-zinc-800 rounded-lg p-3 text-white focus:border-cyan-500 transition appearance-none outline-none"
                        >
                            <option value="MACD_RSI">MACD + RSI 雙重動能策略</option>
                            <option value="BOLLINGER">布林通道突破策略</option>
                            <option value="EMA_CROSS">EMA 均線交叉策略</option>
                        </select>
                        <ChevronDown className="absolute right-3 top-3 w-5 h-5 text-zinc-500 pointer-events-none" />
                    </div>
                </div>

                <div className="space-y-6">
                    <div>
                        <h3 className="text-zinc-300 font-bold mb-4 flex items-center gap-2 border-b border-zinc-800 pb-2">
                            風控參數
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">止損比例 (%)</label>
                                <input type="number" step="0.1" name="stopLossPct" value={params.stopLossPct} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-red-500 outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">止盈比例 (%)</label>
                                <input type="number" step="0.1" name="takeProfitPct" value={params.takeProfitPct} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-emerald-500 outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">開倉槓桿 (倍)</label>
                                <input type="number" name="leverage" value={params.leverage} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-cyan-500 outline-none" />
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 className="text-zinc-300 font-bold mb-4 flex items-center gap-2 border-b border-zinc-800 pb-2">
                            震盪指標 (RSI)
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">長度 (Period)</label>
                                <input type="number" name="rsiPeriod" value={params.rsiPeriod} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-purple-500 outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">超買線 (Overbought)</label>
                                <input type="number" name="rsiOverbought" value={params.rsiOverbought} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-purple-500 outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">超賣線 (Oversold)</label>
                                <input type="number" name="rsiOversold" value={params.rsiOversold} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-purple-500 outline-none" />
                            </div>
                        </div>
                    </div>

                    <div>
                        <h3 className="text-zinc-300 font-bold mb-4 flex items-center gap-2 border-b border-zinc-800 pb-2">
                            趨勢指標 (MACD)
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">快線 (Fast Length)</label>
                                <input type="number" name="macdFast" value={params.macdFast} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-blue-500 outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">慢線 (Slow Length)</label>
                                <input type="number" name="macdSlow" value={params.macdSlow} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-blue-500 outline-none" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-zinc-500 uppercase mb-1">訊號線 (Signal Length)</label>
                                <input type="number" name="macdSignal" value={params.macdSignal} onChange={handleChange} className="w-full bg-black border border-zinc-800 rounded p-2 text-white focus:border-blue-500 outline-none" />
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

