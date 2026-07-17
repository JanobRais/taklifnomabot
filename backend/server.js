const express = require('express');
const cors = require('cors');
const https = require('https');
const path = require('path');
const fs = require('fs');
const sqlite3 = require('sqlite3').verbose();
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;
const ADMIN_CHAT_ID = process.env.ADMIN_CHAT_ID || '509575348';

let botUsername = '';

function fetchBotUsername() {
  const token = process.env.TELEGRAM_BOT_TOKEN || '7815128038:AAEXV0D1n-07t097Y9z7E67T8E7b5e4c3d2';
  const url = `https://api.telegram.org/bot${token}/getMe`;
  
  https.get(url, (res) => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => {
      try {
        const response = JSON.parse(data);
        if (response.ok && response.result) {
          botUsername = response.result.username;
          console.log(`Bot username fetched: @${botUsername}`);
        }
      } catch (e) {
        console.error('Error parsing getMe response:', e);
      }
    });
  }).on('error', (err) => {
    console.error('Failed to fetch bot username:', err);
  });
}

fetchBotUsername();

// SQLite Database Setup
const dbPath = process.env.SQLITE_DB_PATH || path.join(__dirname, 'data', 'invitations.db');

// Ensure database data directory exists
const dir = path.dirname(dbPath);
if (!fs.existsSync(dir)){
  fs.mkdirSync(dir, { recursive: true });
}

const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    console.error('Database connection error:', err);
  } else {
    console.log('SQLite database successfully connected at:', dbPath);
  }
});

// Create tables
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS invitations (
    id TEXT PRIMARY KEY,
    to_name TEXT NOT NULL,
    msg TEXT,
    places TEXT,
    times TEXT,
    creatorId TEXT,
    creatorUsername TEXT,
    creatorName TEXT,
    status TEXT,
    openedAt TEXT,
    openedById TEXT,
    openedByUsername TEXT,
    openedByName TEXT,
    selectedPlaces TEXT,
    selectedTimes TEXT,
    respondedAt TEXT,
    createdAt TEXT
  )`);
});

// Middleware
app.use(cors());
app.use(express.json());

// Telegram Message Dispatcher Helper
function sendTelegramMessage(chatId, text) {
  if (!chatId) return;
  const token = process.env.TELEGRAM_BOT_TOKEN || '7815128038:AAEXV0D1n-07t097Y9z7E67T8E7b5e4c3d2';
  const url = `https://api.telegram.org/bot${token}/sendMessage`;
  
  const payload = JSON.stringify({
    chat_id: chatId,
    text: text,
    parse_mode: 'Markdown'
  });
  
  const req = https.request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    }
  }, (res) => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => {
      try {
        const response = JSON.parse(data);
        if (!response.ok) {
          console.error('Telegram API error response:', response);
        }
      } catch (e) {
        console.error('Parsing error on Telegram response:', e);
      }
    });
  });
  
  req.on('error', (err) => {
    console.error('Telegram message request failed:', err);
  });
  
  req.write(payload);
  req.end();
}

// ==========================================
// API ENDPOINTS
// ==========================================

// 1. Create a new invitation
app.post('/api/invitations', (req, res) => {
  try {
    const { to, msg, places, times, creatorId, creatorUsername, creatorName } = req.body;
    
    if (!to || !places || places.length === 0 || !times || times.length === 0) {
      return res.status(400).json({ error: 'Missing required parameters' });
    }
    
    // Generate a clean short 8-char string ID
    const inviteId = Math.random().toString(36).substring(2, 10);
    const createdAt = new Date().toISOString();
    const status = 'created';
    
    const query = `INSERT INTO invitations (
      id, to_name, msg, places, times, creatorId, creatorUsername, creatorName, status, createdAt
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
    
    db.run(query, [
      inviteId,
      to,
      msg || '',
      JSON.stringify(places),
      JSON.stringify(times),
      creatorId || '',
      creatorUsername || '',
      creatorName || '',
      status,
      createdAt
    ], function(err) {
      if (err) {
        console.error('Database insert error:', err);
        return res.status(500).json({ error: 'Database insert failed' });
      }
      
      // Notify admin
      const adminCreationText = `⚙️ *YANGI TAKLIFNOMA YARATILDI!*\n\n` +
                                `👤 *Yaratuvchi:* ${creatorName || 'Telegram User'} (${creatorUsername ? '@' + creatorUsername : 'Username yo\'q'}, ID: ${creatorId || 'aniqlanmadi'})\n` +
                                `💝 *Kimga (Crush):* ${to}\n` +
                                `✉️ *Xabar:* ${msg || 'Standart romantik xabar'}\n` +
                                `📍 *Joylar:* ${places.join(', ')}\n` +
                                `🕒 *Vaqtlar:* ${times.join(', ')}\n` +
                                `🆔 *Loyiha ID:* \`${inviteId}\``;
      sendTelegramMessage(ADMIN_CHAT_ID, adminCreationText);
      
      res.status(201).json({ success: true, id: inviteId, botUsername: botUsername });
    });
  } catch (error) {
    console.error('Error creating invitation:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 2. Fetch invitation configuration
app.get('/api/invitations/:id', (req, res) => {
  try {
    const query = `SELECT * FROM invitations WHERE id = ?`;
    db.get(query, [req.params.id], (err, row) => {
      if (err) {
        console.error('Database query error:', err);
        return res.status(500).json({ error: 'Database query failed' });
      }
      if (!row) {
        return res.status(404).json({ error: 'Invitation not found' });
      }
      
      // Map to frontend expected mongoose schema fields
      const response = {
        _id: row.id,
        to: row.to_name,
        msg: row.msg,
        places: JSON.parse(row.places),
        times: JSON.parse(row.times),
        creatorId: row.creatorId,
        creatorUsername: row.creatorUsername,
        creatorName: row.creatorName,
        status: row.status
      };
      
      res.status(200).json(response);
    });
  } catch (error) {
    console.error('Error fetching invitation:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 3. Mark invitation as opened
app.post('/api/invitations/:id/open', (req, res) => {
  try {
    const { viewerId, viewerUsername, viewerName } = req.body;
    const selectQuery = `SELECT * FROM invitations WHERE id = ?`;
    
    db.get(selectQuery, [req.params.id], (err, row) => {
      if (err) {
        console.error('Database query error:', err);
        return res.status(500).json({ error: 'Query failed' });
      }
      if (!row) {
        return res.status(404).json({ error: 'Invitation not found' });
      }
      
      if (row.status === 'created') {
        const openedAt = new Date().toISOString();
        const updateQuery = `UPDATE invitations SET status = 'opened', openedAt = ?, openedById = ?, openedByUsername = ?, openedByName = ? WHERE id = ?`;
        
        db.run(updateQuery, [
          openedAt,
          viewerId || '',
          viewerUsername || '',
          viewerName || '',
          req.params.id
        ], (err) => {
          if (err) {
            console.error('Database update error:', err);
            return;
          }
          
          const creatorRef = row.creatorName 
            ? `${row.creatorName} (${row.creatorUsername ? '@' + row.creatorUsername : 'ID: ' + row.creatorId})`
            : 'Nomalum';
            
          const viewerTgDetails = viewerName 
            ? `${viewerName} (${viewerUsername ? '@' + viewerUsername : 'Username yo\'q'}, ID: ${viewerId})`
            : 'Mehmon';

          // Send telegram notification to Admin
          const openAdminText = `👀 *TAKLIFNOMA OCHILDI!*\n\n` +
                                `💝 *Kim uchun:* ${row.to_name}\n` +
                                `👤 *Ochgan shaxs (Telegram):* ${viewerTgDetails}\n` +
                                `🔗 *Yaratuvchi:* ${creatorRef}`;
          sendTelegramMessage(ADMIN_CHAT_ID, openAdminText);
        });
      }
      
      res.status(200).json({ success: true });
    });
  } catch (error) {
    console.error('Error opening invitation:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// 4. Save date choices and respond
app.post('/api/invitations/:id/respond', (req, res) => {
  try {
    const { selectedPlaces, selectedTimes, viewerId, viewerUsername, viewerName } = req.body;
    
    if (!selectedPlaces || selectedPlaces.length === 0 || !selectedTimes || selectedTimes.length === 0) {
      return res.status(400).json({ error: 'Selected places and times are required' });
    }
    
    const selectQuery = `SELECT * FROM invitations WHERE id = ?`;
    
    db.get(selectQuery, [req.params.id], (err, row) => {
      if (err) {
        console.error('Database query error:', err);
        return res.status(500).json({ error: 'Query failed' });
      }
      if (!row) {
        return res.status(404).json({ error: 'Invitation not found' });
      }
      
      const respondedAt = new Date().toISOString();
      const openedById = viewerId || row.openedById || '';
      const openedByUsername = viewerUsername || row.openedByUsername || '';
      const openedByName = viewerName || row.openedByName || '';
      
      const updateQuery = `UPDATE invitations SET 
        status = 'responded', 
        selectedPlaces = ?, 
        selectedTimes = ?, 
        respondedAt = ?,
        openedById = ?,
        openedByUsername = ?,
        openedByName = ?
        WHERE id = ?`;
        
      db.run(updateQuery, [
        JSON.stringify(selectedPlaces),
        JSON.stringify(selectedTimes),
        respondedAt,
        openedById,
        openedByUsername,
        openedByName,
        req.params.id
      ], (err) => {
        if (err) {
          console.error('Database update error:', err);
          return res.status(500).json({ error: 'Response save failed' });
        }
        
        const viewerTgDetails = openedByName 
          ? `${openedByName} (${openedByUsername ? '@' + openedByUsername : 'Username yo\'q'}, ID: ${openedById})`
          : 'Mehmon';
          
        const creatorRef = row.creatorName 
          ? `${row.creatorName} (${row.creatorUsername ? '@' + row.creatorUsername : 'ID: ' + row.creatorId})`
          : 'Nomalum';

        // 1. Send telegram notification to Admin
        const adminRespText = `💌 *TAKLIFA JAVOB BERILDI!*\n\n` +
                              `👤 *Javob bergan (Telegram):* ${viewerTgDetails}\n` +
                              `💝 *Kimga mo'ljallangan edi:* ${row.to_name}\n` +
                              `📍 *Tanlangan joy(lar):* ${selectedPlaces.join(', ')}\n` +
                              `🕒 *Tanlangan vaqt(lar):* ${selectedTimes.join(', ')}\n` +
                              `🔗 *Yaratuvchi:* ${creatorRef}`;
        sendTelegramMessage(ADMIN_CHAT_ID, adminRespText);
        
        // 2. Send telegram notification to Creator
        const targetCreatorId = row.creatorId || ADMIN_CHAT_ID;
        if (targetCreatorId) {
          const creatorText = `💖 *TAKLIFINGIZ QABUL QILINDI!* 💖\n\n` +
                              `*${row.to_name}* taklifingizni qabul qildi!\n\n` +
                              `📍 *Tanlangan joy(lar):* ${selectedPlaces.join(', ')}\n` +
                              `🕒 *Tanlangan vaqt(lar):* ${selectedTimes.join(', ')}`;
          sendTelegramMessage(targetCreatorId, creatorText);
        }
        
        res.status(200).json({ success: true });
      });
    });
  } catch (error) {
    console.error('Error responding to invitation:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});
// 5. Get creator status dashboard details
app.get('/api/invitations/:id/status', (req, res) => {
  try {
    const query = `SELECT * FROM invitations WHERE id = ?`;
    db.get(query, [req.params.id], (err, row) => {
      if (err) {
        console.error('Database query error:', err);
        return res.status(500).json({ error: 'Query failed' });
      }
      if (!row) {
        return res.status(404).json({ error: 'Invitation not found' });
      }
      
      res.status(200).json({
        success: true,
        to: row.to_name,
        status: row.status,
        openedAt: row.openedAt,
        openedBy: {
          id: row.openedById,
          username: row.openedByUsername,
          name: row.openedByName
        },
        selectedPlaces: row.selectedPlaces ? JSON.parse(row.selectedPlaces) : [],
        selectedTimes: row.selectedTimes ? JSON.parse(row.selectedTimes) : [],
        respondedAt: row.respondedAt,
        createdAt: row.createdAt
      });
    });
  } catch (error) {
    console.error('Error fetching invitation status:', error);
    res.status(500).json({ error: 'Internal Server Error' });
  }
});

// ==========================================
// TELEGRAM BOT WEBHOOK
// ==========================================

const WEBAPP_URL = process.env.WEBAPP_URL || 'https://taklifnoma.raxmonov.uz';

// Telegram Bot Webhook Handler
app.post('/api/telegram-webhook', (req, res) => {
  try {
    const update = req.body;
    
    if (update.message) {
      const msg = update.message;
      const chatId = msg.chat.id;
      const text = (msg.text || '').trim();
      const firstName = msg.from.first_name || '';
      
      // Handle /start command
      if (text.startsWith('/start')) {
        const parts = text.split(' ');
        const inviteId = parts.length > 1 ? parts[1] : null;
        
        if (inviteId) {
          // Look up the invitation from DB
          const query = `SELECT * FROM invitations WHERE id = ?`;
          db.get(query, [inviteId], (err, row) => {
            if (err || !row) {
              // Invitation not found
              const errorText = `😔 Kechirasiz, bu taklifnoma topilmadi.\n\nTaklifnoma muddati o'tgan yoki noto'g'ri havola bo'lishi mumkin.`;
              sendTelegramMessage(chatId, errorText);
              return;
            }
            
            // Send beautiful invitation message with WebApp button
            const inviteMessage = 
              `💌 *Sizga maxsus taklifnoma keldi!*\n\n` +
              `✨ *${row.to_name}*, siz uchun ajoyib romantik taklifnoma tayyorlangan!\n\n` +
              `👤 *Kimdan:* ${row.creatorName || 'Maxfiy shaxs'}\n` +
              `📍 *Joylar:* ${JSON.parse(row.places).join(', ')}\n` +
              `🕒 *Vaqtlar:* ${JSON.parse(row.times).join(', ')}\n\n` +
              `Quyidagi tugmani bosib taklifnomani oching va javob bering! 👇`;
            
            const webappUrl = `${WEBAPP_URL}?id=${inviteId}`;
            
            // Send message with inline keyboard containing WebApp button
            const token = process.env.TELEGRAM_BOT_TOKEN || '7815128038:AAEXV0D1n-07t097Y9z7E67T8E7b5e4c3d2';
            const sendUrl = `https://api.telegram.org/bot${token}/sendMessage`;
            
            const payload = JSON.stringify({
              chat_id: chatId,
              text: inviteMessage,
              parse_mode: 'Markdown',
              reply_markup: {
                inline_keyboard: [
                  [
                    {
                      text: '💖 Taklifnomani ochish',
                      web_app: { url: webappUrl }
                    }
                  ]
                ]
              }
            });
            
            const reqTg = https.request(sendUrl, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload)
              }
            }, (tgRes) => {
              let data = '';
              tgRes.on('data', chunk => { data += chunk; });
              tgRes.on('end', () => {
                try {
                  const response = JSON.parse(data);
                  if (!response.ok) {
                    console.error('Telegram sendMessage error:', response);
                  }
                } catch (e) {
                  console.error('Parse error:', e);
                }
              });
            });
            
            reqTg.on('error', (err) => {
              console.error('Telegram request failed:', err);
            });
            
            reqTg.write(payload);
            reqTg.end();
          });
        } else {
          // Plain /start without invite ID — welcome message
          const welcomeText = 
            `🎉 *Taklifnoma Botiga Xush Kelibsiz!*\n\n` +
            `Bu bot orqali siz sevimli insoningizga maxsus romantik taklifnoma yaratishingiz va yuborishingiz mumkin! 💖\n\n` +
            `📝 *Qanday ishlaydi:*\n` +
            `1. Quyidagi tugmani bosing\n` +
            `2. Taklifnoma yarating (ism, joy, vaqt)\n` +
            `3. Havolani crush'ingizga yuboring\n` +
            `4. U taklifnomani ochib javob beradi!\n\n` +
            `Boshlash uchun quyidagi tugmani bosing 👇`;
          
          const token = process.env.TELEGRAM_BOT_TOKEN || '7815128038:AAEXV0D1n-07t097Y9z7E67T8E7b5e4c3d2';
          const sendUrl = `https://api.telegram.org/bot${token}/sendMessage`;
          
          const payload = JSON.stringify({
            chat_id: chatId,
            text: welcomeText,
            parse_mode: 'Markdown',
            reply_markup: {
              inline_keyboard: [
                [
                  {
                    text: '✨ Taklifnoma yaratish',
                    web_app: { url: WEBAPP_URL }
                  }
                ]
              ]
            }
          });
          
          const reqTg = https.request(sendUrl, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Content-Length': Buffer.byteLength(payload)
            }
          }, (tgRes) => {
            let data = '';
            tgRes.on('data', chunk => { data += chunk; });
            tgRes.on('end', () => {});
          });
          
          reqTg.on('error', (err) => {
            console.error('Telegram request failed:', err);
          });
          
          reqTg.write(payload);
          reqTg.end();
        }
      }
    }
    
    // Always respond 200 to Telegram
    res.status(200).json({ ok: true });
  } catch (error) {
    console.error('Webhook processing error:', error);
    res.status(200).json({ ok: true });
  }
});

// Register webhook with Telegram on startup
function registerWebhook() {
  const token = process.env.TELEGRAM_BOT_TOKEN || '7815128038:AAEXV0D1n-07t097Y9z7E67T8E7b5e4c3d2';
  const webhookUrl = `${WEBAPP_URL}/api/telegram-webhook`;
  const url = `https://api.telegram.org/bot${token}/setWebhook?url=${encodeURIComponent(webhookUrl)}`;
  
  https.get(url, (res) => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => {
      try {
        const response = JSON.parse(data);
        if (response.ok) {
          console.log(`✅ Telegram webhook registered: ${webhookUrl}`);
        } else {
          console.error('❌ Webhook registration failed:', response);
        }
      } catch (e) {
        console.error('Error parsing webhook response:', e);
      }
    });
  }).on('error', (err) => {
    console.error('Webhook registration request failed:', err);
  });
}

// Set persistent Menu Button (bottom WebApp button)
function setMenuButton() {
  const token = process.env.TELEGRAM_BOT_TOKEN || '7815128038:AAEXV0D1n-07t097Y9z7E67T8E7b5e4c3d2';
  const url = `https://api.telegram.org/bot${token}/setChatMenuButton`;
  
  const payload = JSON.stringify({
    menu_button: {
      type: 'web_app',
      text: 'Taklifnoma yaratish',
      web_app: { url: WEBAPP_URL }
    }
  });
  
  const req = https.request(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(payload)
    }
  }, (res) => {
    let data = '';
    res.on('data', chunk => { data += chunk; });
    res.on('end', () => {
      try {
        const response = JSON.parse(data);
        if (response.ok) {
          console.log('✅ Bot menu button set successfully');
        } else {
          console.error('❌ Menu button setup failed:', response);
        }
      } catch (e) {
        console.error('Error parsing menu button response:', e);
      }
    });
  });
  
  req.on('error', (err) => {
    console.error('Menu button request failed:', err);
  });
  
  req.write(payload);
  req.end();
}

// Start Server
app.listen(PORT, () => {
  console.log(`Backend server running on SQLite port ${PORT}`);
  // Register webhook and menu button after server starts
  registerWebhook();
  setMenuButton();
});
