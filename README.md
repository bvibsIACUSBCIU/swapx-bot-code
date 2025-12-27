# SwapX 自动交易机器人

一个基于 SwapX V2 协议的自动交易机器人,可以监控 XOC/USDT 交易对价格,并在价格达到设定阈值时自动执行买入或卖出操作。

## ✨ 功能特性

- 🔄 自动监控 XOC/USDT 价格
- 🤖 智能买入/卖出策略
- 🛡️ 滑点保护机制
- 📊 实时余额显示
- 📝 交易历史记录
- ⚙️ 灵活的配置选项
- 🔔 详细的日志输出

## 📋 系统要求

- **Node.js**: v16.0.0 或更高版本
- **npm**: v7.0.0 或更高版本
- **操作系统**: macOS, Linux, Windows

## 🚀 快速开始

### 1. 克隆或下载项目

```bash
# 如果已有代码
cd swapx-bot-code
```

### 2. 安装依赖

```bash
npm install
```

### 3. 配置环境变量

复制 `.env.example` 为 `.env`:

```bash
cp .env.example .env
```

编辑 `.env` 文件,填入必要的配置:

```bash
# 你的钱包私钥
PRIVATE_KEY=你的私钥

# 代币合约地址
USDT_ADDRESS=0x...
XOC_ADDRESS=0x...

# 交易策略
BUY_PRICE=0.95      # 低于此价格买入
SELL_PRICE=1.05     # 高于此价格卖出
TRADE_AMOUNT=100    # 每次交易金额(USDT)

# 运行参数
CHECK_INTERVAL=30           # 价格检查间隔(秒)
SLIPPAGE_TOLERANCE=50       # 滑点容忍度(0.5%)
```

### 4. 运行机器人

```bash
npm start
# 或
node index.js
```

### 5. 停止机器人

按 `Ctrl + C` 停止运行

## 📖 详细说明

### 配置参数

| 参数 | 说明 | 示例 |
|------|------|------|
| `PRIVATE_KEY` | 钱包私钥(必填) | `0x1234...` |
| `USDT_ADDRESS` | USDT合约地址(必填) | `0xabcd...` |
| `XOC_ADDRESS` | XOC合约地址(必填) | `0xefgh...` |
| `BUY_PRICE` | 买入价格阈值 | `0.95` |
| `SELL_PRICE` | 卖出价格阈值 | `1.05` |
| `TRADE_AMOUNT` | 每次交易金额(USDT) | `100` |
| `CHECK_INTERVAL` | 检查间隔(秒) | `30` |
| `SLIPPAGE_TOLERANCE` | 滑点容忍度(基点) | `50` (0.5%) |

### 工作原理

1. **价格监控**: 定期从SwapX资金池获取XOC/USDT价格
2. **信号判断**: 
   - 当价格 < `BUY_PRICE` 时,触发买入信号
   - 当价格 > `SELL_PRICE` 时,触发卖出信号
3. **交易执行**: 
   - 自动授权代币(首次需要)
   - 调用Router合约执行交易
   - 等待交易确认
4. **结果显示**: 显示交易结果和更新后的余额

### 价格计算公式

SwapX V2 使用恒定乘积做市商模型:

```
X × Y = K (常数)

价格 = Y储备量 / X储备量
```

其中:
- X = XOC 代币储备量
- Y = USDT 代币储备量
- K = 恒定乘积

### 交易流程

#### 买入流程 (USDT → XOC)

1. 检查并授权 USDT 给 Router 合约
2. 调用 `swapExactTokensForTokens` 函数
3. 输入固定数量的 USDT
4. 获得相应数量的 XOC (考虑滑点)
5. 更新资金池储备量

#### 卖出流程 (XOC → USDT)

1. 检查并授权 XOC 给 Router 合约
2. 调用 `swapExactTokensForTokens` 函数
3. 输入计算好的 XOC 数量
4. 获得目标数量的 USDT (考虑滑点)
5. 更新资金池储备量

## 🔒 安全建议

1. **私钥安全**
   - 切勿将私钥提交到版本控制系统
   - 使用测试账户进行测试
   - 定期更换私钥

2. **资金管理**
   - 从小额资金开始测试
   - 设置合理的交易金额
   - 保留足够的 Gas 费用

3. **风险控制**
   - 先在测试网充分测试
   - 设置合理的价格阈值
   - 考虑增加止损机制

## ⚠️ 风险提示

- **市场风险**: 加密货币价格波动大,可能造成损失
- **技术风险**: 网络延迟、智能合约漏洞等
- **操作风险**: 配置错误、程序 bug 等

**请务必在测试网充分测试后再用于主网!**

## 🛠️ 故障排查

### 常见问题

#### 1. 无法连接到网络

```bash
❌ 网络连接失败
```

**解决方法:**
- 检查 RPC URL 是否正确
- 检查网络连接是否正常
- 尝试更换 RPC 节点

#### 2. 交易失败

```bash
❌ 买入失败: insufficient funds
```

**解决方法:**
- 检查钱包余额是否充足
- 确保有足够的 Gas 费用
- 增加滑点容忍度

#### 3. 代币授权失败

```bash
❌ 代币授权失败
```

**解决方法:**
- 检查代币地址是否正确
- 确保钱包有 Gas 费用
- 手动在区块链浏览器查看授权状态

#### 4. 价格获取失败

```bash
❌ 获取价格失败: 交易对不存在
```

**解决方法:**
- 检查代币地址是否正确
- 确认交易对是否存在于 SwapX
- 查看 Factory 合约地址是否正确

## 📚 项目结构

```
swapx-bot-code/
├── index.js           # 主程序入口
├── config.js          # 配置管理
├── priceMonitor.js    # 价格监控模块
├── trader.js          # 交易执行模块
├── package.json       # 项目配置
├── .env.example       # 环境变量模板
├── .gitignore         # Git忽略文件
└── README.md          # 项目说明
```

## 🔧 高级功能 (可扩展)

### 1. 添加日志记录

```javascript
const fs = require('fs');

function logTrade(trade) {
  const log = JSON.stringify(trade) + '\n';
  fs.appendFileSync('trades.log', log);
}
```

### 2. 添加通知功能

使用 Telegram Bot 发送通知:

```javascript
const TelegramBot = require('node-telegram-bot-api');
const bot = new TelegramBot(TELEGRAM_TOKEN);

async function notifyTrade(message) {
  await bot.sendMessage(CHAT_ID, message);
}
```

### 3. 动态策略调整

根据市场波动调整策略:

```javascript
function adjustStrategy(volatility) {
  if (volatility > 0.05) {
    config.SLIPPAGE_TOLERANCE = 100; // 增加滑点容忍
  }
}
```

## 📞 支持与反馈

- **官方文档**: https://docs.swapx.exchange
- **GitHub**: https://github.com/hi-swapx/docs

## 📄 许可证

MIT License

## ⚖️ 免责声明

本软件仅供学习和研究使用。使用本软件进行实际交易时,请自行承担所有风险。开发者不对任何直接或间接的损失负责。

---

**祝交易顺利! 🚀**
