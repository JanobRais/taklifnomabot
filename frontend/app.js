// Initialize Telegram WebApp SDK
const tg = window.Telegram.WebApp;
if (tg) {
  tg.ready();
  tg.expand();
}

// Place icons lookup mapping
const PLACE_ICONS = {
  'Kafe': '☕️',
  'Restoran': '🍽',
  'Kino': '🎬',
  'Muzqaymoq': '🍦',
  'Istirohat bog\'i': '🎡',
  'Sayr': '🌳',
  'Kofe': '☕️',
  'Teatr': '🎭'
};
const DEFAULT_PLACE_ICON = '📍';

// Global configurations & state
let activeInviteId = null;
let invitationConfig = null;
let selectedPlaces = [];
let selectedTimes = [];

// Dynamic Creator Telegram Profile (captured in builder mode)
let detectedCreatorId = '';
let detectedCreatorUsername = '';
let detectedCreatorName = '';

// Begging phrases for the "Yo'q" (No) button
const BEGGING_PHRASES = [
  'Yo\'q',
  'Iltimos 🥺',
  'Rostdanmi? 😢',
  'O\'ylab ko\'ring... 🙏',
  'Keling endi... 🥺',
  'Yana bir bor? 💔',
  'Baribir bo\'lmaydi 😉',
  'Urining ko\'ring! 😜',
  'Qochdim! 🏃‍♂️'
];
let beggingIndex = 0;

// Haptic feedback helpers
function triggerHaptic(type) {
  if (!tg || !tg.HapticFeedback) return;
  try {
    if (type === 'success') {
      tg.HapticFeedback.notificationOccurred('success');
    } else if (type === 'warning') {
      tg.HapticFeedback.notificationOccurred('warning');
    } else if (type === 'impact') {
      tg.HapticFeedback.impactOccurred('medium');
    } else if (type === 'select') {
      tg.HapticFeedback.selectionChanged();
    }
  } catch (e) {
    console.error('Haptics failed', e);
  }
}

// Canvas Hearts Animation
const canvas = document.getElementById('heart-canvas');
const ctx = canvas.getContext('2d');
let hearts = [];

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class Heart {
  constructor() {
    this.reset();
    this.y = Math.random() * canvas.height;
  }
  
  reset() {
    this.x = Math.random() * canvas.width;
    this.y = canvas.height + 20;
    this.size = Math.random() * 15 + 8;
    this.speed = Math.random() * 1.5 + 0.5;
    this.opacity = Math.random() * 0.5 + 0.1;
    this.swing = Math.random() * 2 - 1;
    this.swingSpeed = Math.random() * 0.02 + 0.005;
    this.angle = Math.random() * Math.PI;
  }
  
  update() {
    this.y -= this.speed;
    this.angle += this.swingSpeed;
    this.x += Math.sin(this.angle) * this.swing;
    
    if (this.y < -20 || this.x < -20 || this.x > canvas.width + 20) {
      this.reset();
    }
  }
  
  draw() {
    ctx.save();
    ctx.globalAlpha = this.opacity;
    ctx.fillStyle = 'rgba(255, 77, 121, 0.4)';
    ctx.beginPath();
    
    const topCurveHeight = this.size * 0.3;
    ctx.moveTo(this.x, this.y + topCurveHeight);
    ctx.bezierCurveTo(
      this.x - this.size / 2, this.y - topCurveHeight,
      this.x - this.size, this.y + topCurveHeight,
      this.x, this.y + this.size
    );
    ctx.bezierCurveTo(
      this.x + this.size, this.y + topCurveHeight,
      this.x + this.size / 2, this.y - topCurveHeight,
      this.x, this.y + topCurveHeight
    );
    ctx.fill();
    ctx.restore();
  }
}

for (let i = 0; i < 25; i++) {
  hearts.push(new Heart());
}

function animateBackground() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  hearts.forEach(heart => {
    heart.update();
    heart.draw();
  });
  requestAnimationFrame(animateBackground);
}
animateBackground();

// Navigation helper
function showView(viewId) {
  document.querySelectorAll('.view').forEach(view => {
    view.classList.remove('active');
  });
  const activeView = document.getElementById(viewId);
  activeView.classList.add('active');
}

// Tag inputs setup for custom places & times
function setupTagContainer(containerId, defaultTags, addBtnId, typeName) {
  const container = document.getElementById(containerId);
  const addBtn = document.getElementById(addBtnId);

  container.addEventListener('click', (e) => {
    if (e.target.classList.contains('tag-remove')) {
      const pill = e.target.parentElement;
      pill.remove();
      triggerHaptic('select');
    }
  });

  addBtn.addEventListener('click', () => {
    showCustomModal(`Yangi ${typeName} qo'shish`, (value) => {
      if (!value.trim()) return;
      
      const pill = document.createElement('span');
      pill.className = 'tag-pill active';
      pill.dataset.value = value.trim();
      
      const emoji = typeName === 'joy' ? (PLACE_ICONS[value.trim()] || DEFAULT_PLACE_ICON) + ' ' : '🕒 ';
      pill.innerHTML = `${emoji}${value.trim()} <button type="button" class="tag-remove">&times;</button>`;
      
      container.insertBefore(pill, addBtn);
      triggerHaptic('success');
    });
  });
}

// Modal dialog
let modalCallback = null;
function showCustomModal(title, callback) {
  const modal = document.getElementById('custom-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalInput = document.getElementById('modal-input');
  
  modalTitle.textContent = title;
  modalInput.value = '';
  modal.classList.remove('hidden');
  modalInput.focus();
  modalCallback = callback;
  triggerHaptic('select');
}

document.getElementById('btn-modal-cancel').addEventListener('click', () => {
  document.getElementById('custom-modal').classList.add('hidden');
  modalCallback = null;
});

document.getElementById('btn-modal-save').addEventListener('click', () => {
  const value = document.getElementById('modal-input').value;
  if (modalCallback && value.trim()) {
    modalCallback(value.trim());
  }
  document.getElementById('custom-modal').classList.add('hidden');
  modalCallback = null;
});

// Calculate distance
function getDistance(x1, y1, x2, y2) {
  return Math.sqrt(Math.pow(x2 - x1, 2) + Math.pow(y2 - y1, 2));
}

// Flying button logic
const btnNo = document.getElementById('btn-no');

function relocateNoButton(e) {
  triggerHaptic('impact');
  
  const card = btnNo.closest('.glass-card') || document.querySelector('.invitation-card');
  if (!card) return;

  if (!btnNo.classList.contains('escaped')) {
    btnNo.classList.add('escaped');
    card.appendChild(btnNo); // Append to card root
  }

  const cardRect = card.getBoundingClientRect();
  const padding = 15;
  const btnWidth = btnNo.offsetWidth || 85;
  const btnHeight = btnNo.offsetHeight || 40;
  
  const maxX = cardRect.width - btnWidth - padding;
  const maxY = cardRect.height - btnHeight - padding;
  const minY = 110; // Keep below envelope

  let randomX = Math.random() * (maxX - padding) + padding;
  let randomY = Math.random() * (Math.max(minY, maxY) - minY) + minY;

  let clientX = null;
  let clientY = null;
  if (e) {
    if (typeof e.clientX === 'number') {
      clientX = e.clientX;
      clientY = e.clientY;
    } else if (e.touches && e.touches.length > 0) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else if (e.changedTouches && e.changedTouches.length > 0) {
      clientX = e.changedTouches[0].clientX;
      clientY = e.changedTouches[0].clientY;
    }
  }

  if (clientX !== null && clientY !== null) {
    const cursorXInCard = clientX - cardRect.left;
    const cursorYInCard = clientY - cardRect.top;
    
    const dist = getDistance(randomX + btnWidth / 2, randomY + btnHeight / 2, cursorXInCard, cursorYInCard);
    if (dist < 80) {
      if (cursorXInCard > cardRect.width / 2) {
        randomX = Math.random() * (cardRect.width / 2 - btnWidth - padding) + padding;
      } else {
        randomX = Math.random() * (cardRect.width / 2 - btnWidth - padding) + cardRect.width / 2;
      }
      
      if (cursorYInCard > cardRect.height / 2) {
        randomY = Math.random() * (cardRect.height / 2 - btnHeight - padding) + padding;
      } else {
        randomY = Math.random() * (cardRect.height / 2 - btnHeight - padding) + cardRect.height / 2;
      }
    }
  }

  randomX = Math.max(padding, Math.min(randomX, maxX));
  randomY = Math.max(padding, Math.min(randomY, maxY));

  btnNo.style.left = `${randomX}px`;
  btnNo.style.top = `${randomY}px`;

  beggingIndex = (beggingIndex + 1) % BEGGING_PHRASES.length;
  btnNo.textContent = BEGGING_PHRASES[beggingIndex];
}

// Proximity triggers
document.addEventListener('mousemove', (e) => {
  if (!btnNo || btnNo.style.display === 'none') return;
  const rect = btnNo.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return;
  
  if (e.clientX === 0 && e.clientY === 0 && !btnNo.classList.contains('escaped')) return;
  
  const btnCenterX = rect.left + rect.width / 2;
  const btnCenterY = rect.top + rect.height / 2;
  const distance = getDistance(e.clientX, e.clientY, btnCenterX, btnCenterY);
  
  if (distance < 85) {
    relocateNoButton(e);
  }
});

btnNo.addEventListener('touchstart', (e) => {
  e.preventDefault();
  relocateNoButton(e);
});

btnNo.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'touch') {
    e.preventDefault();
    relocateNoButton(e);
  }
});

btnNo.addEventListener('click', (e) => {
  e.preventDefault();
  relocateNoButton(e);
});

// ==========================================
// API INTEGRATIONS
// ==========================================

const API_BASE = '/api'; // Nginx proxies `/api` to Node.js backend

// 1. Create invitation on backend
async function createInvitation(payload) {
  const response = await fetch(`${API_BASE}/invitations`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error('Create invitation failed');
  return response.json();
}

// 2. Fetch invitation config
async function fetchInvitation(id) {
  const response = await fetch(`${API_BASE}/invitations/${id}`);
  if (!response.ok) throw new Error('Fetch invitation failed');
  return response.json();
}

// 3. Mark opened
async function openInvitation(id, viewerData) {
  const openKey = 'opened_' + id;
  if (localStorage.getItem(openKey)) return; // Already notified once
  
  localStorage.setItem(openKey, 'true');
  await fetch(`${API_BASE}/invitations/${id}/open`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(viewerData)
  });
}

// 4. Submit date responses
async function respondInvitation(id, payload) {
  const response = await fetch(`${API_BASE}/invitations/${id}/respond`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) throw new Error('Submit response failed');
  return response.json();
}

// 5. Fetch live status dashboard
async function fetchInvitationStatus(id) {
  const response = await fetch(`${API_BASE}/invitations/${id}/status`);
  if (!response.ok) throw new Error('Fetch status failed');
  return response.json();
}

// ==========================================
// APP NAVIGATION & PARAMETER ROUTING
// ==========================================

window.addEventListener('DOMContentLoaded', () => {
  const urlParams = new URLSearchParams(window.location.search);
  const idParam = urlParams.get('id');
  const statusParam = urlParams.get('status');

  if (statusParam) {
    // STATUS DASHBOARD ROUTE
    activeInviteId = statusParam;
    loadStatusDashboard(statusParam);
  } else if (idParam) {
    // RECIPIENT VIEW ROUTE
    activeInviteId = idParam;
    loadRecipientView(idParam);
  } else {
    // BUILDER VIEW ROUTE
    showView('builder-view');
    
    // Auto detect creator's Telegram ID/Username silently
    if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) {
      const user = tg.initDataUnsafe.user;
      detectedCreatorId = user.id ? String(user.id) : '';
      detectedCreatorUsername = user.username || '';
      detectedCreatorName = user.first_name || user.username || 'Telegram User';
    }
    
    setupTagContainer('places-container', ['Kafe', 'Restoran', 'Kino'], 'btn-add-place', 'joy');
    setupTagContainer('times-container', ['Shanba, 18:00', 'Yakshanba, 16:00'], 'btn-add-time', 'vaqt');
  }
});

// Load Recipient view
async function loadRecipientView(id) {
  try {
    invitationConfig = await fetchInvitation(id);
    document.getElementById('display-to').textContent = invitationConfig.to;
    
    if (invitationConfig.msg && invitationConfig.msg.trim() !== '') {
      document.getElementById('display-message').textContent = `"${invitationConfig.msg}"`;
    }
    
    showView('invitation-view');
    
    // Send opened notification
    let viewerId = 'Brauzer (Nomalum)';
    let viewerUsername = '';
    let viewerName = 'Mehmon';
    
    if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) {
      const user = tg.initDataUnsafe.user;
      viewerId = user.id ? String(user.id) : '';
      viewerUsername = user.username || '';
      viewerName = user.first_name || 'Telegram User';
    }
    
    openInvitation(id, { viewerId, viewerUsername, viewerName });
  } catch (e) {
    console.error('Failed to load recipient view', e);
    showView('builder-view');
  }
}

// Load status timeline dashboard
async function loadStatusDashboard(id) {
  try {
    const data = await fetchInvitationStatus(id);
    
    document.getElementById('status-created-time').textContent = new Date(data.createdAt).toLocaleString('uz-UZ');
    
    // Step 2: Open timeline
    const openedItem = document.getElementById('timeline-opened');
    const openedDesc = document.getElementById('status-opened-desc');
    
    if (data.status === 'opened' || data.status === 'responded') {
      openedItem.classList.add('active');
      const openedTime = new Date(data.openedAt).toLocaleString('uz-UZ');
      const openerRef = data.openedBy && data.openedBy.name 
        ? `${data.openedBy.name} (${data.openedBy.username ? '@' + data.openedBy.username : 'ID: ' + data.openedBy.id})`
        : 'Mehmon';
      openedDesc.innerHTML = `Ochildi: ${openedTime}<br>Ochgan shaxs: ${openerRef}`;
    } else {
      openedItem.classList.remove('active');
      openedDesc.textContent = 'Hali ochilmagan';
    }
    
    // Step 3: Responded timeline
    const respondedItem = document.getElementById('timeline-responded');
    const respondedDesc = document.getElementById('status-responded-desc');
    const selectionDetails = document.getElementById('status-selection-details');
    
    if (data.status === 'responded') {
      respondedItem.classList.add('active');
      const respondedTime = new Date(data.respondedAt).toLocaleString('uz-UZ');
      respondedDesc.innerHTML = `Javob berildi: ${respondedTime}`;
      
      document.getElementById('status-places').textContent = data.selectedPlaces.join(', ');
      document.getElementById('status-times').textContent = data.selectedTimes.join(', ');
      selectionDetails.classList.remove('hidden');
    } else {
      respondedItem.classList.remove('active');
      respondedDesc.textContent = 'Hali javob berilmagan';
      selectionDetails.classList.add('hidden');
    }
    
    showView('status-view');
  } catch (e) {
    console.error('Failed to load status dashboard', e);
    showView('builder-view');
  }
}

// Yes button transition
document.getElementById('btn-yes').addEventListener('click', () => {
  triggerHaptic('success');
  
  if (btnNo.classList.contains('escaped')) {
    btnNo.classList.remove('escaped');
    btnNo.style.position = '';
    btnNo.style.left = '';
    btnNo.style.top = '';
    btnNo.textContent = BEGGING_PHRASES[0];
    beggingIndex = 0;
    
    const wrapper = document.querySelector('.no-btn-wrapper');
    if (wrapper) {
      wrapper.appendChild(btnNo); // Put back to wrapper
    }
  }

  populateCoordinationOptions();
  showView('coordination-view');
});

// Render Dynamic Grid Checkboxes
function populateCoordinationOptions() {
  const placesGrid = document.getElementById('coordination-places');
  const timesGrid = document.getElementById('coordination-times');
  
  placesGrid.innerHTML = '';
  timesGrid.innerHTML = '';
  
  const places = invitationConfig.places || ['Kafe', 'Restoran', 'Kino'];
  const times = invitationConfig.times || ['Shanba, 18:00', 'Yakshanba, 16:00'];
  
  selectedPlaces = [];
  selectedTimes = [];
  
  places.forEach(place => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.type = 'button';
    
    const emoji = PLACE_ICONS[place] || DEFAULT_PLACE_ICON;
    btn.innerHTML = `<span>${emoji}</span><span>${place}</span>`;
    
    btn.addEventListener('click', () => {
      triggerHaptic('select');
      if (btn.classList.contains('selected')) {
        btn.classList.remove('selected');
        selectedPlaces = selectedPlaces.filter(p => p !== place);
      } else {
        btn.classList.add('selected');
        selectedPlaces.push(place);
      }
    });
    
    placesGrid.appendChild(btn);
  });
  
  times.forEach(time => {
    const btn = document.createElement('button');
    btn.className = 'option-btn';
    btn.type = 'button';
    btn.innerHTML = `<span>🕒</span><span>${time}</span>`;
    
    btn.addEventListener('click', () => {
      triggerHaptic('select');
      if (btn.classList.contains('selected')) {
        btn.classList.remove('selected');
        selectedTimes = selectedTimes.filter(t => t !== time);
      } else {
        btn.classList.add('selected');
        selectedTimes.push(time);
      }
    });
    
    timesGrid.appendChild(btn);
  });
}

// Send selections to backend API
document.getElementById('btn-submit-coordination').addEventListener('click', async () => {
  if (selectedPlaces.length === 0 || selectedTimes.length === 0) {
    triggerHaptic('warning');
    const msg = 'Iltimos, kamida bitta joy va vaqtni tanlang! 😊';
    if (tg && tg.showAlert) tg.showAlert(msg);
    else alert(msg);
    return;
  }
  
  triggerHaptic('success');
  
  // Extract viewer's details
  let viewerId = 'Brauzer (Nomalum)';
  let viewerUsername = '';
  let viewerName = 'Mehmon';
  
  if (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) {
    const user = tg.initDataUnsafe.user;
    viewerId = user.id ? String(user.id) : '';
    viewerUsername = user.username || '';
    viewerName = user.first_name || 'Telegram User';
  }
  
  try {
    await respondInvitation(activeInviteId, {
      selectedPlaces,
      selectedTimes,
      viewerId,
      viewerUsername,
      viewerName
    });
    
    document.getElementById('summary-place').textContent = selectedPlaces.map(p => (PLACE_ICONS[p] || DEFAULT_PLACE_ICON) + ' ' + p).join(', ');
    document.getElementById('summary-time').textContent = selectedTimes.map(t => '🕒 ' + t).join(', ');
    
    showView('success-view');
  } catch (e) {
    console.error('Failed to submit choices', e);
  }
});

// Close success screen
document.getElementById('btn-success-close').addEventListener('click', () => {
  triggerHaptic('select');
  if (tg) {
    tg.close();
  } else {
    location.reload();
  }
});

// Create own backlink
document.getElementById('btn-create-own').addEventListener('click', () => {
  triggerHaptic('select');
  window.history.pushState({}, document.title, window.location.pathname);
  location.reload();
});

// Builder Form Submit API creation
document.getElementById('builder-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  triggerHaptic('success');
  
  const to = document.getElementById('input-to').value;
  const msg = document.getElementById('input-message').value;
  
  const places = Array.from(document.querySelectorAll('#places-container .tag-pill.active'))
                      .map(pill => pill.dataset.value);
  const times = Array.from(document.querySelectorAll('#times-container .tag-pill.active'))
                     .map(pill => pill.dataset.value);
                     
  if (places.length === 0) {
    if (tg && tg.showAlert) tg.showAlert('Kamida bitta joy tanlashingiz kerak!');
    else alert('Kamida bitta joy tanlashingiz kerak!');
    return;
  }
  
  if (times.length === 0) {
    if (tg && tg.showAlert) tg.showAlert('Kamida bitta vaqt tanlashingiz kerak!');
    else alert('Kamida bitta vaqt tanlashingiz kerak!');
    return;
  }

  const payload = {
    to,
    msg,
    places,
    times,
    creatorId: detectedCreatorId,
    creatorUsername: detectedCreatorUsername,
    creatorName: detectedCreatorName
  };
  
  try {
    const data = await createInvitation(payload);
    const id = data.id;
    activeInviteId = id;
    
    // Generate static URL routing links
    const baseUrl = window.location.origin + window.location.pathname;
    const botUsername = data.botUsername || 'your_bot';
    const inviteUrl = `https://t.me/${botUsername}?start=${id}`;
    const statusUrl = baseUrl + '?status=' + id;
    
    document.getElementById('generated-url').value = inviteUrl;
    document.getElementById('status-url').value = statusUrl;
    
    document.getElementById('result-container').classList.remove('hidden');
    document.getElementById('result-container').scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    console.error('Failed to create invitation via API', e);
  }
});

// Copy url handler
document.getElementById('btn-copy-url').addEventListener('click', () => {
  const urlInput = document.getElementById('generated-url');
  urlInput.select();
  urlInput.setSelectionRange(0, 99999);
  
  navigator.clipboard.writeText(urlInput.value)
    .then(() => {
      triggerHaptic('success');
      const copyBtn = document.getElementById('btn-copy-url');
      const originalText = copyBtn.textContent;
      copyBtn.textContent = 'Nusxalandi! ✓';
      copyBtn.style.background = '#4dffa6';
      copyBtn.style.color = '#000';
      setTimeout(() => {
        copyBtn.textContent = originalText;
        copyBtn.style.background = '';
        copyBtn.style.color = '';
      }, 2000);
    });
});

// Copy status handler
document.getElementById('btn-copy-status').addEventListener('click', () => {
  const urlInput = document.getElementById('status-url');
  urlInput.select();
  urlInput.setSelectionRange(0, 99999);
  
  navigator.clipboard.writeText(urlInput.value)
    .then(() => {
      triggerHaptic('success');
      const copyBtn = document.getElementById('btn-copy-status');
      const originalText = copyBtn.textContent;
      copyBtn.textContent = 'Nusxalandi! ✓';
      copyBtn.style.background = '#4dffa6';
      copyBtn.style.color = '#000';
      setTimeout(() => {
        copyBtn.textContent = originalText;
        copyBtn.style.background = '';
        copyBtn.style.color = '';
      }, 2000);
    });
});

// Open status dashboard directly
document.getElementById('btn-go-to-status').addEventListener('click', () => {
  triggerHaptic('select');
  loadStatusDashboard(activeInviteId);
});

// Refresh status dashboard
document.getElementById('btn-status-refresh').addEventListener('click', () => {
  triggerHaptic('select');
  loadStatusDashboard(activeInviteId);
});

// Status dashboard back
document.getElementById('btn-status-back').addEventListener('click', () => {
  triggerHaptic('select');
  window.history.pushState({}, document.title, window.location.pathname);
  location.reload();
});

// Telegram Share handler
document.getElementById('btn-share-tg').addEventListener('click', () => {
  triggerHaptic('select');
  const url = document.getElementById('generated-url').value;
  
  if (!url) {
    console.error('No URL to share');
    return;
  }
  
  const text = `💌 Sizga maxsus taklifnoma yuborildi! Uni ochish uchun havolani bosing:`;
  const shareUrl = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  
  try {
    if (tg && tg.openTelegramLink) {
      tg.openTelegramLink(shareUrl);
    } else if (tg && tg.openLink) {
      tg.openLink(shareUrl);
    } else {
      window.open(shareUrl, '_blank');
    }
  } catch (e) {
    console.error('Share failed:', e);
    window.open(shareUrl, '_blank');
  }
});
