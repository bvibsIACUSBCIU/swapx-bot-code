const { ethers } = require('ethers');
const { Token, CurrencyAmount } = require('@swapx-lib/sdk-core');
const { Pair } = require('@swapx-lib/v2-sdk');
const config = require('./config');

/**
 * 价格监控器
 * 负责连接区块链,获取资金池数据,计算当前价格
 */
class PriceMonitor {
  constructor() {
    console.log('初始化价格监控器...');
    
    // 初始化区块链连接
    this.provider = new ethers.JsonRpcProvider(config.RPC_URL, config.CHAIN_ID);
    
    // 初始化USDT代币对象
    this.USDT = new Token(
      config.CHAIN_ID,
      config.USDT_ADDRESS,
      config.USDT_DECIMALS,
      'USDT',
      'Tether USD'
    );
    
    // 初始化XOC代币对象
    this.XOC = new Token(
      config.CHAIN_ID,
      config.XOC_ADDRESS,
      config.XOC_DECIMALS,
      'XOC',
      'XOC Token'
    );
    
    console.log('✅ 价格监控器初始化完成');
  }

  /**
   * 测试网络连接
   */
  async testConnection() {
    try {
      const network = await this.provider.getNetwork();
      console.log(`\n📡 已连接到网络: ${network.name || 'SwapX'} (Chain ID: ${network.chainId})`);
      
      const blockNumber = await this.provider.getBlockNumber();
      console.log(`📦 当前区块高度: ${blockNumber}`);
      
      return true;
    } catch (error) {
      console.error('❌ 网络连接失败:', error.message);
      return false;
    }
  }

  /**
   * 获取交易对地址
   * @returns {Promise<string>} 交易对合约地址
   */
  async getPairAddress() {
    try {
      const factoryAbi = [
        'function getPair(address tokenA, address tokenB) view returns (address pair)'
      ];
      
      const factory = new ethers.Contract(
        config.V2_FACTORY_ADDRESS,
        factoryAbi,
        this.provider
      );
      
      const pairAddress = await factory.getPair(
        this.XOC.address,
        this.USDT.address
      );
      
      if (pairAddress === ethers.ZeroAddress) {
        throw new Error('交易对不存在!请确认代币地址是否正确');
      }
      
      if (config.DEBUG) {
        console.log(`📍 交易对地址: ${pairAddress}`);
      }
      
      return pairAddress;
    } catch (error) {
      console.error('获取交易对地址失败:', error.message);
      throw error;
    }
  }

  /**
   * 获取资金池储备量
   * @param {string} pairAddress - 交易对地址
   * @returns {Promise<{xocReserve: bigint, usdtReserve: bigint}>}
   */
  async getReserves(pairAddress) {
    try {
      const pairAbi = [
        'function getReserves() view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)',
        'function token0() view returns (address)',
        'function token1() view returns (address)'
      ];
      
      const pairContract = new ethers.Contract(pairAddress, pairAbi, this.provider);
      
      // 获取储备量
      const reserves = await pairContract.getReserves();
      const reserve0 = reserves[0];
      const reserve1 = reserves[1];
      
      // 获取token顺序
      const token0 = await pairContract.token0();
      const token1 = await pairContract.token1();
      
      // 判断哪个是XOC,哪个是USDT
      let xocReserve, usdtReserve;
      
      if (token0.toLowerCase() === this.XOC.address.toLowerCase()) {
        xocReserve = reserve0;
        usdtReserve = reserve1;
      } else if (token1.toLowerCase() === this.XOC.address.toLowerCase()) {
        xocReserve = reserve1;
        usdtReserve = reserve0;
      } else {
        throw new Error('交易对中未找到XOC代币');
      }
      
      if (config.DEBUG) {
        console.log(`💧 XOC储备: ${ethers.formatUnits(xocReserve, config.XOC_DECIMALS)}`);
        console.log(`💧 USDT储备: ${ethers.formatUnits(usdtReserve, config.USDT_DECIMALS)}`);
      }
      
      return { xocReserve, usdtReserve };
    } catch (error) {
      console.error('获取储备量失败:', error.message);
      throw error;
    }
  }

  /**
   * 计算当前价格
   * @returns {Promise<{price: number, pair: Pair, pairAddress: string}>}
   */
  async getCurrentPrice() {
    try {
      // 获取交易对地址
      const pairAddress = await this.getPairAddress();
      
      // 获取储备量
      const { xocReserve, usdtReserve } = await this.getReserves(pairAddress);
      
      // 创建Pair对象
      const pair = new Pair(
        CurrencyAmount.fromRawAmount(this.XOC, xocReserve.toString()),
        CurrencyAmount.fromRawAmount(this.USDT, usdtReserve.toString())
      );
      
      // 计算价格: 1 XOC = ? USDT
      const priceObj = pair.priceOf(this.XOC);
      const price = parseFloat(priceObj.toSignificant(6));
      
      // 计算K值 (恒定乘积)
      const k = (parseFloat(ethers.formatUnits(xocReserve, config.XOC_DECIMALS)) * 
                 parseFloat(ethers.formatUnits(usdtReserve, config.USDT_DECIMALS))).toFixed(2);
      
      console.log(`\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      console.log(`⏰ 时间: ${new Date().toLocaleString('zh-CN')}`);
      console.log(`💱 当前价格: 1 XOC = ${price} USDT`);
      console.log(`📊 XOC储备: ${pair.reserve0.toSignificant(6)} ${this.XOC.symbol}`);
      console.log(`📊 USDT储备: ${pair.reserve1.toSignificant(6)} ${this.USDT.symbol}`);
      console.log(`🔢 K值: ${k}`);
      console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
      
      return {
        price,
        pair,
        pairAddress,
        reserves: {
          xoc: pair.reserve0.toSignificant(6),
          usdt: pair.reserve1.toSignificant(6)
        }
      };
    } catch (error) {
      console.error('❌ 获取价格失败:', error.message);
      throw error;
    }
  }

  /**
   * 获取代币余额
   * @param {string} tokenAddress - 代币合约地址
   * @param {string} walletAddress - 钱包地址
   * @returns {Promise<string>}
   */
  async getTokenBalance(tokenAddress, walletAddress) {
    try {
      const tokenAbi = [
        'function balanceOf(address owner) view returns (uint256)',
        'function decimals() view returns (uint8)'
      ];
      
      const token = new ethers.Contract(tokenAddress, tokenAbi, this.provider);
      const balance = await token.balanceOf(walletAddress);
      const decimals = await token.decimals();
      
      return ethers.formatUnits(balance, decimals);
    } catch (error) {
      console.error('获取代币余额失败:', error.message);
      return '0';
    }
  }

  /**
   * 获取钱包所有余额
   * @param {string} walletAddress - 钱包地址
   */
  async getWalletBalances(walletAddress) {
    try {
      // 获取原生币余额
      const nativeBalance = await this.provider.getBalance(walletAddress);
      
      // 获取代币余额
      const xocBalance = await this.getTokenBalance(config.XOC_ADDRESS, walletAddress);
      const usdtBalance = await this.getTokenBalance(config.USDT_ADDRESS, walletAddress);
      
      console.log(`\n💰 钱包余额:`);
      console.log(`   ${config.NATIVE_SYMBOL}: ${ethers.formatEther(nativeBalance)}`);
      console.log(`   XOC: ${xocBalance}`);
      console.log(`   USDT: ${usdtBalance}`);
      
      return {
        native: ethers.formatEther(nativeBalance),
        xoc: xocBalance,
        usdt: usdtBalance
      };
    } catch (error) {
      console.error('获取钱包余额失败:', error.message);
      throw error;
    }
  }
}

module.exports = PriceMonitor;
