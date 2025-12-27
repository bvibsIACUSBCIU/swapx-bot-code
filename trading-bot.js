/**
 * SwapX 自动交易机器人 - 完整版
 * 支持模拟/实盘交易、Excel记录、数据汇总
 */

const PriceMonitor = require('./priceMonitor');
const Trader = require('./trader');
const config = require('./config');
const fs = require('fs');
const path = require('path');
const xlsx = require('xlsx');

// 交易配置
const TRADING_CONFIG = {
  BUY_THRESHOLD: 0.082,      // 买入价格阈值 (USDT)
  SELL_THRESHOLD: 0.15,     // 卖出价格阈值 (USDT)
  TRADE_AMOUNT_USDT: 1,   // 每次交易金额 (USDT)
  CHECK_INTERVAL: 30000,    // 检查间隔 (毫秒)
  SIMULATION_MODE: false,   // 是否模拟模式
  SIMULATION_BUY_LIMIT: 10,  // 模拟模式买入次数限制
};

class TradingBot {
  constructor(simulationMode = false) {
    this.simulationMode = simulationMode;
    this.priceMonitor = null;
    this.trader = null;
    this.isTrading = false;
    
    // 交易统计
    this.stats = {
      startTime: new Date(),
      totalBuyCount: 0,
      totalSellCount: 0,
      totalBuyAmount: 0,      // 总买入USDT
      totalSellAmount: 0,     // 总卖出USDT
      totalXOCBought: 0,      // 总买入XOC数量
      totalXOCSold: 0,        // 总卖出XOC数量
      totalGasFee: 0,         // 总Gas费用
      trades: [],             // 交易记录
    };
    
    // 生成带时间戳的文件名
    const startTimestamp = this.formatTimestamp(this.stats.startTime);
    
    // 文件路径
    this.dataDir = path.join(__dirname, 'trading_data');
    this.tradesFile = path.join(this.dataDir, `trades_${startTimestamp}.json`);
    this.summaryFile = path.join(this.dataDir, `summary_${startTimestamp}.txt`);
    this.csvFile = path.join(this.dataDir, `trades_${startTimestamp}.csv`);
    this.excelFile = path.join(this.dataDir, `trades_${startTimestamp}.xlsx`);
    
    // 创建数据目录
    if (!fs.existsSync(this.dataDir)) {
      fs.mkdirSync(this.dataDir, { recursive: true });
    }
    
    console.log(`📁 数据文件: trades_${startTimestamp}.xlsx`);
    
    // 加载历史数据
    this.loadHistory();
  }

  /**
   * 初始化机器人
   */
  async initialize() {
    console.clear();
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║                                                           ║');
    console.log('║          SwapX 自动交易机器人 v2.0                       ║');
    console.log('║                                                           ║');
    console.log('╚═══════════════════════════════════════════════════════════╝\n');

    // 显示运行模式
    if (this.simulationMode) {
      console.log('🔵 运行模式: 模拟交易 (不会执行真实交易)');
      console.log(`   - 模拟买入次数限制: ${TRADING_CONFIG.SIMULATION_BUY_LIMIT}次`);
    } else {
      console.log('🔴 运行模式: 实盘交易 (⚠️  将使用真实资金!)');
    }

    console.log('\n📋 交易策略配置:');
    console.log('═'.repeat(60));
    console.log(`   买入条件: 价格 < ${TRADING_CONFIG.BUY_THRESHOLD} USDT`);
    console.log(`   卖出条件: 价格 > ${TRADING_CONFIG.SELL_THRESHOLD} USDT`);
    console.log(`   交易金额: ${TRADING_CONFIG.TRADE_AMOUNT_USDT} USDT`);
    console.log(`   检查间隔: ${TRADING_CONFIG.CHECK_INTERVAL / 1000} 秒`);
    console.log(`   滑点容忍: ${config.SLIPPAGE_TOLERANCE / 100}%`);
    console.log('═'.repeat(60));

    console.log('\n📊 历史统计:');
    console.log(`   累计买入次数: ${this.stats.totalBuyCount}`);
    console.log(`   累计卖出次数: ${this.stats.totalSellCount}`);
    console.log(`   累计买入金额: ${this.stats.totalBuyAmount.toFixed(2)} USDT`);
    console.log(`   累计卖出金额: ${this.stats.totalSellAmount.toFixed(2)} USDT`);

    // 确认启动
    console.log('\n⚠️  确认信息:');
    console.log(`   网络: Chain ID ${config.CHAIN_ID}`);
    console.log(`   RPC: ${config.RPC_URL}`);
    console.log(`   模式: ${this.simulationMode ? '模拟交易' : '实盘交易'}`);
    
    if (!this.simulationMode) {
      console.log('\n⚠️ '.repeat(30));
      console.log('⚠️  警告: 实盘模式将使用真实资金进行交易!');
      console.log('⚠️ '.repeat(30));
      
      console.log('\n⏳ 10秒后启动...');
      console.log('   (按 Ctrl+C 取消)\n');
      
      for (let i = 10; i > 0; i--) {
        process.stdout.write(`\r   ${i} 秒...`);
        await new Promise(resolve => setTimeout(resolve, 1000));
      }
      console.log('\n');
    } else {
      console.log('\n⏳ 3秒后启动...\n');
      await new Promise(resolve => setTimeout(resolve, 3000));
    }

    // 初始化组件
    console.log('🔧 初始化组件...');
    this.priceMonitor = new PriceMonitor();
    
    // 测试连接
    const connected = await this.priceMonitor.testConnection();
    if (!connected) {
      throw new Error('网络连接失败');
    }

    if (!this.simulationMode) {
      this.trader = new Trader(this.priceMonitor);
      console.log(`\n🔑 交易钱包: ${this.trader.wallet.address}`);
      
      // 显示余额
      await this.priceMonitor.getWalletBalances(this.trader.wallet.address);
    }

    console.log('\n✅ 初始化完成!\n');
  }

  /**
   * 启动机器人
   */
  async start() {
    await this.initialize();

    console.log('🚀 机器人开始运行...\n');
    console.log('提示: 按 Ctrl+C 停止机器人\n');
    console.log('='.repeat(60));

    // 立即执行一次检查
    await this.checkAndTrade();

    // 定期检查
    this.intervalId = setInterval(async () => {
      await this.checkAndTrade();
    }, TRADING_CONFIG.CHECK_INTERVAL);
  }

  /**
   * 检查价格并执行交易
   */
  async checkAndTrade() {
    if (this.isTrading) {
      console.log('⏸️  交易进行中,跳过本次检查...\n');
      return;
    }

    try {
      // 获取当前价格
      const { price, pair } = await this.priceMonitor.getCurrentPrice();
      
      const now = new Date().toLocaleString('zh-CN');
      console.log(`\n[${now}] 当前价格: ${price} USDT/XOC`);

      // 判断交易信号
      let shouldBuy = false;
      let shouldSell = false;

      if (price < TRADING_CONFIG.BUY_THRESHOLD) {
        shouldBuy = true;
        const discount = ((1 - price / TRADING_CONFIG.BUY_THRESHOLD) * 100).toFixed(2);
        console.log(`🔔 触发买入信号! (折扣: ${discount}%)`);
        
        // 模拟模式限制
        if (this.simulationMode && this.stats.totalBuyCount >= TRADING_CONFIG.SIMULATION_BUY_LIMIT) {
          console.log(`⏸️  模拟模式: 已达到买入次数限制 (${TRADING_CONFIG.SIMULATION_BUY_LIMIT}次)`);
          shouldBuy = false;
        }
      } else if (price > TRADING_CONFIG.SELL_THRESHOLD) {
        shouldSell = true;
        const premium = ((price / TRADING_CONFIG.SELL_THRESHOLD - 1) * 100).toFixed(2);
        console.log(`🔔 触发卖出信号! (溢价: ${premium}%)`);
      } else {
        const buyDistance = ((price / TRADING_CONFIG.BUY_THRESHOLD - 1) * 100).toFixed(2);
        const sellDistance = ((TRADING_CONFIG.SELL_THRESHOLD / price - 1) * 100).toFixed(2);
        console.log(`⏳ 等待交易信号...`);
        console.log(`   距离买入阈值: +${buyDistance}%`);
        console.log(`   距离卖出阈值: +${sellDistance}%`);
      }

      // 执行交易
      if (shouldBuy) {
        await this.executeBuy(pair, price);
      } else if (shouldSell) {
        await this.executeSell(pair, price);
      }

    } catch (error) {
      console.error('❌ 检查价格时出错:', error.message);
    }
  }

  /**
   * 执行买入
   */
  async executeBuy(pair, price) {
    this.isTrading = true;
    
    try {
      console.log(`\n${'='.repeat(60)}`);
      console.log('🛒 开始执行买入操作');
      console.log('='.repeat(60));
      
      const tradeAmount = TRADING_CONFIG.TRADE_AMOUNT_USDT;
      const expectedXOC = tradeAmount / price;
      
      console.log(`💵 投入: ${tradeAmount} USDT`);
      console.log(`📈 预计获得: ${expectedXOC.toFixed(6)} XOC`);

      let result = null;
      let gasCost = 0;
      
      if (this.simulationMode) {
        console.log('\n🔵 模拟交易 (不会实际执行)\n');
        
        // 模拟延迟
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        result = {
          hash: '0x' + '0'.repeat(64),
          blockNumber: 0,
          success: true,
        };
      } else {
        // 实际交易
        result = await this.trader.buyXOC(pair, price);
        
        if (result.gasUsed && result.gasPrice) {
          gasCost = parseFloat(
            (BigInt(result.gasUsed) * BigInt(result.gasPrice || result.effectiveGasPrice || 0) / BigInt(10**18))
              .toString()
          ) || 0;
        }
      }

      // 记录交易
      const trade = {
        timestamp: new Date().toISOString(),
        type: 'BUY',
        price: price,
        amountUSDT: tradeAmount,
        amountXOC: expectedXOC,
        gasFee: gasCost,
        txHash: result.hash,
        blockNumber: result.blockNumber,
        mode: this.simulationMode ? 'SIMULATION' : 'REAL',
      };

      this.stats.trades.push(trade);
      this.stats.totalBuyCount++;
      this.stats.totalBuyAmount += tradeAmount;
      this.stats.totalXOCBought += expectedXOC;
      this.stats.totalGasFee += gasCost;

      // 保存数据
      this.saveData(trade);

      console.log(`\n✅ 买入成功!`);
      console.log(`   交易哈希: ${result.hash}`);
      if (gasCost > 0) {
        console.log(`   Gas费用: ${gasCost.toFixed(6)} ${config.NATIVE_SYMBOL}`);
      }
      
      // 显示统计
      console.log(`\n📊 累计统计:`);
      console.log(`   买入次数: ${this.stats.totalBuyCount}`);
      console.log(`   买入金额: ${this.stats.totalBuyAmount.toFixed(2)} USDT`);
      console.log(`   持有XOC: ${this.stats.totalXOCBought.toFixed(6)}`);

    } catch (error) {
      console.error('❌ 买入失败:', error.message);
    } finally {
      this.isTrading = false;
    }
  }

  /**
   * 执行卖出
   */
  async executeSell(pair, price) {
    this.isTrading = true;
    
    try {
      console.log(`\n${'='.repeat(60)}`);
      console.log('💰 开始执行卖出操作');
      console.log('='.repeat(60));
      
      const targetUSDT = TRADING_CONFIG.TRADE_AMOUNT_USDT;
      const xocToSell = targetUSDT / price;
      const expectedUSDT = xocToSell * price;
      
      console.log(`💎 卖出: ${xocToSell.toFixed(6)} XOC`);
      console.log(`📈 预计获得: ${expectedUSDT.toFixed(6)} USDT`);

      let result = null;
      let gasCost = 0;
      
      if (this.simulationMode) {
        console.log('\n🔵 模拟交易 (不会实际执行)\n');
        
        // 模拟延迟
        await new Promise(resolve => setTimeout(resolve, 2000));
        
        result = {
          hash: '0x' + '1'.repeat(64),
          blockNumber: 0,
          success: true,
        };
      } else {
        // 实际交易
        result = await this.trader.sellXOC(pair, price);
        
        if (result.gasUsed && result.gasPrice) {
          gasCost = parseFloat(
            (BigInt(result.gasUsed) * BigInt(result.gasPrice || result.effectiveGasPrice || 0) / BigInt(10**18))
              .toString()
          ) || 0;
        }
      }

      // 记录交易
      const trade = {
        timestamp: new Date().toISOString(),
        type: 'SELL',
        price: price,
        amountUSDT: expectedUSDT,
        amountXOC: xocToSell,
        gasFee: gasCost,
        txHash: result.hash,
        blockNumber: result.blockNumber,
        mode: this.simulationMode ? 'SIMULATION' : 'REAL',
      };

      this.stats.trades.push(trade);
      this.stats.totalSellCount++;
      this.stats.totalSellAmount += expectedUSDT;
      this.stats.totalXOCSold += xocToSell;
      this.stats.totalGasFee += gasCost;

      // 保存数据
      this.saveData(trade);

      console.log(`\n✅ 卖出成功!`);
      console.log(`   交易哈希: ${result.hash}`);
      if (gasCost > 0) {
        console.log(`   Gas费用: ${gasCost.toFixed(6)} ${config.NATIVE_SYMBOL}`);
      }
      
      // 显示统计
      console.log(`\n📊 累计统计:`);
      console.log(`   卖出次数: ${this.stats.totalSellCount}`);
      console.log(`   卖出金额: ${this.stats.totalSellAmount.toFixed(2)} USDT`);

    } catch (error) {
      console.error('❌ 卖出失败:', error.message);
    } finally {
      this.isTrading = false;
    }
  }

  /**
   * 保存交易数据
   */
  saveData(trade) {
    try {
      // 保存JSON格式交易记录
      fs.writeFileSync(this.tradesFile, JSON.stringify(this.stats.trades, null, 2));
      
      // 追加CSV记录
      this.appendCSV(trade);
      
      // 更新Excel文件
      this.updateExcel();
      
      // 更新汇总文件
      this.updateSummary();
      
    } catch (error) {
      console.error('保存数据失败:', error.message);
    }
  }

  /**
   * 追加CSV记录
   */
  appendCSV(trade) {
    const csvLine = [
      trade.timestamp,
      trade.type,
      trade.price.toFixed(6),
      trade.amountUSDT.toFixed(2),
      trade.amountXOC.toFixed(6),
      trade.gasFee.toFixed(6),
      trade.txHash,
      trade.blockNumber,
      trade.mode,
    ].join(',');

    // 如果文件不存在，添加表头
    if (!fs.existsSync(this.csvFile)) {
      const header = 'Timestamp,Type,Price(USDT),Amount(USDT),Amount(XOC),GasFee,TxHash,Block,Mode\n';
      fs.writeFileSync(this.csvFile, header);
    }

    fs.appendFileSync(this.csvFile, csvLine + '\n');
  }

  /**
   * 更新Excel文件
   */
  updateExcel() {
    try {
      // 创建工作簿
      const workbook = xlsx.utils.book_new();

      // 交易明细工作表
      const tradesData = [
        ['时间', '类型', '价格(USDT)', '金额(USDT)', '数量(XOC)', 'Gas费', '交易哈希', '区块号', '模式']
      ];
      
      this.stats.trades.forEach(trade => {
        tradesData.push([
          new Date(trade.timestamp).toLocaleString('zh-CN'),
          trade.type === 'BUY' ? '买入' : '卖出',
          trade.price.toFixed(6),
          trade.amountUSDT.toFixed(2),
          trade.amountXOC.toFixed(6),
          trade.gasFee.toFixed(6),
          trade.txHash,
          trade.blockNumber,
          trade.mode === 'SIMULATION' ? '模拟' : '实盘'
        ]);
      });
      
      const tradesSheet = xlsx.utils.aoa_to_sheet(tradesData);
      
      // 设置列宽
      tradesSheet['!cols'] = [
        { wch: 20 }, // 时间
        { wch: 8 },  // 类型
        { wch: 12 }, // 价格
        { wch: 12 }, // 金额
        { wch: 15 }, // 数量
        { wch: 12 }, // Gas费
        { wch: 68 }, // 交易哈希
        { wch: 10 }, // 区块号
        { wch: 8 }   // 模式
      ];
      
      xlsx.utils.book_append_sheet(workbook, tradesSheet, '交易明细');

      // 统计汇总工作表
      const runtime = Math.floor((new Date() - this.stats.startTime) / 1000);
      const hours = Math.floor(runtime / 3600);
      const minutes = Math.floor((runtime % 3600) / 60);
      const seconds = runtime % 60;
      
      const netXOC = this.stats.totalXOCBought - this.stats.totalXOCSold;
      const netUSDT = this.stats.totalSellAmount - this.stats.totalBuyAmount;
      const profit = netUSDT - this.stats.totalGasFee;
      
      const summaryData = [
        ['SwapX 交易机器人 - 统计汇总'],
        [],
        ['更新时间', new Date().toLocaleString('zh-CN')],
        ['运行时长', `${hours}小时 ${minutes}分钟 ${seconds}秒`],
        [],
        ['=== 买入统计 ==='],
        ['买入次数', this.stats.totalBuyCount],
        ['买入金额(USDT)', this.stats.totalBuyAmount.toFixed(2)],
        ['获得XOC', this.stats.totalXOCBought.toFixed(6)],
        [],
        ['=== 卖出统计 ==='],
        ['卖出次数', this.stats.totalSellCount],
        ['卖出金额(USDT)', this.stats.totalSellAmount.toFixed(2)],
        ['卖出XOC', this.stats.totalXOCSold.toFixed(6)],
        [],
        ['=== 盈亏分析 ==='],
        ['净持仓XOC', netXOC.toFixed(6)],
        ['净持仓USDT', netUSDT.toFixed(2)],
        ['总Gas费用', this.stats.totalGasFee.toFixed(6)],
        ['净盈亏(USDT)', profit.toFixed(2)],
        [],
        ['=== 策略配置 ==='],
        ['买入阈值(USDT)', TRADING_CONFIG.BUY_THRESHOLD],
        ['卖出阈值(USDT)', TRADING_CONFIG.SELL_THRESHOLD],
        ['交易金额(USDT)', TRADING_CONFIG.TRADE_AMOUNT_USDT],
        ['检查间隔(秒)', TRADING_CONFIG.CHECK_INTERVAL / 1000]
      ];
      
      const summarySheet = xlsx.utils.aoa_to_sheet(summaryData);
      summarySheet['!cols'] = [
        { wch: 20 },
        { wch: 30 }
      ];
      
      xlsx.utils.book_append_sheet(workbook, summarySheet, '统计汇总');

      // 写入文件
      xlsx.writeFile(workbook, this.excelFile);
      
    } catch (error) {
      console.error('更新Excel文件失败:', error.message);
    }
  }

  /**
   * 更新汇总文件
   */
  updateSummary() {
    const runtime = Math.floor((new Date() - this.stats.startTime) / 1000);
    const hours = Math.floor(runtime / 3600);
    const minutes = Math.floor((runtime % 3600) / 60);
    const seconds = runtime % 60;

    const netXOC = this.stats.totalXOCBought - this.stats.totalXOCSold;
    const netUSDT = this.stats.totalSellAmount - this.stats.totalBuyAmount;
    const profit = netUSDT - this.stats.totalGasFee;

    const summary = `
╔════════════════════════════════════════════════════════════╗
║           SwapX 交易机器人 - 运行总结                     ║
╚════════════════════════════════════════════════════════════╝

更新时间: ${new Date().toLocaleString('zh-CN')}
运行时长: ${hours}小时 ${minutes}分钟 ${seconds}秒

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
交易统计
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

买入交易:
  - 次数: ${this.stats.totalBuyCount}
  - 金额: ${this.stats.totalBuyAmount.toFixed(2)} USDT
  - 获得: ${this.stats.totalXOCBought.toFixed(6)} XOC

卖出交易:
  - 次数: ${this.stats.totalSellCount}
  - 金额: ${this.stats.totalSellAmount.toFixed(2)} USDT
  - 卖出: ${this.stats.totalXOCSold.toFixed(6)} XOC

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
盈亏分析
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

净持仓:
  - XOC: ${netXOC.toFixed(6)}
  - USDT: ${netUSDT.toFixed(2)}

总Gas费用: ${this.stats.totalGasFee.toFixed(6)} ${config.NATIVE_SYMBOL}
净盈亏: ${profit.toFixed(2)} USDT ${profit > 0 ? '📈' : profit < 0 ? '📉' : '➡️'}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
交易策略配置
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

买入阈值: ${TRADING_CONFIG.BUY_THRESHOLD} USDT
卖出阈值: ${TRADING_CONFIG.SELL_THRESHOLD} USDT
交易金额: ${TRADING_CONFIG.TRADE_AMOUNT_USDT} USDT
检查间隔: ${TRADING_CONFIG.CHECK_INTERVAL / 1000}秒

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
最近10笔交易
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

${this.stats.trades.slice(-10).map((t, i) => 
  `${i + 1}. [${new Date(t.timestamp).toLocaleString('zh-CN')}]
   类型: ${t.type === 'BUY' ? '买入' : '卖出'}
   价格: ${t.price.toFixed(6)} USDT
   ${t.type === 'BUY' ? 'USDT' : 'XOC'}: ${t.type === 'BUY' ? t.amountUSDT.toFixed(2) : t.amountXOC.toFixed(6)}
   交易哈希: ${t.txHash}
   模式: ${t.mode}`
).join('\n\n')}

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
数据文件位置
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

数据目录: ${this.dataDir}
Excel表格: ${path.basename(this.excelFile)}
CSV数据: ${path.basename(this.csvFile)}
JSON数据: ${path.basename(this.tradesFile)}
汇总报告: ${path.basename(this.summaryFile)}

`;

    fs.writeFileSync(this.summaryFile, summary);
  }

  /**
   * 加载历史数据
   */
  loadHistory() {
    try {
      if (fs.existsSync(this.tradesFile)) {
        const data = fs.readFileSync(this.tradesFile, 'utf8');
        const trades = JSON.parse(data);
        
        this.stats.trades = trades;
        
        // 重新计算统计
        trades.forEach(trade => {
          if (trade.type === 'BUY') {
            this.stats.totalBuyCount++;
            this.stats.totalBuyAmount += trade.amountUSDT;
            this.stats.totalXOCBought += trade.amountXOC;
          } else {
            this.stats.totalSellCount++;
            this.stats.totalSellAmount += trade.amountUSDT;
            this.stats.totalXOCSold += trade.amountXOC;
          }
          this.stats.totalGasFee += trade.gasFee || 0;
        });
        
        console.log('📂 已加载历史数据');
      }
    } catch (error) {
      console.log('📂 未找到历史数据,从新开始');
    }
  }

  /**
   * 停止机器人
   */
  stop() {
    console.log('\n\n正在停止机器人...');
    
    if (this.intervalId) {
      clearInterval(this.intervalId);
    }
    
    // 保存最终数据
    this.updateSummary();
    
    // 显示汇总
    console.log('\n' + '='.repeat(60));
    console.log('📊 交易汇总');
    console.log('='.repeat(60));
    console.log(`总买入: ${this.stats.totalBuyCount}次, ${this.stats.totalBuyAmount.toFixed(2)} USDT`);
    console.log(`总卖出: ${this.stats.totalSellCount}次, ${this.stats.totalSellAmount.toFixed(2)} USDT`);
    console.log(`总Gas费: ${this.stats.totalGasFee.toFixed(6)} ${config.NATIVE_SYMBOL}`);
    
    const netUSDT = this.stats.totalSellAmount - this.stats.totalBuyAmount;
    const profit = netUSDT - this.stats.totalGasFee;
    console.log(`净盈亏: ${profit.toFixed(2)} USDT`);
    
    console.log('\n📁 数据已保存到:');
    console.log(`   ${this.dataDir}`);
    console.log(`   - Excel: ${path.basename(this.excelFile)}`);
    console.log(`   - CSV: ${path.basename(this.csvFile)}`);
    console.log(`   - TXT: ${path.basename(this.summaryFile)}`);
    
    console.log('\n✅ 机器人已停止\n');
    process.exit(0);
  }

  /**
   * 格式化时间戳为文件名友好格式
   */
  formatTimestamp(date) {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const seconds = String(date.getSeconds()).padStart(2, '0');
    return `${year}${month}${day}_${hours}${minutes}${seconds}`;
  }
}

// ==========================================
// 主程序
// ==========================================

function showHelp() {
  console.log(`
╔════════════════════════════════════════════════════════════╗
║           SwapX 交易机器人 使用说明                       ║
╚════════════════════════════════════════════════════════════╝

命令:
  node trading-bot.js              实盘交易模式
  node trading-bot.js --simulation 模拟交易模式
  node trading-bot.js --help       显示帮助

交易策略:
  - 买入条件: 价格 < 0.07 USDT
  - 卖出条件: 价格 > 0.15 USDT
  - 交易金额: 100 USDT
  - 检查间隔: 30秒

模拟模式:
  - 不会执行真实交易
  - 仅买入1次(防止过多记录)
  - 适合测试策略

实盘模式:
  - 使用真实资金交易
  - 持续执行买入/卖出
  - 需要确认后启动

数据记录:
  - CSV文件: trading_data/trades.csv
  - JSON文件: trading_data/trades.json
  - 汇总报告: trading_data/summary.txt

注意事项:
  1. 确保钱包有足够的USDT和Gas费
  2. 实盘模式会有10秒确认时间
  3. 按Ctrl+C可随时停止
  4. 数据会自动保存

示例:
  # 先用模拟模式测试
  node trading-bot.js --simulation

  # 确认无误后使用实盘
  node trading-bot.js
  `);
}

// 解析命令行参数
const args = process.argv.slice(2);

if (args.includes('--help') || args.includes('-h')) {
  showHelp();
  process.exit(0);
}

const simulationMode = args.includes('--simulation') || args.includes('-s');

// 创建并启动机器人
const bot = new TradingBot(simulationMode);

// 优雅退出
process.on('SIGINT', () => {
  bot.stop();
});

process.on('SIGTERM', () => {
  bot.stop();
});

// 未捕获异常
process.on('uncaughtException', (error) => {
  console.error('\n❌ 未捕获的异常:', error.message);
  bot.stop();
});

process.on('unhandledRejection', (reason) => {
  console.error('\n❌ 未处理的Promise拒绝:', reason);
  bot.stop();
});

// 启动
bot.start().catch((error) => {
  console.error('\n❌ 机器人启动失败:', error.message);
  console.error(error.stack);
  process.exit(1);
});
