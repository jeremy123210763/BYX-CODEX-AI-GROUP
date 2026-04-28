import { useState, ReactNode, useEffect } from 'react';
import { User, signOut } from 'firebase/auth';
import { auth, db } from '../lib/firebase';
import { doc, onSnapshot } from 'firebase/firestore';
import { Menu, X, LayoutDashboard, Key, ShieldCheck, LogOut, Terminal, User as UserIcon, History, LineChart, BookOpen, Sliders, Wallet } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: (string | undefined | null | false)[]) {
    return twMerge(clsx(inputs));
}

interface LayoutProps {
    user: User;
    children: ReactNode;
    currentPage: string;
    onNavigate: (page: string) => void;
}

export default function Layout({ user, children, currentPage, onNavigate }: LayoutProps) {
    const [sidebarOpen, setSidebarOpen] = useState(false);

    const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null);
    const [hasApiKeys, setHasApiKeys] = useState<boolean | null>(null);
    const isAdmin = user.email === 'pengyinxun@gmail.com';

    useEffect(() => {
        const unsubscribeSub = onSnapshot(doc(db, 'users', user.uid), (docSnap) => {
            const data = docSnap.data();
            const isAdminEmail = user.email === 'pengyinxun@gmail.com';
            if (isAdminEmail) {
                setIsSubscribed(true);
            } else if (data && data.subscription_end_date) {
                const endDate = new Date(data.subscription_end_date);
                setIsSubscribed(endDate > new Date());
            } else {
                setIsSubscribed(false);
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

    const navItems = [
        { id: 'guide', label: '使用者說明', icon: BookOpen, alwaysFree: true },
        { id: 'account-dashboard', label: '帳戶儀表板', icon: Wallet },
        { id: 'dashboard', label: '主系統圖表', icon: LayoutDashboard },
        { id: 'market-scanner', label: 'AI 全市場掃描', icon: LineChart },
        { id: 'market-sentiment', label: '市場情緒與消息', icon: BookOpen },
        { id: 'risk-monitor', label: '防爆倉監控', icon: ShieldCheck },
        { id: 'history', label: '交易紀錄', icon: History },
        { id: 'backtest', label: '交易回測', icon: LineChart },
        { id: 'strategy-tuning', label: '策略參數調優', icon: Sliders },
        { id: 'api-settings', label: '交易所串接', icon: Key },
        { id: 'license', label: '版本通行證', icon: ShieldCheck, alwaysFree: true },
        ...(isAdmin ? [{ id: 'admin', label: '後台管理', icon: Terminal, alwaysFree: true }] : []),
    ];

    return (
        <div className="min-h-screen bg-black text-gray-200 font-sans flex overflow-hidden selection:bg-cyan-500/30">
            {/* Mobile Sidebar Overlay */}
            {sidebarOpen && (
                <div 
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden" 
                    onClick={() => setSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <aside className={cn(
                "fixed inset-y-0 left-0 z-50 w-64 bg-zinc-950 border-r border-zinc-900 transform transition-transform duration-300 ease-in-out lg:relative lg:translate-x-0 shadow-[4px_0_24px_rgba(34,211,238,0.05)] flex flex-col",
                sidebarOpen ? "translate-x-0" : "-translate-x-full"
            )}>
                <div className="p-6 flex flex-col shrink-0">
                    <div className="flex items-center justify-between">
                        <span className="text-xl font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-500">
                            BYX CODEX
                        </span>
                        <button 
                            type="button"
                            className="lg:hidden text-zinc-500 hover:text-white" onClick={() => setSidebarOpen(false)}>
                            <X className="w-6 h-6" />
                        </button>
                    </div>
                    <p className="text-[9px] text-zinc-600 font-bold uppercase tracking-tighter mt-1 opacity-60">BYX CODEX 團隊祝您交易順利</p>
                </div>
                
                <div className="px-4 py-2 flex-1 overflow-y-auto pb-6">
                    <div className="text-xs font-bold text-zinc-600 mb-4 uppercase tracking-wider">導航選單</div>
                    <nav className="space-y-2">
                        {navItems.map(item => {
                            const Icon = item.icon;
                            const isActive = currentPage === item.id;
                            const isSubLocked = !item.alwaysFree && isSubscribed === false;
                            const isApiLocked = !item.alwaysFree && item.id !== 'account-dashboard' && hasApiKeys === false;
                            const isLocked = isSubLocked;
                            
                            return (
                                <button
                                    type="button"
                                    id={`nav-${item.id}`}
                                    key={item.id}
                                    disabled={isLocked && isSubscribed !== null}
                                    onClick={(e) => { 
                                        e.preventDefault();
                                        e.stopPropagation();
                                        if (isSubLocked) {
                                            onNavigate('license');
                                        } else {
                                            onNavigate(item.id); 
                                        }
                                        setSidebarOpen(false); 
                                    }}
                                    className={cn(
                                        "w-full flex items-center gap-3 px-4 py-3 rounded-lg font-medium transition-all duration-200",
                                        isActive 
                                            ? "bg-cyan-500/10 text-cyan-400 border border-cyan-500/50 shadow-[0_0_15px_rgba(34,211,238,0.15)]"
                                            : "text-zinc-400 hover:text-emerald-400 hover:bg-zinc-900 border border-transparent",
                                        isLocked && "opacity-40 grayscale blur-[0.5px]"
                                    )}
                                >
                                    <div className="relative">
                                        <Icon className={cn("w-5 h-5", isActive && "drop-shadow-[0_0_8px_rgba(34,211,238,0.8)]")} />
                                        {isLocked && <Key className="w-2.5 h-2.5 absolute -top-1 -right-1 rounded-full px-[1px] text-amber-500 bg-black" />}
                                    </div>
                                    <span className="flex-1 text-left">{item.label}</span>
                                    {isLocked && <ShieldCheck className="w-3 h-3 text-zinc-700" />}
                                </button>
                            );
                        })}
                    </nav>
                </div>

                <div className="p-4 border-t border-zinc-900 bg-zinc-950 shrink-0">
                    <div className="flex items-center gap-3 mb-4 px-2">
                        <div className="w-8 h-8 rounded-full bg-zinc-800 border border-zinc-700 flex items-center justify-center overflow-hidden">
                            {user.photoURL ? <img src={user.photoURL} alt="Avatar" /> : <UserIcon className="w-5 h-5 text-zinc-500" />}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-zinc-200 truncate">{user.displayName || '操作員'}</p>
                            <p className="text-xs text-zinc-500 truncate">{user.email}</p>
                        </div>
                    </div>
                    <button 
                        onClick={() => signOut(auth)}
                        className="w-full flex items-center justify-center gap-2 py-2 text-sm text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded border border-transparent hover:border-red-500/30 transition-all font-semibold"
                    >
                        <LogOut className="w-4 h-4" />
                        中斷連線
                    </button>
                </div>
            </aside>

            {/* Main Content */}
            <main className="flex-1 flex flex-col min-w-0 bg-[radial-gradient(ellipse_at_top_right,_var(--tw-gradient-stops))] from-zinc-900 via-black to-black">
                {/* Mobile Top Navbar - FIXED to stay at top while scrolling */}
                <header className="lg:hidden fixed top-0 left-0 right-0 z-50 flex items-center justify-between p-4 bg-zinc-950/95 backdrop-blur-md border-b border-zinc-900 shrink-0 shadow-lg">
                    <span className="text-lg font-black tracking-widest text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-500">
                        BYX CODEX
                    </span>
                    <button
                        type="button"
                        id="mobile-nav-toggle"
                        onClick={() => setSidebarOpen(true)}
                        className="p-2 bg-zinc-900 border border-zinc-800 rounded text-cyan-400 shadow-[0_0_15px_rgba(34,211,238,0.2)] hover:shadow-[0_0_20px_rgba(34,211,238,0.4)] transition-all active:scale-95"
                    >
                        <Menu className="w-6 h-6" />
                    </button>
                </header>

                <div className="flex-1 overflow-y-auto overflow-x-hidden p-4 md:p-8 pt-24 md:pt-12 custom-scrollbar relative scroll-smooth selection:bg-cyan-500/30 touch-pan-y">
                    {/* Floating Glow Effects for depth */}
                    <div className="fixed top-[-10%] right-[-10%] w-[500px] h-[500px] bg-cyan-500/5 rounded-full blur-[120px] pointer-events-none" />
                    <div className="fixed bottom-[-10%] left-[-10%] w-[500px] h-[500px] bg-purple-500/5 rounded-full blur-[120px] pointer-events-none" />
                    
                    <div className="lg:hidden h-4" /> 
                    {children}
                </div>
            </main>
        </div>
    );
}
