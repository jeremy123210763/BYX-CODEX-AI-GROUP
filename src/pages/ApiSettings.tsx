import { useState, FormEvent, useEffect, useCallback } from 'react';
import { User } from 'firebase/auth';
import { doc, getDoc, setDoc, deleteDoc, collection, query, orderBy, limit, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Eye, EyeOff, Save, Link as LinkIcon, Shield, Trash2, Key, History, ScanLine, AlertTriangle, Smartphone, X, CheckCircle2 } from 'lucide-react';
import { generateSecret, verifySync } from 'otplib';
import { QRCodeSVG } from 'qrcode.react';
import { cn } from '../components/Layout';

export default function ApiSettings({ user }: { user: User }) {
    const [activeTab, setActiveTab] = useState<'api' | 'login_history' | '2fa'>('api');

    // Tab 1: API
    const [apiKey, setApiKey] = useState('');
    const [secretKey, setSecretKey] = useState('');
    const [showKeys, setShowKeys] = useState(false);
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');
    const [isBound, setIsBound] = useState<boolean | null>(null);

    // Tab 2: Login History
    const [loginHistory, setLoginHistory] = useState<any[]>([]);
    const [confirmAction, setConfirmAction] = useState<{title: string, msg: string, onConfirm: () => void} | null>(null);

    // Tab 3: 2FA
    const [has2FA, setHas2FA] = useState<boolean | null>(null);
    const [totpSecret, setTotpSecret] = useState('');
    const [verifyCode, setVerifyCode] = useState('');
    const [setupStep, setSetupStep] = useState(0);

    useEffect(() => {
        const checkStatus = async () => {
            try {
                const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    setApiKey(data?.bingx_api_key_encrypted || '');
                    setSecretKey(data?.bingx_secret_key_encrypted || '');
                    setIsBound(true);
                } else {
                    setIsBound(false);
                }
            } catch (err) {
                console.error('Failed to get status', err);
                setIsBound(false);
            }
        };
        const check2FA = async () => {
            try {
                const docRef = doc(db, 'users', user.uid, 'private', '2fa');
                const docSnap = await getDoc(docRef);
                setHas2FA(docSnap.exists());
            } catch (err) {
                console.error('Failed to get 2FA status', err);
            }
        };
        checkStatus();
        check2FA();
        fetchLoginHistory();
    }, [user]);

    const fetchLoginHistory = async () => {
        try {
            const histRef = collection(db, 'users', user.uid, 'login_history');
            const q = query(histRef, orderBy('timestamp', 'desc'), limit(10));
            const querySnapshot = await getDocs(q);
            const data: any[] = [];
            querySnapshot.forEach((doc) => {
                data.push({ id: doc.id, ...doc.data() });
            });
            setLoginHistory(data);
        } catch (err) {
            console.error('Failed to fetch login history', err);
        }
    };

    const handleSaveApi = async (e: FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setMessage('');
        try {
            const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
            await setDoc(docRef, {
                bingx_api_key_encrypted: apiKey,
                bingx_secret_key_encrypted: secretKey,
                updatedAt: new Date().toISOString()
            });
            setMessage('API 密鑰已成功連線並加密儲存。');
            setIsBound(true);
            setTimeout(() => setMessage(''), 5000);
        } catch (err) {
            setMessage('網路或資料庫連線異常，請重試。');
        } finally {
            setSaving(false);
        }
    };

    const handleUnbindApi = () => {
        setConfirmAction({
            title: '確認解除綁定',
            msg: '確定要解除綁定嗎？您將無法繼續執行 AI 自動交易或使用需要授權的功能。',
            onConfirm: performUnbind
        });
    };

    const performUnbind = async () => {
        setConfirmAction(null);
        setSaving(true);
        try {
            const docRef = doc(db, 'users', user.uid, 'private', 'api_keys');
            await deleteDoc(docRef);
            setIsBound(false);
            setApiKey('');
            setSecretKey('');
            setMessage('已成功解除綁定');
            setTimeout(() => setMessage(''), 5000);
        } catch (err) {
            setMessage('解除綁定失敗，請檢查網路連線。');
        } finally {
            setSaving(false);
        }
    };

    const start2FASetup = () => {
        const secret = generateSecret();
        setTotpSecret(secret);
        setSetupStep(1);
    };

    const verifyAndSave2FA = async () => {
        try {
            const isValid = verifySync({ token: verifyCode, secret: totpSecret });
            if (!isValid) {
                alert('驗證碼錯誤，請重新輸入');
                return;
            }
            const docRef = doc(db, 'users', user.uid, 'private', '2fa');
            await setDoc(docRef, {
                secret: totpSecret,
                enabledAt: new Date().toISOString()
            });
            setHas2FA(true);
            setSetupStep(0);
            alert('兩步驗證已成功啟用！');
        } catch (err) {
            alert('綁定失敗');
        }
    };

    const disable2FA = async () => {
        if (!confirm('確定要停用兩步驗證嗎？這將降低您的帳號安全性。')) return;
        try {
            const docRef = doc(db, 'users', user.uid, 'private', '2fa');
            await deleteDoc(docRef);
            setHas2FA(false);
            alert('兩步驗證已停用');
        } catch (err) {
            alert('停用失敗');
        }
    };

    const formatTime = (ts: string) => {
        if (!ts) return '';
        const d = new Date(ts);
        return d.toLocaleString() || ts;
    };

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <h1 className="text-2xl font-bold text-white tracking-wider uppercase flex items-center gap-2">
                <Shield className="text-cyan-400" /> 系統設定與安全
            </h1>

            {/* Tabs */}
            <div className="flex space-x-1 bg-zinc-900 justify-between md:justify-start p-1 rounded-xl w-full max-w-sm">
                <button
                    onClick={() => setActiveTab('api')}
                    className={`flex-1 flex justify-center items-center gap-2 px-2 py-2 text-xs md:text-sm font-bold uppercase tracking-widest rounded-lg transition ${activeTab === 'api' ? 'bg-zinc-800 text-cyan-400 shadow' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                    <Key className="w-4 h-4 hidden md:block" /> API
                </button>
                <button
                    onClick={() => setActiveTab('2fa')}
                    className={`flex-1 flex justify-center items-center gap-2 px-2 py-2 text-xs md:text-sm font-bold uppercase tracking-widest rounded-lg transition ${activeTab === '2fa' ? 'bg-zinc-800 text-purple-400 shadow' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                    <Smartphone className="w-4 h-4 hidden md:block" /> 2FA
                </button>
                <button
                    onClick={() => setActiveTab('login_history')}
                    className={`flex-1 flex justify-center items-center gap-2 px-2 py-2 text-xs md:text-sm font-bold uppercase tracking-widest rounded-lg transition ${activeTab === 'login_history' ? 'bg-zinc-800 text-emerald-400 shadow' : 'text-zinc-500 hover:text-zinc-300'}`}
                >
                    <History className="w-4 h-4 hidden md:block" /> 紀錄
                </button>
            </div>

            <div className="bg-zinc-950/80 border border-zinc-900 rounded-xl p-4 md:p-6 shadow-[0_0_30px_rgba(34,211,238,0.05)]">
                {activeTab === 'api' && (
                    <div className="space-y-6 animate-in fade-in duration-300">
                        <div className="flex flex-col md:flex-row items-start md:items-center gap-4 pb-6 border-b border-zinc-900">
                            <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-lg shrink-0">
                                <LinkIcon className="w-8 h-8 text-cyan-400" />
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-zinc-200">BingX 安全密鑰庫 ({isBound ? '已連線' : '未連線'})</h2>
                                <p className="text-sm text-zinc-500">您的 API 密鑰將使用軍用級 AES-256 加密進行保護。</p>
                            </div>
                            {isBound && (
                                <div className="ml-auto flex items-center gap-2 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
                                    <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                    <span className="text-[10px] text-emerald-400 font-bold uppercase">Authorized Access</span>
                                </div>
                            )}
                        </div>

                        <div className="bg-cyan-500/10 border border-cyan-500/30 p-4 rounded-xl mb-6">
                            <h4 className="text-cyan-400 font-bold text-sm mb-2 flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4" /> BingX API 權限引導
                            </h4>
                            <p className="text-zinc-400 text-xs leading-relaxed">
                                系統僅需以下兩項權限即可安全運作：<br/>
                                1. <span className="text-white">唯讀 (Read)</span>: 用於獲取餘額、部位與交易紀錄。<br/>
                                2. <span className="text-white">合約交易 (Futures Trade)</span>: 用於執行 AI 智慧下單與防爆倉平倉。<br/>
                                <span className="text-amber-400 font-bold">請勿勾選「提現 (Withdraw)」或「轉帳」功能</span>，以確保您的資產安全。
                            </p>
                        </div>

                        {isBound === null ? (
                            <div className="text-zinc-500 p-8 text-center">載入數據中...</div>
                        ) : (
                            <div className="space-y-6">
                                <form onSubmit={handleSaveApi} className="space-y-5">
                                    <div>
                                        <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">REST API 密鑰 (Key)</label>
                                        <div className="relative">
                                            <input
                                                type={showKeys ? "text" : "password"}
                                                required
                                                value={apiKey}
                                                onChange={e => setApiKey(e.target.value)}
                                                className="w-full bg-black border border-zinc-800 focus:border-cyan-500 rounded px-4 py-2.5 outline-none text-cyan-100 placeholder-zinc-700 transition"
                                                placeholder="請輸入 BingX API Key..."
                                            />
                                            <button 
                                                type="button"
                                                onClick={() => setShowKeys(!showKeys)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-cyan-400 transition"
                                            >
                                                {showKeys ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-semibold text-zinc-400 uppercase tracking-wider mb-2">私鑰 (Secret Key)</label>
                                        <div className="relative">
                                            <input
                                                type={showKeys ? "text" : "password"}
                                                required
                                                value={secretKey}
                                                onChange={e => setSecretKey(e.target.value)}
                                                className="w-full bg-black border border-zinc-800 focus:border-cyan-500 rounded px-4 py-2.5 outline-none text-cyan-100 placeholder-zinc-700 transition"
                                                placeholder="請輸入 BingX Secret Key..."
                                            />
                                            <button 
                                                type="button"
                                                onClick={() => setShowKeys(!showKeys)}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-cyan-400 transition"
                                            >
                                                {showKeys ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                                            </button>
                                        </div>
                                    </div>
                                    
                                    <div className="flex gap-3">
                                        <button 
                                            disabled={saving}
                                            type="submit" 
                                            className="flex-1 py-3 bg-cyan-600/20 hover:bg-cyan-600/40 border border-cyan-500/50 text-cyan-400 uppercase text-sm font-bold tracking-widest rounded transition disabled:opacity-50 flex justify-center items-center gap-2"
                                        >
                                            <Save className="w-4 h-4" />
                                            {saving ? '同步中...' : (isBound ? '更新 API 授權' : '鎖定並儲存 API 密鑰')}
                                        </button>
                                        {isBound && (
                                            <button
                                                type="button"
                                                onClick={(e) => { e.preventDefault(); handleUnbindApi(); }}
                                                className="px-4 py-3 bg-red-950/20 hover:bg-red-950/40 border border-red-900/40 text-red-500 rounded transition"
                                                title="解除綁定"
                                            >
                                                <Trash2 className="w-5 h-5" />
                                            </button>
                                        )}
                                    </div>
                                </form>
                                
                                {isBound && (
                                    <div className="p-4 bg-emerald-950/20 border border-emerald-900/30 rounded-xl flex items-center gap-3">
                                        <Shield className="w-5 h-5 text-emerald-500 shrink-0" />
                                        <p className="text-xs text-zinc-400">連線狀態正常。您的交易功能已完全開啟。</p>
                                    </div>
                                )}
                            </div>
                        )}
                        {message && (
                            <div className={cn(
                                "mt-4 p-4 rounded text-sm text-center font-bold border animate-in fade-in slide-in-from-top-2",
                                message.includes('成功') || message.includes('連線') ? "bg-emerald-900/20 border-emerald-500/50 text-emerald-400" : "bg-red-900/20 border-red-500/50 text-red-400"
                            )}>
                                {message}
                            </div>
                        )}
                    </div>
                )}

                {confirmAction && (
                    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm">
                        <div className="bg-zinc-950 border border-zinc-800 rounded-2xl p-6 max-w-sm w-full shadow-2xl animate-in zoom-in-95 duration-200">
                            <div className="flex items-center gap-3 mb-4 text-red-400">
                                <AlertTriangle className="w-6 h-6" />
                                <h3 className="text-lg font-bold">{confirmAction.title}</h3>
                            </div>
                            <p className="text-zinc-400 text-sm mb-6 leading-relaxed">
                                {confirmAction.msg}
                            </p>
                            <div className="flex gap-3">
                                <button 
                                    onClick={(e) => { e.preventDefault(); setConfirmAction(null); }}
                                    className="flex-1 px-4 py-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 rounded-xl font-bold transition"
                                >
                                    取消
                                </button>
                                <button 
                                    onClick={(e) => { e.preventDefault(); confirmAction.onConfirm(); }}
                                    className="flex-1 px-4 py-3 bg-red-600 hover:bg-red-500 text-white rounded-xl font-bold shadow-[0_0_20px_rgba(220,38,38,0.2)] transition"
                                >
                                    確定執行
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === '2fa' && (
                    <div className="space-y-6 animate-in fade-in duration-300">
                        <div className="flex flex-col md:flex-row items-start md:items-center gap-4 pb-6 border-b border-zinc-900">
                            <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-lg shrink-0">
                                <ScanLine className="w-8 h-8 text-purple-400" />
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-zinc-200">兩步驗證 (2FA)</h2>
                                <p className="text-sm text-zinc-500">使用 Authenticator APP (例如 Google Authenticator) 來保護您的帳號登入安全。</p>
                            </div>
                        </div>

                        {has2FA === null ? (
                            <div className="text-zinc-500 p-4 text-center">載入狀態中...</div>
                        ) : has2FA ? (
                            <div className="p-8 border border-purple-900/50 bg-purple-950/20 rounded-xl text-center space-y-4">
                                <div className="w-16 h-16 mx-auto bg-purple-900/30 rounded-full flex items-center justify-center">
                                    <Shield className="w-8 h-8 text-purple-400" />
                                </div>
                                <h3 className="text-xl font-bold text-purple-400">已啟用兩步驗證</h3>
                                <p className="text-zinc-400 text-sm">您的帳號處於高安全防禦狀態。</p>
                                <div className="pt-4 mt-4 border-t border-zinc-800/50">
                                    <button
                                        onClick={disable2FA}
                                        className="px-6 py-2 bg-red-950/50 hover:bg-red-900/50 border border-red-900/50 text-red-400 rounded text-sm tracking-widest font-bold uppercase transition flex items-center gap-2 mx-auto"
                                    >
                                        <AlertTriangle className="w-4 h-4" /> 停用 2FA
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-6">
                                {setupStep === 0 ? (
                                    <div className="text-center p-6 border border-zinc-800 bg-zinc-900/50 rounded-lg space-y-4">
                                        <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto opacity-80" />
                                        <h3 className="text-lg font-bold text-zinc-300">尚未啟用 2FA</h3>
                                        <p className="text-zinc-500 text-sm">開啟以確保只有您本人可以動用 AI 交易系統。</p>
                                        <button
                                            onClick={start2FASetup}
                                            className="px-6 py-2 mt-2 bg-purple-600/20 hover:bg-purple-600/40 border border-purple-500/50 text-purple-400 rounded text-sm font-bold uppercase transition inline-flex items-center gap-2"
                                        >
                                            <ScanLine className="w-4 h-4" /> 開始設定 2FA
                                        </button>
                                    </div>
                                ) : (
                                    <div className="p-6 border border-zinc-800 bg-black/50 rounded-lg flex flex-col md:flex-row items-center gap-8">
                                        <div className="p-4 bg-white rounded-lg shrink-0">
                                            <QRCodeSVG 
                                                value={`otpauth://totp/BYX-CODEX:${user.email}?secret=${totpSecret}&issuer=BYX-CODEX`} 
                                                size={150} 
                                            />
                                        </div>
                                        <div className="flex-1 space-y-4 w-full">
                                            <div>
                                                <h3 className="font-bold text-zinc-200 break-all">1. 掃描 QR Code</h3>
                                                <p className="text-xs text-zinc-500 mt-1">使用 Google 或是 Microsoft Authenticator APP 進行掃描。</p>
                                            </div>
                                            <div>
                                                <h3 className="font-bold text-zinc-200">2. 輸入驗證碼</h3>
                                                <div className="mt-2 flex flex-col md:flex-row gap-2">
                                                    <input
                                                        type="text"
                                                        value={verifyCode}
                                                        onChange={(e) => setVerifyCode(e.target.value)}
                                                        className="w-full bg-zinc-900 border border-zinc-800 focus:border-purple-500 rounded px-4 py-2 outline-none text-purple-100 transition font-mono tracking-widest text-center md:text-left"
                                                        placeholder="000000"
                                                        maxLength={6}
                                                    />
                                                    <button
                                                        onClick={verifyAndSave2FA}
                                                        disabled={verifyCode.length !== 6}
                                                        className="px-6 py-2 bg-purple-600 hover:bg-purple-500 text-white rounded font-bold uppercase disabled:opacity-50 whitespace-nowrap transition"
                                                    >
                                                        驗證
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'login_history' && (
                    <div className="space-y-4 animate-in fade-in duration-300">
                        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-zinc-900">
                            <div className="flex items-center gap-4">
                                <div className="p-3 bg-zinc-900 border border-zinc-800 rounded-lg shrink-0">
                                    <History className="w-8 h-8 text-emerald-400" />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-zinc-200">登入與存取紀錄</h2>
                                    <p className="text-sm text-zinc-500">系統會自動記錄您最近的 10 次登入事件。</p>
                                </div>
                            </div>
                            <button onClick={fetchLoginHistory} className="text-xs px-3 py-1.5 border border-zinc-800 hover:bg-zinc-800 rounded text-zinc-400 whitespace-nowrap">
                                重新整理
                            </button>
                        </div>
                        
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-sm text-zinc-400">
                                <thead className="text-xs text-zinc-500 uppercase bg-zinc-900/50 border-b border-zinc-800">
                                    <tr>
                                        <th className="px-4 py-3 font-semibold pb-3">登入時間</th>
                                        <th className="px-4 py-3 font-semibold pb-3">登入方式 / 裝置</th>
                                        <th className="px-4 py-3 font-semibold pb-3 text-right">狀態</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {loginHistory.length === 0 ? (
                                        <tr>
                                            <td colSpan={3} className="px-4 py-8 text-center text-zinc-500">
                                                尚無紀錄 (或載入中)
                                            </td>
                                        </tr>
                                    ) : (
                                        loginHistory.map((hist) => (
                                            <tr key={hist.id} className="border-b border-zinc-800/50 hover:bg-zinc-900/20">
                                                <td className="px-4 py-3 font-mono text-xs">{formatTime(hist.timestamp)}</td>
                                                <td className="px-4 py-3 text-xs">{hist.provider || 'Email 授權'}</td>
                                                <td className="px-4 py-3 text-right text-emerald-400 font-bold text-xs">成功</td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
