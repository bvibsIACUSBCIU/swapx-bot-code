#!/bin/bash
# SwapX 交易机器人 - 快速启动脚本
#启动方法  ./start.sh

echo "╔════════════════════════════════════════════════════════════╗"
echo "║           SwapX 交易机器人 快速启动                       ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""
echo "请选择运行模式:"
echo ""
echo "1) 模拟模式 (测试，不消耗资金) 🔵"
echo "2) 实盘模式 (真实交易) 🔴"
echo "3) 查看数据统计 📊"
echo "4) 退出"
echo ""
read -p "请输入选项 (1-4): " choice

case $choice in
  1)
    echo ""
    echo "启动模拟模式..."
    node trading-bot.js --simulation
    ;;
  2)
    echo ""
    echo "⚠️  警告: 即将启动实盘模式!"
    read -p "确认继续? (y/n): " confirm
    if [ "$confirm" = "y" ]; then
      node trading-bot.js
    else
      echo "已取消"
    fi
    ;;
  3)
    echo ""
    if [ -f "trading_data/summary.txt" ]; then
      cat trading_data/summary.txt
    else
      echo "❌ 未找到数据文件，请先运行机器人"
    fi
    ;;
  4)
    echo "退出"
    exit 0
    ;;
  *)
    echo "❌ 无效选项"
    exit 1
    ;;
esac
