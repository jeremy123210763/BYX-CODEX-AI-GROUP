import React, { useEffect, useRef, memo } from 'react';

declare global {
  interface Window {
    TradingView: any;
  }
}

function TradingViewWidget({ symbol }: { symbol: string }) {
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!container.current) return;
    
    container.current.innerHTML = '';
    
    // Using BINGX Perpetual contract format. If TV does not support it, it defaults back to standard BingX or Binance.
    const formattedSymbol = `BINGX:${symbol.replace('-', '')}.P`;
    
    // Helper to initialize widget
    const initWidget = () => {
      if (typeof window.TradingView !== 'undefined' && container.current) {
        new window.TradingView.widget({
          autosize: true,
          symbol: formattedSymbol,
          interval: "1",
          timezone: "Asia/Taipei",
          theme: "dark",
          style: "1",
          locale: "zh_TW",
          enable_publishing: false,
          backgroundColor: "#09090b",
          gridColor: "#27272a",
          hide_top_toolbar: false,
          hide_legend: false,
          save_image: false,
          container_id: container.current.id,
        });
      }
    };

    container.current.id = `tv_chart_${Math.random().toString(36).substring(7)}`;

    if (typeof window.TradingView === 'undefined') {
      const script = document.createElement("script");
      script.id = "tradingview-script";
      script.src = "https://s3.tradingview.com/tv.js";
      script.type = "text/javascript";
      script.async = true;
      script.onload = initWidget;
      document.head.appendChild(script);
    } else {
      initWidget();
    }

    return () => {
    };
  }, [symbol]);

  return (
    <div className="tradingview-widget-container" ref={container} style={{ height: "100%", width: "100%" }}>
    </div>
  );
}

export default memo(TradingViewWidget);

