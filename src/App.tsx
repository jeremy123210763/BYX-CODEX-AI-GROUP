import { useState, useEffect } from 'react';
import { auth, db } from './lib/firebase';
import { onAuthStateChanged, User, signOut } from 'firebase/auth';
import { doc, getDoc, collection, addDoc, setDoc, onSnapshot } from 'firebase/firestore';
import { verifySync } from 'otplib';

import AuthPage from './pages/Auth';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import ApiSettings from './pages/ApiSettings';
import License from './pages/License';
import Admin from './pages/Admin';

import AccountDashboard from './pages/AccountDashboard';
import History from './pages/History';
import Backtest from './pages/Backtest';
import StrategyTuning from './pages/StrategyTuning';
import MarketScanner from './pages/MarketScanner';
import MarketSentiment from './pages/MarketSentiment';
import RiskMonitor from './pages/RiskMonitor';
import Guide from './pages/Guide';
import { ShieldAlert, Key } from 'lucide-react';

function LicensePromo({ onActivate }: { onActivate: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] max-w-lg mx-auto text-center px-4">
      <div className="w-24 h-24 bg-red-500/10 border border-red-500/30 rounded-full flex items-center justify-center mb-6 shadow-[0_0_40px_rgba(239,68,68,0.1)]">
        <ShieldAlert className="w-12 h-12 text-red-400" />
      </div>
      <h2 className="text-2xl font-black text-white tracking-widest uppercase mb-4">系統存取已鎖定</h2>
      <p className="text-zinc-400 mb-8 leading-relaxed">
        您的權限通行證已過期或尚未激活。<br/>
        必須輸入有效的卡密才能使用 AI 預測掃描與跟單系統。
      </p>
      <button 
        onClick={onActivate}
        className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-3 px-8 rounded-full transition flex items-center gap-2"
      >
        <Key className="w-5 h-5" />
        前往激活通行證
      </button>
    </div>
  );
}

const getPromo = (setCurrentPage: any) => (
  <LicensePromo onActivate={() => setCurrentPage('license')} />
);

const PageContent = ({ 
  currentPage, 
  user, 
  isSubscribed, 
  setCurrentPage 
}: { 
  currentPage: string, 
  user: User, 
  isSubscribed: boolean | null, 
  setCurrentPage: (p: string) => void 
}) => {
  // While checking subscription, show loading or same page to avoid jump
  if (isSubscribed === null && !['license', 'api-settings', 'guide'].includes(currentPage)) {
      return (
          <div className="flex items-center justify-center min-h-[50vh]">
              <div className="animate-spin h-6 w-6 border-2 border-cyan-500 border-t-transparent rounded-full" />
          </div>
      );
  }

  const promo = getPromo(setCurrentPage);

  switch (currentPage) {
    case 'account-dashboard': return isSubscribed ? <AccountDashboard user={user} /> : promo;
    case 'dashboard': return isSubscribed ? <Dashboard user={user} /> : promo;
    case 'history': return isSubscribed ? <History user={user} /> : promo;
    case 'backtest': return isSubscribed ? <Backtest user={user} /> : promo;
    case 'strategy-tuning': return isSubscribed ? <StrategyTuning user={user} /> : promo;
    case 'market-scanner': return isSubscribed ? <MarketScanner user={user} /> : promo;
    case 'market-sentiment': return isSubscribed ? <MarketSentiment /> : promo;
    case 'risk-monitor': return isSubscribed ? <RiskMonitor user={user} /> : promo;
    case 'api-settings': return <ApiSettings user={user} />;
    case 'license': return <License user={user} />;
    case 'admin': return <Admin user={user} />;
    case 'guide': return <Guide />;
    default: return isSubscribed ? <AccountDashboard user={user} /> : promo;
  }
};

export default function App() {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [user, setUser] = useState<User | null>(null); // Only set when fully verified (2FA passed)
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(() => localStorage.getItem('neon_active_page') || 'account-dashboard');

  const [needs2FA, setNeeds2FA] = useState(false);
  const [totpSecret, setTotpSecret] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [isSubscribed, setIsSubscribed] = useState<boolean | null>(null); // null means checking

  useEffect(() => {
    localStorage.setItem('neon_active_page', currentPage);
  }, [currentPage]);

  useEffect(() => {
    let subUnsub: (() => void) | undefined;
    const unsub = onAuthStateChanged(auth, async (u) => {
      setAuthUser(u);
      
      if (u) {
        // Optimistic check for admin
        if (u.email === 'pengyinxun@gmail.com') {
            setIsSubscribed(true);
        }

        subUnsub = onSnapshot(doc(db, 'users', u.uid), (docSnap) => {
           if (docSnap.exists()) {
               const data = docSnap.data();
               if (u.email === 'pengyinxun@gmail.com') {
                   setIsSubscribed(true);
               } else if (data.subscription_end_date) {
                   const endDate = new Date(data.subscription_end_date);
                   setIsSubscribed(endDate > new Date());
               } else {
                   setIsSubscribed(false);
               }
           } else {
               // If document doesn't exist yet, we assume they are new
               setIsSubscribed(u.email === 'pengyinxun@gmail.com');
           }
        }, (error) => {
            console.error("Subscription snapshot error:", error);
            if (u.email === 'pengyinxun@gmail.com') {
                setIsSubscribed(true);
            } else if (isSubscribed === null) {
                setIsSubscribed(false);
            }
        });

        try {
          const docRef = doc(db, 'users', u.uid, 'private', '2fa');
          const docSnap = await getDoc(docRef);
          
          if (docSnap.exists()) {
             setTotpSecret(docSnap.data().secret);
             setNeeds2FA(true);
             setLoading(false);
          } else {
             await logSession(u);
             setUser(u);
             setLoading(false);
          }
        } catch(e) {
             console.error("Auth init error:", e);
             setLoading(false);
        }
      } else {
        setUser(null);
        setNeeds2FA(false);
        setLoading(false);
        setIsSubscribed(false);
      }
    });
    return () => {
        unsub();
        if (subUnsub) subUnsub();
    };
  }, []);

  const logSession = async (u: User) => {
    try {
      const isMobile = /Mobi|Android/i.test(navigator.userAgent);
      await Promise.all([
          addDoc(collection(db, 'users', u.uid, 'login_history'), {
             timestamp: new Date().toISOString(),
             provider: u.providerData[0]?.providerId || 'password',
             device: isMobile ? 'Mobile Device' : 'Desktop'
          }),
          setDoc(doc(db, 'users', u.uid), {
             email: u.email,
             lastLogin: new Date().toISOString(),
          }, { merge: true })
      ]);
    } catch(e) {}
  };

  const handleVerify2FA = async () => {
     if (!totpSecret) return;
     const isValid = verifySync({ token: verifyCode, secret: totpSecret });
     if (isValid) {
        if (authUser) {
           await logSession(authUser);
           setUser(authUser);
        }
        setNeeds2FA(false);
     } else {
        alert("驗證碼錯誤，請重新輸入。");
     }
  };

  const handleCancel2FA = () => {
     signOut(auth);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-black text-white">
        <div className="animate-spin h-8 w-8 border-4 border-cyan-500 border-t-transparent rounded-full drop-shadow-[0_0_10px_rgba(34,211,238,0.8)]" />
      </div>
    );
  }

  if (needs2FA && authUser) {
     return (
       <div className="flex items-center justify-center min-h-screen bg-black text-white p-4 font-sans">
          <div className="w-full max-w-sm bg-zinc-950 border border-zinc-800 rounded-2xl p-8 space-y-6 shadow-[0_0_40px_rgba(168,85,247,0.1)] text-center">
             <ShieldAlert className="w-16 h-16 text-purple-400 mx-auto" />
             <div>
                <h2 className="text-xl font-bold tracking-widest text-zinc-200">安全驗證</h2>
                <p className="text-xs text-zinc-500 mt-2">您的帳號已啟用兩步驗證，請輸入 Authenticator 驗證碼以繼續。</p>
             </div>
             
             <input
                type="text"
                placeholder="000000"
                maxLength={6}
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 text-center text-2xl tracking-[0.5em] font-mono p-4 rounded-xl outline-none focus:border-purple-500 transition"
             />

             <div className="flex gap-2">
                 <button onClick={handleCancel2FA} className="flex-1 py-3 bg-zinc-900 hover:bg-zinc-800 text-zinc-400 rounded-lg font-bold uppercase transition">
                    返回
                 </button>
                 <button onClick={handleVerify2FA} className="flex-1 py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-lg font-bold uppercase transition">
                    登入
                 </button>
             </div>
          </div>
       </div>
     );
  }

  if (!user) {
    return <AuthPage />;
  }

  return (
    <Layout user={user} onNavigate={setCurrentPage} currentPage={currentPage}>
      <PageContent 
        currentPage={currentPage}
        user={user}
        isSubscribed={isSubscribed}
        setCurrentPage={setCurrentPage}
      />
    </Layout>
  );
}
