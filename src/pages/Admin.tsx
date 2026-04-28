import { useState, useEffect, FormEvent } from 'react';
import { User } from 'firebase/auth';
import { collection, doc, getDocs, setDoc, query, orderBy, limit, writeBatch, getDoc, where, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Terminal, Plus, List, Copy, Check, Database, Activity, X } from 'lucide-react';
import { cn } from '../components/Layout';

const LICENSE_DAYS: Record<string, number> = {
    'day': 1,
    'week': 7,
    'month': 30,
    'year': 365,
    'permanent': 36500
};

export default function Admin({ user }: { user: User }) {
    const [type, setType] = useState('month');
    const [count, setCount] = useState(1);
    const [loading, setLoading] = useState(false);
    const [generatedKeys, setGeneratedKeys] = useState<{key: string, status: string, duration_days?: number, createdAt?: string}[]>([]);
    const [copied, setCopied] = useState<string | null>(null);
    const [toast, setToast] = useState<{msg: string, type: 'success' | 'error' | 'info'} | null>(null);
    const [confirmDialog, setConfirmDialog] = useState<{msg: string, onConfirm: () => void} | null>(null);

    const showToast = (msg: any, type: 'success' | 'error' | 'info' = 'info') => {
        const textMsg = typeof msg === 'string' ? msg : JSON.stringify(msg);
        setToast({ msg: textMsg, type });
        setTimeout(() => setToast(null), 3000);
    };

    const isAdmin = user.email === 'pengyinxun@gmail.com';

    const fetchLicenses = async () => {
        if (!isAdmin) return;
        try {
            const q = query(collection(db, 'licenses'), orderBy('createdAt', 'desc'), limit(50));
            const snapshot = await getDocs(q);
            const licenses = snapshot.docs.map(doc => ({ key: doc.id, ...doc.data() })) as any[];
            setGeneratedKeys(licenses);
        } catch (err) {
            console.error('Failed to fetch licenses', err);
        }
    };

    const [users, setUsers] = useState<any[]>([]);

    const fetchUsers = async () => {
        if (!isAdmin) return;
        try {
            const q = query(collection(db, 'users'), limit(100));
            const snapshot = await getDocs(q);
            const usersData = snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
            setUsers(usersData);
        } catch (err) {
            console.error('[Admin] Failed to fetch users', err);
            // Optionally show a silent warning or small toast
        }
    };

    useEffect(() => {
        if (!isAdmin) return;
        
        const unsubscribeUsers = onSnapshot(query(collection(db, 'users'), limit(100)), (snapshot) => {
            const usersData = snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() }));
            setUsers(usersData);
        }, (err) => {
            console.error('[Admin] User listener error', err);
        });

        const unsubscribeLicenses = onSnapshot(query(collection(db, 'licenses'), orderBy('createdAt', 'desc'), limit(100)), (snapshot) => {
            const licenses = snapshot.docs.map(doc => ({ key: doc.id, ...doc.data() })) as any[];
            setGeneratedKeys(licenses);
        }, (err) => {
            console.error('[Admin] License listener error', err);
        });

        return () => {
            unsubscribeUsers();
            unsubscribeLicenses();
        };
    }, [user.uid, isAdmin]);

    const adjustUserTime = async (uid: string, currentEnd: string | undefined, addDays: number) => {
        try {
            const token = await user.getIdToken(true);
            const res = await fetch('/api/admin/user/adjust-time', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ uid, addDays })
            });

            const data = await res.json();
            if (!res.ok) {
                // If it's a permission error, maybe the backend service account is limited, 
                // but our frontend rules now allow admin to write directly!
                if ((res.status >= 400 && res.status < 500) || (data.error && (data.error.includes('permission') || data.error.includes('7')))) {
                    console.log('[Admin] API permission denied, trying direct Firestore write...');
                    const days = parseInt(addDays?.toString() || '0');
                    const userRef = doc(db, 'users', uid);
                    const docSnap = await getDoc(userRef);
                    let baseDate = new Date();
                    if (docSnap.exists()) {
                        const userData = docSnap.data();
                        const currentEnd = userData?.subscription_end_date;
                        if (currentEnd) {
                            const existingEnd = new Date(currentEnd);
                            if (days > 0 && existingEnd > baseDate) baseDate = existingEnd;
                            else if (days < 0 && existingEnd > baseDate) baseDate = existingEnd;
                        }
                    }
                    const newEnd = new Date(baseDate.getTime() + (days * 24 * 60 * 60 * 1000));
                    await setDoc(userRef, {
                        subscription_end_date: newEnd.toISOString(),
                        suspended: false,
                        updatedAt: new Date().toISOString()
                    }, { merge: true });
                    
                    showToast('更新成功 (直接寫入): ' + newEnd.toISOString(), 'success');
                    setUsers(prev => prev.map(u => u.uid === uid ? { ...u, subscription_end_date: newEnd.toISOString(), suspended: false } : u));
                    return;
                }
                throw new Error(data.error || 'Server error');
            }
            
            showToast('更新成功: ' + (data.newEndDate || ''), 'success');
            setUsers(prev => prev.map(u => u.uid === uid ? { ...u, subscription_end_date: data.newEndDate, suspended: false } : u));
            fetchUsers();
        } catch (err: any) {
            showToast('更新失敗: ' + err.message, 'error');
            console.error('[Admin] Adjust error:', err);
        }
    };

    const suspendUser = async (uid: string) => {
        try {
            setLoading(true);
            const token = await user.getIdToken(true);
            
            console.log(`[Admin] Initiating full suspension via backend for UID: ${uid}`);

            // We now ONLY use the backend API for suspension to ensure full permission (bypass rules)
            // and reliable sequence (license deletion + user update in same backend context)
            const res = await fetch('/api/admin/user/suspend', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({ uid })
            });

            if (!res.ok) {
                const errorData = await res.json();
                throw new Error(errorData.error || '後端停卡作業失敗');
            }

            showToast('已成功執行強制停卡，該用戶權限已封鎖且卡號已抹除。', 'success');
        } catch (err: any) {
            console.error('[Admin] Suspend error:', err);
            showToast('操作失敗: ' + (err.message || '未知錯誤'), 'error');
        } finally {
            setLoading(false);
            setConfirmDialog(null);
        }
    };

    const handleGenerate = async (e: FormEvent) => {
        e.preventDefault();
        if (user.email !== 'pengyinxun@gmail.com') {
            alert('只有管理員才能生成通行證');
            return;
        }

        setLoading(true);
        try {
            const days = LICENSE_DAYS[type];
            const batch = writeBatch(db);
            const keys = [];

            for (let i = 0; i < count; i++) {
                const keyArray = new Uint8Array(12);
                window.crypto.getRandomValues(keyArray);
                const key = Array.from(keyArray, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
                
                const licenseRef = doc(db, 'licenses', key);
                batch.set(licenseRef, {
                    key,
                    duration_days: days,
                    status: 'active',
                    createdAt: new Date().toISOString()
                });
                keys.push(key);
            }

            await batch.commit();
            fetchLicenses(); // Refresh the list
        } catch (err) {
            console.error(err);
            alert('生成失敗，可能權限不足');
        } finally {
            setLoading(false);
        }
    };

    const copyToClipboard = async (key: string) => {
        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(key);
            } else {
                const textArea = document.createElement("textarea");
                textArea.value = key;
                textArea.style.position = "absolute";
                textArea.style.left = "-999999px";
                document.body.prepend(textArea);
                textArea.select();
                try {
                    document.execCommand('copy');
                } catch (error) {
                    console.error(error);
                } finally {
                    textArea.remove();
                }
            }
            setCopied(key);
            setTimeout(() => setCopied(null), 2000);
        } catch (err) {
            console.error('Failed to copy', err);
        }
    };

    const [activeTab, setActiveTab] = useState<'licenses' | 'users'>('licenses');

    if (!isAdmin) {
        return (
            <div className="flex items-center justify-center p-20 text-red-500 font-bold border border-red-500/20 bg-red-500/10 rounded-xl mt-10">
                您沒有權限管理這頁面 (Access Denied)
            </div>
        );
    }

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-20">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <h1 className="text-2xl font-bold text-white tracking-wider uppercase flex items-center gap-2">
                    <Terminal className="text-purple-400" /> Admin 管理中樞
                </h1>
                
                <div className="flex bg-zinc-900 border border-zinc-800 rounded-lg overflow-hidden">
                    <button 
                        onClick={() => setActiveTab('licenses')}
                        className={cn("px-6 py-2 text-sm font-bold transition", activeTab === 'licenses' ? "bg-purple-600 text-white" : "text-zinc-400 hover:bg-zinc-800")}
                    >
                        卡密序號庫
                    </button>
                    <button 
                        onClick={() => setActiveTab('users')}
                        className={cn("px-6 py-2 text-sm font-bold transition", activeTab === 'users' ? "bg-purple-600 text-white" : "text-zinc-400 hover:bg-zinc-800")}
                    >
                        用戶權限控制
                    </button>
                </div>
            </div>

            {activeTab === 'licenses' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Generator Form */}
                <div className="lg:col-span-1 bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 shadow-xl flex flex-col">
                    <h2 className="text-sm font-bold text-zinc-500 uppercase tracking-widest mb-6 flex items-center gap-2">
                        <Plus className="w-4 h-4" /> 批量生成授權卡密 (Licenses)
                    </h2>
                    
                    <form onSubmit={handleGenerate} className="flex-1 flex flex-col space-y-4">
                        <div>
                            <label className="block text-xs text-zinc-400 mb-2 uppercase">類型 (天數)</label>
                            <select 
                                value={type}
                                onChange={e => setType(e.target.value)}
                                className="w-full bg-black border border-zinc-800 rounded-lg px-4 py-2 text-sm text-zinc-200 outline-none focus:border-purple-500 transition"
                            >
                                <option value="day">天卡 (1天)</option>
                                <option value="week">周卡 (7天)</option>
                                <option value="month">月卡 (30天)</option>
                                <option value="year">年卡 (365天)</option>
                                <option value="permanent">永久權限</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs text-zinc-400 mb-2 uppercase">生成數量</label>
                            <input 
                                type="number" 
                                min="1" 
                                max="100"
                                value={count}
                                onChange={e => setCount(parseInt(e.target.value))}
                                className="w-full bg-black border border-zinc-800 rounded-lg px-4 py-2 text-sm text-zinc-200 outline-none focus:border-purple-500 transition"
                            />
                        </div>
                        <div className="flex-[0]">
                            <button 
                                disabled={loading}
                                className="w-full py-3 bg-purple-600 hover:bg-purple-500 text-white font-bold tracking-widest uppercase text-sm rounded-lg transition disabled:opacity-50 mt-4 shadow-lg shadow-purple-600/20"
                            >
                                {loading ? '授權生成中...' : '確認生成'}
                            </button>
                        </div>
                    </form>
                </div>

                {/* Results List */}
                <div className="lg:col-span-2 bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 shadow-xl flex flex-col">
                    <div className="flex items-center justify-between mb-6">
                        <h2 className="text-sm font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                            <List className="w-4 h-4" /> 全球卡密序號庫清單
                        </h2>
                        <button onClick={fetchLicenses} className="text-xs text-purple-400 hover:text-purple-300">重新整理</button>
                    </div>

                    <div className="flex-1 overflow-auto max-h-[500px] pr-2 space-y-2">
                        {generatedKeys.length > 0 ? (
                            generatedKeys.map(license => (
                                <div key={license.key} className="flex flex-col sm:flex-row sm:items-center justify-between bg-black/40 border border-zinc-800 p-3 md:p-4 rounded-xl group hover:border-purple-500 transition gap-3">
                                    <div className="flex flex-col">
                                        <span className="font-mono text-purple-400 font-bold text-sm md:text-base break-all select-all">{license.key}</span>
                                        <div className="flex items-center gap-2 mt-1">
                                            <span className={cn("text-[10px] md:text-xs px-2 py-0.5 rounded-full font-bold", license.status === 'active' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-red-500/10 text-red-400')}>
                                                {license.status === 'active' ? '可使用 (Active)' : '已開通 (Used)'}
                                            </span>
                                            <span className="text-[10px] text-zinc-600">
                                                {license.duration_days}天
                                            </span>
                                            {license.status === 'used' && license.usedBy && (
                                                <span className="text-[10px] text-zinc-500 truncate" title={license.usedBy}>
                                                    綁定用戶: {users.find(u => u.uid === license.usedBy)?.email || license.usedBy}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <button 
                                        onClick={() => copyToClipboard(license.key)}
                                        className="w-full sm:w-auto text-zinc-400 hover:text-white flex items-center justify-center gap-2 text-xs px-4 py-2 bg-zinc-900 rounded-lg transition border border-zinc-800 hover:border-zinc-700"
                                    >
                                        {copied === license.key ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                                        {copied === license.key ? '已複製' : '一鍵複製'}
                                    </button>
                                </div>
                            ))
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-zinc-600 py-20">
                                <Terminal className="w-12 h-12 mb-4 opacity-10" />
                                <p className="text-sm">尚未讀取到任何序號</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
            )}

            {activeTab === 'users' && (
                <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-6 shadow-xl space-y-4">
                    <div className="flex items-center justify-between mb-2">
                        <div className="flex flex-col">
                            <h2 className="text-sm font-bold text-zinc-500 uppercase tracking-widest flex items-center gap-2">
                                <List className="w-4 h-4" /> 系統用戶名單
                            </h2>
                            <p className="text-xs text-zinc-500 mt-2">提示：用戶必須先進行一次登入，系統才會產生用戶資料。若您剛生成的卡密尚未被用戶激活，該名用戶（或卡密）不會出現在此列表中。</p>
                        </div>
                        <button onClick={fetchUsers} className="text-xs text-purple-400 hover:text-purple-300">重新整理</button>
                    </div>

                    {users.length > 0 ? (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm whitespace-nowrap">
                                <thead>
                                    <tr className="border-b border-zinc-800 text-zinc-500 text-xs uppercase tracking-widest">
                                        <th className="py-3 px-4 font-normal">用戶電子郵件 / UID 識別碼</th>
                                        <th className="py-3 px-4 font-normal">有效截止日</th>
                                        <th className="py-3 px-4 font-normal">帳號狀態</th>
                                        <th className="py-3 px-4 font-normal text-right">人工權限干預</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {users.map(u => {
                                        const end = u.subscription_end_date ? new Date(u.subscription_end_date) : null;
                                        const now = new Date();
                                        const isPermanent = end ? end.getFullYear() > 2090 : false;
                                        const endStr = end ? (isPermanent ? '永久授權' : (end.getFullYear() <= 1970 ? '已強制停卡' : end.toLocaleString())) : '無紀錄';
                                        
                                        // Override isActive if suspended
                                        const isExpired = end ? end <= now : true;
                                        const finalIsActive = !isExpired && !u.suspended && (end ? end.getFullYear() > 1970 : true);

                                        const userLicenses = generatedKeys.filter(lic => lic.usedBy === u.uid);

                                        return (
                                            <tr key={u.uid} className="border-b border-zinc-900 hover:bg-zinc-900/40 transition">
                                                <td className="py-4 px-4">
                                                    <div className="font-bold text-zinc-100 text-lg">{u.email || 'Unknown'}</div>
                                                    <div className="text-xs text-zinc-600 font-mono italic">{u.uid}</div>
                                                    {userLicenses.length > 0 && (
                                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                                            {userLicenses.map(lic => (
                                                                <span key={lic.key} className="text-[10px] bg-purple-500/20 text-purple-400 px-2.5 py-0.5 rounded-lg border border-purple-500/30 font-black uppercase tracking-widest shadow-sm" title="已激活的卡密">
                                                                    {lic.key.substring(0,10)}...
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-4 px-4">
                                                    <div className="flex flex-col gap-1">
                                                        <span className={cn("font-black text-sm font-mono tracking-tight", finalIsActive ? "text-cyan-400" : "text-zinc-500")}>
                                                            {endStr}
                                                        </span>
                                                        {u.suspended && (
                                                            <span className="text-[10px] bg-red-500/10 text-red-500 px-2 py-0.5 rounded border border-red-500/20 w-fit font-black uppercase tracking-widest animate-pulse">
                                                                已強制停卡
                                                            </span>
                                                        )}
                                                    </div>
                                                </td>
                                                <td className="py-4 px-4">
                                                    <span className={cn("text-xs uppercase font-black px-3 py-1.5 rounded-full border shadow-sm", finalIsActive ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30" : "bg-red-500/10 text-red-500 border-red-500/30")}>
                                                        {u.suspended ? '已被停用 SUSPENDED' : (isExpired ? '已過期 EXPIRED' : '正常啟用中 ACTIVE')}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 text-right">
                                                    <div className="flex flex-wrap items-center justify-end gap-2">
                                                        <button 
                                                            onClick={() => setConfirmDialog({
                                                                msg: `確定要調整該用戶時間 +10 天嗎？`,
                                                                onConfirm: () => adjustUserTime(u.uid, u.subscription_end_date, 10)
                                                            })} 
                                                            className="bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-sm"
                                                        >
                                                            +10天
                                                        </button>
                                                        <button 
                                                            onClick={() => setConfirmDialog({
                                                                msg: `確定要調整該用戶時間 -10 天嗎？`,
                                                                onConfirm: () => adjustUserTime(u.uid, u.subscription_end_date, -10)
                                                            })} 
                                                            className="bg-amber-500/10 hover:bg-amber-500/20 text-amber-400 border border-amber-500/30 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-sm"
                                                        >
                                                            -10天
                                                        </button>
                                                        <button 
                                                            onClick={() => setConfirmDialog({
                                                                msg: `確定要強制停卡嗎？這會將該用戶的到期日設為過去的時間。`,
                                                                onConfirm: () => suspendUser(u.uid)
                                                            })} 
                                                            className="bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/30 px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-sm"
                                                        >
                                                            強制停卡
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        )
                                    })}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="text-zinc-500 py-6 text-center text-sm">找不到任何用戶紀錄</p>
                    )}
                </div>
            )}

            {toast && (
                <div className="fixed bottom-4 right-4 z-50 animate-in slide-in-from-bottom-5">
                    <div className={cn(
                        "px-4 py-3 rounded-xl border shadow-lg max-w-sm flex items-center gap-3",
                        toast.type === 'error' ? "bg-red-950/90 border-red-900 text-red-200" :
                        toast.type === 'success' ? "bg-emerald-950/90 border-emerald-900 text-emerald-200" :
                        "bg-zinc-900 border-zinc-800 text-zinc-200"
                    )}>
                        <Activity className={cn("w-5 h-5 shrink-0", 
                            toast.type === 'error' ? "text-red-500" : 
                            toast.type === 'success' ? "text-emerald-500" : "text-cyan-500"
                        )} />
                        <p className="text-sm">{toast.msg}</p>
                    </div>
                </div>
            )}

            {confirmDialog && (
                <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-6 max-w-sm w-full shadow-2xl">
                        <h3 className="text-lg font-bold text-white mb-2">系統確認</h3>
                        <p className="text-zinc-400 text-sm mb-6 pb-6 border-b border-zinc-800">
                            {confirmDialog.msg}
                        </p>
                        <div className="flex gap-3">
                            <button 
                                type="button"
                                onClick={() => setConfirmDialog(null)}
                                className="flex-1 py-2 rounded-lg font-bold text-sm bg-zinc-900 text-zinc-400 hover:text-white hover:bg-zinc-800 transition"
                            >
                                取消
                            </button>
                            <button 
                                type="button"
                                onClick={() => {
                                    confirmDialog.onConfirm();
                                    setConfirmDialog(null);
                                }}
                                className="flex-1 py-2 rounded-lg font-bold text-sm bg-indigo-600 hover:bg-indigo-500 text-white transition flex items-center justify-center gap-2"
                            >
                                <Check className="w-4 h-4" /> 確定執行
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

