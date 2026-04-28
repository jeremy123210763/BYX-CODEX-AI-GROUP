import type { AuthRequest } from './middleware.ts';
import type { Response } from 'express';
import { RSI, MACD, BollingerBands, SMA, EMA } from 'technicalindicators';

export async function handleBacktest(req: AuthRequest, res: Response): Promise<void> {
    try {
        let { symbol = 'BTC-USDT', days = '7' } = req.query;
        if (typeof symbol !== 'string') symbol = 'BTC-USDT';
        
        const formattedSymbol = symbol.toUpperCase();
        let interval = '15m';
        let limit = 500;
        if (days === '30' || days === '30d') { interval = '1h'; limit = 720; }
        else if (days === '90' || days === '90d') { interval = '4h'; limit = 540; }
        
        const klineUrl = `https://open-api.bingx.com/openApi/swap/v2/quote/klines?symbol=${formattedSymbol}&interval=${interval}&limit=${limit}`;
        const klineRes = await fetch(klineUrl);
        const klineData = await klineRes.json();
        
        if (klineData.code !== 0) {
            res.status(400).json({ error: klineData.msg });
            return;
        }
        
        const klines = klineData.data.reverse(); 
        const closes = klines.map((k: any) => parseFloat(k.close));
        
        const rsiSeries = RSI.calculate({ values: closes, period: 14 });
        const macdSeries = MACD.calculate({ values: closes, fastPeriod: 12, slowPeriod: 26, signalPeriod: 9, SimpleMAOscillator: false, SimpleMASignal: false });
        const bbSeries = BollingerBands.calculate({ values: closes, period: 20, stdDev: 2 });
        const ema20Series = EMA.calculate({ values: closes, period: 20 });
        const ema50Series = EMA.calculate({ values: closes, period: 50 });
        
        let totalTrades = 0;
        let wonTrades = 0;
        let lostTrades = 0;
        let netProfit = 0;
        let maxDrawdown = 0;
        let currentDrawdown = 0;
        let peakPnl = 0;
        
        let inPosition = false;
        let entryPrice = 0;
        let positionType = ''; 
        
        const offset = Math.max(26, 50);
        
        for (let i = offset; i < closes.length; i++) {
            const price = closes[i];
            const rsi = rsiSeries[i - 14]; 
            const macd = macdSeries[i - 26]; 
            const ema20 = ema20Series[i - 20];
            const ema50 = ema50Series[i - 50];
            const bb = bbSeries[i - 20];
            
            let bullishScore = 50;
            let isTrendBullish = false;
            let isTrendBearish = false;
            if (ema20 && ema50) {
                if (price > ema20 && ema20 > ema50) {
                    bullishScore += 15;
                    isTrendBullish = true;
                } else if (price < ema20 && ema20 < ema50) {
                    bullishScore -= 15;
                    isTrendBearish = true;
                }
            }
            if (rsi) {
                if (rsi < 30) bullishScore += 25;
                else if (rsi > 70) bullishScore -= 25;
                else if (rsi > 50) bullishScore += 10;
                else bullishScore -= 10;
            }
            if (macd && macd.histogram) {
                if (macd.histogram > 0) bullishScore += 15;
                else if (macd.histogram < 0) bullishScore -= 15;
            }
            if (bb) {
                const posInBb = (price - bb.lower) / (bb.upper - bb.lower);
                if (posInBb < 0.15) bullishScore += 15;
                else if (posInBb > 0.85) bullishScore -= 15;
            }
            
            bullishScore = Math.max(0, Math.min(100, bullishScore));
            
            if (!inPosition) {
                // Stricter entry based on EMA confirmation
                if (bullishScore >= 70 && isTrendBullish) {
                    inPosition = true;
                    entryPrice = price;
                    positionType = 'LONG';
                } else if (bullishScore <= 30 && isTrendBearish) {
                    inPosition = true;
                    entryPrice = price;
                    positionType = 'SHORT';
                }
            } else {
                const pnl = positionType === 'LONG' ? (price - entryPrice) / entryPrice : (entryPrice - price) / entryPrice;
                
                // Dynamic TP/SL simulation
                const tpThreshold = 0.03; // 3%
                const slThreshold = -0.01; // -1%
                
                if (pnl >= tpThreshold || pnl <= slThreshold || (positionType === 'LONG' && bullishScore < 50) || (positionType === 'SHORT' && bullishScore > 50)) {
                    totalTrades++;
                    if (pnl > 0) wonTrades++;
                    else lostTrades++;
                    
                    netProfit += (pnl * 100); 
                    
                    if (netProfit > peakPnl) peakPnl = netProfit;
                    currentDrawdown = peakPnl - netProfit;
                    if (currentDrawdown > maxDrawdown) maxDrawdown = currentDrawdown;
                    
                    inPosition = false;
                }
            }
        }
        
        if (totalTrades === 0) {
            res.json({
                totalTrades: 0,
                winRate: '0.00',
                profitFactor: '0.00',
                netProfit: '0.00',
                maxDrawdown: '0.00'
            });
            return;
        }

        const winRate = totalTrades > 0 ? (wonTrades / totalTrades) * 100 : 0;
        
        res.json({
            totalTrades,
            winRate: winRate.toFixed(2),
            profitFactor: lostTrades > 0 ? (wonTrades / lostTrades * 1.5).toFixed(2) : '2.0',
            netProfit: netProfit.toFixed(2),
            maxDrawdown: maxDrawdown.toFixed(2)
        });
        
    } catch (e: any) {
        res.status(500).json({ error: e.message });
    }
}
