import React from 'react';
import { BookOpen, Key, Activity, Crosshair, Zap, ShieldAlert, Cpu } from 'lucide-react';

export default function Guide() {
    return (
        <div className="space-y-6 max-w-4xl mx-auto pb-10">
            <h1 className="text-3xl font-bold text-white tracking-wider flex items-center gap-3">
                <BookOpen className="text-emerald-400 w-8 h-8" />
                系統使用者說明書
            </h1>
            <p className="text-zinc-400 text-sm">
                歡迎使用 BYX CODEX AI 量化交易系統，請詳細閱讀以下指南以確保交易安全與平台功能的完整使用。
            </p>

            <div className="space-y-6 mt-8">
                
                {/* Section 1 */}
                <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                    <h2 className="text-xl font-bold text-cyan-400 flex items-center gap-2 mb-4">
                        <Key className="w-5 h-5" />
                        1. 初始化配置 (綁定交易所 API)
                    </h2>
                    <ul className="list-disc list-inside text-zinc-300 space-y-2 text-sm leading-relaxed">
                        <li>點擊左側「交易所串接 (Api Settings)」。</li>
                        <li>進入所在的 <span className="text-white font-bold">BingX 交易所</span> 帳戶，申請 API Key 與 Secret Key (請務必開啟合約交易權限)。</li>
                        <li>將取得的 Key 貼入系統綁定區並儲存，系統會使用高強度加密技術保護您的金鑰。</li>
                        <li><span className="text-red-400">注意：</span> 為保障您的資金安全，請勿將提現權限開啟，系統僅需要讀取行情與下單權限。</li>
                    </ul>
                </section>

                {/* Section 2 */}
                <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                    <h2 className="text-xl font-bold text-emerald-400 flex items-center gap-2 mb-4">
                        <Activity className="w-5 h-5" />
                        2. 系統控制終端 (單一幣種 AI 分析)
                    </h2>
                    <ul className="list-disc list-inside text-zinc-300 space-y-2 text-sm leading-relaxed">
                        <li>此功能適合針對 <span className="text-white font-bold">單一指定的幣種</span> 進行深度診斷。</li>
                        <li>進入後系統將自動串接 <span className="text-cyan-400 font-bold">BingX 實時持倉數據</span> 與多方技術指標進行運算。</li>
                        <li>當您輸入並選定幣種後，BingX 核心的量化引擎將自動幫您針對該幣種產生分析結果。</li>
                        <li>您可以隨時修改欲下單的數量 (USDT)，並按下「一鍵點擊跟單」觸發委託。</li>
                    </ul>
                </section>

                {/* Section 3 */}
                <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                    <h2 className="text-xl font-bold text-purple-400 flex items-center gap-2 mb-4">
                        <Crosshair className="w-5 h-5" />
                        3. AI 全市場掃描系統 (多幣種全區監控)
                    </h2>
                    <ul className="list-disc list-inside text-zinc-300 space-y-2 text-sm leading-relaxed">
                        <li>此頁面會啟動 <span className="text-white font-bold">全自動行情掃描</span>，系統會同時追蹤市場上數十個主流與熱門幣種。</li>
                        <li>若 AI 模型偵測到「看漲 (BUY)」或「看跌 (SELL)」的高度勝率信號，會於該面板顯示出進場點與 3 階段停利 (TP) 及停損 (SL)。</li>
                        <li>如果遇到不適合進場的橫盤整理或高風險行情，AI 將建議「觀望 (HOLD)」，若欲強行進場請自行留意風險。</li>
                        <li>每一張機會卡片的底部皆設有「一鍵確認跟單」功能，並自動為您計算槓桿。</li>
                    </ul>
                </section>
                
                {/* Section 4 */}
                <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-6">
                    <h2 className="text-xl font-bold text-red-500 flex items-center gap-2 mb-4">
                        <ShieldAlert className="w-5 h-5" />
                        4. 風險聲明與合約交易防護
                    </h2>
                    <ul className="list-disc list-inside text-zinc-300 space-y-2 text-sm leading-relaxed">
                        <li>AI 生成的策略「並非百分之百保證獲利」，市場波動無常，請您務必自行斟酌風險。</li>
                        <li>請隨時點選「風險監控中心 (Risk Monitor)」來關注您當前全倉曝險狀況。</li>
                        <li>使用一鍵跟單前，確保輸入部位數量都在您可承受的虧損範圍內。</li>
                    </ul>
                </section>
                
            </div>
            
            <div className="text-center text-xs text-zinc-600 pt-10 border-t border-zinc-800 mt-10">
                BYX CODEX 團隊祝您交易順利！ <br />
                <span className="flex items-center justify-center gap-1 mt-2">
                    <Cpu className="w-3 h-3" /> Core Engine Version: 2.1.0-beta
                </span>
            </div>
        </div>
    );
}
