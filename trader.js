const { ethers } = require('ethers');
const { Route, Trade } = require('@swapx-lib/v2-sdk');
const { TradeType, Percent, CurrencyAmount } = require('@swapx-lib/sdk-core');
const config = require('./config');

/**
 * 交易执行器
 * 负责执行买入和卖出操作
 */
class Trader {
  constructor(priceMonitor) {
    this.priceMonitor = priceMonitor;
    this.provider = new ethers.JsonRpcProvider(config.RPC_URL, config.CHAIN_ID);
    this.wallet = new ethers.Wallet(config.PRIVATE_KEY, this.provider);
    
    console.log(`\n🔑 交易钱包地址: ${this.wallet.address}`);
    
    // 记录交易历史
    this.tradeHistory = [];
  }

  /**
   * 检查并授权代币
   * @param {string} tokenAddress - 代币合约地址
   * @param {bigint} amount - 需要授权的数量
   */
  async approveToken(tokenAddress, amount) {
    try {
      const tokenAbi = [
        'function approve(address spender, uint256 amount) returns (bool)',
        'function allowance(address owner, address spender) view returns (uint256)',
        'function symbol() view returns (string)'
      ];
      
      const token = new ethers.Contract(tokenAddress, tokenAbi, this.wallet);
      const symbol = await token.symbol();
      
      // 检查当前授权额度
      const currentAllowance = await token.allowance(
        this.wallet.address,
        config.V2_ROUTER_ADDRESS
      );
      
      // 如果授权额度不足,进行授权
      if (currentAllowance < amount) {
        console.log(`\n🔓 正在授权 ${symbol} 代币...`);
        
        const tx = await token.approve(
          config.V2_ROUTER_ADDRESS,
          ethers.MaxUint256 // 授权最大额度,减少未来授权次数
        );
        
        console.log(`   交易哈希: ${tx.hash}`);
        console.log(`   等待确认...`);
        
        await tx.wait();
        console.log(`✅ ${symbol} 授权成功!`);
      } else {
        if (config.DEBUG) {
          console.log(`✅ ${symbol} 已授权,无需重复授权`);
        }
      }
    } catch (error) {
      console.error('❌ 代币授权失败:', error.message);
      throw error;
    }
  }

  /**
   * 执行买入操作 (用USDT买XOC)
   * @param {Pair} pair - 交易对对象
   * @param {number} currentPrice - 当前价格
   */
  async buyXOC(pair, currentPrice) {
    console.log(`\n${'='.repeat(50)}`);
    console.log('🛒 开始执行买入操作');
    console.log(`${'='.repeat(50)}`);
    
    try {
      const startTime = Date.now();
      
      // 计算投入数量
      const amountIn = ethers.parseUnits(config.TRADE_AMOUNT, config.USDT_DECIMALS);
      console.log(`💵 投入: ${config.TRADE_AMOUNT} USDT`);
      
      // 授权USDT
      await this.approveToken(this.priceMonitor.USDT.address, amountIn);
      
      // 创建交易路由
      const route = new Route(
        [pair],
        this.priceMonitor.USDT,
        this.priceMonitor.XOC
      );
      
      // 创建交易对象
      const trade = new Trade(
        route,
        CurrencyAmount.fromRawAmount(this.priceMonitor.USDT, amountIn.toString()),
        TradeType.EXACT_INPUT
      );
      
      // 计算预期输出
      const expectedOutput = trade.outputAmount.toSignificant(6);
      console.log(`📈 预计获得: ${expectedOutput} XOC`);
      
      // 计算最小输出(考虑滑点)
      const slippageTolerance = new Percent(config.SLIPPAGE_TOLERANCE, 10000);
      const amountOutMin = trade.minimumAmountOut(slippageTolerance);
      const minOutput = amountOutMin.toSignificant(6);
      console.log(`⚠️  最小接受: ${minOutput} XOC (${config.SLIPPAGE_TOLERANCE / 100}% 滑点)`);
      
      // 计算价格影响
      const priceImpact = trade.priceImpact.toSignificant(4);
      console.log(`📊 价格影响: ${priceImpact}%`);
      
      // 准备交易参数
      const path = [this.priceMonitor.USDT.address, this.priceMonitor.XOC.address];
      const to = this.wallet.address;
      const deadline = Math.floor(Date.now() / 1000) + 60 * config.DEADLINE_MINUTES;
      
      // 构建Router合约接口
      const routerAbi = [
        'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)'
      ];
      
      const router = new ethers.Contract(
        config.V2_ROUTER_ADDRESS,
        routerAbi,
        this.wallet
      );
      
      console.log(`\n⏳ 发送交易到区块链...`);
      
      // 发送交易
      const tx = await router.swapExactTokensForTokens(
        amountIn,
        ethers.parseUnits(minOutput, config.XOC_DECIMALS),
        path,
        to,
        deadline,
        {
          gasLimit: 300000 // 设置Gas限制
        }
      );
      
      console.log(`📝 交易哈希: ${tx.hash}`);
      console.log(`⏳ 等待交易确认...`);
      
      // 等待交易确认
      const receipt = await tx.wait();
      
      // 计算实际Gas费用
      const gasUsed = receipt.gasUsed;
      const gasPrice = receipt.gasPrice || tx.gasPrice;
      const gasCost = ethers.formatUnits(gasUsed * gasPrice, 18);
      
      const executionTime = ((Date.now() - startTime) / 1000).toFixed(2);
      
      console.log(`\n${'='.repeat(50)}`);
      console.log('✅ 买入成功!');
      console.log(`${'='.repeat(50)}`);
      console.log(`⛽ Gas费用: ${gasCost} ${config.NATIVE_SYMBOL}`);
      console.log(`⏱️  执行时间: ${executionTime}秒`);
      console.log(`🔗 区块: ${receipt.blockNumber}`);
      console.log(`${'='.repeat(50)}\n`);
      
      // 记录交易
      this.recordTrade({
        type: 'BUY',
        price: currentPrice,
        amountIn: config.TRADE_AMOUNT,
        expectedOut: expectedOutput,
        minOut: minOutput,
        gasCost,
        txHash: tx.hash,
        blockNumber: receipt.blockNumber,
        timestamp: new Date().toISOString()
      });
      
      return receipt;
    } catch (error) {
      console.error(`\n❌ 买入失败: ${error.message}`);
      
      // 解析错误原因
      if (error.message.includes('insufficient')) {
        console.error('💡 可能原因: USDT余额不足或Gas费用不足');
      } else if (error.message.includes('allowance')) {
        console.error('💡 可能原因: 代币授权失败');
      } else if (error.message.includes('INSUFFICIENT_OUTPUT_AMOUNT')) {
        console.error('💡 可能原因: 滑点过大,尝试增加滑点容忍度');
      }
      
      throw error;
    }
  }

  /**
   * 执行卖出操作 (卖XOC换USDT)
   * @param {Pair} pair - 交易对对象
   * @param {number} currentPrice - 当前价格
   */
  async sellXOC(pair, currentPrice) {
    console.log(`\n${'='.repeat(50)}`);
    console.log('💰 开始执行卖出操作');
    console.log(`${'='.repeat(50)}`);
    
    try {
      const startTime = Date.now();
      
      // 计算要卖出的XOC数量
      // 目标是换回指定数量的USDT
      const targetUSDT = parseFloat(config.TRADE_AMOUNT);
      const xocAmount = (targetUSDT / currentPrice) * 1.01; // 略微增加以补偿滑点
      const amountIn = ethers.parseUnits(xocAmount.toFixed(6), config.XOC_DECIMALS);
      
      console.log(`💎 卖出: ${xocAmount.toFixed(6)} XOC`);
      
      // 授权XOC
      await this.approveToken(this.priceMonitor.XOC.address, amountIn);
      
      // 创建交易路由
      const route = new Route(
        [pair],
        this.priceMonitor.XOC,
        this.priceMonitor.USDT
      );
      
      // 创建交易对象
      const trade = new Trade(
        route,
        CurrencyAmount.fromRawAmount(this.priceMonitor.XOC, amountIn.toString()),
        TradeType.EXACT_INPUT
      );
      
      // 计算预期输出
      const expectedOutput = trade.outputAmount.toSignificant(6);
      console.log(`📈 预计获得: ${expectedOutput} USDT`);
      
      // 计算最小输出
      const slippageTolerance = new Percent(config.SLIPPAGE_TOLERANCE, 10000);
      const amountOutMin = trade.minimumAmountOut(slippageTolerance);
      const minOutput = amountOutMin.toSignificant(6);
      console.log(`⚠️  最小接受: ${minOutput} USDT (${config.SLIPPAGE_TOLERANCE / 100}% 滑点)`);
      
      // 计算价格影响
      const priceImpact = trade.priceImpact.toSignificant(4);
      console.log(`📊 价格影响: ${priceImpact}%`);
      
      // 准备交易参数
      const path = [this.priceMonitor.XOC.address, this.priceMonitor.USDT.address];
      const to = this.wallet.address;
      const deadline = Math.floor(Date.now() / 1000) + 60 * config.DEADLINE_MINUTES;
      
      // 构建Router合约接口
      const routerAbi = [
        'function swapExactTokensForTokens(uint amountIn, uint amountOutMin, address[] calldata path, address to, uint deadline) external returns (uint[] memory amounts)'
      ];
      
      const router = new ethers.Contract(
        config.V2_ROUTER_ADDRESS,
        routerAbi,
        this.wallet
      );
      
      console.log(`\n⏳ 发送交易到区块链...`);
      
      // 发送交易
      const tx = await router.swapExactTokensForTokens(
        amountIn,
        ethers.parseUnits(minOutput, config.USDT_DECIMALS),
        path,
        to,
        deadline,
        {
          gasLimit: 300000
        }
      );
      
      console.log(`📝 交易哈希: ${tx.hash}`);
      console.log(`⏳ 等待交易确认...`);
      
      // 等待交易确认
      const receipt = await tx.wait();
      
      // 计算Gas费用
      const gasUsed = receipt.gasUsed;
      const gasPrice = receipt.gasPrice || tx.gasPrice;
      const gasCost = ethers.formatUnits(gasUsed * gasPrice, 18);
      
      const executionTime = ((Date.now() - startTime) / 1000).toFixed(2);
      
      console.log(`\n${'='.repeat(50)}`);
      console.log('✅ 卖出成功!');
      console.log(`${'='.repeat(50)}`);
      console.log(`⛽ Gas费用: ${gasCost} ${config.NATIVE_SYMBOL}`);
      console.log(`⏱️  执行时间: ${executionTime}秒`);
      console.log(`🔗 区块: ${receipt.blockNumber}`);
      console.log(`${'='.repeat(50)}\n`);
      
      // 记录交易
      this.recordTrade({
        type: 'SELL',
        price: currentPrice,
        amountIn: xocAmount.toFixed(6),
        expectedOut: expectedOutput,
        minOut: minOutput,
        gasCost,
        txHash: tx.hash,
        blockNumber: receipt.blockNumber,
        timestamp: new Date().toISOString()
      });
      
      return receipt;
    } catch (error) {
      console.error(`\n❌ 卖出失败: ${error.message}`);
      
      // 解析错误原因
      if (error.message.includes('insufficient')) {
        console.error('💡 可能原因: XOC余额不足或Gas费用不足');
      } else if (error.message.includes('allowance')) {
        console.error('💡 可能原因: 代币授权失败');
      } else if (error.message.includes('INSUFFICIENT_OUTPUT_AMOUNT')) {
        console.error('💡 可能原因: 滑点过大,尝试增加滑点容忍度');
      }
      
      throw error;
    }
  }

  /**
   * 记录交易历史
   * @param {Object} trade - 交易信息
   */
  recordTrade(trade) {
    this.tradeHistory.push(trade);
    
    // 可选: 保存到文件
    // const fs = require('fs');
    // fs.appendFileSync('trades.log', JSON.stringify(trade) + '\n');
  }

  /**
   * 获取交易历史
   */
  getTradeHistory() {
    return this.tradeHistory;
  }

  /**
   * 计算盈亏
   */
  calculateProfitLoss() {
    let totalProfit = 0;
    let buyCount = 0;
    let sellCount = 0;
    
    this.tradeHistory.forEach(trade => {
      if (trade.type === 'BUY') {
        buyCount++;
      } else if (trade.type === 'SELL') {
        sellCount++;
      }
    });
    
    console.log(`\n📊 交易统计:`);
    console.log(`   总买入次数: ${buyCount}`);
    console.log(`   总卖出次数: ${sellCount}`);
    console.log(`   总交易次数: ${this.tradeHistory.length}`);
    
    return { buyCount, sellCount, totalProfit };
  }
}

module.exports = Trader;
