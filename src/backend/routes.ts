import express from 'express';
type Request = express.Request;
type Response = express.Response;
import type { AuthRequest } from './middleware.ts';
import { requireAuth, requireAdmin } from './middleware.ts';
import { BingXService } from './bingxService.ts';
import { addDays, isAfter } from 'date-fns';
import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import { db } from './firebaseAdmin.ts';

const router = express.Router();

let _ai: GoogleGenAI | null = null;
const getAI = () => {
    if (!_ai) {
        if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY is not set.");
        _ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    }
    return _ai;
};

// LICENSE TYPES
const LICENSE_DAYS: Record<string, number> = {
    'day': 1,
    'week': 7,
    'month': 30,
    'year': 365,
    'permanent': 36500
};

// Helper to get BingX Service for user
const getBingXService = async (req: AuthRequest) => {
    let pk = req.headers['x-bingx-api-key'] as string;
    let sk = req.headers['x-bingx-secret-key'] as string;

    if (!pk || !sk) {
        const uid = req.user?.uid;
        if (!uid) {
            console.error('[Backend] getBingXService: No user UID in request');
            throw new Error('未授權的請求 (Missing UID)');
        }

        try {
            console.log(`[Backend] getBingXService: Fetching keys for UID: ${uid}`);
            
            if (!db) {
                console.error('[Backend] getBingXService: Firestore DB instance is undefined!');
                throw new Error('內部伺服器錯誤: 資料庫未初始化');
            }

            const docRef = db.collection('users').doc(uid).collection('private').doc('api_keys');
            const docSnap = await docRef.get();
            
            if (docSnap.exists) {
                const data = docSnap.data();
                pk = data?.bingx_api_key_encrypted;
                sk = data?.bingx_secret_key_encrypted;
                console.log(`[Backend] getBingXService: 密鑰讀取成功 (UID: ${uid})`);
            } else {
                console.log(`[Backend] getBingXService: 密鑰文件不存在 (UID: ${uid})`);
                throw new Error('尚未綁定 BingX API 密鑰。請至「交易所串接」頁面進行設定。');
            }
        } catch (dbErr: any) {
            console.error(`[Backend] getBingXService Error for UID: ${uid}`, dbErr);
            if (dbErr.message.includes('尚未綁定')) throw dbErr;
            
            const dbId = (db as any)._databaseId || 'unknown';
            const projectId = (db as any)._projectId || 'unknown';
            throw new Error(`密鑰讀取失敗 (Proj: ${projectId}, DB: ${dbId}): ${dbErr.message || 'PERMISSION_DENIED'}`);
        }
    }
    
    if (!pk || !sk) {
        throw new Error('尚未綁定 BingX API 密鑰。請至「交易所串接」頁面進行設定。');
    }
    
    return new BingXService(pk, sk);
};

router.get('/debug/token', requireAuth, (req: AuthRequest, res: Response) => {
    res.json({ 
        user: {
            uid: req.user?.uid,
            email: req.user?.email,
            email_verified: req.user?.email_verified,
            iss: req.user?.iss,
            aud: req.user?.aud
        }
    });
});

router.get('/debug/firestore', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const uid = req.user?.uid;
        const dbInfo = {
            databaseId: (db as any)._databaseId || 'unknown'
        };
        console.log(`[Backend] Debug Firestore for UID: ${uid}`, dbInfo);
        const testSnap = await db.collection('users').doc(uid!).get();
        res.json({ 
            success: true, 
            uid,
            db: dbInfo,
            exists: testSnap.exists,
            path: testSnap.ref.path
        });
    } catch (error: any) {
        console.error("[Backend] Firestore Debug Error:", error);
        res.status(500).json({ error: error.message, code: error.code, stack: error.stack });
    }
});

router.get('/bingx/balance', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const service = await getBingXService(req);
        const data = await service.getBalance();
        res.json(data);
    } catch (error: any) {
        res.status(400).json({ error: error.message });
    }
});

router.get('/bingx/positions', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const service = await getBingXService(req);
        const data = await service.getPositions();
        res.json(data);
    } catch (error: any) {
        res.status(400).json({ error: error.message });
    }
});

router.get('/bingx/history', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const service = await getBingXService(req);
        const { symbol } = req.query;
        const data = await service.getHistoryOrders(symbol as string);
        res.json(data);
    } catch (error: any) {
        console.error('[Backend] BingX History Error:', error.message);
        res.status(400).json({ error: error.message });
    }
});

router.get('/bingx/income', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const service = await getBingXService(req);
        const { symbol, limit } = req.query;
        const data = await service.getIncome(symbol as string, limit ? parseInt(limit.toString()) : 100);
        res.json(data);
    } catch (error: any) {
        res.status(400).json({ error: error.message });
    }
});

router.post('/bingx/order', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const service = await getBingXService(req);
        const { symbol, side, positionSide, type, volume, quantity, price, stopLoss, takeProfit, leverage, tp1, tp2, tp3, reduceOnly } = req.body;
        const finalQuantity = quantity || volume;
        
        const extraTps = (tp1 || tp2 || tp3) ? { tp1, tp2, tp3 } : undefined;
        
        const data = await service.placeOrder(symbol, side, positionSide, type, finalQuantity, price, stopLoss, takeProfit, leverage, extraTps, reduceOnly);
        res.json(data);
    } catch (error: any) {
        res.status(400).json({ error: error.message });
    }
});

router.post('/bingx/close-all', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const service = await getBingXService(req);
        const data = await service.closeAllPositions();
        res.json(data);
    } catch (error: any) {
        res.status(400).json({ error: error.message });
    }
});

// ---------------------------------------------------------
// 3. AI PREDICTION MODULE
// ---------------------------------------------------------
import { RSI, MACD, BollingerBands, EMA } from 'technicalindicators';

router.get('/bingx/klines', async (req: Request, res: Response): Promise<void> => {
    try {
        const { symbol = 'BTC-USDT', interval = '1m', limit = '100' } = req.query;
        const url = `https://open-api.bingx.com/openApi/swap/v2/quote/klines?symbol=${symbol}&interval=${interval}&limit=${limit}`;
        const response = await fetch(url);
        const data = await response.json();
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

router.get('/bingx/symbols', async (req: Request, res: Response): Promise<void> => {
    try {
        const url = `https://open-api.bingx.com/openApi/swap/v2/quote/contracts`;
        const response = await fetch(url);
        const data = await response.json();
        res.json(data);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
});

import { handleBacktest } from './routes_backtest.ts';
router.get('/ai/backtest', requireAuth, handleBacktest);

router.post('/admin/user/adjust-time', requireAuth, requireAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { uid, addDays } = req.body;
        console.log(`[Admin] Adjusting time for UID: ${uid} by ${addDays} days. Source: ${req.user?.email}`);
        
        if (!uid) throw new Error('Missing UID');
        
        const days = parseInt(addDays?.toString() || '0');
        const userRef = db.collection('users').doc(uid);
        const docSnap = await userRef.get();
        
        let baseDate = new Date();
        if (docSnap.exists) {
            const data = docSnap.data();
            const currentEnd = data?.subscription_end_date;
            if (currentEnd) {
                const existingEnd = new Date(currentEnd);
                // If we are ADDING days, start from the existing end if it's in the future
                if (days > 0 && existingEnd > baseDate) {
                    baseDate = existingEnd;
                } 
                // If we are SUBTRACTING days, we subtract from the current date if it's already expired,
                // or from the existing end if they are still active.
                else if (days < 0 && existingEnd > baseDate) {
                    baseDate = existingEnd;
                }
            }
        }
        
        const newEnd = new Date(baseDate.getTime() + (days * 24 * 60 * 60 * 1000));
        console.log(`[Admin] Setting new end date: ${newEnd.toISOString()} for ${uid} (Adjusted by ${days} days)`);
        
        await userRef.set({
            subscription_end_date: newEnd.toISOString(),
            suspended: false,
            updatedAt: new Date().toISOString()
        }, { merge: true });
        
        res.json({ success: true, newEndDate: newEnd.toISOString() });
    } catch (e: any) {
        console.error(`[Admin] Adjust time error:`, e);
        res.status(400).json({ error: e.message });
    }
});

router.post('/admin/user/suspend', requireAuth, requireAdmin, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        const { uid } = req.body;
        console.log(`[Admin] Suspending UID: ${uid}. Source: ${req.user?.email}`);
        if (!uid) throw new Error('Missing UID');
        
        // 1. Delete all associated licenses
        try {
            const licenseSnap = await db.collection('licenses').where('usedBy', '==', uid).get();
            if (!licenseSnap.empty) {
                const batch = db.batch();
                licenseSnap.docs.forEach(doc => {
                    batch.delete(doc.ref);
                });
                await batch.commit();
                console.log(`[Admin] Deleted ${licenseSnap.size} licenses for suspended user ${uid}`);
            }
        } catch (licErr: any) {
            console.warn(`[Admin] License deletion failed for ${uid}:`, licErr.message);
        }

        // 2. Set to Unix Epoch (1970) for absolute suspension
        const suspendedDate = new Date(0).toISOString();
        
        await db.collection('users').doc(uid).set({
            subscription_end_date: suspendedDate,
            suspended: true,
            updatedAt: new Date().toISOString(),
            lastUsedLicense: null
        }, { merge: true });
        
        res.json({ success: true });
    } catch (e: any) {
        console.error(`[Admin] Suspend error:`, e);
        res.status(400).json({ error: e.message });
    }
});

router.get('/ai/predict/data', requireAuth, async (req: AuthRequest, res: Response): Promise<void> => {
    try {
        let { symbol = 'BTC-USDT', interval = '5m' } = req.query;
        if (typeof symbol !== 'string') symbol = 'BTC-USDT';
        if (typeof interval !== 'string') interval = '5m';
        
        // Ensure format is uppercase and has hyphen if needed (BingX V2 Swap expects hyphen)
        const formattedSymbol = symbol.toUpperCase();
        
        // Fetch public klines
        const klineUrl = `https://open-api.bingx.com/openApi/swap/v2/quote/klines?symbol=${formattedSymbol}&interval=${interval}&limit=100`;
        const klineRes = await fetch(klineUrl);
        const klineData = await klineRes.json();
        
        if (klineData.code !== 0) {
            console.warn(`[BingX API Error] Klines Fetch Failed for ${formattedSymbol}. Error: ${klineData.msg} (Code: ${klineData.code})`);
            res.status(400).json({ error: `無法取得 K線資料: ${klineData.msg}`, code: klineData.code });
            return;
        }
        
        const klines = klineData.data.reverse(); 
        const closes = klines.map((k: any) => parseFloat(k.close));
        
        // Fetch Smart Money Indicators from BingX (Non-Auth Public)
        let longShortRatio = 1.0;
        let openInterest = "0";
        
        try {
            const lsUrl = `https://open-api.bingx.com/openApi/swap/v2/quote/longShortRatio?symbol=${symbol}`;
            const lsRes = await fetch(lsUrl);
            const lsData = await lsRes.json();
            if (lsData.code === 0 && lsData.data && lsData.data.length > 0) {
                longShortRatio = parseFloat(lsData.data[0].ratio);
            }

            const oiUrl = `https://open-api.bingx.com/openApi/swap/v2/quote/openInterest?symbol=${symbol}`;
            const oiRes = await fetch(oiUrl);
            const oiData = await oiRes.json();
            if (oiData.code === 0 && oiData.data) {
                openInterest = oiData.data.openInterest;
            }
        } catch (e) {
            console.warn("Failed to fetch sentiment data:", e);
        }
        
        // Calculate Indicators
        const rsiSeries = RSI.calculate({ values: closes, period: 14 });
        const macdSeries = MACD.calculate({ values: closes, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9, SimpleMAOscillator: false, SimpleMASignal: false });
        const bbSeries = BollingerBands.calculate({ values: closes, period: 20, stdDev: 2 });
        const ema20Series = EMA.calculate({ values: closes, period: 20 });
        const ema50Series = EMA.calculate({ values: closes, period: 50 });
        
        const latestPrice = closes[closes.length - 1];
        const currentRsi = rsiSeries[rsiSeries.length - 1];
        const currentMacd = macdSeries[macdSeries.length - 1];
        const currentBb = bbSeries[bbSeries.length - 1];
        const currentEma20 = ema20Series[ema20Series.length - 1];
        const currentEma50 = ema50Series[ema50Series.length - 1];

        // Pass recent history for divergence logic
        const recentCloses = closes.slice(-10);
        const recentRsi = rsiSeries.slice(-10);
        const recentMacd = macdSeries.slice(-10);

        res.json({
            latestPrice,
            currentRsi,
            currentMacd,
            currentBb,
            currentEma20,
            currentEma50,
            longShortRatio,
            openInterest,
            interval,
            recentCloses,
            recentRsi,
            recentMacd
        });
    } catch (error: any) {
        console.error("AI Pattern Data Error:", error);
        res.status(500).json({ error: error.message });
    }
});

export default router;
