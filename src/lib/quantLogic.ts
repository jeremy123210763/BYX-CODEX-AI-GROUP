export function generateQuantPrediction(symbol: string, indicatorData: any, mode: 'SCALP' | 'SWING' | 'POSITION' = 'SCALP') {
    if (!indicatorData || indicatorData.error || !indicatorData.latestPrice) {
        return {
            bullishProbability: 50,
            confidenceScore: 0,
            riskRewardRatio: "N/A",
            strategyUsed: "N/A",
            suggestion: 'HOLD',
            reasoning: indicatorData?.error || "數據不足，無法進行量化分析。",
            entryPoint: 0,
            tp1: 0,
            tp2: 0,
            tp3: 0,
            stopLoss: 0,
            leverage: 10,
            price: 0
        };
    }

    const { latestPrice, currentRsi, currentMacd, currentBb, currentEma20, currentEma50, longShortRatio, openInterest } = indicatorData;
    
    let bullishScore = 50; // Neutral
    let reasons: string[] = [];

    // EMA Trend Confirmation
    let isTrendBullish = false;
    let isTrendBearish = false;
    if (currentEma20 && currentEma50) {
        if (latestPrice > currentEma20 && currentEma20 > currentEma50) {
            isTrendBullish = true;
            bullishScore += 15;
            reasons.push(`價格站上 EMA20 與 EMA50 均線，多頭排列成型，中大趨勢偏多。`);
        } else if (latestPrice < currentEma20 && currentEma20 < currentEma50) {
            isTrendBearish = true;
            bullishScore -= 15;
            reasons.push(`價格跌破 EMA20 與 EMA50 均線，空頭排列成型，中大趨勢偏空。`);
        } else {
            reasons.push(`均線糾結，處於震盪整理區間。`);
        }
    }
    
    // 1. RSI Analysis (14 period) & Divergence
    if (currentRsi < 30) {
        bullishScore += 25;
        reasons.push(`RSI (${currentRsi?.toFixed(1)}) 處於超賣區，顯示跌勢可能枯竭，有反彈機會。`);
    } else if (currentRsi > 70) {
        bullishScore -= 25;
        reasons.push(`RSI (${currentRsi?.toFixed(1)}) 處於超買區，顯示漲勢過熱，有回調風險。`);
    } else if (currentRsi > 50) {
        bullishScore += 10;
    } else {
        bullishScore -= 10;
    }

    if (indicatorData.recentCloses && indicatorData.recentRsi && indicatorData.recentCloses.length >= 5) {
        const closes = indicatorData.recentCloses;
        const rsis = indicatorData.recentRsi;
        const currentPx = closes[closes.length - 1];
        const prevPx = closes[closes.length - 5];
        const currRsiVal = rsis[rsis.length - 1];
        const prevRsiVal = rsis[rsis.length - 5];

        // Bullish Divergence: Price lower, RSI higher
        if (currentPx < prevPx * 0.99 && currRsiVal > prevRsiVal * 1.05 && currentRsi < 45) {
            bullishScore += 25;
            reasons.push(`發現 RSI 底背離信號：價格創新低，但 RSI 未破底，暗示跌勢減弱，反轉向上機率極高。`);
        }
        // Bearish Divergence: Price higher, RSI lower
        else if (currentPx > prevPx * 1.01 && currRsiVal < prevRsiVal * 0.95 && currentRsi > 55) {
            bullishScore -= 25;
            reasons.push(`發現 RSI 頂背離信號：價格創新高，但 RSI 未過高，暗示漲勢即將結束，有反轉向下風險。`);
        }
    }

    // 2. BingX Smart Money Sentiment (Long/Short Accounts Ratio)
    // Contra-indicator logic: Often when everyone is long, market drops.
    if (longShortRatio) {
        if (longShortRatio > 2.5) {
            bullishScore -= 20;
            reasons.push(`BingX 多空持倉比過高 (${longShortRatio.toFixed(2)})，散戶過度看多，警惕大戶誘多反殺。`);
        } else if (longShortRatio < 0.6) {
            bullishScore += 20;
            reasons.push(`BingX 多空持倉比極低 (${longShortRatio.toFixed(2)})，市場過度看空，可能觸發空頭擠壓 (Short Squeeze)。`);
        } else {
            reasons.push(`BingX 多空情緒穩定 (${longShortRatio.toFixed(2)})，符合大盤趨勢流動。`);
        }
    }

    // 3. Open Interest (Volatility Proxy)
    if (openInterest) {
        const oi = parseFloat(openInterest);
        if (oi > 0) {
            reasons.push(`BingX 未平倉合約量 (${(oi/1000000).toFixed(1)}M) 顯示市場流動性充足，波動率可能處於預期區間。`);
        }
    }

    // 4. MACD Analysis (Zero-line cross & Histogram)
    const hist = currentMacd?.histogram || 0;
    const macdLine = currentMacd?.MACD || 0;
    const signalLine = currentMacd?.signal || 0;
    
    // Check MACD zero line crossover
    if (macdLine > 0 && signalLine < 0) {
        bullishScore += 20;
        reasons.push(`MACD 快線已突破零軸轉正，中場多頭力量正在確認建構中。`);
    } else if (macdLine < 0 && signalLine > 0) {
        bullishScore -= 20;
        reasons.push(`MACD 快線跌破零軸轉負，中場空頭力量正在擴展蔓延。`);
    }

    // Histogram momentum
    if (hist > 0) {
        if (indicatorData.recentMacd && indicatorData.recentMacd.length > 1) {
            const prevHist = indicatorData.recentMacd[indicatorData.recentMacd.length - 2]?.histogram || 0;
            if (hist > prevHist) {
                bullishScore += 15;
                reasons.push(`MACD 動能柱為正且明顯增長，多頭動能加速，向上爆發力強。`);
            } else {
                bullishScore += 5;
                reasons.push(`MACD 動能柱雖為正但開始縮減，多頭動能減弱，注意高位震盪風險。`);
            }
        } else {
            bullishScore += 10;
            reasons.push(`MACD 呈現金叉且動能柱為正，多頭動能正在釋放。`);
        }
    } else {
        if (indicatorData.recentMacd && indicatorData.recentMacd.length > 1) {
            const prevHist = indicatorData.recentMacd[indicatorData.recentMacd.length - 2]?.histogram || 0;
            if (hist < prevHist) {
                bullishScore -= 15;
                reasons.push(`MACD 動能柱為負且深幅擴展，空頭動能加速，向下破壞力強。`);
            } else {
                bullishScore -= 5;
                reasons.push(`MACD 動能柱雖為負但長度縮減，空頭動能稍減，醞釀短線反彈。`);
            }
        } else {
            bullishScore -= 10;
            reasons.push(`MACD 呈現死叉且動能柱為負，空頭動能正在釋放。`);
        }
    }


    // 5. Bollinger Bands
    if (currentBb && currentBb.upper && currentBb.lower) {
        const bbRange = currentBb.upper - currentBb.lower;
        const posInBb = (latestPrice - currentBb.lower) / bbRange;
        
        if (posInBb < 0.15) {
            bullishScore += 15;
            reasons.push(`價格緊貼布林帶下軌，觸底反彈機率升高。`);
        } else if (posInBb > 0.85) {
            bullishScore -= 15;
            reasons.push(`價格觸碰布林帶上軌，顯示短期超漲風險。`);
        }
    }

    // Determine suggestion and confidence
    bullishScore = Math.max(0, Math.min(100, bullishScore));
    let suggestion = 'HOLD';
    let strategy = 'BingX AI 智能策略引擎 (多維動度分析)';
    let confidence = 50 + Math.abs(bullishScore - 50); 
    
    // Stricter thresholds (+ EMA confirmation) to prevent flickering
    if (bullishScore >= 70 && isTrendBullish) {
        suggestion = 'BUY';
        strategy = 'BingX 趨勢共振突破模型 (超強動能)';
        confidence += 10;
    } else if (bullishScore >= 68) {
        suggestion = 'BUY';
        strategy = 'BingX 偏多搶反彈策略 (風險較高)';
    } else if (bullishScore <= 30 && isTrendBearish) {
        suggestion = 'SELL';
        strategy = 'BingX 均線爆發做空模型 (空頭發散)';
        confidence += 10;
    } else if (bullishScore <= 32) {
        suggestion = 'SELL';
        strategy = 'BingX 偏空高位回調策略 (風險較高)';
    }

    confidence = Math.min(99, confidence);

    let finalReasoning = "";
    if (confidence < 70) {
        suggestion = 'HOLD';
        finalReasoning = `• 多空信號衝突或動能不足，為防止頻繁刷單與誤判，自動切換至觀望狀態。\n`;
    } else {
        finalReasoning = `• BingX 引擎最終判定：建構 ${suggestion === 'BUY' ? '做多' : '做空'} 策略，獲利率期望值為正。\n`;
    }
    
    // Add top 3 defining technical reasons
    finalReasoning += reasons.slice(0, 3).map(r => "• " + r).join("\n");

    // Determine trade type and volatility factors based on mode
    const modeConfig = {
        'SCALP': { factor: 0.006, tpMulti: [1.2, 2.0, 3.0], label: '短單 (小時內極速)' },
        'SWING': { factor: 0.025, tpMulti: [1.5, 3.0, 5.0], label: '長單 (日內中波段)' },
        'POSITION': { factor: 0.08, tpMulti: [2.0, 4.0, 8.0], label: '長波段 (跨日趨勢)' }
    };
    
    const config = modeConfig[mode] || modeConfig['SCALP'];
    const tradeType = config.label;
    let atrApprox = latestPrice * config.factor; 
    
    let stopLoss = 0;
    let tp1 = 0, tp2 = 0, tp3 = 0;
    
    if (suggestion === 'BUY') {
        stopLoss = latestPrice - atrApprox * 0.7; // Tighter SL for better R:R
        tp1 = latestPrice + atrApprox * config.tpMulti[0];
        tp2 = latestPrice + atrApprox * config.tpMulti[1];
        tp3 = latestPrice + atrApprox * config.tpMulti[2];
    } else if (suggestion === 'SELL') {
        stopLoss = latestPrice + atrApprox * 0.7; 
        tp1 = latestPrice - atrApprox * config.tpMulti[0];
        tp2 = latestPrice - atrApprox * config.tpMulti[1];
        tp3 = latestPrice - atrApprox * config.tpMulti[2];
    } else {
        stopLoss = latestPrice * 0.98;
        tp1 = latestPrice * 1.025;
        tp2 = latestPrice * 1.045;
        tp3 = latestPrice * 1.065;
    }

    const decimals = latestPrice < 1 ? 5 : (latestPrice < 100 ? 3 : 2);
    
    const rr = (Math.abs(tp2 - latestPrice) / Math.abs(stopLoss - latestPrice)).toFixed(1);

    return {
        bullishProbability: Math.round(bullishScore),
        confidenceScore: Math.round(confidence),
        riskRewardRatio: `1:${rr}`,
        strategyUsed: strategy,
        suggestion,
        tradeType,
        reasoning: finalReasoning,
        entryPoint: parseFloat(latestPrice.toFixed(decimals)),
        tp1: parseFloat(tp1.toFixed(decimals)),
        tp2: parseFloat(tp2.toFixed(decimals)),
        tp3: parseFloat(tp3.toFixed(decimals)),
        stopLoss: parseFloat(stopLoss.toFixed(decimals)),
        leverage: mode === 'SCALP' ? 20 : (mode === 'SWING' ? 10 : 5),
        price: latestPrice
    };
}
