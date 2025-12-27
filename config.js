require('dotenv').config();

/**
 * SwapX 交易机器人配置
 */
module.exports = {
  // ==========================================
  // 网络配置
  // ==========================================
  
  // SwapX 测试网 RPC 节点
  RPC_URL: 'https://rpc.xone.org/',
  
  // 链ID
  CHAIN_ID: 3721,
  
  // 原生币符号
  NATIVE_SYMBOL: 'XOC',

  // ==========================================
  // 合约地址
  // ==========================================
  
  // V2 Factory合约
  V2_FACTORY_ADDRESS: '0x76bDc5a6190Ea31A6D5C7e93a8a2ff4dD15080A6',
  
  // V2 Router合约
  V2_ROUTER_ADDRESS: '0x89eA27957bb86FBFFC2e0ABfc5a5a64BB0343367',

  // ==========================================
  // 代币配置
  // ==========================================
  
  // USDT 合约地址
  USDT_ADDRESS: process.env.USDT_ADDRESS || '0xb575796D293f37F112f3694b8ff48D711FE67EC7',
  
  // XOC 合约地址
  XOC_ADDRESS: process.env.XOC_ADDRESS || '0x4eabbaBeBbb358660cA080e8F2bb09E4a911AB4E',
  
  // USDT 小数位数
  USDT_DECIMALS: 6,
  
  // XOC 小数位数
  XOC_DECIMALS: 18,

  // ==========================================
  // 钱包配置
  // ==========================================
  
  // 私钥
  PRIVATE_KEY: process.env.PRIVATE_KEY,

  // ==========================================
  // 交易策略
  // ==========================================
  
  // 买入价格阈值 (USDT)
  BUY_PRICE: parseFloat(process.env.BUY_PRICE) || 0.95,
  
  // 卖出价格阈值 (USDT)
  SELL_PRICE: parseFloat(process.env.SELL_PRICE) || 1.05,
  
  // 每次交易金额 (USDT)
  TRADE_AMOUNT: process.env.TRADE_AMOUNT || '100',
  
  // 滑点容忍度 (基点)
  SLIPPAGE_TOLERANCE: parseInt(process.env.SLIPPAGE_TOLERANCE) || 50,

  // ==========================================
  // 运行参数
  // ==========================================
  
  // 检查间隔 (毫秒)
  CHECK_INTERVAL: (parseInt(process.env.CHECK_INTERVAL) || 30) * 1000,
  
  // 交易截止时间 (分钟)
  DEADLINE_MINUTES: 20,
  
  // Gas价格倍数
  GAS_MULTIPLIER: parseFloat(process.env.GAS_MULTIPLIER) || 1.2,

  // ==========================================
  // 调试选项
  // ==========================================
  
  // 是否启用调试模式
  DEBUG: process.env.DEBUG === 'true',

  /**
   * 验证配置
   */
  validate() {
    const errors = [];

    if (!this.PRIVATE_KEY || this.PRIVATE_KEY === 'YOUR_PRIVATE_KEY_HERE') {
      errors.push('请在 .env 文件中设置 PRIVATE_KEY');
    }

    if (!this.USDT_ADDRESS || this.USDT_ADDRESS === '0xb575796D293f37F112f3694b8ff48D711FE67EC7') {
      errors.push('请在 .env 文件中设置 USDT_ADDRESS');
    }

    if (!this.XOC_ADDRESS || this.XOC_ADDRESS === '0x4eabbaBeBbb358660cA080e8F2bb09E4a911AB4E') {
      errors.push('请在 .env 文件中设置 XOC_ADDRESS');
    }

    if (this.BUY_PRICE >= this.SELL_PRICE) {
      errors.push('买入价格必须低于卖出价格');
    }

    if (errors.length > 0) {
      console.error('\n❌ 配置错误:');
      errors.forEach(err => console.error(`   - ${err}`));
      console.error('\n请检查 .env 文件并修正配置\n');
      process.exit(1);
    }

    return true;
  }
};
