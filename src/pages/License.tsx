import { useState, FormEvent, useEffect } from 'react';
import { User, getIdToken } from 'firebase/auth';
import { doc, onSnapshot, runTransaction, collection, query, where, getDocs, orderBy } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { ShieldCheck, Ticket, Calendar, Zap, Activity, Clock } from 'lucide-react';
import { format, isAfter, addDays } from 'date-fns';
import { zhTW } from 'date-fns/locale';

export default function License({ user }: { user: User }) {
    const [key, setKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [status, setStatus] = useState<{ type: 'success' | 'error', msg: string } | null>(null);
    const [endDate, setEndDate] = useState<Date | null>(null);
    const [usedLicenses, setUsedLicenses] = useState<any[]>([]);

    const fetchUsedLicenses = async () => {
        try {
            const q = query(
                collection(db, 'licenses'),
                where('usedBy', '==', user.uid),
            );
            const snap = await getDocs(q);
            const licenses = snap.docs.map(d => ({ ...d.data(), id: d.id })) as any[];
            // Client side sort since we might not have a composite index
            licenses.sort((a: any, b: any) => new Date(b.usedAt || 0).getTime() - new Date(a.usedAt || 0).getTime());
            setUsedLicenses(licenses);
        } catch (error) {
            console.error('Failed to fetch used licenses', error);
        }
    };

    useEffect(() => {
        const unsubscribeUser = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
            if (docSnap.exists() && docSnap.data().subscription_end_date) {
                setEndDate(new Date(docSnap.data().subscription_end_date));
            } else {
                setEndDate(null);
            }
        }, (err) => {
            console.error('User snapshot error', err);
        });
        
        const qHistory = query(
            collection(db, 'licenses'),
            where('usedBy', 'in', [user.uid, user.uid]) // Using 'in' as a trick to force potential index usage or different query planner if needed, but normally where('==') is fine.
        );

        const unsubscribeHistory = onSnapshot(qHistory, (snap) => {
            const licenses = snap.docs.map(d => ({ ...d.data(), id: d.id })) as any[];
            licenses.sort((a: any, b: any) => new Date(b.usedAt || 0).getTime() - new Date(a.usedAt || 0).getTime());
            setUsedLicenses(licenses);
        }, (err) => {
            console.error('License history snapshot error', err);
        });
        
        return () => {
            unsubscribeUser();
            unsubscribeHistory();
        };
    }, [user.uid]);

    const isActive = endDate && isAfter(endDate, new Date());

    const handleActivate = async (e: FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setStatus(null);
        try {
            const licenseKey = key.trim().toUpperCase();
            await runTransaction(db, async (t) => {
                const licenseRef = doc(db, 'licenses', licenseKey);
                const licenseDoc = await t.get(licenseRef);

                if (!licenseDoc.exists()) {
                    throw new Error('查無此序號');
                }
                
                const data = licenseDoc.data();
                if (data.status !== 'active') {
                    throw new Error('此序號已被使用或無效');
                }

                const durationDays = data.duration_days;
                
                const userRef = doc(db, 'users', user.uid);
                const userDoc = await t.get(userRef);
                
                let currentEnd = new Date();
                if (userDoc.exists() && userDoc.data()?.subscription_end_date) {
                    const existingEnd = new Date(userDoc.data().subscription_end_date);
                    if (isAfter(existingEnd, currentEnd)) {
                        currentEnd = existingEnd;
                    }
                }
                
                const newEnd = addDays(currentEnd, durationDays);

                // Update License
                t.update(licenseRef, {
                    status: 'used',
                    usedBy: user.uid,
                    usedAt: new Date().toISOString()
                });

                // Update User
                t.set(userRef, {
                    subscription_end_date: newEnd.toISOString(),
                    suspended: false,
                    updatedAt: new Date().toISOString()
                }, { merge: true });
            });

            setStatus({ type: 'success', msg: '通行證激活成功！訂閱時間已延長。' });
            setKey('');
            fetchUsedLicenses();
        } catch (err: any) {
            console.error(err);
            setStatus({ type: 'error', msg: err.message || '激活失敗，請檢查序號是否正確。' });
        } finally {
            setLoading(false);
        }
    };

    let daysUntilExpiry = 0;
    if (endDate && isAfter(endDate, new Date())) {
        daysUntilExpiry = (endDate.getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24);
    }

    return (
        <div className="max-w-4xl mx-auto space-y-10 pb-20">
            <h1 className="text-3xl font-black text-white tracking-widest uppercase flex items-center gap-3">
                <ShieldCheck className="w-8 h-8 text-cyan-400" /> 通行證與權限管理
            </h1>

            {endDate && daysUntilExpiry > 0 && daysUntilExpiry <= 7 && (
                <div className="bg-amber-500/10 border border-amber-500/50 rounded-2xl p-6 flex items-center justify-between gap-4 shadow-lg">
                    <div>
                        <h3 className="text-amber-400 text-lg font-black flex items-center gap-2">
                            ⚠️ 您的通行證即將到期！
                        </h3>
                        <p className="text-amber-500/80 text-sm mt-2 font-bold leading-relaxed">
                            您的授權將在 {Math.ceil(daysUntilExpiry)} 天後失效。請於下方輸入激活新的通行證序號，以免中斷分析系統。
                        </p>
                    </div>
                </div>
            )}

            <div className="bg-zinc-950/80 border border-zinc-900 rounded-2xl p-10 shadow-[0_0_50px_rgba(34,211,238,0.06)]">
                <div className="flex items-center gap-5 mb-10 pb-8 border-b border-zinc-900">
                    <div className="p-5 bg-indigo-500/10 border border-indigo-500/30 rounded-full shadow-inner">
                        <Zap className="w-10 h-10 text-indigo-400" />
                    </div>
                    <div>
                        <h2 className="text-2xl font-black text-white tracking-tight">激活存取權限</h2>
                        <p className="text-base text-zinc-500 font-medium">輸入您的卡密序號來開啟或延長 AI 智慧跟單系統。</p>
                    </div>
                </div>

                <form onSubmit={handleActivate} className="space-y-8">
                    <div>
                        <label className="block text-xs font-black text-zinc-500 uppercase tracking-widest mb-4">卡密序號 (License Key)</label>
                        <div className="relative group">
                            <Ticket className="absolute left-5 top-1/2 -translate-y-1/2 w-6 h-6 text-zinc-600 group-focus-within:text-cyan-400 transition-colors" />
                            <input
                                type="text"
                                required
                                value={key}
                                onChange={e => setKey(e.target.value)}
                                className="w-full bg-black border border-zinc-800 focus:border-cyan-500 rounded-2xl pl-14 pr-6 py-5 outline-none text-xl text-cyan-100 placeholder-zinc-800 tracking-[0.25em] font-mono shadow-inner transition-all focus:shadow-[0_0_20px_rgba(34,211,238,0.1)]"
                                placeholder="XXXX-XXXX-XXXX"
                            />
                        </div>
                    </div>

                    <button
                        disabled={loading || !key}
                        className="w-full py-5 bg-indigo-600 hover:bg-indigo-500 text-white text-lg font-black uppercase tracking-widest rounded-2xl shadow-xl shadow-indigo-600/20 transition-all disabled:opacity-50 active:scale-[0.98]"
                    >
                        {loading ? '正在驗證序號...' : '立即激活系統通行證'}
                    </button>
                </form>

                {status && (
                    <div className={cn(
                        "mt-8 p-5 rounded-2xl border text-base text-center font-black tracking-wide shadow-md",
                        status.type === 'success' ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-400" : "bg-red-500/10 border-red-500/40 text-red-400"
                    )}>
                        {status.msg}
                    </div>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-2xl flex items-center gap-5 shadow-sm">
                    <Calendar className={cn("w-10 h-10 shrink-0", isActive ? "text-emerald-400" : "text-zinc-600")} />
                    <div>
                        <p className="text-xs text-zinc-500 font-black uppercase tracking-widest mb-1">當前訂閱狀態：{isActive ? '正常啟用' : '尚未啟用'}</p>
                        <p className={cn("text-xl font-black font-mono tracking-tight", isActive ? "text-emerald-300" : "text-zinc-500")}>
                            {endDate ? (
                                isAfter(endDate, new Date('2090-01-01')) ? '尊榮用戶 (終身授權版)' : `有效至: ${format(endDate, 'yyyy/MM/dd HH:mm', { locale: zhTW })}`
                            ) : '目前查無授權紀錄'}
                        </p>
                    </div>
                </div>
                <div className="bg-zinc-900/50 border border-zinc-800 p-6 rounded-2xl flex items-center gap-5 shadow-sm">
                    <div className={cn("w-12 h-12 rounded-full flex items-center justify-center shrink-0 shadow-inner", isActive ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/20" : "bg-red-500/10 text-red-500 border border-red-500/20")}>
                        <Activity className="w-6 h-6" />
                    </div>
                    <div>
                        <p className="text-xs text-zinc-500 font-black uppercase tracking-widest mb-1">系統存取權限</p>
                        <p className="text-lg font-black text-zinc-100 tracking-tight">{isActive ? 'AI 分析與實時跟單已解鎖' : '分析引擎已關閉'}</p>
                    </div>
                </div>
            </div>

            <div className="bg-zinc-950/80 border border-zinc-900 rounded-2xl p-8 shadow-[0_0_40px_rgba(34,211,238,0.04)]">
                <h3 className="text-xl font-black text-white mb-8 flex items-center gap-3 tracking-[0.15em] uppercase border-b border-zinc-900 pb-4">
                    <Clock className="w-6 h-6 text-cyan-400" /> 歷史激活紀錄 (Activation History)
                </h3>
                {usedLicenses.length > 0 ? (
                    <div className="space-y-5">
                        {usedLicenses.map((lic, i) => (
                            <div key={i} className="flex flex-col sm:flex-row sm:items-center justify-between p-6 bg-zinc-900/40 rounded-2xl border border-zinc-800 hover:border-cyan-500/40 transition-all group shadow-sm">
                                <div className="space-y-2">
                                    <div className="flex items-center gap-3">
                                        <span className="font-mono text-cyan-400 font-black text-lg tracking-widest select-all">{lic.key || lic.id || 'N/A'}</span>
                                        <div className="px-3 py-1 bg-emerald-500/10 text-emerald-500 text-[9px] font-black uppercase rounded-lg border border-emerald-500/20 shadow-sm">
                                            Status: Success
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-4">
                                        <div className="text-xs text-zinc-400 font-black uppercase tracking-wide">
                                            授權時長: <span className="text-zinc-100">{lic.duration_days} 天</span>
                                        </div>
                                        <div className="text-xs text-zinc-400 font-black uppercase tracking-wide">
                                            類型: <span className={cn("px-2 py-0.5 rounded", lic.duration_days >= 36500 ? "bg-purple-500/10 text-purple-400" : "bg-zinc-800 text-zinc-300")}>
                                                {lic.duration_days >= 36500 ? '永久權限' : lic.duration_days >= 365 ? '年卡' : '普通卡'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right flex flex-col items-start sm:items-end mt-4 sm:mt-0 pt-4 sm:pt-0 border-t sm:border-0 border-zinc-900">
                                    <p className="text-[10px] text-zinc-500 font-black uppercase tracking-widest mb-1">激活成功時間</p>
                                    <p className="text-sm text-zinc-300 font-mono font-black">
                                        {lic.usedAt ? format(new Date(lic.usedAt), 'yyyy-MM-dd HH:mm:ss', { locale: zhTW }) : '未知'}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col items-center justify-center py-20 px-8 bg-zinc-900/20 rounded-2xl border border-dashed border-zinc-800 opacity-60">
                        <Ticket className="w-14 h-14 text-zinc-700 mb-4 opacity-30" />
                        <p className="text-lg text-zinc-500 font-black uppercase tracking-widest">尚無激活紀錄</p>
                        <p className="text-xs text-zinc-600 mt-2 font-bold">成功激活任何卡密後，歷史資料將呈現在此。</p>
                    </div>
                )}
            </div>
        </div>
    );
}

function cn(...inputs: any[]) {
    return inputs.filter(Boolean).join(' ');
}

