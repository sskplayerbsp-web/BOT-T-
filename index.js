console.log("🚀 STARTING PLAYERS (No Chat Mode)...");

// 🛑 PREVENT CRASHES & MUTE HARMLESS CUSTOM ITEM ERRORS
process.on('uncaughtException', (err) => {
  if (err.message.includes('PartialReadError') || err.message.includes('ItemFireworkExplosion')) return;
  console.log('❌ Caught Exception:', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.log('❌ Unhandled Promise Rejection:', reason);
});

const mineflayer = require('mineflayer');
const { pathfinder, Movements, goals } = require('mineflayer-pathfinder');
const mcDataLoader = require('minecraft-data');

// ================= CONFIG =================
const ACCOUNT_PASSWORD = 'Streamersarenotcoolbeo'; 

const SERVERS = [
  // Server 1 (Working)
  { host: 'ana.levyathan.ch', port: 25565, username: 'Liam_Miller', version: '1.21.1' },
  
  // Server 2 (Sleeping server - takes longer to boot)
  { host: 'gems.seedloaf.gg:60530',          port: 25565, username: 'Noah_Davis',  version: '1.21.4' }
];
// ==========================================

const delay = (min = 1000, max = 4000) => new Promise(r => setTimeout(r, Math.random() * (max - min) + min));

async function performHumanAction(client, mcData) {
  if (!client.entity || !client.entity.position) return;

  const action = Math.floor(Math.random() * 7); 
  try {
    switch (action) {
      case 0: 
        const yaw = client.entity.yaw + (Math.random() - 0.5) * 2;
        const pitch = (Math.random() - 0.5) * 1.5;
        await client.look(yaw, pitch, false);
        break;
      case 1: 
        if (mcData) {
          const movements = new Movements(client, mcData);
          movements.canDig = false; 
          client.pathfinder.setMovements(movements);
          const pos = client.entity.position;
          const randomX = pos.x + (Math.random() - 0.5) * 15;
          const randomZ = pos.z + (Math.random() - 0.5) * 15;
          const goal = new goals.GoalNear(randomX, pos.y, randomZ, 2);
          await Promise.race([ client.pathfinder.goto(goal), delay(4000, 5000) ]);
        }
        break;
      case 2: 
        client.setControlState('jump', true);
        await delay(200, 400);
        client.setControlState('jump', false);
        break;
      case 3: 
        client.swingArm('right');
        break;
      case 4: 
        client.setControlState('sneak', true);
        await delay(500, 1500);
        client.setControlState('sneak', false);
        break;
      case 5: 
        client.setQuickBarSlot(Math.floor(Math.random() * 9));
        break;
      case 6: 
        await delay(1000, 3000);
        break;
    }
  } catch (e) {}
}

function startPlayer(config) {
  let isConnecting = false;
  let connectionTimeout = null;
  let isKicked = false;
  const tag = `[${config.username}@${config.host}]`;

  const run = () => {
    if (isConnecting) return;
    isConnecting = true;
    isKicked = false;

    console.log(`\n🎯 INITIALIZING ${tag} on version ${config.version}...`);

    let client;
    try {
      client = mineflayer.createBot({
        host: config.host,
        port: config.port,
        username: config.username,
        auth: 'offline',
        version: config.version,
        // 🛑 INCREASE TIMEOUT TO 3 MINUTES TO ALLOW MCSH.GG TO WAKE UP
        checkTimeoutInterval: 180 * 1000,
        // 🔧 关键修复 1：彻底关闭物理模拟
        // 这阻止 Mineflayer 在登录/配置阶段自动发送位置包，是解决 "Invalid move player packet received" 的根本方法。
        // 代价是机器人不会自动受到重力/碰撞影响，但对于你的“模拟人类行为”目的，这完全可以接受。
        physicsEnabled: false 
      });
    } catch (err) {
      console.log(`❌ ${tag} Failed to create instance:`, err.message);
      isConnecting = false;
      setTimeout(run, 30000);
      return;
    }

    client.loadPlugin(pathfinder);

    // Hard timeout forced to 3 minutes as well
    connectionTimeout = setTimeout(() => {
      if (isConnecting) {
        console.log(`❌ ${tag} Hard timeout after 3 minutes. Forcing retry...`);
        client.end(); 
      }
    }, 180000);

    client.once('spawn', async () => {
      isConnecting = false;
      clearTimeout(connectionTimeout); 
      console.log(`✅ ${tag} spawned and joined the game.`);
      
      // 🔧 关键修复 2：延长登录前的稳定等待时间
      // 给服务器充足的时间完成玩家初始化，避免在服务器“站稳”之前发送任何数据包。
      await delay(7000, 10000); 

      console.log(`🔑 ${tag} Attempting /login...`);
      client.chat(`/login ${ACCOUNT_PASSWORD}`);

      // 🔧 关键修复 3：登录后再次等待，确保认证流程完全结束
      // 这是为了防止 `/login` 触发的服务器端状态变化尚未完成时，就开始移动。
      await delay(10000, 15000); 

      let mcData;
      try {
        mcData = mcDataLoader(client.version);
      } catch (e) {
        mcData = null;
      }
      
      console.log(`🤖 ${tag} Starting human-like actions loop.`);
      while (client.entity) {
        await performHumanAction(client, mcData);
        await delay(8000, 18000); // 稍微拉长动作间隔，降低触发反作弊的风险
      }
    });

    client.on('message', (jsonMsg) => {
      const text = jsonMsg.toString();
      if (/register/i.test(text)) {
        console.log(`📝 ${tag} Registering...`);
        client.chat(`/register ${ACCOUNT_PASSWORD} ${ACCOUNT_PASSWORD}`);
      }
    });

    client.on('error', (err) => {
      if (!err.message.includes('ECONNRESET') && !err.message.includes('ETIMEDOUT')) {
        console.log(`⚠️ ${tag} Error:`, err.message);
      }
    });

    client.on('kicked', (reason) => {
      isKicked = true;
      const reasonStr = JSON.stringify(reason);
      isConnecting = true; 
      clearTimeout(connectionTimeout);
      client.removeAllListeners(); 
      
      // 🛑 Handle the "Server is starting" kick
      if (reasonStr.includes('starting') || reasonStr.includes('sleeping')) {
        console.log(`⏳ ${tag} Server is waking up. Retrying in 60 seconds...`); // 稍微延长
        setTimeout(() => { isConnecting = false; run(); }, 60000); 
      } 
      // Handle Ghost sessions
      else if (reasonStr.includes('already playing') || reasonStr.includes('already connected')) {
        console.log(`⚠️ ${tag} Kicked: Ghost session detected. Waiting 6 minutes...`); // 适当延长，确保旧会话被服务器清理
        setTimeout(() => { isConnecting = false; run(); }, 360000); 
      } 
      // Normal kicks
      else {
        console.log(`❌ ${tag} Kicked: ${reasonStr}. Reconnecting in 30s...`);
        setTimeout(() => { isConnecting = false; run(); }, 30000);
      }
    });

    client.on('end', () => {
      clearTimeout(connectionTimeout);
      client.removeAllListeners(); 
      
      if (!isKicked && !isConnecting) {
        isConnecting = true;
        console.log(`🔌 ${tag} Disconnected. Reconnecting in 30s...`);
        setTimeout(() => { isConnecting = false; run(); }, 30000);
      }
    });
  };

  run(); 
}

// ================= START ALL =================
console.log(`Starting ${SERVERS.length} players...`);
SERVERS.forEach((server, index) => {
  // 错开启动时间，避免同时连接对服务器造成瞬时压力
  setTimeout(() => startPlayer(server), index * 8000); 
});
