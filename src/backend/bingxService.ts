import crypto from 'crypto';

const BINGX_BASE_URL = 'https://open-api.bingx.com';

export class BingXService {
    private apiKey: string;
    private secretKey: string;

    constructor(apiKey: string, secretKey: string) {
        this.apiKey = apiKey.trim();
        this.secretKey = String(secretKey).trim().replace(/['"]/g, ''); // Defensive cleaning
    }

    private generateSignature(queryString: string): string {
        return crypto.createHmac('sha256', this.secretKey).update(queryString).digest('hex');
    }

    private async request(method: string, endpoint: string, params: Record<string, any> = {}) {
        const timestamp = Date.now().toString();
        const requestParams = { ...params, timestamp };
        const sortedKeys = Object.keys(requestParams).sort();
        
        // Use consistent encoding for both signing and final string
        const queryString = sortedKeys.map(key => `${key}=${requestParams[key]}`).join('&');
        const signature = this.generateSignature(queryString);
        
        // BingX signature is on the raw query string. 
        // We ensure parameters are properly encoded for the URL but the signature remains valid.
        const encodedParams = sortedKeys.map(key => `${key}=${encodeURIComponent(requestParams[key])}`).join('&');
        const url = `${BINGX_BASE_URL}${endpoint}?${encodedParams}&signature=${signature}`;
        
        console.log(`[BingX Request] ${method} ${endpoint}`);
        
        try {
            const response = await fetch(url, {
                method,
                headers: {
                    'X-BX-APIKEY': this.apiKey,
                    'Content-Type': 'application/json'
                }
            });

            const text = await response.text();
            let data;
            try {
                data = JSON.parse(text);
            } catch (e) {
                console.error(`[BingX Data Error] Non-JSON response from ${endpoint}:`, text);
                throw new Error(`交易所伺服器忙碌中或返回非 JSON 數據。`);
            }

            if (data.code !== 0) {
                console.error(`[BingX API Error] ${endpoint} | Code: ${data.code} | Msg: ${data.msg}`);
                if (data.code === 109400) throw new Error('參數無效 (109400): 下單數量過小或金額超出範圍，請調整槓桿或金額。');
                if (data.code === 80001) throw new Error('API 密鑰無效或權限不足 (80001)');
                if (data.code === 80012) throw new Error('請求簽名錯誤 (80012)，請檢查 Secret Key。');
                throw new Error(`BingX 錯誤: ${data.msg} (代碼: ${data.code})`);
            }
            
            return data.data;
        } catch (err: any) {
            console.error(`[BingX Network Error] ${endpoint}:`, err.message);
            throw err;
        }
    }

    async getBalance() {
        const data = await this.request('GET', '/openApi/swap/v2/user/balance');
        let account = data;
        
        // Handle array response
        if (Array.isArray(data)) {
            account = data.find((a: any) => a.asset === 'USDT' || a.currency === 'USDT') || data[0];
        } 
        // Handle nested object response { balance: { ... } }
        else if (data && data.balance && typeof data.balance === 'object') {
            account = { ...data.balance, ...data }; // Merge to be safe
        }
        
        return account;
    }

    async getPositions(symbol?: string) {
        const params: any = {};
        if (symbol) params.symbol = symbol;
        const data = await this.request('GET', '/openApi/swap/v2/user/positions', params);
        return Array.isArray(data) ? data : (data?.positions || []);
    }

    async setLeverage(symbol: string, side: string, leverage: string) {
        try {
            return await this.request('POST', '/openApi/swap/v2/trade/leverage', {
                symbol,
                side,
                leverage: leverage.toString()
            });
        } catch (e) {
            return null;
        }
    }

    private static symbolCache: any[] = [];

    private async ensureSymbols() {
        if (BingXService.symbolCache.length === 0) {
            try {
                const response = await fetch(`${BINGX_BASE_URL}/openApi/swap/v2/quote/contracts`);
                const data = await response.json();
                if (data.code === 0 && Array.isArray(data.data)) {
                    BingXService.symbolCache = data.data;
                }
            } catch (e) {}
        }
    }

    async getIncome(symbol?: string, limit = 100) {
        try {
            const params: any = { limit };
            if (symbol && symbol !== 'ALL') params.symbol = symbol;
            const data = await this.request('GET', '/openApi/swap/v2/user/income', params);
            return Array.isArray(data) ? data : (data?.data || []);
        } catch (e) {
            return [];
        }
    }

    async getHistoryOrders(symbol?: string) {
        try {
            const extractArray = (d: any) => {
                if (Array.isArray(d)) return d;
                if (d?.data && Array.isArray(d.data)) return d.data;
                if (d?.orders && Array.isArray(d.orders)) return d.orders;
                if (d?.fill_orders && Array.isArray(d.fill_orders)) return d.fill_orders;
                if (d?.list && Array.isArray(d.list)) return d.list;
                return [];
            };

            const fetchForSymbol = async (s: string) => {
                try {
                const results: any[] = [];
                    // Try allFillOrders for executions
                    try {
                        const fillData = await this.request('GET', '/openApi/swap/v2/trade/allFillOrders', { symbol: s, limit: 100 });
                        results.push(...extractArray(fillData).map((o: any) => ({ ...o, symbol: s, _type: 'fill' })));
                    } catch (e) {}

                    // Try allOrders for pending/cancelled/completed orders
                    try {
                        const orderData = await this.request('GET', '/openApi/swap/v2/trade/allOrders', { symbol: s, limit: 100 });
                        results.push(...extractArray(orderData).map((o: any) => ({ ...o, symbol: s, _type: 'order' })));
                    } catch (e) {}

                    // Also try income for PNL records
                    try {
                        const incData = await this.request('GET', '/openApi/swap/v2/user/income', { symbol: s, limit: 50 });
                        results.push(...extractArray(incData).map((o: any) => ({ ...o, symbol: s, _type: 'income' })));
                    } catch (e) {}

                    return results;
                } catch (e) {
                    return [];
                }
            };

            if (symbol && symbol !== 'ALL') {
                return await fetchForSymbol(symbol);
            }
            
            // For "ALL", we try to find active symbols and major ones
            const activePos = await this.getPositions().catch(() => []);
            const activeSymbols = Array.isArray(activePos) ? activePos.map((p: any) => p.symbol) : [];
            
            let recentlyUsedSymbols: string[] = [];
            try {
                const globalIncome = await this.request('GET', '/openApi/swap/v2/user/income', { limit: 100 });
                recentlyUsedSymbols = extractArray(globalIncome).map((i: any) => i.symbol).filter(Boolean);
            } catch (e) {}

            const commonSymbols = ['BTC-USDT', 'ETH-USDT', 'SOL-USDT'];
            const allSymbolsToTry = Array.from(new Set([...activeSymbols, ...recentlyUsedSymbols, ...commonSymbols])).slice(0, 5);
            
            console.log(`[BingX History] Aggregating history for: ${allSymbolsToTry.join(', ')}`);

            const perSymbolResults = [];
            for (const s of allSymbolsToTry) {
                const res = await fetchForSymbol(s);
                perSymbolResults.push(res);
                await new Promise(r => setTimeout(r, 100)); // Throttle
            }
            
            const flattened = perSymbolResults.flat();
            
            // Filter duplicates and normalize
            const seen = new Set();
            const unique = flattened.filter(item => {
                const id = item.orderId || item.id || item.incomeId || `${item.time}_${item.income}`;
                if (seen.has(id)) return false;
                seen.add(id);
                return true;
            });

            return unique.sort((a: any, b: any) => Number(b.updateTime || b.time || 0) - Number(a.updateTime || a.time || 0));
        } catch (e: any) {
            console.error('[BingX History Error]', e.message);
            return [];
        }
    }

    async placeOrder(symbol: string, side: string, positionSide: string, type: string, quantity: string | number, price?: string | number, stopLoss?: string | number, takeProfit?: string | number, leverage?: string | number, extraTps?: {tp1: number|string, tp2: number|string, tp3: number|string}, reduceOnly?: string | boolean) {
        await this.ensureSymbols();
        const symInfo = BingXService.symbolCache.find(s => s.symbol === symbol);
        
        const qtyPrecision = symInfo?.quantityPrecision ?? 4;
        const pricePrecision = symInfo?.pricePrecision ?? 2;
        const stepSize = parseFloat(symInfo?.stepSize || (symInfo?.quantityPrecision === 0 ? "1" : "0.0001"));
        const minQty = parseFloat(symInfo?.minQty || symInfo?.stepSize || "0.0001");

        if (leverage && (!reduceOnly || reduceOnly === 'false')) {
            await this.setLeverage(symbol, positionSide.toUpperCase(), leverage.toString());
        }
        
        let q = typeof quantity === 'number' ? quantity : parseFloat(quantity);
        if (isNaN(q) || q <= 0) throw new Error('下單數量計算錯誤');
        
        let adjustedQty = Math.floor(q / stepSize + 0.0000000001) * stepSize;
        // More robust rounding to avoid precision floating point issues
        adjustedQty = parseFloat(adjustedQty.toFixed(qtyPrecision));
        
        if (adjustedQty < minQty) {
            adjustedQty = minQty;
        }
        
        const formattedQuantity = adjustedQty.toFixed(qtyPrecision);
        const finalQtyNum = parseFloat(formattedQuantity);

        // Check against minQty, bypass check if reduceOnly is true to allow full closure
        if (finalQtyNum < minQty && (!reduceOnly || reduceOnly === 'false')) {
            throw new Error(`下單數量過小 (${formattedQuantity})。${symbol} 的最小數量限制為 ${minQty}。請提高下單金額或槓桿。`);
        }

        // BingX typically has a 5 USDT minimum notional for swap
        // We need an estimate of the current price if not provided
        const currentPrice = price ? parseFloat(price.toString()) : (adjustedQty > 0 ? (q * (price ? parseFloat(price.toString()) : 1) / adjustedQty) : 1);
        
        const params: any = {
            symbol,
            side: side.toUpperCase(),
            positionSide: positionSide.toUpperCase(),
            type: type.toUpperCase(),
            quantity: formattedQuantity
        };
        
        if (reduceOnly && reduceOnly !== 'false') {
            params.reduceOnly = 'true';
        }

        if (type.toUpperCase() === 'LIMIT' && price) {
            params.price = parseFloat(price.toString()).toFixed(pricePrecision);
        }

        let mainOrder;
        try {
            mainOrder = await this.request('POST', '/openApi/swap/v2/trade/order', params);
        } catch (e: any) {
            if (e.message && e.message.includes('positionSide') || e.message.includes('109400')) {
                console.log(`[BingX] positionSide error, trying BOTH mode...`);
                params.positionSide = 'BOTH';
                mainOrder = await this.request('POST', '/openApi/swap/v2/trade/order', params);
            } else {
                throw e;
            }
        }
        
        const closeSide = side.toUpperCase() === 'BUY' ? 'SELL' : 'BUY';
        
        const placeTrigger = async (tType: string, sPrice: number, tQty: string) => {
            try {
                await this.request('POST', '/openApi/swap/v2/trade/order', {
                    symbol,
                    side: closeSide,
                    positionSide: params.positionSide,
                    type: tType,
                    quantity: tQty,
                    stopPrice: sPrice.toFixed(pricePrecision),
                    reduceOnly: 'true',
                    workingType: 'MARK_PRICE'
                });
            } catch (e) {
                console.error(`[BingX Trigger ${tType} Error]`, e);
            }
        };

        if (stopLoss && parseFloat(stopLoss.toString()) > 0) {
            await placeTrigger('STOP_MARKET', parseFloat(stopLoss.toString()), formattedQuantity);
        }

        if (extraTps && (parseFloat(extraTps.tp1.toString()) > 0 || parseFloat(extraTps.tp2.toString()) > 0 || parseFloat(extraTps.tp3.toString()) > 0)) {
            const tpLevels = [
                { price: parseFloat(extraTps.tp1.toString()), weight: 0.50 },
                { price: parseFloat(extraTps.tp2.toString()), weight: 0.30 },
                { price: parseFloat(extraTps.tp3.toString()), weight: 0.20 },
            ].filter(l => l.price > 0);
            
            let remainingQty = adjustedQty;
            for (let i = 0; i < tpLevels.length; i++) {
                const level = tpLevels[i];
                let lQty = i === tpLevels.length - 1 ? remainingQty : (adjustedQty * level.weight);
                const lQtyStep = Math.floor(lQty / stepSize) * stepSize;
                const finalLQty = parseFloat(lQtyStep.toFixed(qtyPrecision));
                
                if (finalLQty >= minQty) {
                    await placeTrigger('TAKE_PROFIT_MARKET', level.price, finalLQty.toFixed(qtyPrecision));
                    remainingQty -= finalLQty;
                }
            }
        } else if (takeProfit && parseFloat(takeProfit.toString()) > 0) {
            await placeTrigger('TAKE_PROFIT_MARKET', parseFloat(takeProfit.toString()), formattedQuantity);
        }
        
        return mainOrder;
    }

    async closeAllPositions() {
        return this.request('POST', '/openApi/swap/v2/trade/closeAllPositions');
    }
}
